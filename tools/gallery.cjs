// 肖像画の確認用ページ（型16×画風5＋合成の例）を tools/gallery.html に作る。公開しない。
// 使い方: node tools/gallery.cjs → tools/gallery.html をブラウザで開く
const fs = require('fs');
const path = require('path');
const P = require('../src/portrait.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'cards.json'), 'utf8'));
const esc = (s) => String(s).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
let rows = '';
for (const t of P.TYPES) {
  rows += '<tr><th>' + esc(D.types[t]) + '<br><small>' + t + '</small></th>';
  for (const st of P.STYLES) rows += '<td>' + P.svg(t, st, { width: 120, height: 144 }) + '<div class="vs">' + [11, 222, 3333, 44444].map((v) => P.svg(t, st, { width: 56, height: 67 }, v)).join('') + '</div></td>';
  rows += '</tr>';
}
const ex = [
  [['busho', 'gekiga'], ['ongaku', 'shoujo'], ['heian', 'tenuki']],
  [['koutei', 'anime'], ['tetsugaku', 'futsuu'], ['kango', 'gekiga']],
  [['shinshi', 'shoujo'], ['kagaku', 'anime']],
  [['mukashi', 'tenuki']],
];
const montages = ex.map((m, k) => '<div class="m">' + P.montage(m.map(([type, style], i) => ({ type, style, v: 1000 * k + 17 * i + 5 })), 140) + '<small>' + m.map(([t, s]) => t + '・' + P.STYLE_NAME[s]).join(' / ') + '</small></div>').join('');
const html = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>肖像画の確認（型16×画風5）</title><style>body{font-family:sans-serif;background:#f3ecd9;color:#2a2622;margin:16px}table{border-collapse:collapse}th,td{border:1px solid #b9ad92;padding:4px;text-align:center;vertical-align:middle}th{font-size:12px;width:120px}td svg{display:block}.ms{display:flex;gap:16px;flex-wrap:wrap}.vs{display:flex;gap:2px;justify-content:center;margin-top:2px}.vs svg{display:inline-block}.m{display:flex;flex-direction:column;align-items:center;gap:4px;border:2px solid #2a2622;padding:4px;background:#e6dcc0}small{font-size:11px}</style></head><body>' +
  '<h1>肖像画の確認（型16×画風5）</h1><p>どの絵も顔・目・口・首の位置が同じなので、段ごとにつないでもずれません。大きな絵が基本の顔、下の小さな4枚は同じ型・画風でくじ（表情・色・小物）が違う例です。特定の人物・作品に似ていないか、見てください。</p>' +
  '<h2>合成の例</h2><div class="ms">' + montages + '</div>' +
  '<h2>一覧</h2><table><tr><th></th>' + P.STYLES.map((s) => '<th>' + P.STYLE_NAME[s] + '</th>').join('') + '</tr>' + rows + '</table></body></html>';
fs.writeFileSync(path.join(__dirname, 'gallery.html'), html);
console.log('wrote ' + path.join(__dirname, 'gallery.html') + '（' + P.TYPES.length * P.STYLES.length + '枚）');
