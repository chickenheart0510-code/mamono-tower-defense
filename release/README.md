# itch.io 公開用ファイル

| ファイル | 中身 |
|---|---|
| `mamono-itch.zip` | itch.io にアップロードする zip（HTML5 ゲーム。一番上に `index.html`） |
| `screenshot-*.png` | itch.io のページに載せるスクショ（1280×720） |

## zip を作り直す（ゲームを直したあと）
```
python3 tools/build-itch.py          # release/mamono-itch.zip を作り直す
node tools/check-itch.mjs            # itch.io の埋め込みを真似て、zip の中身を実ブラウザで確かめる
node tools/check-itch.mjs --shots    # 上に加えて release/screenshot-*.png も撮り直す（要: chromium と日本語フォント）
```
- 入れるもの: `index.html` / `style.css` / `js/`（`courses.js` 以外）/ `images/` の軽い絵（`*-s.png` と `stageN-bg.png`）。
- 入れないもの: 元の大きい絵（`-s` なし）、`stageN-layout.png`、`test/`、`tools/`、`courses.html`、`CLAUDE.md`。
- コードが読む `images/...` が zip に足りないと、`build-itch.py` が止まる。
- 毎回同じ中身なら同じ zip ができる（日時を固定している）。

## itch.io の設定
- Kind of project: **HTML**、zip をアップロードして **This file will be played in the browser** にチェック。
- Viewport dimensions（埋め込みの大きさ）: **960 × 500**（ページの幅に収まる。ゲームの表示が窓いっぱいに近い）。
  ページを広く使うなら **1280 × 660**。どちらも縦横16:9の地図＋右の塔ボタンがぴったり入る。
- **Fullscreen button** にチェック（ゲーム内の ⛶ ボタンも、全画面が許されている時だけ出る）。
- **Mobile friendly** にチェックして、Orientation は **Landscape**。
- スマホ縦だと「横向きにしてね」が出る。
