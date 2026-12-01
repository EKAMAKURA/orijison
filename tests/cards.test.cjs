// 札データ・切り取り・配り方・生没年（仕様 §6-2〜§6-5）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../src/cards.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'cards.json'), 'utf8'));
const card = (n) => D.cards.find((x) => x.n === n);

test('札データ: 107枚・種類ごとの数・仕込み17枚・型16がすべて使われる・テーマ30・重複なし', () => {
  assert.equal(D.cards.length, 107);
  const cnt = {}; for (const c of D.cards) cnt[c.k] = (cnt[c.k] || 0) + 1;
  assert.deepEqual(cnt, { ijin: 47, tabemono: 27, doubutsu: 19, youkai: 11, hoka: 3 });
  assert.equal(D.cards.filter((c) => c.w === 3).length, 17);
  assert.equal(D.cards.filter((c) => !c.w).length, 90, '通常の札90枚');
  assert.deepEqual([...new Set(D.cards.filter((c) => c.p).map((c) => c.p))].sort(), Object.keys(D.types).sort());
  assert.equal(Object.keys(D.types).length, 16);
  assert.equal(D.themes.length, 30); assert.equal(new Set(D.themes).size, 30);
  assert.equal(new Set(D.cards.map((c) => c.n)).size, 107);
  for (const c of D.cards) assert.ok(c.n && c.t && c.s && c.k, c.n);
});

test('原本と同じ内容（README 10章の JSON）', () => {
  const cands = ['02_実装中', '03_公開済み'].map((d) => path.join(__dirname, '..', '..', 'ゲーム仕様書', d, '織ジソンジー_20261201', 'README.md'));
  const orig = cands.find((p) => fs.existsSync(p));
  assert.ok(orig, '原本の README が見つかりません');
  const m = fs.readFileSync(orig, 'utf8').match(/```json\r?\n([\s\S]*?)\r?\n```/);
  assert.deepEqual(JSON.parse(m[1]), D);
});

test('切り取り: 3つの置き場所・「・」を外す・初期状態・紹介文・本家', () => {
  assert.deepEqual(C.charsOf('レオナルド・ダ・ヴィンチ'), Array.from('レオナルドダヴィンチ'));
  const hand = [card('織田信長'), card('エジソン'), card('ガンジー')];
  const p0 = C.initialPick(hand);
  assert.deepEqual(p0, { a: 3, m: null, o: 0 });
  assert.equal(C.cut(hand, p0).name, '織田信長ガンジー');
  assert.equal(C.intro(hand, p0).text, '天下統一を目指した、指導者。', 'まんなかを使わないときは飛ばす');
  const p = { a: 0, m: [1, 3], o: 2 };
  assert.ok(C.validPick(hand, p));
  assert.deepEqual(C.cut(hand, p), { name: '織ジソンジー', parts: { head: '織', mid: 'ジソン', tail: 'ジー' } });
  assert.equal(C.intro(hand, p).text, '天下統一を目指した、電球を実用化した、指導者。');
  assert.equal(C.isHonke(hand, p), true);
  assert.equal(C.isHonke([card('徳川家康'), card('エジソン'), card('ガンジー')], p), false, '札が違えば本家ではない');
  assert.equal(C.isHonke(hand, { a: 1, m: [1, 3], o: 2 }), false, '名前が違えば本家ではない');
  // 範囲外
  assert.ok(!C.validPick(hand, { a: 4, m: null, o: 0 }));
  assert.ok(!C.validPick(hand, { a: -1, m: null, o: 0 }));
  assert.ok(!C.validPick(hand, { a: 0, m: [2, 1], o: 0 }));
  assert.ok(!C.validPick(hand, { a: 0, m: [0, 4], o: 0 }));
  assert.ok(!C.validPick(hand, { a: 0, m: null, o: 4 }));
  assert.ok(!C.validPick(hand, { a: 0.5, m: null, o: 0 }));
  // まんなかのタップ: 1回目で1文字、2回目で範囲、3回目でまた1文字
  let st = { m: null, anchor: null };
  st = C.tapMid(st, 2); assert.deepEqual(st, { m: [2, 2], anchor: 2 });
  st = C.tapMid(st, 0); assert.deepEqual(st, { m: [0, 2], anchor: null });
  st = C.tapMid(st, 3); assert.deepEqual(st, { m: [3, 3], anchor: 3 });
  // 肖像画の札: 人の札だけ、まんなか使わないは数えない
  assert.deepEqual(C.portraitCards(hand, p).map((c) => c.p), ['busho', 'hatsumei', 'obousan']);
  assert.deepEqual(C.portraitCards(hand, p0).map((c) => c.p), ['busho', 'obousan']);
  assert.deepEqual(C.portraitCards([card('プリン'), card('かっぱ'), card('ゴリラ')], p).length, 0);
});

test('配り方: 全員の間で重複なし（引き直しの札も含む）・引き直しの札は席ごとに固定・決定的・10人全員が引き直しても重ならない', () => {
  const ps = Array.from({ length: 10 }, (_, i) => 'p' + i);
  for (let s = 1; s < 200; s++) {
    const h = C.hands(D, s, ps);
    const all = Object.values(h).flat(2);
    assert.equal(all.length, 60);
    assert.equal(new Set(all).size, 60, '重複なし（60枚）');
    assert.deepEqual(h, C.hands(D, s, ps.slice().reverse()), '入力の順によらない');
    const dk = C.deck(D, s);
    assert.deepEqual(h.p3, [dk.slice(9, 12), dk.slice(30 + 9, 30 + 12)], '席3: 最初は山の9〜11、引き直しは39〜41');
  }
  const h3 = C.hands(D, 7, ['b', 'a', 'c']);
  assert.deepEqual(h3.a[1], C.deck(D, 7).slice(9, 12), '3人なら引き直しは山の 9 から');
  // 重み: 最初の30枚に入る割合
  const n3 = D.cards.map((c, i) => (c.w === 3 ? i : -1)).filter((i) => i >= 0), n1 = D.cards.map((c, i) => (!c.w ? i : -1)).filter((i) => i >= 0);
  let a3 = 0, a1 = 0;
  for (let s = 1; s <= 3000; s++) { const top = new Set(C.deck(D, s).slice(0, 10)); for (const i of n3) if (top.has(i)) a3++; for (const i of n1) if (top.has(i)) a1++; }
  const r = (a3 / n3.length) / (a1 / n1.length);
  assert.ok(r > 2.3 && r < 3.6, '1枚あたりの出やすさの比 ' + r.toFixed(2));
});

test('生没年: 範囲・前の表記・めちゃ長生き／短命／？はおよそ1/10・決定的', () => {
  let odd = 0; const kinds = {};
  for (let s = 1; s <= 5000; s++) {
    const y = C.years(s);
    assert.deepEqual(y, C.years(s));
    assert.ok(y.born >= -500 && y.born <= 2020 && y.born !== 0);
    kinds[y.kind] = (kinds[y.kind] || 0) + 1;
    if (y.kind !== 'normal') odd++;
    const sp = y.died != null ? y.died - y.born - (y.born < 0 && y.died > 0 ? 1 : 0) : null;
    if (y.kind === 'normal') assert.ok(sp >= 30 && sp <= 90, '年数 ' + sp);
    if (y.kind === 'long') assert.ok(sp > 300 && sp <= 700);
    if (y.kind === 'short') assert.ok(sp >= 1 && sp <= 3);
    if (y.kind === 'unknown') assert.ok(/〜？）$/.test(y.text));
    if (y.born < 0) assert.ok(y.text.startsWith('（前'));
  }
  assert.ok(Math.abs(odd / 5000 - 0.1) < 0.02, '変わった生没年の割合 ' + odd / 5000);
  assert.ok(kinds.long && kinds.short && kinds.unknown);
  assert.equal(C.years(1).text.includes('NaN'), false);
  // 前から西暦へ: 0年を飛ばす
  let crossed = 0;
  for (let s = 1; s <= 20000 && crossed < 20; s++) {
    const y = C.years(s);
    if (y.died != null && y.born < 0 && y.died > 0) { crossed++; const span = y.died - y.born - 1; assert.ok(span >= 1, '0年を飛ばす'); assert.ok(!/〜0）/.test(y.text)); }
  }
  assert.ok(crossed > 0, '前から西暦へまたぐ例がある');
  for (let s = 1; s <= 20000; s++) { const y = C.years(s); assert.notEqual(y.died, 0); if (y.kind === 'long') assert.ok(y.died - y.born <= 701); }
});
