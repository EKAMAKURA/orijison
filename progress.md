# progress（再開したら最初に読む）

## 完了（2026-12-01）
- 雛形（台帳 id `orijison`、URL `/orijison/`）。札データを README 10章から `data/cards.json` に切り出し（原本と同じことを試験で確認）。
- 仕様 v2（`docs/01_spec.md`）。B1 土台は共通構成・B2 端末の書体（これまでのユーザー決定にそろえた）。仕様レビュー REVISE → §9 で反映。
- 実装: 札 `src/cards.js`、肖像画 `src/portrait.js`（型16×画風5を部品の組み立てで。位置の決まりを試験）、再生 `src/engine.js`、ルール・当番 `src/game.js`、画面 `src/app.html`（待ち時間のクイズも）。
- 試験: 札（5）・肖像画（4）・再生（7）・統合（5）・画面の通し（3人・2ラウンド）。`verify.ps1` PASS（commit e002e57）。
- 確認用: `node tools/gallery.cjs` → `tools/gallery.html`（80枚の一覧。公開しない・Git に入れない）。

- 実装レビュー REVISE → 反映（spec §10、commit cb210a9）。公開 https://ekamakura.github.io/orijison/ 。ルール貼り直し済み。
- 本物の Firebase で確認（hall・honke は作るだけなので書かない）: 正しい書き込み 200、不正（設定の値・v1000・a=40・余計な子・二度目の引き直し・自分への票・二番が同じ・時刻偽装・after 後の回答）は 401。確認用データは削除、設定は元の無し。台帳を公開済みに、ホームにカード。

## 実行中
- なし。

## ブロック中（ユーザー待ち）
- 肖像画の見た目の確認（`tools/gallery.html` をブラウザで開いてもらう）。

## 次にやること
1. 実装レビューの指摘を反映 → verify。
2. 公開 → 本物の Firebase で確認（殿堂・本家は作るだけなので書かない）→ 台帳を公開済みにしてホームを deploy。
3. 実機確認。仕様書を `03_公開済み/` へ。最後に「決めたこと」の一覧を報告（原本 START の依頼）。
