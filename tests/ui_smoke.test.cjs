// 画面コードの通し試験（ブラウザ無しで実行するため、最小限の DOM 代役を使う。仕様 §6-9）
// public/index.html の script をそのまま 3 人分の独立した環境で動かす。時間切れは試験が模擬サーバーの時計を進めて書く。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const F = require('../src/famnet.js');
const G = require('../src/game.js');
const C = require('../src/cards.js');
const E = require('../src/engine.js');
const { createMock } = require('./mock_rtdb.cjs');
const { combinedRules } = require(path.join(__dirname, '..', '..', 'ゲーム仕様書', 'tools', 'make_rules.cjs'));

// ---- DOM 代役 ----
class Text { constructor(t) { this.nodeType = 3; this.data = String(t); this.parent = null; } get textContent() { return this.data; } }
class El {
  constructor(tag) { this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = {}; this.children = []; this.parent = null; this.ls = {}; this.style = {}; this.value = ''; this.checked = false; this.disabled = false; this._cls = new Set(); }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
  get classList() { const s = this._cls; return { toggle: (c, on) => (on ?? !s.has(c)) ? s.add(c) : s.delete(c), add: (c) => s.add(c), contains: (c) => s.has(c) }; }
  get id() { return this.attrs.id; }
  set id(v) { this.attrs.id = v; }
  set innerHTML(v) { this.children = []; this.html = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  setAttribute(k, v) { if (k === 'value') this.value = v; else if (k === 'disabled') this.disabled = true; else if (k === 'class') this.className = v; this.attrs[k] = String(v); }
  get textContent() { return this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.replaceChildren(new Text(v)); }
  append(...xs) { for (const x of xs) { const n = (x == null || typeof x !== 'object') ? new Text(String(x)) : x; n.parent = this; this.children.push(n); } }
  replaceChildren(...xs) { this.children = []; this.append(...xs); }
  addEventListener(t, f) { (this.ls[t] = this.ls[t] || []).push(f); }
  fire(t, ev) { for (const f of this.ls[t] || []) f(Object.assign({ type: t, target: this, preventDefault() {}, isComposing: false }, ev)); }
  all() { const out = []; const rec = (n) => { for (const c of n.children) if (c.nodeType === 1) { out.push(c); rec(c); } }; rec(this); return out; }
}
const isLocalUrl = (u) => { const h = new URL(String(u)).hostname; return h === '127.0.0.1' || h === 'localhost'; };
const localOnlyFetch = (u, o) => { if (!isLocalUrl(u)) throw new Error('試験で外部に接続しようとしました: ' + u); return globalThis.fetch(u, o); };
class LocalOnlyEventSource extends globalThis.EventSource {
  constructor(u, o) { if (!isLocalUrl(u)) throw new Error('試験で外部に接続しようとしました: ' + u); super(u, o); }
}
function makeEnv(origin, errors, label) {
  const store = new Map();
  const body = new El('body');
  const appEl = new El('div'); appEl.attrs.id = 'app';
  const toastEl = new El('div'); toastEl.attrs.id = 'toast';
  body.append(appEl, toastEl);
  const timers = [];
  const u = new URL(origin);
  const loc = { hash: u.hash, search: u.search, pathname: u.pathname, origin: u.origin, hostname: u.hostname, href: u.href, reload() {} };
  const ctx = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(label + ': ' + a.map((x) => (x && x.stack) || x).join(' ')) },
    document: {
      createElement: (t) => new El(t), createTextNode: (t) => new Text(t),
      getElementById: (id) => body.all().find((e) => e.id === id) || null,
      addEventListener() {}, visibilityState: 'visible', body,
    },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    location: loc,
    history: { replaceState: () => { loc.hash = ''; } },
    navigator: {},
    confirm: () => true, prompt: () => {},
    setTimeout, clearTimeout,
    setInterval: (f, ms) => { const t = setInterval(f, ms); timers.push(t); return t; },
    URL, URLSearchParams, TextEncoder, TextDecoder, crypto: globalThis.crypto, atob, btoa, fetch: localOnlyFetch, EventSource: LocalOnlyEventSource,
    addEventListener() {},
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  return { ctx, appEl, toastEl, store, stop: () => timers.forEach(clearInterval) };
}

const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((x) => x[1]);
async function until(fn, label, ms = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); }
  throw new Error('timeout: ' + label);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = (env, re) => env.appEl.all().find((e) => e.tagName === 'BUTTON' && re.test(e.textContent) && !e.disabled && e.style.display !== 'none');
const has = (env, re) => re.test(env.appEl.textContent);
const noJunk = (users, where) => users.forEach((u) => assert.ok(!/null|undefined|NaN|\[object/.test(u.appEl.textContent), where + ': ' + u.name + ' の画面に null/undefined/NaN: ' + u.appEl.textContent.slice(0, 300)));

test('画面: 3人で 入口→待合室→合体（タップ・引き直し・決定）→テーマ→待ち（クイズ）→発表→投票→結果→2ラウンド→最終結果→もう一度→中止→人物年表', { timeout: 120000 }, async () => {
  const PASS = 'ui-ori-pass-0123456789';
  const fk = await F.familyKey(PASS);
  let NOW = Date.now();
  const mock = createMock(combinedRules(fk), { clock: () => NOW });
  const dbPort = await mock.listen();
  const db = encodeURIComponent('http://127.0.0.1:' + dbPort);
  const errors = [];
  const names = ['はは', 'ちち', 'むすめ'];
  const users = names.map((name) => {
    const env = makeEnv('http://127.0.0.1:8080/orijison/?db=' + db + '&seed=7#' + encodeURIComponent(PASS), errors, name);
    env.name = name;
    for (const s of scripts) vm.runInContext(s, env.ctx, { filename: 'index.html' });
    return env;
  });
  const onUnhandled = (e) => errors.push('unhandled: ' + (e && e.stack || e));
  process.on('unhandledRejection', onUnhandled);
  const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'cards.json'), 'utf8'));
  const server = () => mock.tree()[fk][G.ID];
  const view = () => G.derive(server(), D);
  const pidOf = (u) => u.store.get('tu.pid');
  const userOf = (pid) => users.find((u) => pidOf(u) === pid);
  async function timeUp() {
    const { table, st } = view();
    NOW = Math.max(NOW, st.deadline + 1);
    const r = await fetch('http://127.0.0.1:' + dbPort + '/' + fk + '/' + G.ID + '/tables/' + table.id + '/log/a' + table.log.length + '.json', { method: 'PUT', body: JSON.stringify({ p: 'bot', k: 'to', f: st.mark, t: { '.sv': 'timestamp' } }) });
    assert.equal(r.status, 200);
  }
  const typeIn = (el, v) => { el.value = v; el.fire('input'); };
  const charBtns = (u, label) => { const slot = u.appEl.all().find((e) => e.className === 'slot' && e.textContent.startsWith(label)); return slot.all().filter((e) => e.tagName === 'BUTTON' && e.parent && e.parent.className === 'chars'); };
  try {
    for (const [k, u] of users.entries()) {
      assert.ok(has(u, /織ジソンジー/) && has(u, /部屋に入る/), '入口');
      typeIn(u.appEl.all().find((e) => e.tagName === 'INPUT'), u.name);
      u.appEl.all().filter((e) => e.tagName === 'BUTTON' && e.parent && e.parent.className === 'icons')[k].fire('click');
      btn(u, /部屋に入る/).fire('click');
    }
    await until(() => users.every((u) => btn(u, /はじめる（3人/)), '待合室に3人');
    noJunk(users, '待合室');
    assert.ok(users[0].appEl.all().some((e) => e.tagName === 'A' && e.className.includes('home') && e.getAttribute('href') === '/'), '🏠');
    btn(users[1], /^ねらいうち$/).fire('click');
    btn(users[1], /^あり$/).fire('click');
    await until(() => users.every((u) => { const b = btn(u, /^ねらいうち$/); return b && b.classList.contains('on') && has(u, /合体の前にテーマが見えます/); }), '設定の共有');
    // 時間制限（§12 U1）: なし（ゆっくり）に切り替えると全員に共有され、モードを変えても残る。あり に戻して続ける
    assert.ok(users.every((u) => btn(u, /^あり$/) && has(u, /合体60秒、テーマ120秒、投票30秒/)), '時間制限はふつう あり');
    btn(users[0], /^なし（ゆっくり）$/).fire('click');
    await until(() => users.every((u) => { const b = btn(u, /^なし（ゆっくり）$/); return b && b.classList.contains('on') && has(u, /全員がそろうまで待ちます/); }), '時間制限なしの共有');
    btn(users[2], /^むちゃぶり$/).fire('click');
    await until(() => server().settings && server().settings.mode === 'muchaburi', 'モードの変更');
    assert.equal(server().settings.untimed, true, 'モードを変えても時間制限なしが消えない');
    btn(users[2], /^ねらいうち$/).fire('click');
    await until(() => users.every((u) => has(u, /合体の前にテーマが見えます/)), 'ねらいうちに戻す');
    const ari = users[0].appEl.all().filter((e) => e.tagName === 'BUTTON' && e.textContent === 'あり' && e.parent && /なし（ゆっくり）/.test(e.parent.textContent))[0];
    ari.fire('click');
    await until(() => users.every((u) => has(u, /合体60秒、テーマ120秒、投票30秒/) && has(u, /合体の前にテーマが見えます/)) && server().settings.untimed !== true, '時間制限ありに戻す');
    btn(users[2], /はじめる（3人・ねらいうち）/).fire('click');
    const t1 = await until(() => view().table, '開始');

    for (let r = 0; r < 2; r++) {
      const theme = D.themes[view().table.meta.rounds[r].theme];
      await until(() => users.every((u) => has(u, /いまの名前/)), (r + 1) + 'ラウンド目の合体');
      noJunk(users, '合体');
      assert.ok(users.every((u) => has(u, new RegExp('テーマ：' + theme))), 'ねらいうちは合体中にテーマ');
      // はは: 文字をタップ（あたま1文字・まんなか2文字・おしり最後だけ）
      const u0 = users[0];
      charBtns(u0, 'あたま')[0].fire('click');
      const mid = charBtns(u0, 'まんなか'); mid[0].fire('click'); if (mid[1]) mid[1].fire('click');
      const tail = charBtns(u0, 'おしり'); tail[tail.length - 1].fire('click');
      const st0 = view().st, hand = st0.merge[pidOf(u0)].hand.map((i) => D.cards[i]);
      const want = C.cut(hand, { a: 0, m: mid[1] ? [0, 1] : [0, 0], o: tail.length - 1 }).name;
      assert.ok(has(u0, new RegExp(want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), 'いまの名前がその場で変わる: ' + want);
      await until(() => { const v = view().st.merge[pidOf(u0)]; return v && v.pick && v.pick.a === 0; }, '選び方が約1秒で書かれる', 4000);
      // ちち: 引き直す（1ラウンド目だけ）
      if (r === 0) {
        const before = view().st.merge[pidOf(users[1])].hand.join();
        btn(users[1], /引き直す（あと1回）/).fire('click');
        await until(() => view().st.merge[pidOf(users[1])].rerolled && has(users[1], /引き直しずみ/), '引き直し');
        assert.notEqual(view().st.merge[pidOf(users[1])].hand.join(), before, '手札が変わる');
      }
      for (const u of users) btn(u, /^これで決定$/).fire('click');
      // テーマ
      await until(() => users.every((u) => has(u, new RegExp('の【' + theme + '】は？'))), 'テーマの画面');
      if (r === 0) assert.ok(has(u0, new RegExp(want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 'の【')), '合体した名前でテーマ');
      for (const [k, u] of users.entries()) {
        typeIn(u.appEl.all().find((e) => e.tagName === 'INPUT' && e.className === 'in'), k === 2 ? '　' : 'こたえ' + k + r);
        if (k === 2) { assert.ok(!btn(u, /これで出す/), '空白だけは送れない'); continue; }
        btn(u, /これで出す/).fire('click');
        if (k === 0) { await until(() => has(u, /みんなを待っています/) && has(u, /待ち時間の(漢字|計算|単位)クイズ/), '待ちとクイズ'); }
      }
      await timeUp(); // むすめは答えなし → ……
      const order = await until(() => { const v = view(); return v.st.phase === 'reveal' && v.st.round === r && v.st.cur.order; }, '発表へ');
      for (let i = 0; i < order.length; i++) {
        await until(() => users.every((u) => has(u, new RegExp((i + 1) + '人目／' + order.length + '人')) && has(u, /ここがテストに出る！/)), (i + 1) + '人目の発表');
        noJunk(users, '発表');
        if (userOf(order[i]) === users[2]) assert.ok(has(users[0], /……/), '答えなしは……');
        // 作者の名前は発表に出さない
        const author = userOf(order[i]).name;
        for (const u of users) assert.ok(!u.appEl.textContent.includes('作った人：' + author));
        const parent = userOf(view().st.parents[r]);
        assert.ok(users.filter((u) => u !== parent).every((u) => has(u, /がめくります/)), '親だけがめくる');
        btn(parent, i + 1 < order.length ? /つぎの偉人へ/ : /投票へ/).fire('click');
      }
      await until(() => users.every((u) => has(u, /一番の偉人に花丸2つ/)), '投票（3人は一番だけ）');
      for (const u of users) {
        const opts = u.appEl.all().filter((e) => e.tagName === 'BUTTON' && e.className.includes('opt'));
        assert.equal(opts.length, 2, '自分の偉人は出ない');
        const vst = view().st, ord = vst.cur.order.filter((p) => p !== pidOf(u));
        assert.deepEqual(opts.map((o) => o.all().find((e) => e.tagName === 'B').textContent), ord.map((p) => E.figure(D, Object.assign({}, vst.cur, { seed: view().table.meta.rounds[r].seed }), p).name), '選択肢は発表順（名前順だと作者が分かる）');
        opts[0].fire('click'); btn(u, /^花丸をつける$/).fire('click');
      }
      await until(() => users.every((u) => has(u, /ラウンド目　結果/) && has(u, /作った人：/)), '結果');
      noJunk(users, '結果');
      if (view().st.rounds[r].top.length) await until(() => server().hall && Object.keys(server().hall).some((k) => k.startsWith(view().table.id + '_' + r + '_')), '人物年表に1位が載る');
      await timeUp();
    }
    await until(() => users.every((u) => has(u, /本日の優勝/)), '最終結果');
    noJunk(users, '最終結果');
    const oldTid = view().table.id;
    btn(users[0], /^もう一度$/).fire('click'); btn(users[2], /^もう一度$/).fire('click');
    await until(() => server().current && server().current !== oldTid && users.every((u) => has(u, /いまの名前/)), '2ゲーム目');
    users[1].appEl.all().find((e) => e.tagName === 'BUTTON' && /ゲームを中止して待合室に戻す/.test(e.textContent)).fire('click');
    await until(() => users.every((u) => has(u, /あつまった人/)), '中止で待合室へ');
    btn(users[2], /^人物年表を見る$/).fire('click');
    await until(() => has(users[2], /巻末　人物年表/) && users[2].appEl.all().some((e) => e.className === 'hall-item'), '人物年表のページ');
    noJunk(users, 'おしまい');
    await sleep(300);
    assert.deepEqual(errors, [], '実行時エラーが無い');
    assert.ok(t1);
  } finally {
    process.off('unhandledRejection', onUnhandled);
    users.forEach((u) => { u.stop(); u.ctx.__closed = true; });
    mock.close();
  }
});

test('画面: DB の URL が届かなくても止まらず、つないでいます を出す', async () => {
  const errors = [];
  const env = makeEnv('http://127.0.0.1:8080/orijison/?db=' + encodeURIComponent('http://127.0.0.1:1') + '#' + encodeURIComponent('ui-ori-pass-0123456789'), errors, 'x');
  env.store.set('tu.name', 'ばば');
  for (const s of scripts) vm.runInContext(s, env.ctx, { filename: 'index.html' });
  await until(() => has(env, /つないでいます/), 'つないでいます');
  env.stop();
});
