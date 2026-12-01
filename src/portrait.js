/* 織ジソンジー: 肖像画（型16×画風5を部品の組み立てで作る。仕様 docs/01_spec.md §4、原本 §8）
 * どの型・画風でも位置の決まりを守る: viewBox 0 0 200 240、顔は中心(100,105)・半径46×56、目は y=104・x=82/118、
 * 口は y≈140、首は x=86〜114・y=150 から下。上(0〜80)＝頭と髪、中(80〜160)＝目からあご、下(160〜240)＝首と服。
 * 絵は役柄の型。特定の人物・作品に似せない。ブラウザでは window.OJP、Node では module.exports。 */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;

  const STYLES = ['futsuu', 'gekiga', 'shoujo', 'tenuki', 'anime'];
  const STYLE_NAME = { futsuu: 'ふつう', gekiga: '劇画', shoujo: '少女マンガ風', tenuki: '手抜き', anime: '国民的人気アニメ風' };
  const FACE = { cx: 100, cy: 105, rx: 46, ry: 56 };
  const EYES = [[82, 104], [118, 104]];

  // ---- 色の道具 ----
  const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mixC = (a, b, k) => { const x = hex2(a), y = hex2(b); return toHex(x.map((v, i) => v + (y[i] - v) * k)); };

  // ---- 型（部品の並び）。色は「ふつう」の色。role: hair 髪、line 線（まゆ・ひげの線）、skin 肌、その他は服や小物 ----
  // back: 顔の後ろ、cloth: 服（首の上に重なる前）、front: 顔の上（前髪・ひげ）、hat: いちばん上（帽子）
  const T = {
    busho: { // 戦国武将（ちょんまげ、ひげ、かみしも）
      ears: true, brows: 'angry', mouth: 'firm',
      back: [],
      cloth: [
        ['polygon', { points: '10,240 14,192 62,172 72,240', fill: '#3b5b82' }],
        ['polygon', { points: '190,240 186,192 138,172 128,240', fill: '#3b5b82' }],
        ['polygon', { points: '30,240 44,180 86,168 100,198 114,168 156,180 170,240', fill: '#2f4a6b' }],
        ['polygon', { points: '86,166 100,202 114,166 108,163 100,186 92,163', fill: '#f5f0e0' }],
      ],
      front: [
        ['ellipse', { cx: 57, cy: 86, rx: 11, ry: 26, fill: '#1d1a1a', role: 'hair' }], ['ellipse', { cx: 143, cy: 86, rx: 11, ry: 26, fill: '#1d1a1a', role: 'hair' }],
        ['path', { d: 'M80 136 Q100 126 120 136', stroke: '#1d1a1a', w: 5, role: 'line' }],
        ['rect', { x: 96, y: 149, width: 8, height: 10, rx: 3, fill: '#1d1a1a', role: 'hair' }],
      ],
      hat: [['rect', { x: 92, y: 22, width: 16, height: 32, rx: 7, fill: '#1d1a1a', role: 'hair' }], ['rect', { x: 89, y: 44, width: 22, height: 5, fill: '#f5f0e0' }]],
    },
    heian: { // 平安の貴族（長い黒髪、重ね着の着物）
      ears: false, brows: 'mayu', mouth: 'small',
      back: [['path', { d: 'M38 240 L38 92 Q38 28 100 28 Q162 28 162 92 L162 240 Z', fill: '#1d1a1a', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '20,240 46,184 86,168 100,200 114,168 154,184 180,240', fill: '#b5452f' }],
        ['polyline', { points: '72,172 100,220 128,172', stroke: '#4f7a5a', w: 7 }],
        ['polyline', { points: '79,168 100,208 121,168', stroke: '#e2b94a', w: 6 }],
        ['polygon', { points: '86,164 100,196 114,164', fill: '#f5f0e0' }],
      ],
      front: [['path', { d: 'M54 100 Q58 50 100 46 Q142 50 146 100 Q132 68 100 60 Q68 68 54 100 Z', fill: '#1d1a1a', role: 'hair' }]],
      hat: [],
    },
    kodai: { // 古代日本の王族（みずら・冠、白い衣）
      ears: true, brows: 'soft', mouth: 'small',
      back: [],
      cloth: [
        ['polygon', { points: '22,240 44,184 86,170 114,170 156,184 178,240', fill: '#f2efe4' }],
        ['path', { d: 'M86 170 L100 206 L114 170', stroke: '#c9c2ad', w: 3 }],
        ['circle', { cx: 78, cy: 186, r: 5, fill: '#4f8a6a' }], ['circle', { cx: 100, cy: 194, r: 5, fill: '#4f8a6a' }], ['circle', { cx: 122, cy: 186, r: 5, fill: '#4f8a6a' }],
      ],
      front: [
        ['path', { d: 'M56 96 Q56 52 100 50 Q144 52 144 96 Q130 70 100 66 Q70 70 56 96 Z', fill: '#1d1a1a', role: 'hair' }],
        ['ellipse', { cx: 50, cy: 112, rx: 10, ry: 18, fill: '#1d1a1a', role: 'hair' }], ['ellipse', { cx: 150, cy: 112, rx: 10, ry: 18, fill: '#1d1a1a', role: 'hair' }],
        ['rect', { x: 42, y: 104, width: 16, height: 5, fill: '#e2b94a' }], ['rect', { x: 142, y: 104, width: 16, height: 5, fill: '#e2b94a' }],
      ],
      hat: [['path', { d: 'M62 54 L72 30 L86 46 L100 24 L114 46 L128 30 L138 54 Z', fill: '#e2b94a' }]],
    },
    tetsugaku: { // 古代の哲学者（白いひげ、布をまとう）
      ears: true, brows: 'bushy', mouth: 'hidden',
      back: [['path', { d: 'M54 110 Q46 60 70 50 Q60 80 62 110 Z M146 110 Q154 60 130 50 Q140 80 138 110 Z', fill: '#e8e4da', role: 'white' }]],
      cloth: [
        ['polygon', { points: '20,240 44,182 86,168 114,168 156,182 180,240', fill: '#ece6d6' }],
        ['path', { d: 'M44 182 L150 240', stroke: '#c9b98f', w: 10 }],
      ],
      front: [
        ['path', { d: 'M62 122 Q64 168 100 196 Q136 168 138 122 Q120 138 100 136 Q80 138 62 122 Z', fill: '#e8e4da', role: 'white' }],
        ['path', { d: 'M82 132 Q100 124 118 132', stroke: '#c9c2ad', w: 5, role: 'line' }],
      ],
      hat: [],
    },
    ongaku: { // 西洋の音楽家（巻き毛のかつら、フリルのえり）
      ears: false, brows: 'arched', mouth: 'smile',
      back: [['g', { fill: '#f6f3ec', stroke: '#b9b2a3', role: 'wig', circles: [[70, 52, 22], [100, 42, 24], [130, 52, 22], [48, 80, 18], [152, 80, 18], [44, 110, 16], [156, 110, 16], [46, 138, 15], [154, 138, 15], [50, 164, 14], [150, 164, 14]] }]],
      cloth: [
        ['polygon', { points: '24,240 44,186 86,172 114,172 156,186 176,240', fill: '#8a2f2f' }],
        ['g', { fill: '#ffffff', stroke: '#b9b2a3', role: 'frill', ellipses: [[100, 184, 16, 9], [100, 200, 20, 10], [100, 216, 23, 10]] }],
        ['circle', { cx: 66, cy: 216, r: 4, fill: '#d9b24a' }], ['circle', { cx: 134, cy: 216, r: 4, fill: '#d9b24a' }],
      ],
      front: [['g', { fill: '#f6f3ec', stroke: '#b9b2a3', role: 'wig', circles: [[76, 58, 12], [100, 54, 13], [124, 58, 12]] }]],
      hat: [],
    },
    kagaku: { // 科学者（ぼさぼさ髪、蝶ネクタイ）
      ears: true, brows: 'soft', mouth: 'smile',
      back: [['path', { d: 'M48 104 L42 86 L54 82 L50 62 L66 66 L70 46 L84 56 L96 40 L106 54 L120 42 L126 58 L140 50 L138 68 L152 66 L148 86 L156 90 L150 104 Z', fill: '#4a3a30', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#f4f3ef' }],
        ['polygon', { points: '86,168 100,214 114,168 100,180', fill: '#6f7680' }],
        ['polygon', { points: '84,174 100,182 84,190', fill: '#7a2f3a' }], ['polygon', { points: '116,174 100,182 116,190', fill: '#7a2f3a' }],
      ],
      front: [],
      hat: [],
    },
    hatsumei: { // 発明家（ゴーグル、作業着）
      ears: true, brows: 'soft', mouth: 'smile',
      back: [],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#7b6a4f' }],
        ['rect', { x: 80, y: 196, width: 40, height: 30, fill: '#8e7c5f' }], ['rect', { x: 88, y: 204, width: 24, height: 14, fill: '#6e5e44' }],
        ['path', { d: 'M70 184 L80 240 M130 184 L120 240', stroke: '#5e5038', w: 4 }],
      ],
      front: [['path', { d: 'M56 92 Q58 52 100 50 Q142 52 144 92 Q128 72 100 70 Q72 72 56 92 Z', fill: '#5b4632', role: 'hair' }]],
      hat: [
        ['rect', { x: 52, y: 62, width: 96, height: 7, fill: '#3a3a3a' }],
        ['circle', { cx: 82, cy: 64, r: 13, fill: '#9fc3d6', stroke: '#3a3a3a', w: 4 }], ['circle', { cx: 118, cy: 64, r: 13, fill: '#9fc3d6', stroke: '#3a3a3a', w: 4 }],
      ],
    },
    gaka: { // 画家（ベレー帽、絵の具のついた服）
      ears: true, brows: 'soft', mouth: 'goatee',
      back: [['path', { d: 'M54 104 Q52 70 66 60 L70 104 Z M146 104 Q148 70 134 60 L130 104 Z', fill: '#6b4a2e', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#5a7fa8' }],
        ['circle', { cx: 64, cy: 210, r: 6, fill: '#e2b94a' }], ['circle', { cx: 128, cy: 200, r: 5, fill: '#c8372d' }], ['circle', { cx: 110, cy: 226, r: 5, fill: '#4f8a6a' }],
        ['polygon', { points: '88,168 100,186 112,168', fill: '#f5f0e0' }],
      ],
      front: [['path', { d: 'M94 148 Q100 160 106 148 Z', fill: '#6b4a2e', role: 'hair' }]],
      hat: [['ellipse', { cx: 92, cy: 52, rx: 52, ry: 16, fill: '#7a2f3a' }], ['circle', { cx: 96, cy: 36, r: 4, fill: '#7a2f3a' }]],
    },
    edo: { // 江戸の文化人（頭巾、羽織）
      ears: false, brows: 'soft', mouth: 'small',
      back: [['path', { d: 'M44 150 Q36 40 100 34 Q164 40 156 150 L140 150 Q146 70 100 64 Q54 70 60 150 Z', fill: '#5b4a6e' }]],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#3d3a3a' }],
        ['polygon', { points: '86,168 100,206 114,168', fill: '#a89c84' }],
        ['circle', { cx: 60, cy: 202, r: 7, fill: '#f5f0e0' }], ['circle', { cx: 140, cy: 202, r: 7, fill: '#f5f0e0' }],
      ],
      front: [],
      hat: [['path', { d: 'M58 84 Q60 48 100 44 Q140 48 142 84 Q122 66 100 64 Q78 66 58 84 Z', fill: '#5b4a6e' }]],
    },
    bakumatsu: { // 幕末・明治の人（総髪、羽織はかま）
      ears: true, brows: 'angry', mouth: 'firm',
      back: [['path', { d: 'M46 150 Q40 46 100 40 Q160 46 154 150 L142 150 Q144 80 100 72 Q56 80 58 150 Z', fill: '#1d1a1a', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#2e2a26' }],
        ['polygon', { points: '86,168 100,200 114,168', fill: '#f5f0e0' }],
        ['circle', { cx: 92, cy: 206, r: 4, fill: '#f5f0e0' }], ['circle', { cx: 108, cy: 206, r: 4, fill: '#f5f0e0' }],
        ['path', { d: 'M92 206 L86 226 M108 206 L114 226', stroke: '#f5f0e0', w: 3 }],
      ],
      front: [['path', { d: 'M56 92 Q60 54 100 50 Q140 54 144 92 Q124 66 100 64 Q76 66 56 92 Z', fill: '#1d1a1a', role: 'hair' }]],
      hat: [],
    },
    koukai: { // 航海者（つば広の帽子、ひげ、マント）
      ears: true, brows: 'bushy', mouth: 'beard',
      back: [],
      cloth: [
        ['polygon', { points: '12,240 30,186 86,168 114,168 170,186 188,240', fill: '#8a2f2f' }],
        ['polygon', { points: '60,240 76,180 100,174 124,180 140,240', fill: '#3b3a4a' }],
        ['circle', { cx: 100, cy: 178, r: 6, fill: '#d9b24a' }],
      ],
      front: [['path', { d: 'M60 120 Q62 172 100 182 Q138 172 140 120 Q122 134 100 132 Q78 134 60 120 Z', fill: '#6b4a2e', role: 'hair' }]],
      hat: [
        ['ellipse', { cx: 100, cy: 58, rx: 70, ry: 14, fill: '#3b3a4a' }], ['path', { d: 'M66 56 Q70 22 100 20 Q130 22 134 56 Z', fill: '#3b3a4a' }],
        ['path', { d: 'M130 40 Q160 20 170 34 Q150 34 136 48', fill: '#f5f0e0' }],
      ],
    },
    koutei: { // 皇帝・女王（冠、豪華なえり）
      ears: true, brows: 'arched', mouth: 'firm',
      back: [['path', { d: 'M52 112 Q48 60 100 54 Q152 60 148 112 Q136 80 100 76 Q64 80 52 112 Z', fill: '#6b4a2e', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '20,240 44,182 86,168 114,168 156,182 180,240', fill: '#8a2f5a' }],
        ['path', { d: 'M40 196 Q100 160 160 196 L160 214 Q100 180 40 214 Z', fill: '#f6f3ec' }],
        ['circle', { cx: 70, cy: 196, r: 2.5, fill: '#1d1a1a' }], ['circle', { cx: 100, cy: 184, r: 2.5, fill: '#1d1a1a' }], ['circle', { cx: 130, cy: 196, r: 2.5, fill: '#1d1a1a' }],
      ],
      front: [],
      hat: [['path', { d: 'M60 64 L66 26 L82 46 L100 18 L118 46 L134 26 L140 64 Z', fill: '#e2b94a' }], ['circle', { cx: 100, cy: 48, r: 5, fill: '#c8372d' }], ['circle', { cx: 78, cy: 54, r: 3.5, fill: '#3b7ab0' }], ['circle', { cx: 122, cy: 54, r: 3.5, fill: '#3b7ab0' }]],
    },
    obousan: { // お坊さん・指導者（丸い頭、けさ）
      ears: true, brows: 'soft', mouth: 'smile', bald: true,
      back: [],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#5b4a3a' }],
        ['path', { d: 'M48 184 L150 240 L120 240 L44 196 Z', fill: '#c87a2f' }],
      ],
      front: [],
      hat: [],
    },
    shinshi: { // 西洋の紳士（シルクハット、あごひげ、えり飾り）
      ears: true, brows: 'soft', mouth: 'chinbeard',
      back: [['path', { d: 'M54 110 Q52 76 62 66 L66 110 Z M146 110 Q148 76 138 66 L134 110 Z', fill: '#3a2f28', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#1f1f24' }],
        ['polygon', { points: '86,168 100,214 114,168', fill: '#f5f0e0' }],
        ['polygon', { points: '88,172 100,178 88,184', fill: '#1f1f24' }], ['polygon', { points: '112,172 100,178 112,184', fill: '#1f1f24' }],
      ],
      front: [['path', { d: 'M66 126 Q70 164 100 170 Q130 164 134 126 Q130 152 100 156 Q70 152 66 126 Z', fill: '#3a2f28', role: 'hair' }]],
      hat: [['rect', { x: 62, y: 8, width: 76, height: 50, fill: '#1f1f24' }], ['rect', { x: 46, y: 54, width: 108, height: 8, rx: 3, fill: '#1f1f24' }], ['rect', { x: 62, y: 46, width: 76, height: 7, fill: '#7a2f3a' }]],
    },
    kango: { // 看護師（白い帽子、エプロン）
      ears: false, brows: 'soft', mouth: 'smile',
      back: [['path', { d: 'M50 120 Q44 54 100 48 Q156 54 150 120 Q142 74 100 70 Q58 74 50 120 Z', fill: '#4a3628', role: 'hair' }], ['circle', { cx: 100, cy: 40, r: 16, fill: '#4a3628', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '22,240 44,182 86,168 114,168 156,182 178,240', fill: '#5d7fa6' }],
        ['path', { d: 'M66 186 Q100 176 134 186 L140 240 L60 240 Z', fill: '#ffffff' }],
        ['polygon', { points: '88,168 100,182 112,168', fill: '#ffffff' }],
      ],
      front: [['path', { d: 'M56 90 Q60 60 100 58 Q140 60 144 90 Q124 74 100 74 Q76 74 56 90 Z', fill: '#4a3628', role: 'hair' }]],
      hat: [['path', { d: 'M64 62 L70 40 L130 40 L136 62 Q100 54 64 62 Z', fill: '#ffffff', stroke: '#c9c2ad', w: 2 }], ['rect', { x: 70, y: 46, width: 60, height: 4, fill: '#5d7fa6' }]],
    },
    mukashi: { // 昔話の子（おかっぱ、腹がけ）
      ears: false, brows: 'soft', mouth: 'smile',
      back: [['path', { d: 'M46 132 Q40 40 100 38 Q160 40 154 132 L140 132 L140 96 L60 96 L60 132 Z', fill: '#1d1a1a', role: 'hair' }]],
      cloth: [
        ['polygon', { points: '30,240 44,190 86,172 114,172 156,190 170,240', fill: '#f1d3b0', role: 'skin' }],
        ['polygon', { points: '100,166 140,200 100,240 60,200', fill: '#c8372d' }],
        ['circle', { cx: 100, cy: 202, r: 10, fill: '#f5f0e0' }],
        ['path', { d: 'M86 172 L66 170 M114 172 L134 170', stroke: '#c8372d', w: 3 }],
      ],
      front: [['path', { d: 'M54 96 Q56 50 100 48 Q144 50 146 96 L146 88 Q100 82 54 88 Z', fill: '#1d1a1a', role: 'hair' }]],
      hat: [],
    },
  };
  const TYPES = Object.keys(T);

  // ---- 画風（差を大げさに） ----
  const S = {
    futsuu: { bg: '#e6dcc0', skin: '#f1d3b0', col: (c) => c, stroke: null, sw: 0, line: '#1d1a1a' },
    gekiga: { bg: '#cfc3a3', skin: '#d7aa7c', col: (c) => mixC(c, '#0e0e0e', 0.42), stroke: '#0e0e0e', sw: 5, line: '#0e0e0e' },
    shoujo: { bg: '#f9dfe8', skin: '#fde8d8', col: (c) => mixC(c, '#fff0f6', 0.55), stroke: null, sw: 0, line: '#3a2f4a' },
    tenuki: { bg: '#f2ebd8', skin: '#f1d3b0', col: (c) => c, stroke: '#333333', sw: 3, line: '#333333' },
    anime: { bg: '#dcecf6', skin: '#fcdcc0', col: (c) => mixC(c, '#ffffff', 0.15), stroke: '#3a3030', sw: 3, line: '#3a3030' },
  };

  // ---- 個性（同じ型でも発表ごとに変わる。v は整数の種） ----
  const EXPR = ['normal', 'normal', 'happy', 'surprised', 'wink', 'half', 'dizzy', 'shiro'];
  const MOUTH = ['type', 'type', 'grin', 'open', 'wavy', 'frown', 'smirk'];
  const TINT = [null, null, '#c8372d', '#2b6a8a', '#4f8a4a', '#8a4fa0', '#d9a441', '#2f2f2f'];
  const HAIR = [null, null, '#5a3a28', '#8a6a40', '#9a9a9a', '#2a3a6a', '#7a2a2a'];
  const ACC = ['none', 'none', 'mole', 'sweat', 'bandage', 'swirl', 'anger', 'glasses', 'mustache'];
  function variant(v) {
    if (v == null) return { expr: 'normal', mouth: 'type', tint: null, hair: null, acc: 'none', jx: 0, jy: 0 };
    let x = (v >>> 0) || 1;
    const r = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
    const pick = (a) => a[Math.floor(r() * a.length)];
    return { expr: pick(EXPR), mouth: pick(MOUTH), tint: pick(TINT), hair: pick(HAIR), acc: pick(ACC), jx: Math.round(r() * 6 - 3), jy: Math.round(r() * 6 - 3) };
  }

  const esc = (v) => String(v).replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
  const el = (tag, a, inner) => (a = a || {}, '<' + tag) + Object.keys(a).filter((k) => a[k] != null).map((k) => ' ' + k + '="' + esc(a[k]) + '"').join('') + (inner == null ? '/>' : '>' + inner + '</' + tag + '>');

  /** 部品1つを画風と個性で描く */
  function shape(sh, st, style, V, layer) {
    const [tag, a] = sh;
    const role = a.role;
    const isLine = a.stroke && !a.fill && tag !== 'g';
    const tinted = (c) => (layer === 'cloth' && V.tint && role !== 'skin' && role !== 'white' && role !== 'frill' ? mixC(c, V.tint, 0.5) : c);
    const haired = (c) => (role === 'hair' && V.hair ? mixC(c, V.hair, 0.7) : c);
    const color = (c) => (role === 'skin' ? st.skin : st.col(haired(tinted(c))));
    // 手抜きは顔以外の部品をちょっとずらす（へろへろ感）
    const tf = style === 'tenuki' && (layer === 'cloth' || layer === 'back' || layer === 'hat') ? 'translate(' + V.jx + ',' + V.jy + ') rotate(' + (V.jx * 0.6) + ' 100 120)' : null;
    if (tag === 'g') { // 丸の集まり（かつら・フリル）
      const fill = st.col(haired(a.fill)), stroke = style === 'tenuki' || style === 'gekiga' || style === 'anime' ? st.stroke : st.col(a.stroke);
      const sw = style === 'gekiga' ? 3 : style === 'anime' ? 2.5 : style === 'tenuki' ? 2.5 : 1.5;
      const inner = (a.circles || []).map(([cx, cy, r]) => el('circle', { cx, cy, r })).join('') + (a.ellipses || []).map(([cx, cy, rx, ry]) => el('ellipse', { cx, cy, rx, ry })).join('');
      return el('g', { fill: style === 'tenuki' ? 'none' : fill, stroke, 'stroke-width': sw, transform: tf }, inner);
    }
    const base = Object.assign({}, a);
    delete base.role; delete base.w;
    if (tf) base.transform = tf;
    if (isLine) {
      base.fill = 'none';
      base.stroke = role === 'line' ? (style === 'futsuu' ? haired(a.stroke) : st.line) : color(a.stroke);
      base['stroke-width'] = (a.w || 3) * (style === 'gekiga' ? 1.6 : style === 'tenuki' ? 0.8 : style === 'anime' ? 1.1 : 1);
      base['stroke-linecap'] = 'round'; base['stroke-linejoin'] = 'round';
      return el(tag, base);
    }
    base.fill = color(a.fill);
    if (a.stroke) { base.stroke = st.stroke || color(a.stroke); base['stroke-width'] = st.sw || a.w || 2; }
    if (style === 'tenuki') { // 手抜き: 線だけ、塗りは薄く・塗り残し
      base.stroke = st.stroke; base['stroke-width'] = st.sw; base['stroke-linejoin'] = 'round';
      base['fill-opacity'] = role === 'hair' ? 0.5 : 0.22;
    } else if (st.stroke) { base.stroke = st.stroke; base['stroke-width'] = st.sw; base['stroke-linejoin'] = 'round'; }
    return el(tag, base);
  }

  /** 目（中心は EYES。data-part の要素は、描いた位置が目の中心になる形にする） */
  function eyes(style, V, st) {
    const line = style === 'futsuu' ? '#1d1a1a' : st.line;
    const w = style === 'gekiga' ? 4.5 : style === 'anime' ? 3 : 3;
    const mark = (x, y) => ({ 'data-part': 'eye', 'data-cx': x, 'data-cy': y });
    return EYES.map(([x, y], k) => {
      const s = k === 0 ? 1 : -1;
      const ex = V.expr === 'wink' && k === 1 ? 'happy' : V.expr === 'wink' ? 'normal' : V.expr;
      if (ex === 'happy') return el('path', Object.assign({ d: 'M' + (x - 8) + ' ' + (y + 2) + ' Q' + x + ' ' + (y - 8) + ' ' + (x + 8) + ' ' + (y + 2), stroke: line, 'stroke-width': w, fill: 'none', 'stroke-linecap': 'round' }, mark(x, y)));
      if (ex === 'surprised' || ex === 'shiro') {
        const R = style === 'shoujo' ? 12 : 8;
        return el('circle', Object.assign({ cx: x, cy: y, r: R, fill: '#ffffff', stroke: line, 'stroke-width': style === 'gekiga' ? 3.5 : 2.5 }, mark(x, y))) + (ex === 'surprised' ? el('circle', { cx: x, cy: y, r: style === 'shoujo' ? 4 : 2.5, fill: line }) : '');
      }
      if (ex === 'half') return el('circle', Object.assign({ cx: x, cy: y, r: 4, fill: line }, mark(x, y))) + el('path', { d: 'M' + (x - 9) + ' ' + (y - 2) + ' L' + (x + 9) + ' ' + (y - 2), stroke: line, 'stroke-width': w + 1, 'stroke-linecap': 'round' });
      if (ex === 'dizzy') return el('circle', Object.assign({ cx: x, cy: y, r: 7, fill: 'none', stroke: line, 'stroke-width': 2 }, mark(x, y))) + el('circle', { cx: x, cy: y, r: 3.5, fill: 'none', stroke: line, 'stroke-width': 2 });
      // ふつうの目（画風ごと）
      if (style === 'gekiga') return el('polygon', Object.assign({ points: [x - 8 * s, y - 4, x + 12 * s, y + 1, x - 4 * s, y + 3].join(' ').replace(/(\S+) (\S+)/g, '$1,$2'), fill: '#0e0e0e' }, mark(x, y))) + el('circle', { cx: x, cy: y, r: 1.6, fill: '#ffffff' });
      if (style === 'shoujo') return el('ellipse', Object.assign({ cx: x, cy: y, rx: 13, ry: 17, fill: '#3b4a8a' }, mark(x, y))) + el('ellipse', { cx: x, cy: y + 5, rx: 8.5, ry: 10, fill: '#6f86d6' }) +
        el('circle', { cx: x - 5, cy: y - 6, r: 5, fill: '#ffffff' }) + el('circle', { cx: x + 5, cy: y + 7, r: 2.2, fill: '#ffffff' }) + el('path', { d: 'M' + (x + 5) + ' ' + (y - 3) + ' l1.5 3 3 1 -3 1 -1.5 3 -1.5 -3 -3 -1 3 -1 z', fill: '#ffffff' }) +
        el('path', { d: 'M' + (x - 13 * s) + ' ' + (y - 10) + ' l' + (-7 * s) + ' -6 M' + (x - 9 * s) + ' ' + (y - 14) + ' l' + (-5 * s) + ' -7 M' + (x - 3 * s) + ' ' + (y - 17) + ' l' + (-2 * s) + ' -7', stroke: '#3a2f4a', 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' });
      if (style === 'tenuki') return el('circle', Object.assign({ cx: x, cy: y, r: k ? 4.5 : 2.5, fill: '#333333' }, mark(x, y))); // 大きさがそろわない
      if (style === 'anime') return el('ellipse', Object.assign({ cx: x, cy: y, rx: 3.5, ry: 4.5, fill: '#2a2424' }, mark(x, y)));
      return el('circle', Object.assign({ cx: x, cy: y, r: 4, fill: '#1d1a1a' }, mark(x, y)));
    }).join('');
  }
  function brows(kind, style, st, V) {
    const c = style === 'futsuu' ? '#1d1a1a' : st.line;
    const w = (style === 'gekiga' ? 11 : style === 'tenuki' ? 3 : style === 'anime' ? 3.5 : style === 'shoujo' ? 2 : 4);
    const k = V.expr === 'surprised' ? 'arched' : V.mouth === 'frown' && kind === 'soft' ? 'angry' : kind;
    const lift = V.expr === 'surprised' ? -6 : 0;
    const d = { angry: 'M70 88 L90 94 M130 88 L110 94', arched: 'M72 92 Q82 86 92 92 M108 92 Q118 86 128 92', soft: 'M73 92 Q82 89 91 92 M109 92 Q118 89 127 92', bushy: 'M68 90 Q80 82 92 90 M108 90 Q120 82 132 90' }[k];
    if (k === 'mayu') return el('ellipse', { cx: 82, cy: 85 + lift, rx: 6, ry: 4, fill: mixC(c, '#e6dcc0', 0.3) }) + el('ellipse', { cx: 118, cy: 85 + lift, rx: 6, ry: 4, fill: mixC(c, '#e6dcc0', 0.3) });
    return el('path', { d, transform: lift ? 'translate(0,' + lift + ')' : null, stroke: c, 'stroke-width': k === 'bushy' ? w + 2 : w, 'stroke-linecap': style === 'gekiga' ? 'square' : 'round', fill: 'none' });
  }
  function nose(style) {
    if (style === 'tenuki') return '';
    if (style === 'shoujo') return el('circle', { cx: 100, cy: 124, r: 1.5, fill: '#c79a7a' });
    if (style === 'anime') return el('path', { d: 'M97 120 Q100 123 103 120', stroke: '#c48a6a', 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' });
    if (style === 'gekiga') return el('path', { d: 'M100 102 L90 127 L107 127', fill: 'none', stroke: '#0e0e0e', 'stroke-width': 5, 'stroke-linejoin': 'round' });
    return el('path', { d: 'M100 110 L97 122 L103 122', fill: 'none', stroke: '#b98d63', 'stroke-width': 2 });
  }
  /** 口（y≈140）。個性の口 → 型の口 → 画風 */
  function mouth(kind, style, st, V) {
    const c = style === 'futsuu' ? '#8a3b2e' : style === 'shoujo' ? '#d2607a' : st.line;
    const w = style === 'gekiga' ? 5 : style === 'tenuki' ? 3 : style === 'anime' ? 3 : 3;
    const m = { 'data-part': 'mouth' };
    if (kind === 'hidden') return el('path', Object.assign({ d: 'M94 141 L106 141', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }, m));
    if (V.mouth === 'grin') return el('path', Object.assign({ d: 'M84 136 Q100 152 116 136 Z', fill: '#ffffff', stroke: c, 'stroke-width': w - 0.5, 'stroke-linejoin': 'round' }, m)) + el('path', { d: 'M88 139 L112 139', stroke: c, 'stroke-width': 1.5 });
    if (V.mouth === 'open') return el('ellipse', Object.assign({ cx: 100, cy: 141, rx: 6, ry: 8, fill: '#7a2a2a', stroke: st.stroke || null, 'stroke-width': st.stroke ? 2 : null }, m));
    if (V.mouth === 'wavy') return el('path', Object.assign({ d: 'M86 141 Q90 136 94 141 Q98 146 102 141 Q106 136 110 141 Q113 145 115 141', fill: 'none', stroke: c, 'stroke-width': w - 0.5, 'stroke-linecap': 'round' }, m));
    if (V.mouth === 'frown') return el('path', Object.assign({ d: 'M88 144 Q100 134 112 144', fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }, m));
    if (V.mouth === 'smirk') return el('path', Object.assign({ d: 'M88 141 Q102 143 113 135', fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }, m));
    if (style === 'tenuki') return el('path', Object.assign({ d: 'M90 141 L110 142', stroke: '#333333', 'stroke-width': 3, 'stroke-linecap': 'round' }, m));
    if (kind === 'small') return el('ellipse', Object.assign({ cx: 100, cy: 139, rx: 5, ry: 3.5, fill: style === 'gekiga' ? '#7a1f1a' : '#c8372d' }, m));
    if (kind === 'firm' || style === 'gekiga') return el('path', Object.assign({ d: 'M90 142 L110 142', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }, m));
    return el('path', Object.assign({ d: 'M88 137 Q100 148 112 137', fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }, m));
  }
  /** 小物（顔の上。位置の決まりに関わる部品は動かさない） */
  function accessory(V, style, st) {
    const line = style === 'futsuu' ? '#1d1a1a' : st.line;
    switch (V.acc) {
      case 'mole': return el('circle', { cx: 120, cy: 128, r: 2.2, fill: '#3a2a20' });
      case 'sweat': return el('path', { d: 'M134 80 Q128 92 134 96 Q140 92 134 80 Z', fill: '#9fd0f0', stroke: '#4a8ab0', 'stroke-width': 1.5 });
      case 'bandage': return el('g', null, el('rect', { x: 62, y: 116, width: 22, height: 9, rx: 3, fill: '#f0d6b0', stroke: '#b98d63', 'stroke-width': 1.5, transform: 'rotate(-20 73 120)' }) + el('path', { d: 'M70 116 L76 124 M76 116 L70 124', stroke: '#b98d63', 'stroke-width': 1, transform: 'rotate(-20 73 120)' }));
      case 'swirl': return [68, 132].map((cx) => el('path', { d: 'M' + cx + ' 126 m-6 0 a6 6 0 1 1 6 6 a4 4 0 1 1 -4 -4 a2 2 0 1 1 2 2', fill: 'none', stroke: '#e08a8a', 'stroke-width': 1.8 })).join('');
      case 'anger': return el('path', { d: 'M126 66 L132 72 M138 66 L132 72 M126 78 L132 72 M138 78 L132 72', stroke: '#c8372d', 'stroke-width': 3, 'stroke-linecap': 'round' });
      case 'glasses': return el('g', { fill: 'none', stroke: line, 'stroke-width': style === 'gekiga' ? 3 : 2 }, el('circle', { cx: 82, cy: 104, r: 11 }) + el('circle', { cx: 118, cy: 104, r: 11 }) + el('path', { d: 'M93 104 L107 104 M71 102 L58 98 M129 102 L142 98' }));
      case 'mustache': return el('path', { d: 'M84 132 Q92 126 100 131 Q108 126 116 132 Q108 134 100 132 Q92 134 84 132 Z', fill: style === 'futsuu' ? '#3a2a20' : st.line });
      default: return '';
    }
  }
  function background(style, V) {
    if (style === 'gekiga') { // 集中線
      const lines = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; lines.push('M' + (100 + Math.cos(a) * 70).toFixed(1) + ' ' + (105 + Math.sin(a) * 80).toFixed(1) + ' L' + (100 + Math.cos(a) * 160).toFixed(1) + ' ' + (105 + Math.sin(a) * 170).toFixed(1)); }
      return el('path', { d: lines.join(' '), stroke: '#8d8368', 'stroke-width': 2.5 });
    }
    if (style === 'shoujo') {
      const rose = (cx, cy, r) => el('circle', { cx, cy, r, fill: '#f08aa6' }) + el('path', { d: 'M' + (cx - r * 0.5) + ' ' + cy + ' a' + (r * 0.5) + ' ' + (r * 0.5) + ' 0 1 1 ' + r * 0.5 + ' ' + r * 0.5, fill: 'none', stroke: '#c84a72', 'stroke-width': 1.5 });
      return el('g', { fill: '#ffffff' }, ['M30 30 L34 42 L46 46 L34 50 L30 62 L26 50 L14 46 L26 42 Z', 'M170 20 L173 29 L182 32 L173 35 L170 44 L167 35 L158 32 L167 29 Z', 'M172 150 L175 159 L184 162 L175 165 L172 174 L169 165 L160 162 L169 159 Z', 'M24 190 L26 196 L32 198 L26 200 L24 206 L22 200 L16 198 L22 196 Z'].map((d) => el('path', { d })).join('')) +
        rose(24, 118, 10) + rose(178, 96, 9) + rose(180, 210, 8) + rose(18, 160, 7);
    }
    if (style === 'anime') return el('circle', { cx: 168, cy: 34, r: 14, fill: '#fff6c8' }) + el('path', { d: 'M18 40 q6 -10 16 -4 q8 -8 16 2 q8 0 6 8 h-38 q-6 -2 0 -6 z', fill: '#ffffff' });
    if (style === 'tenuki') return el('path', { d: 'M10 20 q30 10 60 -4 M140 228 q20 -8 50 4', stroke: '#c9bfa6', 'stroke-width': 2, fill: 'none' });
    return '';
  }

  /** 1枚の肖像画の中身（<svg> の内側）。type: 型、style: 画風、v: 個性の種（省略すると基本の顔） */
  function inner(type, style, v) {
    const t = T[type], st = S[style];
    if (!t || !st) throw new Error('肖像画の型か画風がありません: ' + type + ' / ' + style);
    const V = variant(v);
    const out = [];
    out.push(el('rect', { width: 200, height: 240, fill: st.bg }));
    out.push(background(style, V));
    for (const sh of t.back) out.push(shape(sh, st, style, V, 'back'));
    for (const sh of t.cloth) out.push(shape(sh, st, style, V, 'cloth'));
    // 首（x=86〜114、y=150 から下）
    out.push(el('rect', { x: 86, y: 150, width: 28, height: 30, fill: st.skin, 'data-part': 'neck', stroke: style === 'tenuki' ? '#333333' : null, 'stroke-width': style === 'tenuki' ? 3 : null, 'fill-opacity': style === 'tenuki' ? 0.6 : null }));
    if (t.ears) for (const cx of [54, 146]) out.push(el('circle', { cx, cy: 108, r: 8, fill: st.skin, stroke: st.stroke, 'stroke-width': st.stroke ? st.sw - 1 : null }));
    // 顔の輪かく（中心・半径は固定）
    if (style === 'tenuki') out.push(el('ellipse', { cx: FACE.cx, cy: FACE.cy, rx: FACE.rx - 3, ry: FACE.ry - 3, fill: st.skin, opacity: 0.8 })); // 塗り残し風（位置は顔と同じ）
    out.push(el('ellipse', { cx: FACE.cx, cy: FACE.cy, rx: FACE.rx, ry: FACE.ry, fill: style === 'tenuki' ? 'none' : st.skin, stroke: st.stroke, 'stroke-width': st.stroke ? st.sw : null, 'data-part': 'face' }));
    if (style === 'gekiga') out.push(el('path', { d: 'M100 49 A46 56 0 0 1 100 161 Q114 140 109 105 Q113 70 100 49 Z', fill: '#8f6640', opacity: 0.7 }) + el('path', { d: 'M70 150 Q100 166 130 150', stroke: '#0e0e0e', 'stroke-width': 3, fill: 'none' }));
    if (t.bald && style !== 'tenuki') out.push(el('path', { d: 'M66 70 Q100 46 134 70', stroke: mixC(st.skin, '#ffffff', 0.5), 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }));
    for (const sh of t.front) out.push(shape(sh, st, style, V, 'front'));
    out.push(brows(t.brows, style, st, V));
    out.push(eyes(style, V, st));
    out.push(nose(style));
    if (style === 'shoujo' || style === 'anime' || t.mouth === 'smile' || V.expr === 'happy') {
      const rx = style === 'anime' ? 9 : 9, ry = style === 'anime' ? 7 : 5, fill = style === 'anime' ? '#f39a9a' : '#f2a7bb', op = style === 'futsuu' ? 0.45 : 0.7;
      out.push(el('ellipse', { cx: 68, cy: 126, rx, ry, fill, opacity: op }) + el('ellipse', { cx: 132, cy: 126, rx, ry, fill, opacity: op }));
    }
    if (style === 'gekiga') out.push(el('path', { d: 'M112 116 L134 107 M114 124 L136 115 M116 132 L136 124 M60 122 L76 117 M62 130 L78 125', stroke: '#0e0e0e', 'stroke-width': 2.2 }));
    out.push(mouth(t.mouth, style, st, V));
    out.push(accessory(V, style, st));
    for (const sh of t.hat) out.push(shape(sh, st, style, V, 'hat'));
    return out.join('');
  }
  /** 1枚の SVG（確認用・人物年表の小さな絵）。v: 個性の種 */
  function svg(type, style, attrs, v) {
    return el('svg', Object.assign({ xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 200 240' }, attrs || {}), inner(type, style, v));
  }
  /**
   * 合成した肖像画。parts: [{type, style, v?}] を上から（1〜3枚）。0枚なら ''。
   * 3枚＝三分割（y=80・160）、2枚＝二分割（y=120）、1枚＝そのまま。width は表示の幅（px）
   */
  function montage(parts, width) {
    if (!parts.length) return '';
    const w = width || 140;
    const bands = parts.length === 3 ? [[0, 80], [80, 80], [160, 80]] : parts.length === 2 ? [[0, 120], [120, 120]] : [[0, 240]];
    return bands.map(([y, h], i) => svg(parts[i].type, parts[i].style, { viewBox: '0 ' + y + ' 200 ' + h, width: w, height: Math.round(w * h / 200), style: 'display:block', 'data-band': i }, parts[i].v)).join('');
  }
  /** 段ごとの画風を種から決める（全員の画面で同じ） */
  function stylesFor(rnd, n) { return Array.from({ length: n }, () => STYLES[Math.floor(rnd() * STYLES.length)]); }

  const api = { STYLES, STYLE_NAME, TYPES, FACE, EYES, svg, inner, montage, stylesFor, variant };
  if (isNode) module.exports = api;
  else root.OJP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
