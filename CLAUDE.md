# 魔物の大群を吹き飛ばせ（仮題）

ファンタジー・タワーディフェンス。**一番の楽しさは敵をなぎ倒す爽快感**。迷ったら爽快感を優先する。

## 企画
- PCブラウザで横長表示。スマホを縦で開いたら「横向きにしてね」を表示する。
- 1ステージ約5分のステージ制。
- 強さの持ち越しはしない。毎回同じ強さから始め、戦いの最中に塔を強化して育てる。保存するのは「どのステージまで遊べるか」だけ（localStorage）。
- 必殺ゲージが溜まったら、大技の魔法で画面の敵を一掃できる。
- タワーは3種類
  - 弓兵の塔: 速いが弱め
  - 魔法の塔: 遅いが範囲攻撃
  - 氷の塔: 敵を遅くする

## 現状の範囲（土台）
- 画面、道、道を歩く敵
- 3種のタワー設置と攻撃
- ステージ1〜10を最後まで遊べる（クリア/ゲームオーバー）。ステージごとに道・置き場・敵の出方・場所の色が違い（STAGE_DEFS と THEMES）、前のステージをクリアすると次が遊べる。話は「砦を守る→魔王の城へ進軍→陣を張って守る」。魔王が出るのはステージ10だけ（boss: true）。ステージ2=二股の道、5=空の敵コウモリ（弓兵の塔だけが撃てる。ENEMIES の air）、6=2か所から来る（道が複数の paths、敵は lane ごとの道を歩く）、4=剣のオーク、7=トロル、9=一番の大群。後ろほど hpScale/countScale が増える
- 塔を育てる: 塔をタップすると「強化」「売る」（傷んだら「修理」）のボタンが出る。お金でLv3まで強化（射程・攻撃・爆発・吹き飛ばし・連射が伸び、見た目も大きく派手に）。売ると払った額の7割が戻り置き直せる。魔法の塔はLv3が旧「星砕きの塔」の見た目。数値は config.js の TOWER_UPGRADE
- 塔のLv表示（art.js）: 足もとに★（Lv=★の数）、強化の瞬間に光の柱＋「LEVEL UP!」、Lv3はうっすら金のオーラ。殴られた瞬間は赤く光って揺れ、HP半分以下で煙（粒を作らず時間から描く軽い処理）、壊れたらがれきの山
- オーク・魔王は通りがかりに塔を殴る。壊れた塔は塔をクリックしてお金で修理（HPバーは傷んだときだけ、残りわずかでひび割れ＋警告音）
- 天罰タップ: 何もない地面をタップで雷、長押しして離すと隕石。「たまに使う切り札」（雷は満タンで2発・隕石1発、回復はゆっくり、魔王撃破で回復）。数値は config.js の STRIKE
- ウェーブ制: 敵は11波（通常10＋強敵団体）。ステージ10だけ魔王が加わって12波。波の敵が全滅/抜けたら休憩（WAVES.rest秒）。休憩中は修理・強化の時間で魔力回復も速い。「次の波を呼ぶ」で即開始し残り時間ぶんお金がもらえる。HUDに WAVE n / 12 と次の波までの秒数。数値は config.js の WAVES
- 鬼は大群＋後半ほど強い（ウェーブ制に合わせて緩め、オークが塔を殴る強さも DIFFICULTY.oni.atk で弱め）（DIFFICULTY.oni の ramp、ONI_FINAL で最終ウェーブをさらに強化）。連続の吹き飛ばしは疲れて飛びにくい（KNOCK_RESIST）。後半(第6波〜)のオークは重くて吹き飛びにくく、1体は柔らかく数は増える（ORC_SWARM。全体の硬さは同じで「その場でまとめてなぎ倒す」）
- 見た目（art.js）: 倒れた魔物は「つぶれる→伸びて飛ぶ(最初が速く徐々に遅く・手足ばたばた)→1〜2回はねる→転がる→煙で消える」。オーク・魔王はよろけて倒れる（時間tから姿勢を計算するだけで軽い。同時数は BODY_MAX）。塔は弓兵=木と石の見張り台(弓を引く)、魔法=とんがり屋根と光る玉、氷=結晶(撃つと冷気)。Lvで立派になり、傷むとひび・欠け・がれき。すべてプログラム描画
- - タイトル画面: 起動すると最初に出る。名前と「はじめる」、後ろに夕暮れの砦と押し寄せる魔物の大群（art.drawTitleScene、すべてプログラム描画で動く）。「はじめる」でステージ選択へ
- 塔の絵: 3つの塔は images/tower-*.png（Lv1の絵。軽くした *-s.png を使う）。大きさ・足もとは config.js の TOWER_ART でそろえる。Lv2/3は同じ絵に光・旗・星を重ね、撃つ動き・ひびも絵の上に重ねる（art.js drawTowerSprite）。塔選択ボタンにも絵を使う。絵が読めるまではプログラム描きで代用
- 敵の絵: ゴブリン/ウルフ/オーク/魔王は images/enemy-*.png（透明背景、右向き）。余白を切って軽くした enemy-*-s.png を使う（剣のオーク・トロルはオークの絵の色違い、コウモリはプログラム描きのまま）。大きさは config.js の ENEMY_ART、描画は art.js drawMonsterSprite（歩きの上下・殴る傾き・白フラッシュ・吹き飛びは従来のまま）。絵が読めるまではプログラム描きで代用
- 読み込み: 待つのはそのステージの背景と塔・敵の絵だけ。3秒（PRELOAD_TIMEOUT）待っても読めなければ始める。がれきの絵（rubble-*-s.png。余白を切った軽い版）は裏で読む。背景 stageN-bg.png は軽いWebP（拡張子は.pngのまま）
- 絵の読み込み直し（art.loadImage / retryElement、IMAGE_RETRY）: 背景・塔・敵・がれき・挿絵・顔が読めなかったら、遊びながら裏で待ちを延ばして読み直し、読めた時点で絵に切り替わる。`node test/retry.mjs`（最初の2回を503にして遅くする）で確認
- 見た目は仮。絵は後で差し替えられるよう分離済み

- チュートリアル2面＋ストーリー会話: 遊ぶ順は `CAMPAIGN`（config.js）= チュートリアル1・2→ステージ1〜10。チュートリアルは難しさ選択なし（TUTORIAL_DEFS）。押す場所を光らせる＋短い説明は js/tutorial.js。会話は画面下の枠（タップで次へ・スキップ付き）。会話文は js/story.js に集約（クリア後の会話が中心。チュートリアル2は、クリア後に魔王が道の奥にゲーム画面で姿を見せる→会話→暗転→会話。数値は config.js の CUTSCENE）。チュートリアル中は「次の波を呼ぶ」を隠して説明と重ならないようにしている。ステージを増やすときは STAGE_DEFS（CAMPAIGN は自動で並ぶ）・STORY に足す。ステージ10で魔王を倒すと、兵隊が城へ突入する場面（art.drawCharge、数秒。CHARGE、STORY の charge）→最後の会話。セーブは ver:2（古いセーブは migrateSave で移行）

- 入口の10%は塔を置けない: 道の入口から全長の10%（PAD_LOCK）に一番近い置き場は置けない（game.js の lockInfo。道に赤い帯、置き場は赤い×）。チュートリアル・全ステージ共通
- チュートリアル1・2の背景・置き場はステージ1と同じ（STAGE1_BG・STAGE1_PADS・STAGE1_DRAWN_BASES）。ガイドが指す置き場2・4は動かしていない
- 確認用ページ `courses.html`（js/courses.js）: ゲームからは行けない。12コースの絵・場所と仕掛け（config.js の COURSE_INFO）・敵と数・前後の会話を、ゲームと同じデータから自動で並べる

- 傷んだ塔（art.js drawDamageFx）: 黒いひびはやめ、傷むほど絵がくすんで暗く（dullSprite を1回だけ作って重ねる）、石のかけらがぽろぽろ落ち土ぼこりが出る（時間から描く軽い処理）
- 敵の歩き（ENEMY_MOTION）: 歩くたびに左右にかたむき・着地でつぶれ伸びる。ウルフ=跳ねる、オーク/魔王=どっしり、ゴブリン=小走り。速さ・ゆれは1体ずつ違い、道の幅の中で左右にずらして（game.js の lat）固まりに見えないようにする

- 砦の門（config.js の GATE）: 道の終点の手前 GATE.back px が門。敵は門まで歩き、中に吸い込まれて消える（城の上は歩かない）。門が揺れて赤く光り、「−n」が飛び、HUDの❤も1体ずつ減る（art.js の leakQueue。game.js の leak イベントに gx/gy/enemy を持たせている）。背景の絵がないステージは art.js drawCastleGate で砦を描く。敵は y の小さい順（奥から）に描いて手前が前に出る。道の幅の中での左右ずらしは黄金比で均等に散らす

- ステージ7の門は背景の絵に描いてある（gateArt: 'drawn'。道の終点の手前 GATE.back px が門で、赤いアーチと「−n」だけ上に出す）
- ステージ9の門も背景の絵に描いてある（gateArt: 'drawn'。右下の陣の柵の門。道の終点の手前 GATE.back px が門で、赤いアーチと「−n」だけ上に出す）。背景 stage9-bg.png は960×540の軽いWebP

- エンディング: ステージ10で魔王を倒して突入の場面（CHARGE）のあと、暗転→場面1（魔王の城の背景を暗く。せりふはSTORY.stage10.after）→場面2・3（ステージ1の背景を夕焼け色に）→スタッフロール→「おしまい」→タップでタイトルへ。文は js/story.js の ENDING に1か所に集約、背景の暗さ・色・暗転秒・流れる速さは config.js の ENDING_VIEW、描画は art.drawEndingScene / drawCredits、進行は main.js の startEnding。絵は既存の背景の使い回し。?test=1 のステージ選択画面に「エンディングだけ見る」ボタン

- 会話の顔のカットイン: 会話の枠の横に話す人の顔（images/face-*-s.png。FACE_ART、config.js）。味方は左、魔王は右（左右反転で内側向き）。人が変わるとすっと入り、同じ人が続けばそのまま。「魔王（声）」は黒い影。DOM（#face-left/#face-right）で main.js の showFace が出す。軽い版は `python3 tools/make-light-images.py`（要Pillow）で作る
- タイトルの絵: images/title-bg-s.png（TITLE_ART、config.js）をゆっくりズーム（art.drawTitleScene）。文字は城をよけて右上の空に。読めるまでは従来のプログラム描き（drawTitleSceneFallback）

- ストーリーの挿絵（config.js の SCENE_ART、images/scene-*-s.png の軽いWebP。`python3 tools/make-light-images.py` で作る）: 会話の後ろに画面いっぱい（#illust。枠のうしろは #shade で暗くする）。切り替えは暗転→明転（CUTSCENE.fade）。1=チュートリアル2で魔王が見えたあと、2=その暗転のあと、3=ステージ4クリア後（story.js の afterScene / afterDarkScene）。1〜3はクリアのたびに毎回（スキップを押すと残りの挿絵の場面ごと飛ばす）。4=突入のあと（新せりふ「みんな、続け！」）・5=エンディング場面2・3の背景は毎回（ENDING.scenes の bg=charge/return、ENDING_VIEW.bgs）。?test=1 のステージ選択に「挿絵の場面だけ見る」ボタン（previewScenes）

- BGM（js/bgm.js・js/music.js。曲の中身は config.js の BGM_TRACKS、音量などは BGM）: 効果音と同じく Web Audio でその場で合成（音声ファイルなし）。4曲=タイトル/ステージ/最後の波(ステージ10は魔王戦)=緊張/エンディング。場面の判定は main.js の sceneMusic。曲が変わるときは前の曲をゆっくり小さくしながら次をゆっくり大きく（BGM.fadeOut/fadeIn）。音は効果音の master を通るのでミュートボタンで一緒に消える（設定は既存の localStorage）。スマホは最初のタップで鳴り始める（sound.unlock）。軽さ=音符を少し先まで予約するだけ・ミュート中と画面が隠れている間は鳴らさない。曲データの書き方は config.js の BGM_TRACKS のコメント
- 必殺魔法の演出（強さ=ULTIMATE は変えず見た目と音だけ。数値は config.js の ULT_FX）: 発動で画面が真っ白→0.5秒スロー（main.js の slowLeft）→空から光の柱→衝撃波→敵がいつもの約1.9倍の距離で吹き飛ぶ（kill イベントの ult=true）→「○体撃破！」（game.js の ultDone イベント）。満タンでボタンが光って「満タン！」の札と音（gaugeFull）。描画は art.js の drawUltFx

- itch.io 公開（release/ 、tools/build-itch.py、tools/check-itch.mjs。説明は release/README.md）: `python3 tools/build-itch.py` で release/mamono-itch.zip（一番上に index.html、軽い絵だけ・テスト/layout/courses を除く）を作り、`node tools/check-itch.mjs` で itch.io の埋め込み(iframe・別origin)を真似てはみ出し・全画面・音・セーブを実ブラウザで確かめる（`--shots` でスクショも撮り直す）。ゲームを直したら zip も作り直す。全画面が許されていない埋め込みでは ⛶ を隠す（main.js）。

## 構成（ビルド不要・静的ファイル）
- `index.html` / `style.css` : 画面、縦向き警告。塔ボタンは地図に重ねない（横長の窓=地図の右に縦並び、縦長・細い窓=地図の下に横並び。どちらも全体を縮めて窓に収める）
- `js/config.js` : 数値データ（タワー、敵、ステージ、道）。バランス調整はここだけ
- `js/game.js` : ゲームロジック（描画に依存しない。Nodeでテスト可能）
- `js/story.js` : 会話文（ここだけ書き換えればよい）
- `js/tutorial.js` : チュートリアルの案内（光らせる場所と短い説明の判定）
- `js/campaign.js` : 遊ぶ順番・セーブ移行
- `js/bgm.js` / `js/music.js` : BGM（music.js は曲データを読むだけでNodeでテストできる）
- `js/art.js` : **絵の差し替え口**。描画はすべてここ。画像に替えるときはこのファイルだけ変更
- `courses.html` / `js/courses.js` : 作る人用のコース一覧ページ
- `js/main.js` : 入力、ループ、UI、セーブ
- `test/test.mjs` : ロジックの自動テスト（`node test/test.mjs`）
- `test/smoke.mjs` / `test/smoke.html` : 実ブラウザ(chromium)で12コースを実際に始めてエラーを調べる（`node test/smoke.mjs`。画面側の消し忘れはロジックのテストでは見つからない）

## ルール
- ロジック(game.js)から描画・DOMを呼ばない。見た目は art.js のみ。
- 数値は config.js に置き、コードに直書きしない。
- 動かす: `python3 -m http.server` で開く（ES modulesのため file:// 不可）。
- 変更後は `node test/test.mjs` を通す。`node test/smoke.mjs` も通す。
- 作業報告には「作ったこと・確かめた結果・できなかったこと・遊んで確かめてほしいところ」を書く。
