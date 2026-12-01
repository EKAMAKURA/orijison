/* 織ジソンジー: Firebase ルール・記録の読み書き・進行の当番（仕様 docs/01_spec.md §2〜§3・§9）
 * 進行の計算は engine.js、札は cards.js、通信の部品は famnet.js。ブラウザでは window.GAME、Node では module.exports。 */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const F = isNode ? require('./famnet.js') : root.FAMNET;
  const E = isNode ? require('./engine.js') : root.OJE;
  const ID = 'orijison'; // Firebase 上の置き場所 {家族キー}/orijison （台帳 games.json の id と同じ）

  /** Firebase ルール（{家族キー}/orijison の部分）。共通の道具（ゲーム仕様書/tools/make_rules.cjs）が全ゲーム分にまとめる */
  function rules(fk) {
    const base = fk + '/' + ID;
    const cur = "root.child('" + base + "/current').val() === $tid";
    const open = "!root.child('" + base + "/tables/' + $tid + '/after').exists()";
    const once = (extra) => '!data.exists() && ' + cur + ' && ' + open + (extra ? ' && ' + extra : '');
    const tNow = "newData.child('t').val() === now";
    const str = (p, max) => "newData.child('" + p + "').isString() && newData.child('" + p + "').val().length <= " + max;
    const optStr = (p, max) => "(!newData.child('" + p + "').exists() || (" + str(p, max) + '))';
    const enumOf = (p, vals) => '(' + vals.map((v) => "newData.child('" + p + "').val() === " + JSON.stringify(v)).join(' || ') + ')';
    // 整数かどうかはルールでは見ない（RTDB の % が使えるか未確認のため）。再生（validPick）で範囲と整数を確かめる
    const intIn = (p, lo, hi) => "newData.child('" + p + "').isNumber() && newData.child('" + p + "').val() >= " + lo + " && newData.child('" + p + "').val() <= " + hi;
    const rOk = "($r === '0' || $r === '1')";
    const vOk = '$v.matches(/^v[0-9][0-9]?[0-9]?$/)'; // 版は v0〜v999（RTDB の正規表現で {n,m} を使わない）
    const only = (names, extra) => { const o = {}; for (const n of names) o[n] = { '.validate': true }; o.$other = { '.validate': false }; return Object.assign(o, extra || {}); };
    const keyOk = "$key.matches(/^[a-z0-9_]+$/) && $key.length >= 4 && $key.length <= 80";
    const curTid = "root.child('" + base + "/current').val() === newData.child('tid').val()";
    return {
      presence: { $pid: Object.assign({ '.write': true, '.validate': "newData.hasChildren(['name','lastSeen']) && " + str('name', 12) + " && newData.child('lastSeen').isNumber() && " + optStr('icon', 20) }, only(['name', 'lastSeen', 'icon'])) },
      settings: Object.assign({ '.write': true, '.validate': "newData.hasChildren(['mode','reroll']) && " + enumOf('mode', E.MODES) + " && newData.child('reroll').isBoolean()" }, only(['mode', 'reroll'], { untimed: { '.validate': 'newData.isBoolean()' } })),
      current: {
        '.write': '!data.exists() || !newData.exists()',
        '.validate': "newData.isString() && root.child('" + base + "/tables/' + newData.val() + '/meta').exists()",
      },
      // 人物年表（各ラウンドの花丸1位）。作るだけ・current のゲームの分だけ
      hall: {
        $key: Object.assign({
          '.write': '!data.exists()',
          '.validate': keyOk + " && newData.hasChildren(['tid','r','name','years','intro','theme','by','maker','hanamaru','t']) && " + curTid + ' && ' +
            [str('tid', 40), enumOf('r', [0, 1]), str('name', 60), str('years', 30), optStr('kind', 10), str('intro', 200), str('theme', 30), optStr('answer', 40), str('by', 40), str('maker', 24)].join(' && ') +
            " && newData.child('hanamaru').isNumber() && " + tNow,
        }, only(['tid', 'r', 'name', 'years', 'kind', 'intro', 'theme', 'answer', 'portrait', 'by', 'maker', 'hanamaru', 't'], {
          portrait: { $i: { '.validate': "$i.matches(/^[012]$/) && newData.isString() && newData.val().length <= 30" } },
        })),
      },
      // 本家・織ジソンジーの記録。作るだけ
      honke: { $key: Object.assign({ '.write': '!data.exists()', '.validate': keyOk + " && newData.hasChildren(['tid','r','by','maker','t']) && " + curTid + ' && ' + [str('tid', 40), enumOf('r', [0, 1]), str('by', 40), str('maker', 24)].join(' && ') + ' && ' + tNow }, only(['tid', 'r', 'by', 'maker', 't'])) },
      tables: {
        $tid: {
          '.write': '!newData.exists()', // テーブルごと消す（中止・片付け）だけ
          meta: Object.assign({
            '.write': '!data.exists()',
            '.validate': "newData.hasChildren(['players','names','host','mode','reroll','parents','rounds','ver','createdAt']) && newData.child('players/2').exists() && !newData.child('players/" + E.MAX_PLAYERS + "').exists() && newData.child('host').isString() && " + enumOf('mode', E.MODES) + " && newData.child('reroll').isBoolean() && newData.child('rounds/1').exists() && !newData.child('rounds/2').exists() && newData.child('parents/1').exists() && newData.child('ver').isNumber() && newData.child('createdAt').val() === now",
          }, only(['players', 'names', 'icons', 'host', 'mode', 'reroll', 'parents', 'rounds', 'ver', 'createdAt'], { untimed: { '.validate': 'newData.isBoolean()' } })), // untimed: 時間制限なし（§12 U1）
          join: { $pid: Object.assign({ '.write': once(), '.validate': "newData.hasChildren(['name','t']) && " + str('name', 24) + ' && ' + optStr('icon', 20) + ' && ' + tNow }, only(['name', 'icon', 't'])) },
          picks: {
            $r: {
              $pid: {
                $v: Object.assign({
                  '.write': once(rOk + ' && ' + vOk),
                  '.validate': "newData.hasChildren(['h','a','o','t']) && " + tNow + ' && ' + enumOf('h', [0, 1]) + ' && ' + intIn('a', 0, 39) + ' && ' + intIn('o', 0, 39) +
                    " && (!newData.child('m').exists() || (" + intIn('m/0', 0, 39) + ' && ' + intIn('m/1', 0, 39) + " && newData.child('m/0').val() <= newData.child('m/1').val()))" +
                    " && (!newData.child('done').exists() || newData.child('done').isBoolean())",
                }, only(['h', 'a', 'o', 'done', 't'], { m: only(['0', '1']) })),
              },
            },
          },
          rerolls: { $r: { $pid: Object.assign({ '.write': once(rOk + " && root.child('" + base + "/tables/' + $tid + '/meta/reroll').val() === true"), '.validate': "newData.hasChildren(['t']) && " + tNow }, only(['t'])) } },
          answers: { $r: { $pid: { $v: Object.assign({ '.write': once(rOk + ' && ' + vOk), '.validate': "newData.hasChildren(['a','t']) && " + str('a', 30) + ' && ' + tNow }, only(['a', 't'])) } } },
          votes: {
            $r: {
              $pid: Object.assign({
                '.write': once(rOk),
                '.validate': "newData.hasChildren(['first','t']) && " + str('first', 40) + " && newData.child('first').val() !== $pid && " + optStr('second', 40) +
                  " && (!newData.child('second').exists() || (newData.child('second').val() !== newData.child('first').val() && newData.child('second').val() !== $pid)) && " + tNow,
              }, only(['first', 'second', 't'])),
            },
          },
          log: { $i: Object.assign({ '.write': once('$i.matches(/^a[0-9]+$/)'), '.validate': "newData.hasChildren(['p','k','f','t']) && " + tNow + ' && ' + str('p', 40) + ' && ' + enumOf('k', E.KINDS) + ' && ' + str('f', 20) }, only(['p', 'k', 'f', 't'])) },
          after: Object.assign({ '.write': '!data.exists() && ' + cur, '.validate': "newData.hasChildren(['k','by','t']) && " + tNow + ' && ' + enumOf('k', ['lobby', 'again']) + " && newData.child('by').isString()" }, only(['k', 'by', 't'])),
          $other: { '.validate': false },
        },
      },
      $other: { '.validate': false },
    };
  }

  // ---- 木を読む ----
  const arr = (v) => F.asArray(v);
  const byRound = (o) => { const out = {}; if (o && typeof o === 'object') for (const k of Object.keys(o)) if (/^[01]$/.test(k) && o[k]) out[Number(k)] = o[k]; return out; };
  function parseTable(tid, raw) {
    if (!raw || !raw.meta) return null;
    const m = raw.meta;
    const meta = { players: arr(m.players), names: m.names || {}, icons: m.icons || {}, host: m.host, mode: m.mode, reroll: m.reroll, parents: arr(m.parents), rounds: arr(m.rounds), ver: m.ver, createdAt: m.createdAt };
    if (m.untimed === true) meta.untimed = true;
    return { id: tid, meta, log: F.seq(raw.log, 'a'), join: raw.join || {}, picks: byRound(raw.picks), rerolls: byRound(raw.rerolls), answers: byRound(raw.answers), votes: byRound(raw.votes), after: raw.after || null };
  }
  function derive(tree, D) {
    const tid = tree && tree.current;
    const table = tid && tree.tables ? parseTable(tid, tree.tables[tid]) : null;
    if (!table) return { table: null, st: null, verMismatch: false };
    if (table.meta.ver !== E.ENGINE_VER) return { table, st: null, verMismatch: true };
    return { table, st: E.replay(table.meta, table, D), verMismatch: false };
  }
  /** 設定を整える。untimed（時間制限なし §12 U1）は真のときだけ持つ（他の設定を書くときに消さない） */
  function cleanSettings(s) { s = s || {}; const o = { mode: E.MODES.includes(s.mode) ? s.mode : 'nerai', reroll: s.reroll !== false }; if (s.untimed === true) o.untimed = true; return o; }
  const cut = (s, n) => Array.from(String(s == null ? '' : s)).slice(0, n).join('');
  /** 人物年表に残す1件 */
  function hallEntry(D, table, st, r, pid) {
    const res = st.rounds[r], f = E.figure(D, res, pid);
    const e = {
      tid: table.id, r, name: cut(f.name, 40), years: f.years.text, kind: f.years.kind, intro: cut(f.intro.text, 150), theme: D.themes[res.theme],
      by: pid, maker: cut(st.names[pid] || '', 12), hanamaru: res.hana[pid] || 0, t: F.SERVER_TIME,
    };
    if (f.answer) e.answer = cut(f.answer, 15);
    if (f.portrait.length) e.portrait = f.portrait.map((p) => p.type + ':' + p.style + ':' + p.v);
    return e;
  }

  // ---- 書く ----
  const tryPut = async (db, path, v) => { try { await db.put(path, v); return true; } catch (e) { return F.ignoreDenied(e); } };
  const Actions = {
    presence(db, pid, name, icon) {
      const v = { name: String(name).slice(0, 12), lastSeen: F.SERVER_TIME };
      if (icon) v.icon = String(icon).slice(0, 20);
      return db.put('presence/' + pid, v);
    },
    patchSettings(db, raw, patch) { return db.put('settings', cleanSettings(Object.assign({}, raw, patch))); },
    /** はじめる。戻り値: tid／false（先に始められた） */
    async start(db, tree, online, pid, D, rnd, now) {
      const n = online.length;
      if (n < E.MIN_PLAYERS || n > E.MAX_PLAYERS) throw new Error(E.MIN_PLAYERS + '〜' + E.MAX_PLAYERS + '人で遊べます（いま' + n + '人）');
      const cur = tree && tree.current;
      for (const [old, tv] of Object.entries((tree && tree.tables) || {})) {
        const made = tv && tv.meta && typeof tv.meta.createdAt === 'number' ? tv.meta.createdAt : 0;
        if (old !== cur && (now == null || made < now - 60000)) await db.remove('tables/' + old).catch(F.ignoreDenied);
      }
      const s = cleanSettings(tree && tree.settings);
      const players = online.map((p) => p.pid);
      const host = Math.max(0, players.indexOf(pid));
      let p2 = Math.floor(rnd() * (n - 1)); if (p2 >= host) p2++;
      const t0 = Math.floor(rnd() * D.themes.length); let t1 = Math.floor(rnd() * (D.themes.length - 1)); if (t1 >= t0) t1++;
      const rounds = [{ theme: t0, seed: Math.floor(rnd() * 2147483647) }, { theme: t1, seed: Math.floor(rnd() * 2147483647) }];
      const names = {}, icons = {};
      for (const p of online) { names[p.pid] = p.name; if (p.icon) icons[p.pid] = p.icon; }
      const tid = F.newId();
      const meta = { players, names, icons, host: pid, mode: s.mode, reroll: s.reroll, parents: [host, p2], rounds, ver: E.ENGINE_VER, createdAt: F.SERVER_TIME };
      if (s.untimed) meta.untimed = true; // 時間制限なし（§12 U1）。ありのときは書かない
      await db.put('tables/' + tid + '/meta', meta);
      let ok = false;
      try { await db.put('current', tid); ok = true; } catch (e) { F.ignoreDenied(e); }
      if (!ok) {
        try {
          const c2 = await db.get('current');
          if (c2 && c2 !== tid && !(await db.get('tables/' + c2 + '/meta'))) { await db.remove('current'); await db.put('current', tid); ok = true; }
        } catch (e) { F.ignoreDenied(e); }
      }
      if (!ok) { await db.remove('tables/' + tid).catch(F.ignoreDenied); return false; }
      return tid;
    },
    join: (db, tid, pid, name, icon) => tryPut(db, 'tables/' + tid + '/join/' + pid, Object.assign({ name: String(name).slice(0, 12), t: F.SERVER_TIME }, icon ? { icon: String(icon).slice(0, 20) } : {})),
    /** 合体の版（h: 手札の番号、p: {a, m, o}、done: 決定） */
    pick(db, tid, r, pid, n, h, p, done) {
      const v = { h, a: p.a, o: p.o, t: F.SERVER_TIME };
      if (p.m) v.m = p.m;
      if (done) v.done = true;
      return tryPut(db, 'tables/' + tid + '/picks/' + r + '/' + pid + '/v' + n, v);
    },
    reroll: (db, tid, r, pid) => tryPut(db, 'tables/' + tid + '/rerolls/' + r + '/' + pid, { t: F.SERVER_TIME }),
    answer: (db, tid, r, pid, n, a) => tryPut(db, 'tables/' + tid + '/answers/' + r + '/' + pid + '/v' + n, { a, t: F.SERVER_TIME }),
    vote: (db, tid, r, pid, first, second) => tryPut(db, 'tables/' + tid + '/votes/' + r + '/' + pid, Object.assign({ first, t: F.SERVER_TIME }, second ? { second } : {})),
    act: (db, tid, i, a) => tryPut(db, 'tables/' + tid + '/log/a' + i, { p: a.p, k: a.k, f: a.f, t: F.SERVER_TIME }),
    hall: (db, tid, r, pid, entry) => tryPut(db, 'hall/' + tid + '_' + r + '_' + pid, entry),
    honke: (db, tid, r, pid, maker) => tryPut(db, 'honke/' + tid + '_' + r + '_' + pid, { tid, r, by: pid, maker: cut(maker, 12), t: F.SERVER_TIME }),
    async after(db, tree, tid, k, pid, online, D, rnd, now) {
      if (!(await tryPut(db, 'tables/' + tid + '/after', { k, by: pid, t: F.SERVER_TIME }))) return false;
      if ((await db.get('current')) === tid) await db.remove('current');
      if (k === 'lobby') return 'lobby';
      return Actions.start(db, Object.assign({}, tree, { current: null }), online, pid, D, rnd, now);
    },
    async cleanup(db, tid) {
      if ((await db.get('current')) !== tid) return false;
      await db.remove('current').catch(F.ignoreDenied);
      return true;
    },
    async abort(db, tid) {
      if ((await db.get('current')) !== tid) return false;
      await db.remove('current').catch(F.ignoreDenied);
      await db.remove('tables/' + tid).catch(F.ignoreDenied);
      return true;
    },
  };

  /**
   * この端末が今書くべき進行の記録（誰が書いてもよい）。now はサーバー時刻
   * { kind:'to', i, f } / { kind:'hall', r, pid } / { kind:'honke', r, pid } / { kind:'cleanup' } / null
   */
  const TO_GRACE = 1500, AFTER_STALL = 8000;
  function duty(tree, table, st, now, D) {
    if (!table || !st || st.stopped) return null;
    if (table.after) return typeof table.after.t === 'number' && now >= table.after.t + AFTER_STALL ? { kind: 'cleanup' } : null;
    // 時間制限なしの考える場面は deadline が null → to を書かない（§12 U1）
    if (st.deadline != null && now >= st.deadline + TO_GRACE) return { kind: 'to', i: table.log.length, f: st.mark, deadline: st.deadline };
    const hall = (tree && tree.hall) || {}, honke = (tree && tree.honke) || {};
    for (let r = 0; r < st.rounds.length; r++) {
      const res = st.rounds[r]; if (!res) continue;
      for (const p of res.top) if (!hall[table.id + '_' + r + '_' + p]) return { kind: 'hall', r, pid: p };
      for (const p of res.P) if (!honke[table.id + '_' + r + '_' + p] && E.figure(D, res, p).honke) return { kind: 'honke', r, pid: p };
    }
    return null;
  }

  const api = { ID, TO_GRACE, AFTER_STALL, rules, parseTable, derive, cleanSettings, hallEntry, Actions, duty };
  if (isNode) module.exports = api;
  else root.GAME = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
