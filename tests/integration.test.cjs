// 統合テスト: 模擬 RTDB（台帳の全ゲーム分の実ルール）に複数の端末をつなぐ（仕様 §6-8）
// 実行: node --experimental-eventsource --test tests/integration.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const F = require('../src/famnet.js');
const E = require('../src/engine.js');
const C = require('../src/cards.js');
const G = require('../src/game.js');
const { createMock } = require('./mock_rtdb.cjs');
const { combinedRules } = require(path.join(__dirname, '..', '..', 'ゲーム仕様書', 'tools', 'make_rules.cjs'));

const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'cards.json'), 'utf8'));
const PASS = 'orijison試験の合言葉-0123456789';
let mock, base, fk, NOW = 1_000_000;
function seeded(seed) { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }

test.before(async () => {
  fk = await F.familyKey(PASS);
  mock = createMock(combinedRules(fk), { clock: () => NOW });
  base = 'http://127.0.0.1:' + (await mock.listen());
});
test.after(() => mock.close());

const server = () => { const t = mock.tree(); return (t && t[fk] && t[fk][G.ID]) || {}; };
let opened = [];
function client(pid, name) {
  const db = new F.DbClient(base, fk + '/' + G.ID);
  db.listen(() => {}, () => {});
  const c = { pid, name, db, n: {} };
  opened.push(c);
  return c;
}
async function waitFor(fn, label, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); }
  throw new Error('timeout: ' + label);
}
test.afterEach(async () => {
  for (const c of opened) c.db.close();
  opened = [];
  const tmp = new F.DbClient(base, fk + '/' + G.ID);
  const s = server();
  await tmp.remove('current');
  for (const tid of Object.keys(s.tables || {})) await tmp.remove('tables/' + tid);
  for (const pid of Object.keys(s.presence || {})) await tmp.remove('presence/' + pid);
  const mt = mock.tree();
  if (mt && mt[fk] && mt[fk][G.ID]) { delete mt[fk][G.ID].hall; delete mt[fk][G.ID].honke; } // 作るだけの場所なので、試験の後始末だけ直接消す
  await tmp.put('settings', { mode: 'nerai', reroll: true });
});
async function join(cs) {
  for (const c of cs) await G.Actions.presence(c.db, c.pid, c.name);
  await waitFor(() => cs.every((c) => c.db.ready), 'ready');
  return F.onlinePlayers(server(), NOW, 0).filter((p) => cs.some((c) => c.pid === p.pid));
}
const view = (c) => G.derive(c.db.tree, D);
const sig = (tree) => { const v = G.derive(tree, D); return v.st ? JSON.stringify([v.table.id, v.st.phase, v.st.round, v.st.step, v.st.merge, v.st.answered, v.st.voted, v.table.log.length]) : String(tree && tree.current); };
const synced = (cs) => waitFor(() => cs.every((c) => sig(c.db.tree) === sig(server())), '同期');

/** 全員が同じ規則で遊ぶ。合体は何度か選び直してから決定（1人は引き直す） */
async function playThrough(cs, rnd) {
  for (let guard = 0; guard < 300; guard++) {
    await synced(cs);
    const { table, st } = view(cs[0]);
    if (st.phase === 'final') return { table, st };
    const r = st.round, P = st.P[r];
    const mine = cs.filter((c) => P.includes(c.pid));
    if (st.phase === 'merge') {
      if (table.meta.reroll && !st.merge[mine[0].pid].rerolled && !st.merge[mine[0].pid].done) { await G.Actions.reroll(mine[0].db, table.id, r, mine[0].pid); continue; }
      await Promise.all(mine.filter((c) => !st.merge[c.pid].done).map(async (c) => {
        const m = st.merge[c.pid], hand = m.hand.map((i) => D.cards[i]);
        const p = C.initialPick(hand);
        p.a = Math.floor(rnd() * (p.a + 1));
        if (rnd() < 0.6) { const L2 = C.charsOf(hand[1].n).length; const s = Math.floor(rnd() * L2); p.m = [s, Math.min(L2 - 1, s + Math.floor(rnd() * 2))]; }
        c.n[r] = c.n[r] || 0;
        await G.Actions.pick(c.db, table.id, r, c.pid, c.n[r]++, m.hi, C.initialPick(hand), false);
        await G.Actions.pick(c.db, table.id, r, c.pid, c.n[r]++, m.hi, p, true);
      }));
      continue;
    }
    if (st.phase === 'answer') { await Promise.all(mine.map((c, i) => G.Actions.answer(c.db, table.id, r, c.pid, 0, i === 0 ? '　' : 'こたえ' + i + '😀'))); NOW += 1000; const s2 = view(cs[0]).st; if (s2.phase === 'answer') { NOW = Math.max(NOW, s2.deadline + G.TO_GRACE); await G.Actions.act(cs[0].db, table.id, view(cs[0]).table.log.length, { p: cs[0].pid, k: 'to', f: s2.mark }); } continue; }
    if (st.phase === 'reveal') { const parent = cs.find((c) => c.pid === st.parents[r]) || mine[0]; await G.Actions.act(parent.db, table.id, table.log.length, { p: parent.pid, k: 'next', f: st.mark }); continue; }
    if (st.phase === 'vote') {
      await Promise.all(mine.map((c) => { const opts = P.filter((x) => x !== c.pid); const a = Math.floor(rnd() * opts.length); return G.Actions.vote(c.db, table.id, r, c.pid, opts[a], P.length >= 4 ? opts[(a + 1) % opts.length] : null); }));
      continue;
    }
    // 結果: 殿堂の当番を書いてから時間切れ
    for (let k = 0; k < 20; k++) {
      const v = view(cs[0]); const d = G.duty(cs[0].db.tree, v.table, v.st, NOW, D);
      if (!d || d.kind === 'to') break;
      if (d.kind === 'hall') await G.Actions.hall(cs[0].db, table.id, d.r, d.pid, G.hallEntry(D, v.table, v.st, d.r, d.pid));
      if (d.kind === 'honke') await G.Actions.honke(cs[0].db, table.id, d.r, d.pid, v.st.names[d.pid]);
      await waitFor(() => cs[0].db.tree.hall || cs[0].db.tree.honke || true, 'hall');
      await new Promise((res) => setTimeout(res, 30));
    }
    NOW = Math.max(NOW, st.deadline + G.TO_GRACE);
    await G.Actions.act(cs[0].db, table.id, view(cs[0]).table.log.length, { p: cs[0].pid, k: 'to', f: view(cs[0]).st.mark });
  }
  throw new Error('終わらない');
}

for (const [n, mode] of [[3, 'nerai'], [10, 'muchaburi']]) {
  test(n + '人・' + mode + 'で2ラウンド通し（全員同じ状態・花丸の合計・同時投票・引き直し・人物年表）', async () => {
    const cs = Array.from({ length: n }, (_, i) => client('p' + i, '人' + i));
    await cs[0].db.put('settings', { mode, reroll: true });
    const online = await join(cs);
    await waitFor(() => cs[0].db.tree && cs[0].db.tree.settings && cs[0].db.tree.settings.mode === mode, 'settings');
    const tid = await G.Actions.start(cs[0].db, cs[0].db.tree, online, cs[0].pid, D, seeded(n), NOW);
    assert.ok(tid);
    const { table, st } = await playThrough(cs, seeded(n + 1));
    assert.equal(table.meta.mode, mode);
    for (const c of cs) assert.deepEqual(view(c).st.total, st.total, '全員の花丸が同じ');
    for (let r = 0; r < 2; r++) {
      const res = st.rounds[r];
      assert.equal(res.order.length, n, '全員が発表される');
      assert.equal(Object.keys(res.votes).length, n, '同時に投票しても全員分');
      const sum = Object.values(res.hana).reduce((a, b) => a + b, 0);
      assert.equal(sum, Object.values(res.votes).reduce((a, v) => a + 2 + (v.second ? 1 : 0), 0));
      if (n === 3) assert.ok(Object.values(res.votes).every((v) => !v.second));
      assert.equal(res.rerolled[cs[0].pid], true, '引き直しが効いた');
      const all = Object.values(res.hand).flat();
      assert.equal(new Set(all).size, all.length, '手札が重ならない');
      for (const p of res.top) assert.ok(server().hall[tid + '_' + r + '_' + p], '人物年表に1位');
    }
  });
}

test('開演の同時押しで1つ。決まっていない場所・形の違う記録は拒否。人物年表は作るだけ・current 以外は書けない。中止後は書けない', async () => {
  const cs = [client('a', 'はは'), client('b', 'ちち'), client('c', 'こ')];
  const online = await join(cs);
  const r = await Promise.all(cs.map((c, i) => G.Actions.start(c.db, server(), online, c.pid, D, seeded(20 + i), NOW)));
  assert.equal(r.filter(Boolean).length, 1);
  const tid = r.find(Boolean);
  await waitFor(() => Object.keys(server().tables).length === 1, '負けた側のテーブルが消える');
  const db = cs[0].db, Dn = F.DeniedError, T = 'tables/' + tid, now = F.SERVER_TIME;
  await assert.rejects(db.put('junk', 1), Dn);
  await assert.rejects(db.put(T + '/junk', 1), Dn);
  await assert.rejects(db.put(T + '/meta/mode', 'nerai'), Dn);
  await assert.rejects(db.put(T + '/picks/0/a/v0', { h: 2, a: 0, o: 0, t: now }), Dn, 'h は 0|1');
  await assert.rejects(db.put(T + '/picks/0/a/v0', { h: 0, a: 40, o: 0, t: now }), Dn, 'a は 0〜39');
  await assert.rejects(db.put(T + '/picks/0/a/v0', { h: 0, a: 0, o: 0, m: [3, 1], t: now }), Dn, 'm は最初 ≤ 最後');
  await assert.rejects(db.put(T + '/picks/0/a/v1000', { h: 0, a: 0, o: 0, t: now }), Dn, '版は v999 まで');
  await assert.rejects(db.put(T + '/picks/0/a/v0', { h: 0, a: 0, o: 0, t: now, junk: 1 }), Dn, '余計な子');
  assert.equal(await G.Actions.pick(db, tid, 0, 'a', 999, 0, { a: 0, m: [0, 1], o: 0 }, true), true, 'v999 は書ける');
  await assert.rejects(db.put(T + '/answers/0/a/v0', { a: 'あ'.repeat(31), t: now }), Dn);
  assert.equal(await G.Actions.answer(db, tid, 0, 'a', 0, '🎉'.repeat(15)), true, '絵文字15文字は通る');
  await assert.rejects(db.put(T + '/votes/0/a', { first: 'a', t: now }), Dn, '自分には入れられない');
  await assert.rejects(db.put(T + '/votes/0/a', { first: 'b', second: 'b', t: now }), Dn, '二番が一番と同じ');
  await assert.rejects(db.put(T + '/log/a0', { p: 'a', k: 'next', t: now }), Dn, 'f が要る');
  await assert.rejects(db.put('settings', { mode: 'xx', reroll: true }), Dn);
  assert.equal(await G.Actions.reroll(db, tid, 0, 'a'), true);
  assert.equal(await G.Actions.reroll(db, tid, 0, 'a'), false, '引き直しは一度だけ');
  const entry = { tid, r: 0, name: '織ジソンジー', years: '（1〜2）', intro: 'x。', theme: '趣味', by: 'a', maker: 'はは', hanamaru: 3, t: now, portrait: ['busho:futsuu'] };
  assert.equal(await G.Actions.hall(db, tid, 0, 'a', entry), true);
  assert.equal(await G.Actions.hall(cs[1].db, tid, 0, 'a', entry), false, '一度だけ');
  await assert.rejects(db.remove('hall/' + tid + '_0_a'), Dn, '消せない');
  await assert.rejects(db.put('hall/zzzz_0_a', Object.assign({}, entry, { tid: 'zzzz' })), Dn, 'current でないゲーム');
  assert.equal(await G.Actions.honke(db, tid, 0, 'a', 'はは'), true);
  assert.equal(await G.Actions.abort(db, tid), true);
  await assert.rejects(db.put(T + '/answers/0/b/v0', { a: 'x', t: now }), Dn);
});

test('引き直しなしの設定では引き直しを書けない', async () => {
  const cs = [client('a', 'はは'), client('b', 'ちち'), client('c', 'こ')];
  await cs[0].db.put('settings', { mode: 'muchaburi', reroll: false });
  const online = await join(cs);
  await waitFor(() => cs[0].db.tree && cs[0].db.tree.settings && cs[0].db.tree.settings.reroll === false, 'settings');
  const tid = await G.Actions.start(cs[0].db, cs[0].db.tree, online, 'a', D, seeded(5), NOW);
  assert.equal(server().tables[tid].meta.reroll, false);
  assert.equal(await G.Actions.reroll(cs[0].db, tid, 0, 'a'), false);
});

test('もう一度・待合室への同時押しで1つ。止まった after は8秒後に当番が待合室へ', async () => {
  const cs = [client('a', 'はは'), client('b', 'ちち'), client('c', 'こ')];
  const online = await join(cs);
  let tid = await G.Actions.start(cs[0].db, server(), online, 'a', D, seeded(30), NOW);
  const res = await Promise.all([
    G.Actions.after(cs[0].db, cs[0].db.tree, tid, 'again', 'a', online, D, seeded(31), NOW),
    G.Actions.after(cs[1].db, cs[1].db.tree, tid, 'lobby', 'b', online, D, seeded(32), NOW),
  ]);
  assert.equal(res.filter(Boolean).length, 1);
  const win = res.find(Boolean);
  tid = win !== 'lobby' ? win : await G.Actions.start(cs[0].db, server(), online, 'a', D, seeded(33), NOW);
  await cs[2].db.put('tables/' + tid + '/after', { k: 'again', by: 'c', t: F.SERVER_TIME });
  await waitFor(() => cs[1].db.tree && cs[1].db.tree.tables && cs[1].db.tree.tables[tid] && cs[1].db.tree.tables[tid].after, 'after');
  const { table, st } = view(cs[1]);
  assert.equal(G.duty(cs[1].db.tree, table, st, table.after.t + G.AFTER_STALL - 1, D), null);
  assert.deepEqual(G.duty(cs[1].db.tree, table, st, table.after.t + G.AFTER_STALL, D), { kind: 'cleanup' });
  assert.equal(await G.Actions.cleanup(cs[1].db, tid), true);
  assert.equal(server().current, undefined);
});

test('時間制限なし（§12 U1）: settings.untimed → meta.untimed。ほかの設定を書いても消えない。真偽値以外は拒否。締め切りなしで中止できる', async () => {
  const cs = [client('a', 'はは'), client('b', 'ちち'), client('c', 'こ')];
  const db = cs[0].db, Dn = F.DeniedError;
  await assert.rejects(db.put('settings', { mode: 'nerai', reroll: true, untimed: 'yes' }), Dn, 'settings.untimed は真偽値');
  await assert.rejects(db.put('settings', { mode: 'nerai', reroll: true, untimed: 1 }), Dn, 'settings.untimed は真偽値');
  await db.put('settings', { mode: 'nerai', reroll: true, untimed: false });
  await G.Actions.patchSettings(db, server().settings, { untimed: true });
  assert.equal(server().settings.untimed, true);
  await G.Actions.patchSettings(db, server().settings, { mode: 'muchaburi' });
  assert.deepEqual(server().settings, { mode: 'muchaburi', reroll: true, untimed: true }, 'モードを変えても時間制限なしが消えない');
  const online = await join(cs);
  await waitFor(() => db.tree && db.tree.settings && db.tree.settings.untimed === true, 'settings');
  const tid = await G.Actions.start(db, db.tree, online, 'a', D, seeded(40), NOW);
  assert.equal(server().tables[tid].meta.untimed, true);
  await waitFor(() => view(cs[1]).st, 'meta');
  const { table, st } = view(cs[1]);
  assert.equal(table.meta.untimed, true); assert.equal(st.untimed, true); assert.equal(st.deadline, null);
  assert.equal(G.duty(cs[1].db.tree, table, st, NOW + 24 * 3600 * 1000, D), null, '当番は to を書かない');
  // meta の untimed は真偽値だけ（新しい卓で確かめる。meta は一度だけ書ける）
  const base0 = { players: ['a', 'b', 'c'], names: { a: 'は', b: 'ち', c: 'こ' }, host: 'a', mode: 'nerai', reroll: true, parents: [0, 1], rounds: [{ theme: 1, seed: 1 }, { theme: 2, seed: 2 }], ver: E.ENGINE_VER, createdAt: F.SERVER_TIME };
  await assert.rejects(db.put('tables/zz1/meta', Object.assign({}, base0, { untimed: 'true' })), Dn, 'meta.untimed は真偽値');
  await db.put('tables/zz2/meta', Object.assign({}, base0, { untimed: false }));
  await db.remove('tables/zz2');
  // 抜けた人がいて止まっても「中止」で待合室に戻れる
  assert.equal(await G.Actions.abort(cs[2].db, tid), true);
  assert.equal(server().current, undefined);
});

test('時間制限あり（ふつう）: meta に untimed を書かない', async () => {
  const cs = [client('a', 'はは'), client('b', 'ちち'), client('c', 'こ')];
  const online = await join(cs);
  await waitFor(() => cs[0].db.tree && cs[0].db.tree.settings, 'settings');
  const tid = await G.Actions.start(cs[0].db, cs[0].db.tree, online, 'a', D, seeded(41), NOW);
  assert.equal('untimed' in server().tables[tid].meta, false);
  await waitFor(() => view(cs[0]).st, 'meta');
  assert.equal(view(cs[0]).st.deadline, NOW + E.LIMIT.merge);
});
