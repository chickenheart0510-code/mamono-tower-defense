// 数値データはすべてここ。バランス調整はこのファイルだけで行う。
export const WIDTH = 960;
export const HEIGHT = 540;

// 敵が歩く道（折れ線）
export const PATH = [
  [-20, 100], [200, 100], [200, 420], [480, 420],
  [480, 150], [760, 150], [760, 400], [980, 400],
];
export const PATH_WIDTH = 44;
// ステージ1の背景の絵（images/stage1-bg.png, 1344x756 を 960x540 に縮めて使う）
// ストーリーの挿絵（軽い版 scene-*-s.png。tools/make-light-images.py で作る）。会話の後ろに画面いっぱいに出す。切り替えは CUTSCENE.fade 秒で暗転→明転
export const SCENE_ART = {
  departure: { src: 'images/scene-1-departure-s.png' }, helmet: { src: 'images/scene-2-helmet-s.png' }, sword: { src: 'images/scene-3-sword-s.png' },
  charge: { src: 'images/scene-4-charge-s.png' }, return: { src: 'images/scene-5-return-s.png' },
};
export const STAGE1_BG = 'images/stage1-bg.png';
// ステージ2〜6・8〜10の背景の絵（1344x756 の絵を 960x540 に縮めて使う）
const bgOf = n => `images/stage${n}-bg.png`;

// タワーを置ける場所
export const PADS = [
  [120, 190], [280, 190], [280, 320], [120, 330], [340, 350], [340, 490],
  [400, 250], [560, 250], [560, 330], [620, 70], [620, 230], [680, 300],
  [860, 300], [860, 490], [680, 470],
];

// ステージ1の置き場。絵の土台に合わせ、右の2か所だけ PADS から動かした（番号は PADS と同じ）
//  [860,300]→[840,250] 絵の土台に合わせた / [860,490]→[800,490] 絵では崖と壁なので近くの草地へ（石の土台は背景から切り取って art.js が貼る）
export const STAGE1_PADS = PADS.map((p, i) => (i === 12 ? [840, 250] : i === 13 ? [800, 490] : p));
export const STAGE1_DRAWN_BASES = [13]; // 絵に土台がなく、背景の別の土台を切り取って貼る置き場の番号
// 貼る土台の切り取り範囲（背景の絵 1344x756 の中。右上の土台の中心(1176,351)・影を含む正方形）
export const BASE_CUT = { sx: 1138, sy: 314, size: 76 };

export const TOWERS = {
  archer: {
    name: '弓兵の塔', cost: 55, range: 150, cooldown: 0.45, damage: 9,
    projSpeed: 520, splash: 0, knock: 0, slow: 0, slowTime: 0, color: '#3fae4f',
    desc: '速いが弱め',
  },
  mage: {
    name: '魔法の塔', cost: 115, range: 140, cooldown: 1.8, damage: 24,
    projSpeed: 300, splash: 75, knock: 45, slow: 0, slowTime: 0, color: '#9b4fd8',
    desc: '遅いが範囲攻撃・吹き飛ばし',
  },
  ice: {
    name: '氷の塔', cost: 90, range: 120, cooldown: 1.0, damage: 3,
    projSpeed: 380, splash: 55, knock: 0, slow: 0.5, slowTime: 2.2, color: '#4fb8e8',
    desc: '敵を遅くする',
  },
};

// 塔の強化（その場で Lv1→Lv3）。強化費 = 建設費 × costRatio[今のLv-1]、売ると（建設費＋強化費の合計）× sellRatio が戻る
// 倍率は Lv ごと。splash=爆発の広さ / knock=吹き飛ばし / damage=攻撃力 / range=射程 / rate=撃つ間隔(小さいほど速い) / size=見た目の大きさ
export const TOWER_UPGRADE = {
  maxLevel: 3,
  costRatio: [0.8, 1.2],
  sellRatio: 0.7,
  levels: [
    { splash: 1,    knock: 1,    damage: 1,    range: 1,    rate: 1,    size: 1 },
    { splash: 1.35, knock: 1.5,  damage: 1.5,  range: 1.1,  rate: 0.9,  size: 1.18 },
    { splash: 1.8,  knock: 2.2,  damage: 2.4,  range: 1.2,  rate: 0.8,  size: 1.38 },
  ],
  // 魔法の塔だけ爆発・吹き飛ばしが特に育つ（旧「進化」。Lv3が旧・星砕きの塔）。look=見た目の段(art.jsの魔法陣・王冠・玉の数)
  mage: [
    { splash: 1,    knock: 1,   damage: 1,    look: 0, name: '魔法の塔' },
    { splash: 1.4,  knock: 1.7, damage: 1.5,  look: 1, name: '大魔法の塔' },
    { splash: 1.9,  knock: 2.6, damage: 2.2,  look: 3, name: '星砕きの塔' },
  ],
};

export const ENEMIES = {
  goblin: { name: 'ゴブリン', hp: 26, speed: 64, gold: 4, gauge: 1, leak: 1, size: 11, color: '#6aa84f', fly: { dist: 210, up: 470, spin: 13 } },
  wolf:   { name: 'ウルフ',   hp: 16, speed: 110, gold: 4, gauge: 1, leak: 1, size: 10, color: '#8a8a8a', fly: { dist: 270, up: 500, spin: 15 } },
  orc:    { name: 'オーク',   hp: 170, speed: 46, gold: 7, gauge: 3, leak: 2, size: 16, color: '#a0522d', atk: 1.2, atkRange: 90, swing: 0.9, fly: { dist: 38, up: 210, spin: 2.5 } },
  swordorc: { name: '剣のオーク', hp: 280, speed: 50, gold: 10, gauge: 4, leak: 2, size: 17, rampDamp: 0.4, color: '#7a3a3a', atk: 2.5, atkRange: 95, swing: 0.8, knockMul: 0.5, fly: { dist: 30, up: 200, spin: 2.5 } },
  bat:    { name: 'コウモリ', hp: 14, speed: 92, gold: 4, gauge: 1, leak: 1, size: 9, rampDamp: 0.5, color: '#5a3a7a', air: true, fly: { dist: 260, up: 430, spin: 16 } },
  troll:  { name: 'トロル',   hp: 320, speed: 40, gold: 14, gauge: 5, leak: 2, size: 21, rampDamp: 0.4, color: '#4f7a8a', atk: 4, atkRange: 105, swing: 1.1, knockMul: 0.35, fly: { dist: 18, up: 140, spin: 1.5 } },
  boss:   { name: '魔王',     hp: 1500, speed: 28, gold: 100, gauge: 20, leak: 20, size: 28, color: '#7a1fa2', boss: true, atk: 25, atkRange: 120, swing: 1.3, fly: { dist: 0, up: 0, spin: 0 } },
};

// air=空を飛ぶ敵（弓兵の塔だけが撃てる。魔法・氷の塔の弾や爆発は当たらない。天罰と必殺魔法は当たる）。AIR_ALT=飛んでいる高さ(px)
// knockMul=吹き飛びにくさ（省略=1。小さいほど飛ばない）/ rampDamp=波が進んでも硬くなりすぎない（hp倍率の増え分にかける割合。省略=1）
export const AIR_ALT = 26;

// 見た目の動き。swing=腕を振り下ろす周期(秒)、fly=倒れたときの飛び方(dist=飛距離px・up=初速・spin=回転)。軽い敵ほど遠くへ、重いと近く
// SWING_HIT: 振りの何割で当たるか。BODY_MAX: 同時に飛ぶ死体の上限（スマホで重くならないように）
export const SWING_HIT = 0.45;
export const BODY_MAX = 36;

// 後半(fromWave番目以降)のオークは重くて吹き飛びにくく(knock=飛距離の倍率)、1体は柔らかく(hp倍)、そのぶん数を増やす(1/hp倍)。
// 全体の硬さは変えずに「押し返し続ける」ではなく「その場でまとめてなぎ倒す」形にする
export const ORC_SWARM = { fromWave: 5, hp: 0.6, knock: 0.3 };

// 砦の門。道の終点（画面のはし）の手前 back px が門。敵は門まで来たら中に入って消え、ライフが減る（城の絵の上は歩かない）
// enter=門に吸い込まれる秒数 / queue=同時に着いたときの演出をずらす間隔(秒) / shake=門の揺れと赤い光の長さ(秒)
export const GATE = { back: 88, enter: 0.3, queue: 0.09, queueMax: 1.2, shake: 0.4, merge: 0.6 }; // merge=この秒数以内に続けて着いた「−n」は1つにまとめる

// 塔の耐久。atk を持つ敵(オーク・魔王)だけが、歩きながら射程内の塔を殴る（足は止めない）
export const TOWER_HP = {
  hp: 250,
  warnRatio: 0.35,   // この割合を切るとひび割れ＋警告音
  repairCost: 0.2,    // 全回復の修理費 = 建設費 × この値（壊れた塔・傷んだ塔は減った分だけ）
};

// 修理: 押すと始まり、完了までその塔は撃てない。オークに殴られている最中は始められない
export const REPAIR = {
  time: 3,            // 修理にかかる秒数
  hitLock: 0.8,       // 最後に殴られてからこの秒数は修理できない
};

// 難しさ。count=敵の数の倍率（中心）、hp=1体の硬さ、speed=足の速さ。出現の間隔は count で詰めるので、時間の長さは変わらない
// ramp/hpRamp=ウェーブが進むほど数/硬さが増える割合(鬼は序盤は耐えられ、後半ほど大群になる)。gold=敵を倒したときのお金の倍率、startGold=最初のお金への上乗せ（難しい分、多く来る敵からたくさん稼げる）
export const DIFFICULTY = {
  normal: { name: 'ふつう',     desc: '標準',                 count: 1,   hp: 1,    speed: 1, gold: 1, startGold: 0 },
  hard:   { name: 'むずかしい', desc: '敵の数と強さが約1.5倍', count: 1.5, hp: 1.36,  speed: 1.05, gold: 1, startGold: 0 },
  oni:    { name: '鬼',         desc: '大群が超高速で押し寄せ、抜けてくる',     count: 1.3, hp: 1.37, ramp: 0.06, hpRamp: 0.02,   speed: 1.15, bossHp: 1.2, hordeHp: 1.2, hordeCount: 1.8, gold: 1.5, startGold: 100, atk: 0.6 },
};
// atk=オーク・魔王が塔を殴る強さの倍率（省略=1）
export const DIFFICULTY_ORDER = ['normal', 'hard', 'oni'];
// 鬼だけ、最後のウェーブ(w=9)を特に強くする。うまく遊んでも数体は抜けてくる山場にする
export const ONI_FINAL = { wave: 9, count: 0.87, hp: 1.12, speed: 1.0 };
export const GAP_MIN_ABS = 0.08; // 大群でも出現間隔はこれ以下にしない

// 吹き飛ばしの手詰まり防止: 続けて飛ばされるほど飛距離が 1/(1+per×疲れ) に縮む。疲れは1発で+1、毎秒 recover ずつ回復
export const KNOCK_RESIST = { per: 0.25, recover: 0.5 };

export const ULTIMATE = {
  max: 100, passivePerSec: 0.3, damage: 120, bossDamage: 300, knock: 140,
};
// 必殺魔法の見た目だけの数値（強さ=ULTIMATE は変えない）。
// slowTime=スローの長さ(実時間の秒)、slowScale=その間の時間の進む速さ、flashDecay=白い閃光が消える速さ(毎秒)、
// pillars=空から落ちる光の柱の数、pillarFall=柱が落ちきるまで(演出の秒)、pillarLife=柱が消えるまで、waveLife/waveR=衝撃波が広がる時間と大きさ、
// flyDist/flyUp=吹き飛びの距離・高さの倍率（いつもより大きく）、bannerDelay/bannerLife/bannerSize=「○体撃破！」を出すまで・出ている長さ・文字の大きさ
export const ULT_FX = {
  slowTime: 0.5, slowScale: 0.3, flashDecay: 2.2,
  pillars: 7, pillarFall: 0.12, pillarLife: 0.9, pillarWidth: 84, waveLife: 0.85, waveR: 980,
  flyDist: 1.9, flyUp: 1.45, bannerDelay: 0.55, bannerLife: 2.1, bannerSize: 84,
};

// 天罰タップ: 何もない地面をタップで雷、長押しして離すと隕石。魔力を使う（時間と撃破で回復）
// delay=着弾までの遅れ（先読みが要る）、radius=爆発の広さ、knock=吹き飛ばし距離(道に沿って)
export const STRIKE = {
  // たまに使う切り札: 雷は満タンで2発、隕石は1発。自然回復はゆっくり、ふつうの撃破では回復しない（ボスだけ回復）
  manaMax: 100, manaStart: 100, regenPerSec: 1.25, killRegen: 0, bossKillRegen: 10,
  holdTime: 0.45,   // この秒数以上押し続けると隕石
  // 押し間違い防止: 置き場・塔のまわりは雷を撃たない（置き場の中心から 左右 safeX / 上 safeUp（塔の背たけ）/ 下 safeDown px）
  safeX: 46, safeUp: 70, safeDown: 40,
  bolt:   { cost: 40, delay: 0.25, radius: 62,  damage: 55,  bossDamage: 55,  knock: 70 },
  meteor: { cost: 100, delay: 0.7,  radius: 140, damage: 190, bossDamage: 200, knock: 190 },
};

// ウェーブ制: 敵の群れ(ウェーブ)が全滅するか抜けたら休憩。休憩中は修理・強化の時間。
// rest=休憩の秒数、spawnScale=1つの波の出現時間の縮め率（波ごとに休むので詰めて1ステージを約5〜6分に）、firstDelay=最初の群れまでの秒数、bonusPerSec=「次の波を呼ぶ」で残り1秒あたりもらえるお金、restManaMult=休憩中の魔力回復の倍率
export const WAVES = { rest: 6, spawnScale: 0.5, firstDelay: 4, bonusPerSec: 3, restManaMult: 2 };

export const START = { gold: 175, lives: 20 };
// 入口の置けない範囲。道の入口から全長の ratio までは塔を置けない。置き場が「その範囲の道に一番近い」(slack=ゆるし px)ものを置けなくする
export const PAD_LOCK = { ratio: 0.1, slack: 12 };

// 各ステージの道・置き場・敵の出方。ステージ1は従来どおり
export const WAVE = { baseCount: 16, countPerWave: 9, hpPerWave: 0.2, hpQuad: 0.13, speedPerWave: 0.065, gapStart: 0.6, gapStep: 0.035, gapMin: 0.2 };
export const HORDE = { t: 245, count: 14, gap: 0.5, hpMult: 3.2, speedMult: 1.3 }; // ボス前の強敵団体
export const BOSS_TIME = 262;

// w=ウェーブ番号(0〜9), i=その中の何番目か → 敵の種類
const mix1 = (w, i) => {
  let type = 'goblin';
  if (w >= 2 && i % 4 === 3) type = 'wolf';
  if (w >= 3 && i % 6 === 5) type = 'orc';
  if (w >= 6 && i % 3 === 2) type = 'orc';
  if (w >= 8 && i % 2 === 1) type = 'orc';
  return type;
};
// ステージ2 谷: 二股の道。ゴブリン中心にウルフとオークが少し
const mix2 = (w, i) => {
  let type = 'goblin';
  if (w >= 1 && i % 5 === 4) type = 'wolf';
  if (w >= 3 && i % 6 === 5) type = 'orc';
  if (w >= 6 && i % 3 === 2) type = 'orc';
  return type;
};
// ステージ3 森: 足の速いウルフの群れ
const mix3 = (w, i) => {
  let type = 'goblin';
  if (i % 2 === 1) type = 'wolf';
  if (w >= 4 && i % 3 === 0) type = 'wolf';
  if (w >= 4 && i % 8 === 7) type = 'orc';
  if (w >= 7 && i % 5 === 4) type = 'orc';
  return type;
};
// ステージ4 剣のオーク: 剣を持った強いオークがまじる
const mix4 = (w, i) => {
  let type = 'goblin';
  if (w >= 1 && i % 5 === 4) type = 'wolf';
  if (w >= 2 && i % 4 === 3) type = 'orc';
  if (w >= 3 && i % 9 === 8) type = 'swordorc';
  if (w >= 6 && i % 6 === 5) type = 'swordorc';
  if (w >= 8 && i % 4 === 1) type = 'orc';
  return type;
};
// ステージ5 夜: 空を飛ぶコウモリ（弓兵の塔だけが撃てる）
const mix5 = (w, i) => {
  let type = 'goblin';
  if (i % 8 === 7) type = 'bat';
  if (w >= 1 && i % 5 === 4) type = 'bat';
  if (w >= 3 && i % 5 === 1) type = 'bat';
  if (w >= 6 && i % 10 === 9) type = 'orc';
  if (w >= 5 && i % 5 === 0) type = 'wolf';
  if (w >= 7 && i % 4 === 0) type = 'bat';
  return type;
};
// ステージ6 村: 二か所から来る。ウルフとゴブリン中心
const mix6 = (w, i) => {
  let type = 'goblin';
  if (w >= 1 && i % 3 === 1) type = 'wolf';
  if (w >= 5 && i % 10 === 9) type = 'orc';
  if (w >= 7 && i % 6 === 5) type = 'orc';
  return type;
};
// ステージ7 峠: 新しい強い敵トロル
const mix7 = (w, i) => {
  let type = 'goblin';
  if (w >= 1 && i % 5 === 4) type = 'wolf';
  if (w >= 3 && i % 4 === 3) type = 'orc';
  if (w >= 2 && i % 11 === 10) type = 'troll';
  if (w >= 5 && i % 7 === 6) type = 'troll';
  if (w >= 8 && i % 4 === 2) type = 'troll';
  return type;
};
// ステージ8 魔王城への道: なんでも来る行軍
const mix8 = (w, i) => {
  let type = 'goblin';
  if (w >= 2 && i % 4 === 3) type = 'wolf';
  if (w >= 3 && i % 6 === 5) type = 'orc';
  if (w >= 4 && i % 9 === 8) type = 'swordorc';
  if (w >= 5 && i % 7 === 6) type = 'bat';
  if (w >= 6 && i % 3 === 2) type = 'orc';
  if (w >= 7 && i % 8 === 7) type = 'troll';
  if (w >= 8 && i % 2 === 1) type = 'orc';
  return type;
};
// ステージ9 城門: これまでで一番の大群
const mix9 = (w, i) => {
  let type = 'goblin';
  if (i % 3 === 1) type = 'wolf';
  if (w >= 2 && i % 6 === 5) type = 'orc';
  if (w >= 3 && i % 9 === 8) type = 'swordorc';
  if (w >= 4 && i % 7 === 3) type = 'bat';
  if (w >= 5 && i % 4 === 3) type = 'orc';
  if (w >= 6 && i % 11 === 10) type = 'troll';
  if (w >= 8 && i % 2 === 1) type = 'orc';
  return type;
};
// ステージ10 魔王の城: のっしのっしと重いオークの行進（旧ステージ3）にトロル
const mix10 = (w, i) => {
  let type = 'goblin';
  if (w >= 1 && i % 5 === 4) type = 'wolf';
  if (w >= 1 && i % 4 === 3) type = 'orc';
  if (w >= 4 && i % 2 === 1) type = 'orc';
  if (w >= 7 && i % 3 !== 0) type = 'orc';
  if (w >= 5 && i % 10 === 9) type = 'troll';
  return type;
};

// 場所ごとの色と飾り。ground=地面 / road=道 / edge=道のふち / deco=飾り(tree,rock,star,house,spike,banner) / dark=暗さ(0〜1)
export const THEMES = {
  fort:    { ground: '#2f5d34', road: '#c9a56a', edge: '#8b6b3e', deco: 'tree', dark: 0 },
  valley:  { ground: '#5a6b3a', road: '#c8b27c', edge: '#8a7448', deco: 'rock', dark: 0 },
  forest:  { ground: '#1f4a2a', road: '#b8975a', edge: '#6e5430', deco: 'tree', dark: 0.12 },
  hill:    { ground: '#6b6a3a', road: '#c9a56a', edge: '#8b6b3e', deco: 'rock', dark: 0 },
  night:   { ground: '#1d3330', road: '#8c8a9a', edge: '#4c4a5c', deco: 'star', dark: 0.38 },
  village: { ground: '#4f7a3a', road: '#d3b97e', edge: '#9a7e4a', deco: 'house', dark: 0 },
  pass:    { ground: '#5d5a52', road: '#b49a78', edge: '#7a6648', deco: 'rock', dark: 0.08 },
  dusk:    { ground: '#45403a', road: '#a8896a', edge: '#6a4e3a', deco: 'spike', dark: 0.22 },
  gate:    { ground: '#3a3438', road: '#9a8068', edge: '#5e4636', deco: 'spike', dark: 0.3 },
  castle:  { ground: '#2c2230', road: '#8a6a6a', edge: '#4e2e3a', deco: 'banner', dark: 0.4 },
};

// pads は道から離れた置き場。2本以上の道(paths)があるステージは、敵が交互にそれぞれの道から来る（lane）
export const STAGE_DEFS = [
  { name: 'ステージ1 はじまりの街道', theme: 'fort', bg: STAGE1_BG, drawnBases: STAGE1_DRAWN_BASES, path: PATH, pads: STAGE1_PADS, mix: mix1, hpScale: 1, countScale: 1, oniHp: 1,
    horde: { ...HORDE, type: 'orc' }, boss: false },
  { name: 'ステージ2 谷の二股道', theme: 'valley', bg: bgOf(2),
    paths: [
      [[-20, 300], [200, 300], [200, 140], [560, 140], [560, 300], [760, 300], [760, 200], [980, 200]],
      [[-20, 300], [200, 300], [200, 420], [560, 420], [560, 300], [760, 300], [760, 200], [980, 200]],
    ],
    pads: [[670, 220], [120, 240], [830, 260], [470, 330], [260, 320], [430, 200], [120, 360], [670, 360], [270, 240], [830, 140], [500, 230], [810, 330], [320, 360], [620, 410], [330, 200], [385, 82]], // [385,82]は絵にだけある石の土台
    mix: mix2, hpScale: 0.8, countScale: 0.85, oniHp: 0.9,
    horde: { ...HORDE, type: 'goblin', count: 40, gap: 0.25, hpMult: 3.2, speedMult: 1.2 }, boss: false },
  {
    name: 'ステージ3 ウルフの森', theme: 'forest', bg: bgOf(3),
    path: [
      [-20, 440], [160, 440], [160, 130], [400, 130], [400, 390], [640, 390],
      [640, 130], [800, 130], [800, 330], [980, 330],
    ],
    pads: [
      [80, 330], [80, 200], [260, 250], [270, 400], [330, 60], [480, 250], [520, 140],
      [520, 480], [740, 250], [720, 460], [720, 60], [880, 220], [880, 440], [60, 80], [326, 415], [565, 327], // [326,415][565,327]は絵にだけある石の土台
    ],
    mix: mix3, hpScale: 0.85, countScale: 0.85, oniHp: 0.8,
    horde: { ...HORDE, type: 'wolf', count: 30, gap: 0.3, hpMult: 3.4, speedMult: 1.25 }, boss: false,
  },
  { name: 'ステージ4 剣のオークの丘', theme: 'hill', bg: bgOf(4), drawnBases: [10], baseCut: { sx: 998, sy: 204, size: 76 }, // 入口すぐ下の置き場[100,170]と入口近くの置き場[190,160]は消した（絵の土台も消した。番号がずれたので土台貼りは10）
    path: [[-20, 80], [300, 80], [300, 260], [100, 260], [100, 420], [620, 420], [620, 230], [980, 230]],
    pads: [[210, 350], [510, 340], [740, 290], [280, 350], [740, 173], [680, 330], [350, 360], [360, 140], [40, 350], [560, 290], [840, 370], [238, 202]],
    mix: mix4, hpScale: 0.8, countScale: 0.8, oniHp: 1.05,
    horde: { ...HORDE, type: 'swordorc', count: 9, gap: 0.8, hpMult: 2.4, speedMult: 1.15 }, boss: false },
  { name: 'ステージ5 夜の見張り道', theme: 'night', bg: bgOf(5), // 右下はしの置き場[850,410]は道から遠くて届かないので消した（土台貼りも不要になった）
    path: [[-20, 270], [160, 270], [160, 110], [420, 110], [420, 410], [680, 410], [680, 248], [958, 248]], // 終点は絵の陣（右のたき火と柵）。門は柵の入口あたり
    pads: [[290, 170], [550, 350], [770, 200], [100, 180], [350, 230], [610, 290], [808, 310], [480, 310], [220, 200], [550, 470], [30, 210], [480, 210], [740, 310]],
    mix: mix5, hpScale: 0.55, countScale: 0.85, oniHp: 1.15,
    horde: { ...HORDE, type: 'bat', count: 30, gap: 0.3, hpMult: 3.2, speedMult: 1.2 }, boss: false },
  { name: 'ステージ6 麓の村', theme: 'village', bg: bgOf(6), startGold: 450,
    paths: [
      [[-20, 110], [560, 110], [560, 230], [780, 230], [780, 170], [980, 170]],
      [[140, 560], [140, 400], [560, 400], [560, 330], [980, 330]],
    ],
    pads: [[830, 260], [520, 280], [450, 170], [210, 340], [110, 170], [900, 240], [470, 330], [660, 160], [350, 170], [660, 390], [80, 410], [180, 170], [320, 330], [620, 100], [610, 440]],
    mix: mix6, hpScale: 0.55, countScale: 0.9, oniHp: 1.15,
    horde: { ...HORDE, type: 'wolf', count: 34, gap: 0.3, hpMult: 3.2, speedMult: 1.25 }, boss: false },
  { name: 'ステージ7 巨人の峠', theme: 'pass', bg: bgOf(7), gateArt: 'drawn', // 門は絵に描いてある（右上の陣の柵のすき間）。赤いアーチと「−n」だけその上に出す
    path: [[-20, 450], [860, 450], [860, 330], [60, 330], [60, 210], [700, 210], [700, 90], [760, 66], [900, 66]], // 陣に近づくのは最後の道だけ。終点の手前 GATE.back px（812,66）が絵の門
    pads: [[120, 150], [210, 150], [600, 150], [780, 150], [210, 270], [300, 270], [390, 270], [480, 270], [900, 280], [390, 390], [480, 390], [570, 390], [660, 390]], // 右上はしの置き場[900,150]は道から遠くて届かないので消した（絵の土台も消した。番号がずれたが土台貼りは使っていない）
    mix: mix7, hpScale: 0.85, countScale: 0.75, oniHp: 1.1,
    horde: { ...HORDE, type: 'troll', count: 9, gap: 0.8, hpMult: 2.2, speedMult: 1.15 }, boss: false },
  { name: 'ステージ8 魔王城への道', theme: 'dusk', bg: bgOf(8), startGold: 220,
    path: [[-20, 270], [200, 270], [300, 120], [480, 120], [580, 420], [760, 420], [820, 270], [980, 270]],
    pads: [[660, 330], [380, 210], [120, 210], [850, 350], [450, 210], [190, 180], [600, 290], [730, 330], [300, 220], [920, 340], [110, 330], [490, 330], [560, 180], [830, 210]],
    mix: mix8, hpScale: 0.85, countScale: 0.75, oniHp: 1.1,
    horde: { ...HORDE, type: 'orc', count: 20, hpMult: 3.4, speedMult: 1.25 }, boss: false },
  { name: 'ステージ9 城門前', theme: 'gate', bg: bgOf(9), startGold: 250, gateArt: 'drawn', // 門は絵に描いてある（右下の陣の柵の門）。赤いアーチと「−n」だけその上に出す
    path: [[-20, 270], [330, 270], [330, 130], [640, 130], [640, 410], [896, 410]], // 終点の手前 GATE.back px（808,410）が絵の門
    pads: [[210, 200], [530, 210], [760, 340], [390, 210], [110, 210], [700, 300], [830, 350], [460, 190], [580, 260], [270, 160], [110, 330], [540, 70], [580, 340], [240, 330], [700, 130]], // [700,130]は絵にだけある石の土台。右下はしの置き場[900,350]は道から遠くて届かないので消した（絵の土台も消した）
    mix: mix9, hpScale: 0.75, countScale: 0.85, oniHp: 1.1,
    horde: { ...HORDE, type: 'orc', count: 26, gap: 0.4, hpMult: 3.4, speedMult: 1.25 }, boss: false },
  {
    name: 'ステージ10 魔王の城', theme: 'castle', bg: bgOf(10),
    path: [
      [-20, 90], [860, 90], [860, 220], [100, 220], [100, 350], [860, 350], [860, 450], [980, 450],
    ],
    pads: [
      [200, 155], [380, 155], [560, 155], [740, 155], [930, 155],
      [220, 285], [400, 285], [580, 285], [760, 285], [30, 285],
      [220, 400], [400, 400], [580, 400], [760, 400],
    ],
    mix: mix10, hpScale: 0.95, countScale: 0.85, oniHp: 1.1,
    horde: { ...HORDE, type: 'orc', count: 20, hpMult: 3.4, speedMult: 1.25 }, boss: true, bossHp: 1.1,
  },
];

function makeStage(index, diffKey = 'normal') {
  const def = STAGE_DEFS[index];
  const D = { ...DIFFICULTY[diffKey] };
  if (diffKey === 'oni' && def.oniHp) D.hp *= def.oniHp; // 鬼はステージごとにさらに硬さを調整（ボスは別枠）
  const spawns = [];
  const paths = def.paths || [def.path], lanes = paths.length;
  for (let w = 0; w < 10; w++) {
    const start = 5 + w * 25;
    const F = diffKey === 'oni' && w === ONI_FINAL.wave ? ONI_FINAL : { count: 1, hp: 1, speed: 1 };
    const ramp = 1 + (D.ramp || 0) * w;
    const count = Math.round((WAVE.baseCount + w * WAVE.countPerWave) * D.count * ramp * def.countScale * F.count);
    const gap = Math.max(GAP_MIN_ABS, Math.max(WAVE.gapMin, WAVE.gapStart - w * WAVE.gapStep) / D.count);
    const speedMult = (1 + w * WAVE.speedPerWave) * D.speed * F.speed;
    const hpMult = (1 + w * WAVE.hpPerWave + w * w * WAVE.hpQuad) * D.hp * (1 + (D.hpRamp || 0) * w) * def.hpScale * F.hp;
    let extra = 0; // 柔らかくした分の追加オーク（端数は持ち越し）
    for (let i = 0; i < count; i++) {
      const type = def.mix(w, i), swarm = type === 'orc' && w >= ORC_SWARM.fromWave;
      const t = start + i * gap, rt = i * gap * WAVES.spawnScale;
      const hm = 1 + (hpMult - 1) * (ENEMIES[type].rampDamp ?? 1); // 大型の敵は後半でも極端に硬くしない
      const lane = i % lanes;
      spawns.push({ t, wave: w, rt, type, lane, hpMult: swarm ? hpMult * ORC_SWARM.hp : hm, speedMult, ...(swarm ? { knockMul: ORC_SWARM.knock } : {}) });
      if (swarm) {
        extra += 1 / ORC_SWARM.hp - 1;
        for (; extra >= 1; extra--) spawns.push({ t, wave: w, rt, type, lane, hpMult: hpMult * ORC_SWARM.hp, speedMult, knockMul: ORC_SWARM.knock });
      }
    }
  }
  const H = def.horde;
  const hc = D.hordeCount || D.count;
  const hordeCount = Math.round(H.count * hc);
  const hs = H.type === 'orc' ? ORC_SWARM.hp : 1; // 強敵団体もオークなら柔らかく数を増やす
  const hordeTotal = Math.round(hordeCount / hs);
  for (let i = 0; i < hordeTotal; i++) spawns.push({ t: H.t + i * H.gap / hc * hs, wave: 10, rt: i * H.gap / hc * hs * WAVES.spawnScale, type: H.type, lane: i % lanes, hpMult: H.hpMult * hs * (D.hordeHp || D.hp) * def.hpScale, speedMult: H.speedMult * D.speed, ...(hs < 1 ? { knockMul: ORC_SWARM.knock } : {}) });
  if (def.boss) spawns.push({ t: BOSS_TIME, wave: 11, rt: 0, type: 'boss', lane: 0, hpMult: (D.bossHp || D.hp) * def.bossHp }); // 魔王はステージ10だけ
  spawns.sort((a, b) => a.wave - b.wave || a.rt - b.rt);
  return { name: def.name, theme: def.theme, ...(def.bg ? { bg: def.bg, drawnBases: def.drawnBases || [], ...(def.baseCut ? { baseCut: def.baseCut } : {}), ...(def.bgDim ? { bgDim: def.bgDim } : {}), ...(def.gateArt ? { gateArt: def.gateArt } : {}) } : {}), path: paths[0], paths, pads: def.pads, spawns, waveCount: def.boss ? 12 : 11, ...(def.startGold ? { startGold: def.startGold } : {}), boss: !!def.boss };
}
export const STAGE_COUNT = STAGE_DEFS.length;
export const STAGES = STAGE_DEFS.map((_, i) => makeStage(i));
export const stageFor = (i, diffKey = 'normal') => makeStage(Math.min(Math.max(0, i), STAGE_COUNT - 1), diffKey);

// チュートリアル。難しさ選択なし・誰でもクリアできる強さ。道・置き場・背景の絵はステージ1と同じ。
// waves=波ごとの敵 [種類, 数]、gap=出現の間隔、hp=敵の硬さ、atkMul=オークが塔を殴る強さ（修理を体験できるよう強め）
// startGold/lives=最初のお金とライフ（多め）、rest=休憩秒数、firstDelay=最初の敵が来るまで、guide=js/tutorial.js のガイドの種類
export const TUTORIAL_DEFS = [
  { name: 'チュートリアル1 塔を置こう', guide: 'place', path: PATH, pads: STAGE1_PADS, bg: STAGE1_BG, drawnBases: STAGE1_DRAWN_BASES, startGold: 175, lives: 30, rest: 12, firstDelay: 14,
    hp: 0.8, gap: 2.2, waves: [[['goblin', 4]], [['goblin', 6]], [['goblin', 8]]] },
  { name: 'チュートリアル2 修理と強化', guide: 'repair', path: PATH, pads: STAGE1_PADS, bg: STAGE1_BG, drawnBases: STAGE1_DRAWN_BASES, startGold: 260, lives: 30, rest: 14, firstDelay: 14,
    hp: 0.7, gap: 2.4, atkMul: 14, waves: [[['goblin', 2], ['orc', 1]], [['goblin', 3], ['orc', 2]], [['goblin', 4], ['orc', 2]]] },
];

function makeTutorial(index) {
  const def = TUTORIAL_DEFS[index], spawns = [];
  def.waves.forEach((groups, w) => {
    const list = [];
    for (const [type, n] of groups) for (let k = 0; k < n; k++) list.push(type);
    // ゴブリンとオークを交互に混ぜる
    list.sort((a, b) => (a === 'orc') - (b === 'orc'));
    const mixed = [], orcs = list.filter(x => x === 'orc'), rest = list.filter(x => x !== 'orc');
    while (rest.length || orcs.length) { if (rest.length) mixed.push(rest.shift()); if (rest.length) mixed.push(rest.shift()); if (orcs.length) mixed.push(orcs.shift()); }
    mixed.forEach((type, i) => spawns.push({ t: w * 30 + i * def.gap, wave: w, rt: i * def.gap, type, hpMult: def.hp, speedMult: 1 }));
  });
  return { name: def.name, theme: 'fort', ...(def.bg ? { bg: def.bg, drawnBases: def.drawnBases || [] } : {}), path: def.path, paths: [def.path], pads: def.pads, spawns, waveCount: def.waves.length, tutorial: def.guide,
    startGold: def.startGold, lives: def.lives, rest: def.rest, firstDelay: def.firstDelay, atkMul: def.atkMul || 1 };
}
export const TUTORIAL_COUNT = TUTORIAL_DEFS.length;
export const tutorialFor = i => makeTutorial(Math.min(Math.max(0, i), TUTORIAL_COUNT - 1));

// チュートリアル2のあとの魔王の登場。walkTime秒かけて道の入口から全長のwalkTo割まで歩いて止まる（だんだん遅くなる）。fade=画面が暗くなる秒数、hold=止まってから会話までの間
export const CUTSCENE = { walkTime: 4, walkTo: 0.18, appear: 0.8, hold: 0.8, fade: 1.2 };
// 絵の読み込みを待つ最長の秒数（回線が弱くてもこれ以上は待たずに始める）
export const PRELOAD_TIMEOUT = 3;
// 絵の読み込みに失敗したとき、遊びながら裏で読み直す。max=最大の回数、base=最初の待ち秒（倍々に増やす）、cap=待ちの上限秒
export const IMAGE_RETRY = { max: 12, base: 1, cap: 20 };

// 遊ぶ順番（キャンペーン）。ステージを増やすときは、STAGE_DEFS に足してここに { id, stage: 番号 } を1行足し、会話は js/story.js に同じ id で足す。
// tutorial=TUTORIAL_DEFS の番号 / stage=STAGE_DEFS の番号。チュートリアルは難しさを選ばない
export const CAMPAIGN = [
  { id: 'tutorial1', tutorial: 0 },
  { id: 'tutorial2', tutorial: 1 },
  ...STAGE_DEFS.map((_, i) => ({ id: 'stage' + (i + 1), stage: i })),
];

// コース一覧ページ(courses.html)用の説明。id は CAMPAIGN と同じ。place=場所 / gimmick=仕掛け。ステージを増やしたらここにも足す
export const COURSE_INFO = {
  tutorial1: { place: '砦の前の街道', gimmick: '塔を置く練習（光る場所をタップ）。ゴブリンだけ' },
  tutorial2: { place: '砦の前の街道', gimmick: '塔の修理と強化の練習。オークが塔を殴る。最後に魔王が姿を見せる' },
  stage1: { place: '砦（はじまりの街道）', gimmick: 'くねくね曲がる一本道' },
  stage2: { place: '谷', gimmick: '道が二股（敵が左右に分かれて来る）' },
  stage3: { place: '森', gimmick: '足の速いウルフが大量に来る。氷で足止め' },
  stage4: { place: '丘', gimmick: '剣のオーク（塔を強く殴る）' },
  stage5: { place: '夜の見張り道', gimmick: '空を飛ぶコウモリ（撃てるのは弓兵の塔だけ）' },
  stage6: { place: '麓の村', gimmick: '2か所から敵が来る（道が2本）。最初のお金が多い' },
  stage7: { place: '峠', gimmick: '巨人トロル（大きくて硬い）' },
  stage8: { place: '魔王城への道', gimmick: '大群のオーク。お金は少なめ' },
  stage9: { place: '城門前', gimmick: '一番の大群' },
  stage10: { place: '魔王の城', gimmick: '長いジグザグ道。最後に魔王が登場（第12波）' },
};

// ステージ10で魔王を倒したあとの「兵隊たちが城へ突入する」場面。time=全体の秒数（数秒）、soldiers=兵隊の数
// エンディング（文は story.js の ENDING）。bgs=使い回す背景（dim=暗さ、tint=夕焼けの色の重ね）、fade=暗転・明転それぞれの秒、speed=スタッフロールの速さ(px/秒)、gap=行の間隔
export const ENDING_VIEW = {
  bgs: { castle: { src: 'images/stage10-bg.png', dim: 0.4 }, sunset: { src: STAGE1_BG, tint: 'rgba(255,95,20,0.55)', dim: 0.18 },
    charge: { src: SCENE_ART.charge.src, art: true }, return: { src: SCENE_ART.return.src, art: true } }, // art=挿絵（会話の枠のうしろを暗くする）
  fade: 1.6, speed: 38, gap: 34, finHold: 1.5,
};
export const CHARGE = { time: 5, soldiers: 22 };
export const CAMPAIGN_NAMES = CAMPAIGN.map(c => (c.tutorial != null ? TUTORIAL_DEFS[c.tutorial].name : STAGE_DEFS[c.stage].name));

// 音（すべてプログラムで合成。ファイルは使わない）
export const SOUND = {
  volume: 0.5,          // 全体音量
  comboWindow: 1.2,     // この秒数以内に倒し続けるとコンボ継続
  baseFreq: 330,        // コンボ0の撃破音の高さ(Hz)
  scale: [0, 2, 4, 7, 9], // ペンタトニックで上がっていく（半音単位）
  maxSteps: 15,         // 上がる段数の上限（約3オクターブ）
  maxVoices: 14,        // 同時に鳴らす音の上限（大量撃破でも割れない）
};

// 敵の絵（images/enemy-*.png は1024x1024の透明背景。余白を切って軽くした *-s.png を使う。右向き、左へ行くときは art.js が左右反転）
// k=絵の大きさ。ENEMIES の size に対する倍率（w=横幅基準 / h=高さ基準）。足もとは敵の足の位置（中心の下 size*0.95）にそろえる。
// 剣のオーク・トロルはオークの絵を色違いにしたもの。コウモリは絵がないのでプログラム描きのまま
export const ENEMY_ART = {
  goblin:   { src: 'images/enemy-goblin-s.png',     h: 3.0 },
  wolf:     { src: 'images/enemy-wolf-s.png',       w: 4.6 },
  orc:      { src: 'images/enemy-orc-s.png',        h: 3.2 },
  swordorc: { src: 'images/enemy-swordorc-s.png',   h: 3.2 },
  troll:    { src: 'images/enemy-troll-s.png',      h: 3.3 },
  boss:     { src: 'images/enemy-demon-king-s.png', h: 3.3 },
  // コウモリ: flap=はばたき（rate=速さ, amp=上下の伸び縮み）、glow=暗い夜の背景でも見えるよう、ふちをうっすら光らせる色
  bat:      { src: 'images/enemy-bat-s.png',        w: 3.6, flap: { rate: 2.6, amp: 0.16 }, glow: 'rgba(255,225,170,0.95)' },
};

// 壊れた塔のがれきの絵（元の images/rubble-*.png は1024x1024・まわり透明。box で余白を切って小さくした *-s.png を使う）。
// box=元の絵の中のがれきの範囲[左,上,右,下]（1024基準。-s.png はこの範囲だけ）。w=画面での横幅(px)。置き場の石の土台(約50px)から大きくはみ出さない幅にする
// glow=がれきのうっすらした光(RGB)。魔法の塔は紫が少なく弓兵と見分けにくいので紫に光らせる
export const RUBBLE_ART = {
  w: 54,
  archer: { src: 'images/rubble-archer-s.png', box: [70, 304, 948, 846] },
  ice:    { src: 'images/rubble-ice-s.png',    box: [90, 352, 934, 834] },
  mage:   { src: 'images/rubble-mage-s.png',   box: [72, 328, 934, 858], glow: '190,110,255' },
};

// 塔の絵（images/tower-*.png は1024x1024。軽くした 384x384 の *-s.png を使う）
// box=絵の中の塔の範囲[左,上,右,下]（1024基準）。h=画面での塔の高さ(px)、foot=足もとが置き場の中心より何px下か。
// 3つの塔の高さと足もとをここでそろえる（弓兵は絵が小さめ・足もとが上なのでboxで補正している）
export const TOWER_ART = {
  foot: 17,
  archer: { src: 'images/tower-archer-s.png', box: [296, 117, 788, 902], h: 66 },
  mage:   { src: 'images/tower-mage-s.png',   box: [270, 74, 758, 939],  h: 68 },
  ice:    { src: 'images/tower-ice-s.png',    box: [233, 52, 810, 942],  h: 66 },
};

// 敵の歩き方（見た目）。gait=歩きの1歩の速さ(大きいほど足が速い)、bob=上下のはね、squash=着地でつぶれる量、tilt=左右のかたむき、hop=ぴょんぴょん度(0〜1)
// 個体差 var=±の割合（速さ・ゆれがばらばらになる）。lat=道の幅の中での左右ずらし(px、体の大きさにかける)、spdVar=歩く速さの個体差
export const ENEMY_MOTION = {
  goblin: { gait: 1.5, bob: 2.2, squash: 0.10, tilt: 0.09, hop: 0.2 }, // ちょこちょこ小走り
  wolf:   { gait: 0.9, bob: 5.0, squash: 0.16, tilt: 0.05, hop: 1.0 }, // ぴょんぴょん跳ねる
  heavy:  { gait: 0.6, bob: 1.6, squash: 0.07, tilt: 0.045, hop: 0 },  // オーク・魔王・トロル: ゆっくりどっしり
  var: 0.18, lat: 1.0, latMax: 17, spdVar: 0.06,
};

// 会話の顔のカットイン（art ではなく main.js が DOM で出す）。src は余白を切った軽い版（tools/make-light-images.py）
// side: 'left'=味方（そのまま）/ 'right'=魔王（顔が内側を向くよう左右反転）。shadow: 声だけの場面（黒い影）
export const FACE_ART = {
  '主人公': { src: 'images/face-hero-s.png', side: 'left' },
  'ガルド隊長': { src: 'images/face-garud-s.png', side: 'left' },
  '弓兵': { src: 'images/face-archer-s.png', side: 'left' },
  '魔法使い': { src: 'images/face-mage-s.png', side: 'left' },
  '氷の術師': { src: 'images/face-ice-s.png', side: 'left' },
  '見張り': { src: 'images/face-lookout-s.png', side: 'left' },
  '魔王': { src: 'images/face-demonking-s.png', side: 'right' },
  '魔王（声）': { src: 'images/face-demonking-s.png', side: 'right', shadow: true },
};
// タイトルの絵（16:9）。zoom=ゆっくり近づく倍率の幅、period=行って戻る秒数、origin=近づく中心（画面の割合）
export const TITLE_ART = { src: 'images/title-bg-s.png', zoom: 0.09, period: 50, origin: [0.45, 0.6] };

// ---- BGM（プログラムで作る曲。音声ファイルは使わない）----
// volume=効果音(master)に対するBGMの音量（ひかえめ）、fadeOut/fadeIn=曲が変わるときにゆっくり小さく/大きくする秒、overlap=前の曲が小さくなり始めてから次の曲を入れ始めるまで
// ahead=何秒先まで音符を予約するか、tick=予約の見回り間隔(ms)、maxHits=1回の予約で鳴らす音の上限（スマホ対策）
export const BGM = { volume: 0.34, fadeOut: 1.8, fadeIn: 1.6, overlap: 0.7, ahead: 0.4, tick: 100 };
// 曲のかき方（js/music.js が読む）。
//  bpm / spb(1拍を何ステップに分けるか) / 1小節=4拍。root=基準のMIDI番号。
//  parts: 声ごとに { w:波形, v:音量, sh:音の高さのずらし(半音), a:立ち上がり秒, g:音の長さに対する鳴る割合, ring:鳴り続ける秒(ハープ/オルゴール風), lp:ローパス(Hz), notes:文字列 }
//  notes は空白区切り。数字=rootからの半音、"0+3+7"=和音、"."=休み、"-"=前の音をのばす。drums は k=バス s=スネア h=ハット K=k+h S=s+h
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const bars = a => a.join(' ');
// 低音の1小節ぶん: root r から、パターンを作る
const A_ = (r, p) => p.replace(/R/g, r).replace(/F/g, r + 7).replace(/O/g, r + 12);
const arp = (c, idx) => idx.map(i => c[i % 3] + 12 * Math.floor(i / 3)).join(' ');
export const BGM_TRACKS = {
  // タイトル: ゆったり勇ましい（ニ調ドリア、行進のようなリズム）
  title: (() => {
    const roots = [0, -4, -9, -2, 0, -4, -2, -5];
    const chords = ['0+3+7', '-4+0+3', '3+7+10', '-2+2+5', '0+3+7', '-4+0+3', '-2+2+5', '-5+-2+2'];
    return { bpm: 84, spb: 2, root: 50, vol: 1, parts: [
      { w: 'triangle', v: 0.55, sh: -12, g: 0.9, notes: bars(roots.map(r => A_(r, 'R - . . R - F -'))) },
      { w: 'sine', v: 0.2, sh: 0, a: 0.25, g: 1, notes: bars(chords.map(c => `${c} - - - - - - -`)) },
      { w: 'sawtooth', v: 0.16, sh: 12, a: 0.03, g: 0.92, lp: 2300, notes: bars([
        '7 - - - 10 - 12 -', '15 - - - 12 - 10 -', '12 - 15 - 19 - 17 -', '17 - - - 14 - 10 -',
        '12 - 14 - 15 - 19 -', '20 - - - 19 - 15 -', '22 - 21 - 19 - 17 -', '19 - 17 - 14 - 12 -']) },
    ], drums: bars(rep(8, i => i === 7 ? 'K . h . S . S S' : 'K . . h S . . h')), drumVol: 0.8 };
  })(),
  // ステージ: テンポのいい戦いの曲（イ短調、16分の刻み）
  battle: (() => {
    const roots = [0, -4, -7, -5, 0, -2, -4, -5];
    const chords = [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -1, 2], [0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]];
    return { bpm: 148, spb: 4, root: 57, vol: 1, parts: [
      { w: 'sawtooth', v: 0.34, sh: -12, g: 0.55, lp: 700, notes: bars(roots.map(r => A_(r, 'R . R . O . R . R . R . O . F .'))) },
      { w: 'triangle', v: 0.1, sh: 0, g: 0.5, notes: bars(chords.map(c => arp(c, [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 3]))) },
      { w: 'square', v: 0.09, sh: 12, a: 0.01, g: 0.7, lp: 3000, notes: bars([
        '12 . 12 . 15 . 14 12 . . 7 . 10 . 12 .', '15 . 15 . 17 . 15 12 . . 8 . 12 . 15 .',
        '12 . 8 . 12 . 17 . 15 . 12 . 8 . 5 .', '14 . 14 . 11 . 14 . 19 . . . 17 . 14 .',
        '12 . 15 . 19 . 15 12 . 19 . 22 . 19 . .', '17 . 14 . 10 . 14 . 17 . 22 . 17 . 14 .',
        '15 . 12 . 8 . 12 . 15 . 20 . 15 . 12 .', '14 . 11 . 14 . 19 . 23 . 19 . 17 . 14 .']) },
    ], drums: bars(rep(8, i => i === 3 || i === 7 ? 'K . h . S . h . K . S . S s S S' : 'K . h . S . h . K . h k S . h .')), drumVol: 1 };
  })(),
  // 最後の波・魔王戦: 緊張感（ミ、半音のぶつかり、速いギャロップ）
  tense: (() => {
    const roots = [0, 0, -4, -5, 0, 0, 1, -5];
    const chords = ['0+7+15', '0+7+15', '-4+3+7', '-5+2+5', '0+7+15', '0+7+15', '1+8+12', '-5+2+5'];
    return { bpm: 136, spb: 4, root: 52, vol: 1, parts: [
      { w: 'sawtooth', v: 0.34, sh: -12, g: 0.5, lp: 520, notes: bars(roots.map(r => A_(r, 'R R . R R . R . R R . R R . R .'))) },
      { w: 'sawtooth', v: 0.1, sh: 0, a: 0.5, g: 1, lp: 900, notes: bars(chords.map(c => `${c} - - - - - - - - - - - - - - -`)) },
      { w: 'square', v: 0.085, sh: 12, a: 0.01, g: 0.5, lp: 2400, notes: bars([
        '7 . . . 8 . 7 . . . 3 . . . . .', '7 . . . 8 . 7 . 10 . 8 . 7 . . .', '8 . . . 7 . 3 . . . 7 . 8 . . .', '7 . . . 6 . 5 . . . 2 . . . . .',
        '19 . . . 20 . 19 . . . 15 . . . . .', '19 . . . 20 . 19 . 22 . 20 . 19 . . .', '20 . . . 19 . 15 . . . 13 . 15 . 17 .', '19 . 18 . 17 . 14 . . . 14 . . . . .']) },
    ], drums: bars(rep(8, i => i === 7 ? 'K . k . S . S . K . S S S S S S' : 'K . k . S . . k K . k . S . S S')), drumVol: 1 };
  })(),
  // エンディング: やさしく少しさみしい（イ短調、オルゴールとハープ、ゆっくり）
  ending: (() => {
    const roots = [0, -4, -9, -5, 0, -7, -4, -5];
    const chords = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-5, -2, 2], [0, 3, 7], [-7, -4, 0], [-4, 0, 3], [-5, -1, 2]];
    const ar = c => [c[0], c[1], c[2], c[0] + 12, c[2], c[1], c[0] + 12, c[2]].join(' ');
    return { bpm: 62, spb: 2, root: 57, vol: 1, parts: [
      { w: 'sine', v: 0.5, sh: -12, a: 0.08, g: 1, notes: bars(roots.map(r => `${r} - - - - - - -`)) },
      { w: 'sine', v: 0.16, sh: 0, ring: 1.1, notes: bars(chords.map(ar)) },
      { w: 'triangle', v: 0.1, sh: 12, a: 0.03, ring: 1.6, notes: bars([
        '7 - - - 3 - 7 -', '8 - - - 7 - 3 -', '10 - 7 - 3 - 7 -', '7 - 5 - 2 - - -',
        '7 - - - 12 - 10 -', '12 - 8 - 7 - 5 -', '8 - - - 7 - 3 -', '11 - - - 7 - - -']) },
    ], drums: null, drumVol: 0 };
  })(),
};
// 場面→曲。ステージ中は通常の戦いの曲、最後の波(ステージ10は魔王戦)は緊張の曲
export const BGM_SCENES = { title: 'title', battle: 'battle', last: 'tense', ending: 'ending' };
