/* 織ジソンジー: 進行の再生（純粋な計算。仕様 docs/01_spec.md §2・§9）
 * 全端末が同じ meta と記録から同じ状態を出す。端末の時刻・presence は見ない。
 * ブラウザでは window.OJE、Node では module.exports。 */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const C = isNode ? require('./cards.js') : root.OJC;

  const ENGINE_VER = 2; // 2: 時間制限なし（meta.untimed。仕様 §12 U1）
  const MIN_PLAYERS = 3, MAX_PLAYERS = 10, ROUNDS = 2, THEMES = 30, MAX_ANSWER = 15;
  const LIMIT = { merge: 60000, answer: 120000, reveal: 10000, vote: 30000, result: 20000 };
  const KINDS = ['next', 'to'];
  const MODES = ['nerai', 'muchaburi'];
  /** 時間制限なし（§12 U1）で締め切りを外す場面＝人が考える・操作する場面。reveal・result は表示だけなので時間で進める */
  const UNTIMED_PHASES = ['merge', 'answer', 'vote'];
  /** 場面の持ち時間（ミリ秒）。時間制限なしの考える場面は Infinity、持ち時間の無い場面（final）は undefined */
  const limitOf = (untimed, phase) => (untimed && UNTIMED_PHASES.includes(phase) ? Infinity : LIMIT[phase]);

  /** 発表の順: Pr を pid 順に並べ、lcg(mix(seed,'order')) で Fisher–Yates（末尾から） */
  function revealOrder(pids, seed) {
    const a = pids.slice().sort(), rnd = C.lcg(C.mix(seed, 'order'));
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /** meta が正しくなければ理由の文字列（§9 M4） */
  function badMeta(meta) {
    const ps = Array.from(meta.players || []), n = ps.length;
    if (n < MIN_PLAYERS || n > MAX_PLAYERS || new Set(ps).size !== n || !ps.every((p) => typeof p === 'string' && p)) return '参加者';
    if (!MODES.includes(meta.mode) || typeof meta.reroll !== 'boolean') return '設定';
    const R = meta.rounds;
    if (!Array.isArray(R) || R.length !== ROUNDS) return 'ラウンド';
    for (const r of R) if (!r || !Number.isInteger(r.theme) || r.theme < 0 || r.theme >= THEMES || !Number.isInteger(r.seed) || r.seed < 0) return 'ラウンド';
    if (R[0].theme === R[1].theme) return 'ラウンド';
    const pa = meta.parents;
    if (!Array.isArray(pa) || pa.length !== ROUNDS || !pa.every((s) => Number.isInteger(s) && s >= 0 && s < n) || pa[0] === pa[1]) return '親';
    return null;
  }

  function versions(obj, max) {
    const out = [];
    if (!obj || typeof obj !== 'object') return out;
    for (const k of Object.keys(obj)) {
      const m = /^v(\d{1,3})$/.exec(k), x = obj[k];
      if (m && Number(m[1]) <= (max || 999) && x && typeof x.t === 'number') out.push(Object.assign({ n: Number(m[1]) }, x));
    }
    return out.sort((a, b) => a.t - b.t || a.n - b.n);
  }
  const last = (vs) => (vs.length ? vs[vs.length - 1] : null);
  const objArr = (o) => (Array.isArray(o) ? o : o && typeof o === 'object' ? Object.keys(o).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => o[k]) : null);
  const normPick = (v) => ({ a: v.a, m: v.m == null ? null : objArr(v.m), o: v.o });
  /** 答えを整える（trim・改行は空白に）。空なら null */
  const cleanAnswer = (s) => { if (typeof s !== 'string') return null; const t = s.replace(/\s*\n\s*/g, ' ').trim(); return t && Array.from(t).length <= MAX_ANSWER ? t : null; };

  /**
   * 記録から状態を出す。D: data/cards.json の中身。
   * rec = { log[], join{pid:{t,name}}, picks{r:{pid:{vN:{h,a,m,o,done,t}}}}, rerolls{r:{pid:{t}}}, answers{r:{pid:{vN:{a,t}}}}, votes{r:{pid:{first,second,t}}} }
   * 戻り値 st（主なもの）: phase 'merge'|'answer'|'reveal'|'vote'|'result'|'final'、round、step、start、deadline、mark、stopped、
   *   P[r]、names、parents[r]、total{pid}、merge{pid:{hi, done, pick}}（合体中）、answered{pid}、voted{pid}、cur（今のラウンドの途中経過）、rounds[r]
   */
  function replay(meta, rec, D) {
    rec = rec || {};
    const log = rec.log || [], joins = rec.join || {}, pickRec = rec.picks || {}, rerollRec = rec.rerolls || {}, ansRec = rec.answers || {}, voteRec = rec.votes || {};
    const st = {
      phase: 'merge', round: 0, step: 0, start: meta.createdAt, stopped: null,
      P: [Array.from(meta.players || [])], names: Object.assign({}, meta.names || {}), parents: [], total: {}, rounds: [],
      merge: {}, answered: {}, voted: {}, cur: null, untimed: !!(meta && meta.untimed === true),
    };
    const bad = badMeta(meta);
    if (bad) { st.stopped = bad; return finish(st); }
    st.parents = meta.parents.map((s) => meta.players[s]);
    for (const p of meta.players) st.total[p] = 0;
    let cur = null;
    const P = () => st.P[st.round];
    const inP = (pid) => P().includes(pid);
    const seed = () => meta.rounds[st.round].seed;
    const begin = (phase, t) => { st.phase = phase; st.start = t; };
    const lim = (phase) => limitOf(st.untimed, phase);

    // ---- 合体（§9 H1〜H3） ----
    const startMerge = () => { cur = { hands: C.hands(D, seed(), P()) }; };
    const cardsOf = (idx) => idx.map((i) => D.cards[i]);
    /** その人の合体の情報: 手札の番号 hi、決定の版、引き直しの時刻、数える版 */
    const mergeOf = (pid) => {
      const H = cur.hands[pid], dl = st.start + lim('merge');
      const all = versions(pickRec[st.round] && pickRec[st.round][pid]).filter((v) => v.t >= st.start && v.t < dl && (v.h === 0 || v.h === 1));
      const ok = (v, hi) => v.h === hi && C.validPick(cardsOf(H[hi]), normPick(v));
      const done0 = all.find((v) => v.done === true && ok(v, 0));
      const rr = rerollRec[st.round] && rerollRec[st.round][pid];
      const reroll = meta.reroll && rr && typeof rr.t === 'number' && rr.t >= st.start && rr.t < dl && (!done0 || rr.t < done0.t) ? rr.t : null;
      const hi = reroll != null ? 1 : 0;
      const vs = all.filter((v) => ok(v, hi) && (hi === 0 || v.t >= reroll));
      const done = vs.find((v) => v.done === true) || null;
      return { hi, reroll, vs, done };
    };
    const mergeClose = () => {
      let mx = -Infinity;
      for (const p of P()) { const m = mergeOf(p); if (!m.done) return null; mx = Math.max(mx, m.done.t); }
      return mx;
    };
    const finishMerge = (t, early) => {
      const picks = {}, hands = {}, rerolled = {};
      for (const p of P()) {
        const m = mergeOf(p), H = cardsOf(cur.hands[p][m.hi]);
        let v = m.done && m.done.t <= t ? m.done : null; // 決定したら確定
        if (!v) v = last(m.vs.filter((x) => (early ? x.t <= t : true)));
        picks[p] = v ? normPick(v) : C.initialPick(H);
        hands[p] = cur.hands[p][m.hi]; rerolled[p] = m.hi === 1;
      }
      cur = Object.assign(cur, { picks, hand: hands, rerolled });
      begin('answer', t);
    };

    // ---- テーマの答え ----
    const answerVersions = (pid) => versions(ansRec[st.round] && ansRec[st.round][pid]).filter((v) => v.t >= st.start && v.t < st.start + lim('answer') && cleanAnswer(v.a) != null);
    const answerClose = () => {
      let mx = -Infinity;
      for (const p of P()) { const vs = answerVersions(p); if (!vs.length) return null; mx = Math.max(mx, vs[0].t); }
      return mx;
    };
    const finishAnswer = (t, early) => {
      const answers = {};
      for (const p of P()) { const b = last(answerVersions(p).filter((v) => (early ? v.t <= t : true))); answers[p] = b ? cleanAnswer(b.a) : null; }
      cur.answers = answers;
      cur.order = revealOrder(P(), seed());
      st.step = 0; begin('reveal', t);
    };

    // ---- 投票（§9 H5） ----
    const voteOf = (pid) => {
      const v = voteRec[st.round] && voteRec[st.round][pid];
      if (!v || typeof v.t !== 'number' || v.t < st.start || v.t >= st.start + lim('vote')) return null;
      if (v.first === pid || !inP(v.first)) return null;
      const out = { first: v.first, t: v.t };
      if (P().length >= 4 && v.second != null && v.second !== v.first && v.second !== pid && inP(v.second)) out.second = v.second;
      return out;
    };
    const voteClose = () => { let mx = -Infinity; for (const p of P()) { const v = voteOf(p); if (!v) return null; mx = Math.max(mx, v.t); } return mx; };
    const finishVote = (t) => {
      const votes = {}, hana = {}, firsts = {}, seconds = {};
      for (const p of P()) { hana[p] = 0; firsts[p] = 0; seconds[p] = 0; }
      for (const p of P()) {
        const v = voteOf(p); if (!v) continue;
        votes[p] = { first: v.first }; hana[v.first] += 2; firsts[v.first] += 1;
        if (v.second) { votes[p].second = v.second; hana[v.second] += 1; seconds[v.second] += 1; }
      }
      for (const p of P()) st.total[p] = (st.total[p] || 0) + hana[p];
      const mx = Math.max(0, ...Object.values(hana));
      const top = mx > 0 ? P().filter((p) => hana[p] === mx).sort() : [];
      st.rounds[st.round] = Object.assign({}, cur, { votes, hana, firsts, seconds, top, P: P().slice(), theme: meta.rounds[st.round].theme, seed: seed() });
      begin('result', t);
    };

    const nextRound = (t) => {
      if (st.round + 1 < ROUNDS) {
        const add = Object.keys(joins).filter((p) => !st.P[0].includes(p) && joins[p] && typeof joins[p].t === 'number' && joins[p].t < t)
          .sort((a, b) => joins[a].t - joins[b].t || (a < b ? -1 : a > b ? 1 : 0));
        const p1 = st.P[0].concat(add).slice(0, MAX_PLAYERS);
        for (const p of p1) { if (!st.names[p] && joins[p] && joins[p].name) st.names[p] = String(joins[p].name); if (!(p in st.total)) st.total[p] = 0; }
        st.P.push(p1);
        st.round += 1; begin('merge', t); startMerge();
      } else begin('final', t);
    };

    const settle = (t) => {
      for (let g = 0; g < 8; g++) {
        let c = null;
        if (st.phase === 'merge') c = mergeClose();
        else if (st.phase === 'answer') c = answerClose();
        else if (st.phase === 'vote') c = voteClose();
        if (c == null || c > t) return;
        if (st.phase === 'merge') finishMerge(c, true);
        else if (st.phase === 'answer') finishAnswer(c, true);
        else finishVote(c);
      }
    };

    startMerge();
    for (const a of log) {
      if (!a || typeof a.t !== 'number' || !KINDS.includes(a.k)) continue;
      settle(a.t);
      if (st.phase === 'final') break;
      const m = markOf(st);
      if (a.k === 'to') {
        const L = lim(st.phase); // 時間制限なしの考える場面は Infinity → to は効かない
        if (!L || a.f !== m || a.t < st.start + L) continue;
        if (st.phase === 'merge') finishMerge(a.t, false);
        else if (st.phase === 'answer') finishAnswer(a.t, false);
        else if (st.phase === 'reveal') { if (st.step + 1 < cur.order.length) { st.step += 1; begin('reveal', a.t); } else begin('vote', a.t); }
        else if (st.phase === 'vote') finishVote(a.t);
        else if (st.phase === 'result') nextRound(a.t);
        continue;
      }
      if (!inP(a.p) || st.phase !== 'reveal' || a.f !== m) continue;
      if (st.step + 1 < cur.order.length) { st.step += 1; begin('reveal', a.t); } else begin('vote', a.t);
    }
    settle(Infinity);

    // 画面用の途中経過
    if (st.phase === 'merge') for (const p of P()) { const m = mergeOf(p); const lv = last(m.vs); st.merge[p] = { hi: m.hi, rerolled: m.reroll != null, done: !!m.done, pick: m.done ? normPick(m.done) : lv ? normPick(lv) : null, hand: cur.hands[p][m.hi], hands: cur.hands[p] }; }
    if (st.phase === 'answer') for (const p of P()) st.answered[p] = answerVersions(p).length > 0;
    if (st.phase === 'vote') for (const p of P()) st.voted[p] = !!voteOf(p);
    st.cur = cur;
    if (st.phase === 'final') st.standings = standings(st);
    return finish(st);
  }
  function markOf(st) {
    if (st.phase === 'reveal') return 'reveal:' + st.round + ':' + st.step;
    if (st.phase === 'final') return 'final:0';
    return st.phase + ':' + st.round;
  }
  function finish(st) {
    st.mark = markOf(st);
    const L = limitOf(st.untimed, st.phase);
    st.deadline = !st.stopped && L && Number.isFinite(L) ? st.start + L : null; // 時間制限なしの考える場面は null
    return st;
  }
  function standings(st) {
    const all = st.P[st.P.length - 1];
    const list = all.map((p) => ({ pid: p, total: st.total[p] || 0 })).sort((a, b) => b.total - a.total || (a.pid < b.pid ? -1 : a.pid > b.pid ? 1 : 0));
    let place = 0;
    list.forEach((x, i) => { if (i === 0 || x.total !== list[i - 1].total) place = i + 1; x.place = place; });
    const top = list.length ? list[0].total : 0;
    return { list, winners: list.filter((x) => x.total === top).map((x) => x.pid) };
  }

  /** 発表で見せる偉人の情報（名前・紹介文・生没年・肖像画の段・本家）。全員の画面で同じ */
  function figure(D, res, pid) {
    const hand = res.hand[pid].map((i) => D.cards[i]), pick = res.picks[pid];
    const cut = C.cut(hand, pick), intro = C.intro(hand, pick), years = C.years(C.mix(res.seed, 'years:' + pid));
    const pc = C.portraitCards(hand, pick);
    const rnd = C.lcg(C.mix(res.seed, 'styles:' + pid));
    const styles = ['futsuu', 'gekiga', 'shoujo', 'tenuki', 'anime'];
    const portrait = pc.map((c) => ({ type: c.p, style: styles[Math.floor(rnd() * styles.length)], v: Math.floor(rnd() * 2147483647) })); // v: 個性（表情・色・小物）の種
    return { hand, pick, name: cut.name, parts: cut.parts, intro, years, portrait, honke: C.isHonke(hand, pick), answer: res.answers ? res.answers[pid] : null };
  }

  const api = { ENGINE_VER, MIN_PLAYERS, MAX_PLAYERS, ROUNDS, THEMES, MAX_ANSWER, LIMIT, UNTIMED_PHASES, limitOf, KINDS, MODES, revealOrder, badMeta, versions, cleanAnswer, replay, standings, figure };
  if (isNode) module.exports = api;
  else root.OJE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
