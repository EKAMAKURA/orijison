/* 織ジソンジー: 札の切り取り・紹介文・本家の判定・配り方・生没年（純粋な計算。仕様 docs/01_spec.md §1〜§2）
 * D は data/cards.json の中身。ブラウザでは window.OJC、Node では module.exports。 */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;

  const SLOTS = ['head', 'mid', 'tail']; // あたま・まんなか・おしり
  const SLOT_NAME = { head: 'あたま', mid: 'まんなか', tail: 'おしり' };

  /** 名前を1文字ずつ（「・」は文字として数えない） */
  const charsOf = (name) => Array.from(String(name)).filter((c) => c !== '・');

  /** 初期の選び方: あたま・おしりは全部、まんなかは使わない */
  function initialPick(hand) {
    return { a: charsOf(hand[0].n).length - 1, m: null, o: 0 };
  }
  /** 選び方が手札に対して正しいか */
  function validPick(hand, p) {
    if (!p) return false;
    const h = charsOf(hand[0].n).length, m = charsOf(hand[1].n).length, t = charsOf(hand[2].n).length;
    if (!Number.isInteger(p.a) || p.a < 0 || p.a >= h) return false;
    if (!Number.isInteger(p.o) || p.o < 0 || p.o >= t) return false;
    if (p.m != null) {
      if (!Array.isArray(p.m) || p.m.length !== 2) return false;
      const [s, e] = p.m;
      if (!Number.isInteger(s) || !Number.isInteger(e) || s < 0 || e < s || e >= m) return false;
    }
    return true;
  }
  /** 使った文字（置き場所ごと）と合体後の名前 */
  function cut(hand, p) {
    const H = charsOf(hand[0].n), M = charsOf(hand[1].n), T = charsOf(hand[2].n);
    const parts = { head: H.slice(0, p.a + 1).join(''), mid: p.m ? M.slice(p.m[0], p.m[1] + 1).join('') : '', tail: T.slice(p.o).join('') };
    return { name: parts.head + parts.mid + parts.tail, parts };
  }
  /** 紹介文: あたまの肩書き、まんなかの肩書き、おしりの正体。（まんなかを使わないときは飛ばす） */
  function intro(hand, p) {
    const xs = [hand[0].t];
    if (p.m) xs.push(hand[1].t);
    return { pieces: xs.concat([hand[2].s]), text: xs.join('、') + '、' + hand[2].s + '。' };
  }
  /** 本家・織ジソンジー */
  function isHonke(hand, p) {
    return hand[0].n === '織田信長' && hand[1].n === 'エジソン' && hand[2].n === 'ガンジー' && !!p.m && cut(hand, p).name === '織ジソンジー';
  }
  /** 肖像画に使う札（人の札だけ。まんなかで使わないを選んだ札は数えない） */
  function portraitCards(hand, p) {
    const out = [];
    if (hand[0].p) out.push(hand[0]);
    if (p.m && hand[1].p) out.push(hand[1]);
    if (hand[2].p) out.push(hand[2]);
    return out;
  }
  /** まんなかのタップ（1回目で1文字、2回目で範囲、3回目でまた1文字から）。st = {m, anchor} → 新しい {m, anchor} */
  function tapMid(st, i) {
    if (st.anchor == null || !st.m) return { m: [i, i], anchor: i };
    return { m: [Math.min(st.anchor, i), Math.max(st.anchor, i)], anchor: null };
  }

  // ---- 乱数（yeah と同じ式）と配り方 ----
  function lcg(seed) { let x = seed >>> 0; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }
  /** 種と文字列から別の種を作る（同じ入力なら同じ値。全員の画面で同じ結果にするため） */
  function mix(seed, s) {
    let x = (seed >>> 0) ^ 0x9e3779b9;
    for (const ch of String(s)) { x = Math.imul(x ^ ch.codePointAt(0), 16777619) >>> 0; x = (x ^ (x >>> 13)) >>> 0; }
    return x >>> 0;
  }
  /** 重みつきの山（札の番号の並び）。各札に key = u^(1/w)、key の大きい順。u は種からの乱数 */
  function deck(D, seed) {
    const rnd = lcg(seed);
    return D.cards.map((c, i) => ({ i, k: Math.pow(Math.max(rnd(), 1e-12), 1 / (c.w || 1)) })).sort((a, b) => b.k - a.k || a.i - b.i).map((x) => x.i);
  }
  /**
   * 手札（仕様 §9 H2: 席ごとに固定）。players: そのラウンドの参加者 pid（pid の文字列順の i 番目が席 i）
   * 戻り値 { pid: [[最初の手札の札の番号×3]（h=0）, [引き直しの手札]（h=1）] }。引き直しの手札は使うかどうかに関係なく決まっている
   */
  function hands(D, seed, players) {
    const dk = deck(D, seed), ps = players.slice().sort(), n = ps.length;
    if (6 * n > dk.length) throw new Error('札が足りません');
    const out = {};
    ps.forEach((p, i) => { out[p] = [dk.slice(3 * i, 3 * i + 3), dk.slice(3 * n + 3 * i, 3 * n + 3 * i + 3)]; });
    return out;
  }

  // ---- 生没年（原本 §5） ----
  const yearStr = (y) => (y < 0 ? '前' + (-y) : String(y));
  /** 生没年。seed から決まる。{ born, died(null＝？), kind: 'normal'|'long'|'short'|'unknown', text } */
  function years(seed) {
    const rnd = lcg(seed);
    const born = -500 + Math.floor(rnd() * 2521); // 前500〜2020（0年は無いので 0 は 1 にする）
    const b = born === 0 ? 1 : born;
    /* 年数は紀元0年を飛ばして数える */
    let died = null, kind = 'normal';
    let span = null;
    if (rnd() < 0.1) {
      const k = Math.floor(rnd() * 3);
      if (k === 0) { kind = 'long'; span = 301 + Math.floor(rnd() * 400); }      // めちゃ長生き: 301〜700歳
      else if (k === 1) { kind = 'short'; span = 1 + Math.floor(rnd() * 3); }   // 短命: 1〜3年
      else { kind = 'unknown'; }                                                // 「？」
    } else span = 30 + Math.floor(rnd() * 61);                                  // ふつう: 30〜90年
    if (span != null) { died = b + span; if (b < 0 && died >= 0) died += 1; }   // 紀元0年は無い（前1の次は1）
    return { born: b, died, kind, text: '（' + yearStr(b) + '〜' + (died == null ? '？' : yearStr(died)) + '）' };
  }
  const YEARS_NOTE = { long: 'めちゃ長生き', short: '短命' };

  const api = { SLOTS, SLOT_NAME, charsOf, initialPick, validPick, cut, intro, isHonke, portraitCards, tapMid, lcg, mix, deck, hands, years, yearStr, YEARS_NOTE };
  if (isNode) module.exports = api;
  else root.OJC = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
