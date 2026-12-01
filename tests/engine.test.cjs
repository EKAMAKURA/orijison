// 進行の再生（仕様 §2・§9、受け入れ基準 §6-7）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const E = require('../src/engine.js');
const C = require('../src/cards.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'cards.json'), 'utf8'));

const T0 = 1_000_000, L = E.LIMIT;
function meta(n, opts) {
  opts = opts || {};
  const players = Array.from({ length: n }, (_, i) => 'p' + i);
  return { players, names: Object.fromEntries(players.map((p) => [p, 'な' + p])), host: 'p0', mode: opts.mode || 'nerai', reroll: opts.reroll !== false,
    parents: [0, 1], rounds: [{ theme: 3, seed: 11 }, { theme: 7, seed: 22 }], ver: 1, createdAt: T0 };
}
function rec() {
  const r = { log: [], join: {}, picks: {}, rerolls: {}, answers: {}, votes: {} };
  const put = (o, round, p, v) => { const x = ((o[round] = o[round] || {})[p] = o[round][p] || {}); x['v' + Object.keys(x).length] = v; };
  r.to = (f, t) => { r.log.push({ p: 'x', k: 'to', f, t }); return r; };
  r.next = (p, f, t) => { r.log.push({ p, k: 'next', f, t }); return r; };
  r.pick = (round, p, v, t) => { put(r.picks, round, p, Object.assign({ h: 0, t }, v)); return r; };
  r.ans = (round, p, a, t) => { put(r.answers, round, p, { a, t }); return r; };
  r.vote = (round, p, first, second, t) => { (r.votes[round] = r.votes[round] || {})[p] = Object.assign({ first, t }, second ? { second } : {}); return r; };
  r.reroll = (round, p, t) => { (r.rerolls[round] = r.rerolls[round] || {})[p] = { t }; return r; };
  return r;
}
const play = (m, r) => E.replay(m, r, D);
const handOf = (m, round, p, hi) => C.hands(D, m.rounds[round].seed, m.players)[p][hi || 0].map((i) => D.cards[i]);
/** 全員が決定（初期状態）して合体を締める */
function allDone(m, r, round, t) { for (const p of m.players) r.pick(round, p, Object.assign(C.initialPick(handOf(m, round, p)), { done: true }), t); }

test('合体: 決定がそろえば早締め（各人の最初の決定の最大）。決定のあとの版は数えない。未決定は時間切れ時の最後の版、無ければ初期状態', () => {
  const m = meta(3); let r = rec();
  const h0 = handOf(m, 0, 'p0');
  r.pick(0, 'p0', { a: 0, m: null, o: 0 }, T0 + 1);
  r.pick(0, 'p0', { a: 0, m: [0, 0], o: 0, done: true }, T0 + 2);
  r.pick(0, 'p0', { a: 1, m: null, o: 0 }, T0 + 3);              // 決定のあと → 数えない
  r.pick(0, 'p1', Object.assign(C.initialPick(handOf(m, 0, 'p1')), { done: true }), T0 + 5);
  let st = play(m, r);
  assert.equal(st.phase, 'merge'); assert.equal(st.merge.p0.done, true); assert.equal(st.merge.p2.done, false);
  r.pick(0, 'p2', Object.assign(C.initialPick(handOf(m, 0, 'p2')), { done: true }), T0 + 9);
  st = play(m, r);
  assert.equal(st.phase, 'answer'); assert.equal(st.start, T0 + 9);
  assert.deepEqual(st.cur.picks.p0, { a: 0, m: [0, 0], o: 0 });
  // 時間切れ: 未決定の人
  r = rec();
  r.pick(0, 'p0', { a: 0, m: null, o: 1 }, T0 + 1);
  r.pick(0, 'p0', { a: 99, m: null, o: 0 }, T0 + 2);           // 範囲外 → 数えない
  r.pick(0, 'p1', { a: 0, m: null, o: 0 }, T0 + L.merge);      // 締め切りちょうど → 数えない
  r.to('merge:0', T0 + L.merge - 1);                           // 締め切り前の to → 無視
  assert.equal(play(m, r).phase, 'merge');
  r.to('merge:0', T0 + L.merge);
  st = play(m, r);
  assert.equal(st.phase, 'answer');
  assert.deepEqual(st.cur.picks.p0, { a: 0, m: null, o: 1 });
  assert.deepEqual(st.cur.picks.p1, C.initialPick(handOf(m, 0, 'p1')));
  assert.deepEqual(st.cur.picks.p2, C.initialPick(handOf(m, 0, 'p2')));
  assert.equal(h0.length, 3);
});

test('引き直し: 席ごとの札・なしの設定では無効・決定のあとは無効・h の違う版は数えない・手札が変わったら初期状態', () => {
  const m = meta(3); let r = rec();
  r.pick(0, 'p0', { a: 0, m: null, o: 0 }, T0 + 1);            // h=0 の版
  r.reroll(0, 'p0', T0 + 2);
  let st = play(m, r);
  assert.equal(st.merge.p0.hi, 1); assert.equal(st.merge.p0.rerolled, true);
  assert.deepEqual(st.merge.p0.hand, C.hands(D, 11, m.players).p0[1]);
  assert.equal(st.merge.p0.pick, null, '引き直したら h=0 の版は数えない');
  r.to('merge:0', T0 + L.merge);
  st = play(m, r);
  assert.deepEqual(st.cur.hand.p0, C.hands(D, 11, m.players).p0[1]);
  assert.deepEqual(st.cur.picks.p0, C.initialPick(handOf(m, 0, 'p0', 1)), '新しい手札の初期状態');
  // なしの設定
  r = rec(); r.reroll(0, 'p0', T0 + 2);
  assert.equal(E.replay(meta(3, { reroll: false }), r, D).merge.p0.hi, 0);
  // 決定のあと
  r = rec(); r.pick(0, 'p1', Object.assign(C.initialPick(handOf(m, 0, 'p1')), { done: true }), T0 + 1); r.reroll(0, 'p1', T0 + 2);
  assert.equal(play(m, r).merge.p1.hi, 0, '決定のあとは引き直せない');
  // 締め切り後
  r = rec(); r.reroll(0, 'p2', T0 + L.merge);
  assert.equal(play(m, r).merge.p2.hi, 0);
});

test('答え: 早締め・書き直し・15文字・空白だけは無回答（……）・締め切り後は数えない', () => {
  const m = meta(3); const r = rec();
  allDone(m, r, 0, T0 + 1);
  const a0 = T0 + 1;
  r.ans(0, 'p0', '  ', a0 + 1);                                // 空白だけ → 数えない
  r.ans(0, 'p0', 'ポイント集め', a0 + 2);
  r.ans(0, 'p0', 'ポイントカード集め', a0 + 3);
  r.ans(0, 'p1', 'あ'.repeat(16), a0 + 2);                      // 16文字 → 数えない
  let st = play(m, r);
  assert.equal(st.phase, 'answer'); assert.equal(st.answered.p1, false);
  r.to('answer:0', a0 + L.answer);
  st = play(m, r);
  assert.equal(st.phase, 'reveal');
  assert.deepEqual(st.cur.answers, { p0: 'ポイントカード集め', p1: null, p2: null });
  assert.deepEqual(st.cur.order, E.revealOrder(['p0', 'p1', 'p2'], 11), '全員が発表される（答えなしも）');
});

/** 投票の場面まで進める */
function toVote(m, r) {
  allDone(m, r, 0, T0 + 1);
  m.players.forEach((p, i) => r.ans(0, p, 'こたえ' + i, T0 + 2));
  let st = play(m, r);
  for (let i = 0; i < m.players.length; i++) { r.next('p1', 'reveal:0:' + i, st.start + 1); st = play(m, r); }
  assert.equal(st.phase, 'vote');
  return st.start;
}

test('投票: 花丸（一番2・二番1）・自分・参加者以外・二番が一番と同じ・3人は一番だけ・締め切り後', () => {
  let m = meta(5), r = rec();
  let v0 = toVote(m, r);
  r.vote(0, 'p0', 'p0', 'p1', v0 + 1);           // 自分 → 無効
  r.vote(0, 'p1', 'zz', null, v0 + 1);           // 参加者以外 → 無効
  r.vote(0, 'p2', 'p0', 'p0', v0 + 1);           // 二番が同じ → 二番だけ捨てる
  r.vote(0, 'p3', 'p0', 'p1', v0 + 1);
  r.vote(0, 'p4', 'p1', 'p0', v0 + L.vote);      // 締め切りちょうど → 無効
  r.to('vote:0', v0 + L.vote);
  let st = play(m, r);
  assert.equal(st.phase, 'result');
  assert.deepEqual(st.rounds[0].votes, { p2: { first: 'p0' }, p3: { first: 'p0', second: 'p1' } });
  assert.deepEqual(st.rounds[0].hana, { p0: 4, p1: 1, p2: 0, p3: 0, p4: 0 });
  assert.deepEqual(st.rounds[0].top, ['p0']);
  m = meta(3); r = rec(); v0 = toVote(m, r);
  r.vote(0, 'p0', 'p1', 'p2', v0 + 1); r.vote(0, 'p1', 'p2', 'p0', v0 + 1); r.vote(0, 'p2', 'p1', 'p0', v0 + 2);
  st = play(m, r);
  assert.equal(st.phase, 'result'); assert.equal(st.start, v0 + 2, '全員の票で早締め');
  assert.deepEqual(st.rounds[0].hana, { p0: 0, p1: 4, p2: 2 }, '3人は一番だけ');
  // 花丸0なら殿堂なし・同数は全員
  m = meta(3); r = rec(); v0 = toVote(m, r); r.to('vote:0', v0 + L.vote);
  assert.deepEqual(play(m, r).rounds[0].top, []);
  m = meta(4); r = rec(); v0 = toVote(m, r);
  r.vote(0, 'p0', 'p1', null, v0 + 1); r.vote(0, 'p1', 'p0', null, v0 + 1); r.to('vote:0', v0 + L.vote);
  assert.deepEqual(play(m, r).rounds[0].top, ['p0', 'p1']);
});

test('2ラウンド通し・途中参加（result 0 の前に join・10人まで）・最終の順位・発表の印', () => {
  const m = meta(9); const r = rec();
  r.join.late2 = { t: T0 + 5, name: 'おそい2' }; r.join.late1 = { t: T0 + 5, name: 'おそい1' };
  allDone(m, r, 0, T0 + 1);
  r.to('answer:0', T0 + 1 + L.answer);
  let st = play(m, r);
  for (let i = 0; i < 9; i++) {
    r.next('stranger', 'reveal:0:' + i, st.start + 1);        // 観戦者の next は無視
    r.next('p0', 'reveal:0:' + i, st.start + 1); r.next('p2', 'reveal:0:' + i, st.start + 1); // 二重
    st = play(m, r);
  }
  assert.equal(st.phase, 'vote');
  r.vote(0, 'p0', 'p1', 'p2', st.start + 1);
  r.to('vote:0', st.start + L.vote);
  st = play(m, r);
  const t1 = st.start + L.result;
  r.join.tooLate = { t: t1 + 1, name: 'まにあわない' };
  r.to('result:0', t1);
  st = play(m, r);
  assert.equal(st.round, 1); assert.equal(st.phase, 'merge');
  assert.deepEqual(st.P[1].slice(9), ['late1'], '同時刻は pid 順・10人まで');
  assert.equal(st.names.late1, 'おそい1');
  assert.ok(st.merge.late1 && st.merge.late1.hand.length === 3, '途中参加の人にも札');
  r.to('merge:1', t1 + L.merge);
  st = play(m, r);
  r.to('answer:1', st.start + L.answer); st = play(m, r);
  for (let i = 0; i < 10; i++) { r.to('reveal:1:' + i, st.start + L.reveal); st = play(m, r); }
  r.to('vote:1', st.start + L.vote); st = play(m, r);
  r.to('result:1', st.start + L.result); st = play(m, r);
  assert.equal(st.phase, 'final');
  assert.equal(st.standings.list[0].pid, 'p1'); assert.deepEqual(st.standings.winners, ['p1']);
  assert.equal(st.total.p1, 2); assert.equal(st.total.p2, 1);
});

test('偉人の情報: 名前・紹介文・生没年・肖像画の段は種と pid から決まる。本家の判定', () => {
  const m = meta(3); const r = rec(); allDone(m, r, 0, T0 + 1);
  r.to('answer:0', T0 + 1 + L.answer); let st = play(m, r);
  for (let i = 0; i < 3; i++) { r.to('reveal:0:' + i, st.start + L.reveal); st = play(m, r); }
  r.to('vote:0', st.start + L.vote); st = play(m, r);
  const res = st.rounds[0];
  const f = E.figure(D, res, 'p0');
  assert.deepEqual(f, E.figure(D, JSON.parse(JSON.stringify(res)), 'p0'));
  assert.equal(f.years.text, C.years(C.mix(11, 'years:p0')).text);
  assert.equal(f.portrait.length, f.hand.filter((c, i) => c.p && (i !== 1 || f.pick.m)).length);
  const honkeRes = { seed: 1, hand: { x: [D.cards.findIndex((c) => c.n === '織田信長'), D.cards.findIndex((c) => c.n === 'エジソン'), D.cards.findIndex((c) => c.n === 'ガンジー')] }, picks: { x: { a: 0, m: [1, 3], o: 2 } }, answers: { x: null } };
  const hf = E.figure(D, honkeRes, 'x');
  assert.equal(hf.name, '織ジソンジー'); assert.equal(hf.honke, true);
  assert.equal(E.figure(D, Object.assign({}, honkeRes, { picks: { x: { a: 1, m: [1, 3], o: 2 } } }), 'x').honke, false, '織田ジソンジーは本家ではない');
  assert.deepEqual(hf.portrait.map((p) => p.type), ['busho', 'hatsumei', 'obousan']);
});

test('不正な meta で止まる。同じ記録なら同じ状態（記録の順が違っても）', () => {
  const ok = meta(3);
  assert.equal(E.badMeta(ok), null);
  const bad = (f) => { const m = JSON.parse(JSON.stringify(ok)); f(m); return E.replay(m, rec(), D).stopped; };
  assert.equal(bad((m) => { m.players = ['a', 'b']; }), '参加者');
  assert.equal(bad((m) => { m.mode = 'x'; }), '設定');
  assert.equal(bad((m) => { m.reroll = 'yes'; }), '設定');
  assert.equal(bad((m) => { m.rounds[1].theme = 3; }), 'ラウンド');
  assert.equal(bad((m) => { m.rounds[0].theme = 30; }), 'ラウンド');
  assert.equal(bad((m) => { m.parents = [1, 1]; }), '親');
  const r = rec(); r.pick(0, 'p0', { a: 0, m: null, o: 0 }, T0 + 1); r.reroll(0, 'p1', T0 + 2);
  const r2 = JSON.parse(JSON.stringify(r)); r2.picks = { 0: Object.fromEntries(Object.entries(r.picks[0]).reverse()) };
  assert.deepEqual(play(ok, r), play(ok, r2));
});

test('値の固定（§9 H4）: mix・発表順・山・生没年・画風は決まった値になる（実装が変わったら気づく）', () => {
  assert.equal(C.mix(11, 'order'), 3934920287);
  assert.deepEqual(E.revealOrder(['p0', 'p1', 'p2'], 11), ['p2', 'p1', 'p0']);
  assert.deepEqual(C.deck(D, 11).slice(0, 6), [61, 96, 78, 85, 98, 32]);
  assert.equal(C.years(C.mix(11, 'years:p0')).text, '（前246〜前180）');
  const f = E.figure(D, { seed: 11, hand: { p0: [0, 6, 31] }, picks: { p0: { a: 0, m: [1, 3], o: 2 } }, answers: { p0: null } }, 'p0');
  assert.deepEqual(f.portrait.map((p) => p.type + ':' + p.style + ':' + p.v), ['busho:tenuki:1494621615', 'hatsumei:tenuki:1074338844', 'obousan:shoujo:2092580369']);
});

test('早締めの後の引き直しは無効（全員の決定の後）・印違いの to は無視・遅れて届いた記録でも同じ結果', () => {
  const m = meta(3); const r = rec();
  allDone(m, r, 0, T0 + 5);                           // t1 = T0+5
  r.reroll(0, 'p0', T0 + 6);                          // 早締めの後（本人の決定の後でもある）→ 無効
  let st = play(m, r);
  assert.equal(st.phase, 'answer'); assert.equal(st.cur.rerolled.p0, false);
  r.to('merge:0', T0 + L.merge);                       // 場面が違う to → 無視
  r.to('vote:0', T0 + 5 + L.answer);                   // 印違い → 無視
  assert.equal(play(m, r).phase, 'answer');
  // 遅れて届いた票（t は締め切り前）: 記録の並びが違っても同じ結果
  const a = rec(), b = rec();
  for (const x of [a, b]) { allDone(m, x, 0, T0 + 1); x.to('answer:0', T0 + 1 + L.answer); }
  const s1 = play(m, a); let t = s1.start;
  for (let i = 0; i < 3; i++) { a.to('reveal:0:' + i, t + L.reveal); b.to('reveal:0:' + i, t + L.reveal); t += L.reveal; }
  a.vote(0, 'p0', 'p1', null, t + 3); a.vote(0, 'p1', 'p2', null, t + 1);
  b.vote(0, 'p1', 'p2', null, t + 1); b.vote(0, 'p0', 'p1', null, t + 3);
  a.to('vote:0', t + L.vote); b.to('vote:0', t + L.vote);
  assert.deepEqual(play(m, a).rounds[0].hana, play(m, b).rounds[0].hana);
});

test('10人全員が引き直しても札が重ならない（再生で確かめる）', () => {
  const m = meta(10); const r = rec();
  for (const p of m.players) r.reroll(0, p, T0 + 1);
  const st = play(m, r);
  const all = m.players.map((p) => st.merge[p].hand).flat();
  assert.ok(m.players.every((p) => st.merge[p].rerolled));
  assert.equal(new Set(all).size, 30);
  const firsts = m.players.map((p) => st.merge[p].hands[0]).flat();
  assert.equal(new Set(all.concat(firsts)).size, 60, '最初の手札とも重ならない');
});

// ---- 時間制限なし（§12 U1） ----
test('時間制限なし: 合体・テーマ・投票は締め切りが null で to が効かず、全員そろえば進む。発表・結果は時間で進む。当番は to を書かない', () => {
  const G = require('../src/game.js');
  const m = Object.assign(meta(3), { untimed: true }), r = rec();
  const far = T0 + 10 * 60 * 60 * 1000; // 10時間後
  const dutyOf = (st) => G.duty({}, { id: 'tid', log: r.log, after: null }, st, far, D);
  // 合体: 締め切りなし。to は無視、締め切りより後の版・引き直しも数える
  let st = play(m, r);
  assert.equal(st.phase, 'merge'); assert.equal(st.deadline, null); assert.equal(st.untimed, true);
  assert.equal(dutyOf(st), null, '締め切りが無ければ当番は to を書かない');
  r.to('merge:0', far);
  assert.equal(play(m, r).phase, 'merge', 'to は効かない');
  r.reroll(0, 'p0', T0 + L.merge + 5);
  assert.equal(play(m, r).merge.p0.hi, 1, '60秒を過ぎても引き直せる');
  r.pick(0, 'p0', Object.assign(C.initialPick(handOf(m, 0, 'p0', 1)), { h: 1, done: true }), T0 + L.merge + 10);
  for (const p of ['p1', 'p2']) r.pick(0, p, Object.assign(C.initialPick(handOf(m, 0, p)), { done: true }), T0 + L.merge + 20);
  st = play(m, r);
  assert.equal(st.phase, 'answer', '全員の決定で進む'); assert.equal(st.start, T0 + L.merge + 20); assert.equal(st.deadline, null);
  // テーマ: 120秒を過ぎた答えも数える。to は無視
  const a0 = st.start;
  r.to('answer:0', a0 + L.answer + 1);
  r.ans(0, 'p0', 'おそい答え', a0 + L.answer + 100); r.ans(0, 'p1', 'こたえ', a0 + 5);
  st = play(m, r);
  assert.equal(st.phase, 'answer'); assert.equal(st.answered.p0, true);
  r.ans(0, 'p2', 'さいご', a0 + L.answer + 200);
  st = play(m, r);
  assert.equal(st.phase, 'reveal', '全員の答えで進む'); assert.equal(st.cur.answers.p0, 'おそい答え');
  // 発表: 表示だけなので10秒の締め切りが残る
  assert.equal(st.deadline, st.start + L.reveal);
  assert.equal(dutyOf(st).kind, 'to', '発表は当番が to を書く');
  for (let i = 0; i < 3; i++) { r.to('reveal:0:' + i, st.start + L.reveal); st = play(m, r); }
  // 投票: 締め切りなし。30秒を過ぎた票も有効
  assert.equal(st.phase, 'vote'); assert.equal(st.deadline, null);
  const v0 = st.start;
  r.to('vote:0', v0 + L.vote + 1);
  r.vote(0, 'p0', 'p1', null, v0 + L.vote + 50); r.vote(0, 'p1', 'p2', null, v0 + L.vote + 60);
  assert.equal(play(m, r).phase, 'vote');
  r.vote(0, 'p2', 'p1', null, v0 + L.vote + 70);
  st = play(m, r);
  assert.equal(st.phase, 'result', '全員の票で進む'); assert.equal(st.rounds[0].hana.p1, 4);
  // 結果: 表示だけなので20秒で進む
  assert.equal(st.deadline, st.start + L.result);
  r.to('result:0', st.start + L.result);
  st = play(m, r);
  assert.equal(st.phase, 'merge'); assert.equal(st.round, 1); assert.equal(st.deadline, null);
});

test('時間制限なし: ふつうの meta（untimed なし・untimed が true 以外）は今まで通りの締め切り', () => {
  for (const extra of [{}, { untimed: false }, { untimed: 'true' }, { untimed: 1 }]) {
    const m = Object.assign(meta(3), extra), r = rec();
    let st = play(m, r);
    assert.equal(st.untimed, false); assert.equal(st.deadline, T0 + L.merge, JSON.stringify(extra));
    r.to('merge:0', T0 + L.merge);
    st = play(m, r);
    assert.equal(st.phase, 'answer'); assert.equal(st.deadline, st.start + L.answer);
  }
  assert.equal(E.limitOf(true, 'reveal'), L.reveal); assert.equal(E.limitOf(true, 'result'), L.result);
  assert.equal(E.limitOf(true, 'vote'), Infinity); assert.equal(E.limitOf(false, 'vote'), L.vote);
  assert.deepEqual(E.UNTIMED_PHASES, ['merge', 'answer', 'vote']);
});
