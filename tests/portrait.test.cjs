// 肖像画（仕様 §4・§6-6、原本 §8）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../src/portrait.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'cards.json'), 'utf8'));

/** 形が正しい XML か（タグの対応・属性の引用符）。小さな検査器 */
function wellFormed(s) {
  const stack = [];
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>|<|>/g;
  let m, last = 0;
  while ((m = re.exec(s))) {
    if (s.slice(last, m.index).match(/[<>]/)) return 'テキストに < > がある';
    last = re.lastIndex;
    if (m[0] === '<' || m[0] === '>') return 'こわれたタグ: ' + s.slice(m.index, m.index + 40);
    if (m[1]) { if (stack.pop() !== m[2]) return '閉じタグの対応が違う: ' + m[2]; }
    else if (!m[4]) stack.push(m[2]);
  }
  return stack.length ? '閉じていない: ' + stack.join(',') : null;
}
const attr = (tag, k) => { const m = new RegExp('\\s' + k + '="([^"]*)"').exec(tag); return m ? m[1] : null; };
const parts = (s, name) => (s.match(new RegExp('<[a-z]+[^>]*data-part="' + name + '"[^>]*>', 'g')) || []);

test('型16×画風5 すべてが作れて、形が正しい SVG（外部参照・NaN なし）', () => {
  assert.deepEqual(P.TYPES.slice().sort(), Object.keys(D.types).sort(), 'データの型と同じ16種類');
  assert.equal(P.STYLES.length, 5);
  for (const t of P.TYPES) for (const st of P.STYLES) {
    const s = P.svg(t, st);
    assert.equal(wellFormed(s), null, t + '/' + st + ': ' + wellFormed(s));
    assert.ok(!/NaN|undefined|null|href=|url\(/.test(s), t + '/' + st + ' に NaN・外部参照');
    assert.ok(s.startsWith('<svg') && s.includes('viewBox="0 0 200 240"'));
  }
  assert.throws(() => P.svg('nope', 'futsuu'), /型か画風/);
});

test('位置の決まり: 顔は中心(100,105)・半径46×56、目は y=104・x=82/118、口は y≈140、首は x=86〜114・y=150 から（個性のくじの全種類でも）', () => {
  const vs = [undefined].concat(Array.from({ length: 40 }, (_, i) => i * 7919 + 1));
  for (const t of P.TYPES) for (const st of P.STYLES) for (const v of vs) {
    const s = P.svg(t, st, null, v), where = t + '/' + st + '/' + v;
    assert.equal(wellFormed(s), null, where + ': ' + wellFormed(s));
    assert.ok(!/NaN|undefined|null/.test(s), where + ' に NaN');
    const face = parts(s, 'face');
    assert.equal(face.length, 1, where + ' 顔');
    assert.deepEqual(['cx', 'cy', 'rx', 'ry'].map((k) => Number(attr(face[0], k))), [100, 105, 46, 56], where + ' 顔の位置');
    const eyes = parts(s, 'eye');
    assert.equal(eyes.length, 2, where + ' 目');
    assert.deepEqual(eyes.map((e) => [Number(attr(e, 'data-cx')), Number(attr(e, 'data-cy'))]), [[82, 104], [118, 104]], where + ' 目の位置');
    for (const e of eyes) {
      // 実際に描いた位置: 円・だ円は中心、多角形は点の重心
      let cx = attr(e, 'cx'), cy = attr(e, 'cy');
      if (cx == null && attr(e, 'd')) { const n = attr(e, 'd').match(/-?\d+(\.\d+)?/g).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1); cx = (Math.min(...xs) + Math.max(...xs)) / 2; cy = (Math.min(...ys) + Math.max(...ys)) / 2; }
      if (cx == null) { const pts = attr(e, 'points').trim().split(/\s+/).map((q) => q.split(',').map(Number)); cx = pts.reduce((s2, q) => s2 + q[0], 0) / pts.length; cy = pts.reduce((s2, q) => s2 + q[1], 0) / pts.length; }
      assert.ok(Math.abs(cx - attr(e, 'data-cx')) <= 2 && Math.abs(cy - attr(e, 'data-cy')) <= 4, where + ' 目の描く位置 ' + cx + ',' + cy);
    }
    const mouth = parts(s, 'mouth');
    assert.equal(mouth.length, 1, where + ' 口');
    const ys = (attr(mouth[0], 'd') || '').match(/-?\d+(\.\d+)?/g);
    const my = attr(mouth[0], 'cy') ? Number(attr(mouth[0], 'cy')) : Number(ys[1]);
    assert.ok(Math.abs(my - 140) <= 4, where + ' 口の高さ ' + my);
    const neck = parts(s, 'neck');
    assert.equal(neck.length, 1);
    assert.deepEqual(['x', 'y', 'width'].map((k) => Number(attr(neck[0], k))), [86, 150, 28], where + ' 首');
  }
});

test('段の切り出し: 3枚＝三分割（0・80・160）、2枚＝二分割（0・120）、1枚＝そのまま、0枚＝なし', () => {
  const three = P.montage([{ type: 'busho', style: 'gekiga' }, { type: 'ongaku', style: 'shoujo' }, { type: 'heian', style: 'tenuki' }], 140);
  assert.deepEqual((three.match(/viewBox="[^"]*"/g) || []).map((x) => x.slice(9, -1)), ['0 0 200 80', '0 80 200 80', '0 160 200 80']);
  assert.equal(wellFormed('<div>' + three + '</div>'), null);
  assert.ok(three.includes('height="56"'), '140×(80/200)=56');
  const two = P.montage([{ type: 'kagaku', style: 'anime' }, { type: 'kango', style: 'futsuu' }], 140);
  assert.deepEqual((two.match(/viewBox="[^"]*"/g) || []).map((x) => x.slice(9, -1)), ['0 0 200 120', '0 120 200 120']);
  const one = P.montage([{ type: 'mukashi', style: 'futsuu' }], 140);
  assert.deepEqual((one.match(/viewBox="[^"]*"/g) || []).map((x) => x.slice(9, -1)), ['0 0 200 240']);
  assert.equal(P.montage([], 140), '');
});

test('段ごとの画風は乱数で決まる（同じ乱数なら同じ）', () => {
  const lcg = (seed) => { let x = seed >>> 0; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; };
  assert.deepEqual(P.stylesFor(lcg(5), 3), P.stylesFor(lcg(5), 3));
  const seen = new Set();
  for (let s = 1; s < 200; s++) for (const st of P.stylesFor(lcg(s), 3)) seen.add(st);
  assert.deepEqual([...seen].sort(), P.STYLES.slice().sort(), '5つの画風がどれも出る');
});

test('個性のくじ: 同じ型・画風でも種で絵が変わる（表情・口・色・小物が散らばる）', () => {
  const seen = { expr: new Set(), mouth: new Set(), acc: new Set() };
  const svgs = new Set();
  for (let v = 1; v <= 300; v++) { const V = P.variant(v * 7919); seen.expr.add(V.expr); seen.mouth.add(V.mouth); seen.acc.add(V.acc); svgs.add(P.svg('busho', 'futsuu', null, v * 7919)); }
  assert.ok(seen.expr.size >= 7 && seen.mouth.size >= 6 && seen.acc.size >= 8, '種類が散らばる');
  assert.ok(svgs.size > 100, '違う絵がたくさん出る: ' + svgs.size);
  assert.equal(P.svg('busho', 'futsuu', null, 42), P.svg('busho', 'futsuu', null, 42), '同じ種なら同じ絵');
});
