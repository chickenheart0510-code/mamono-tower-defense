// 数値データはすべてここ。バランス調整はこのファイルだけで行う。
export const WIDTH = 960;
export const HEIGHT = 540;

// 敵が歩く道（折れ線）
export const PATH = [
  [-20, 100], [200, 100], [200, 420], [480, 420],
  [480, 150], [760, 150], [760, 400], [980, 400],
];
export const PATH_WIDTH = 44;

// タワーを置ける場所
export const PADS = [
  [120, 190], [280, 190], [280, 320], [120, 330], [340, 350], [340, 490],
  [400, 250], [560, 250], [560, 330], [620, 70], [620, 230], [680, 300],
  [860, 300], [860, 490], [680, 470],
];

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
  boss:   { name: '魔王',     hp: 1500, speed: 28, gold: 100, gauge: 20, leak: 20, size: 28, color: '#7a1fa2', boss: true, atk: 25, atkRange: 120, swing: 1.3, fly: { dist: 0, up: 0, spin: 0 } },
};

// 見た目の動き。swing=腕を振り下ろす周期(秒)、fly=倒れたときの飛び方(dist=飛距離px・up=初速・spin=回転)。軽い敵ほど遠くへ、重いと近く
// SWING_HIT: 振りの何割で当たるか。BODY_MAX: 同時に飛ぶ死体の上限（スマホで重くならないように）
export const SWING_HIT = 0.45;
export const BODY_MAX = 36;

// 後半(fromWave番目以降)のオークは重くて吹き飛びにくく(knock=飛距離の倍率)、1体は柔らかく(hp倍)、そのぶん数を増やす(1/hp倍)。
// 全体の硬さは変えずに「押し返し続ける」ではなく「その場でまとめてなぎ倒す」形にする
export const ORC_SWARM = { fromWave: 5, hp: 0.6, knock: 0.3 };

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

// 天罰タップ: 何もない地面をタップで雷、長押しして離すと隕石。魔力を使う（時間と撃破で回復）
// delay=着弾までの遅れ（先読みが要る）、radius=爆発の広さ、knock=吹き飛ばし距離(道に沿って)
export const STRIKE = {
  // たまに使う切り札: 雷は満タンで2発、隕石は1発。自然回復はゆっくり、ふつうの撃破では回復しない（ボスだけ回復）
  manaMax: 100, manaStart: 100, regenPerSec: 1.25, killRegen: 0, bossKillRegen: 10,
  holdTime: 0.45,   // この秒数以上押し続けると隕石
  bolt:   { cost: 40, delay: 0.25, radius: 62,  damage: 55,  bossDamage: 55,  knock: 70 },
  meteor: { cost: 100, delay: 0.7,  radius: 140, damage: 190, bossDamage: 200, knock: 190 },
};

// ウェーブ制: 敵の群れ(ウェーブ)が全滅するか抜けたら休憩。休憩中は修理・強化の時間。
// rest=休憩の秒数、spawnScale=1つの波の出現時間の縮め率（波ごとに休むので詰めて1ステージを約5〜6分に）、firstDelay=最初の群れまでの秒数、bonusPerSec=「次の波を呼ぶ」で残り1秒あたりもらえるお金、restManaMult=休憩中の魔力回復の倍率
export const WAVES = { rest: 6, spawnScale: 0.5, firstDelay: 4, bonusPerSec: 3, restManaMult: 2 };

export const START = { gold: 175, lives: 20 };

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
// ステージ2: ウルフの谷。足の速いウルフが大量に走ってくる
const mix2 = (w, i) => {
  let type = 'goblin';
  if (w >= 0 && i % 2 === 1) type = 'wolf';
  if (w >= 4 && i % 3 === 0) type = 'wolf';
  if (w >= 4 && i % 8 === 7) type = 'orc';
  if (w >= 7 && i % 5 === 4) type = 'orc';
  return type;
};
// ステージ3: 魔王城への道。のっしのっしと重いオークの行進
const mix3 = (w, i) => {
  let type = 'goblin';
  if (w >= 1 && i % 5 === 4) type = 'wolf';
  if (w >= 1 && i % 4 === 3) type = 'orc';
  if (w >= 4 && i % 2 === 1) type = 'orc';
  if (w >= 7 && i % 3 !== 0) type = 'orc';
  return type;
};

export const STAGE_DEFS = [
  { name: 'ステージ1 はじまりの街道', path: PATH, pads: PADS, mix: mix1, hpScale: 1, countScale: 1, oniHp: 1,
    horde: { ...HORDE, type: 'orc' }, bossHp: 1 },
  {
    name: 'ステージ2 ウルフの谷',
    path: [
      [-20, 440], [160, 440], [160, 130], [400, 130], [400, 390], [640, 390],
      [640, 130], [800, 130], [800, 330], [980, 330],
    ],
    pads: [
      [80, 330], [80, 200], [260, 250], [270, 400], [330, 60], [480, 250], [520, 140],
      [520, 480], [740, 250], [720, 460], [720, 60], [880, 220], [880, 440], [60, 80],
    ],
    mix: mix2, hpScale: 0.85, countScale: 0.85, oniHp: 0.8,
    horde: { ...HORDE, type: 'wolf', count: 30, gap: 0.3, hpMult: 3.4, speedMult: 1.25 }, bossHp: 0.75,
  },
  {
    name: 'ステージ3 魔王城への道',
    path: [
      [-20, 90], [860, 90], [860, 220], [100, 220], [100, 350], [860, 350], [860, 450], [980, 450],
    ],
    pads: [
      [200, 155], [380, 155], [560, 155], [740, 155], [930, 155],
      [220, 285], [400, 285], [580, 285], [760, 285], [30, 285],
      [220, 400], [400, 400], [580, 400], [760, 400],
    ],
    mix: mix3, hpScale: 0.95, countScale: 0.85, oniHp: 1.1,
    horde: { ...HORDE, type: 'orc', count: 20, hpMult: 3.4, speedMult: 1.25 }, bossHp: 1.1,
  },
];

function makeStage(index, diffKey = 'normal') {
  const def = STAGE_DEFS[index];
  const D = { ...DIFFICULTY[diffKey] };
  if (diffKey === 'oni' && def.oniHp) D.hp *= def.oniHp; // 鬼はステージごとにさらに硬さを調整（ボスは別枠）
  const spawns = [];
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
      spawns.push({ t, wave: w, rt, type, hpMult: swarm ? hpMult * ORC_SWARM.hp : hpMult, speedMult, ...(swarm ? { knockMul: ORC_SWARM.knock } : {}) });
      if (swarm) {
        extra += 1 / ORC_SWARM.hp - 1;
        for (; extra >= 1; extra--) spawns.push({ t, wave: w, rt, type, hpMult: hpMult * ORC_SWARM.hp, speedMult, knockMul: ORC_SWARM.knock });
      }
    }
  }
  const H = def.horde;
  const hc = D.hordeCount || D.count;
  const hordeCount = Math.round(H.count * hc);
  const hs = H.type === 'orc' ? ORC_SWARM.hp : 1; // 強敵団体もオークなら柔らかく数を増やす
  const hordeTotal = Math.round(hordeCount / hs);
  for (let i = 0; i < hordeTotal; i++) spawns.push({ t: H.t + i * H.gap / hc * hs, wave: 10, rt: i * H.gap / hc * hs * WAVES.spawnScale, type: H.type, hpMult: H.hpMult * hs * (D.hordeHp || D.hp) * def.hpScale, speedMult: H.speedMult * D.speed, ...(hs < 1 ? { knockMul: ORC_SWARM.knock } : {}) });
  spawns.push({ t: BOSS_TIME, wave: 11, rt: 0, type: 'boss', hpMult: (D.bossHp || D.hp) * def.bossHp });
  spawns.sort((a, b) => a.wave - b.wave || a.rt - b.rt);
  return { name: def.name, path: def.path, pads: def.pads, spawns, waveCount: 12 };
}
export const STAGE_COUNT = STAGE_DEFS.length;
export const STAGES = STAGE_DEFS.map((_, i) => makeStage(i));
export const stageFor = (i, diffKey = 'normal') => makeStage(Math.min(Math.max(0, i), STAGE_COUNT - 1), diffKey);

// チュートリアル。難しさ選択なし・誰でもクリアできる強さ。道と置き場はステージ1と同じ。
// waves=波ごとの敵 [種類, 数]、gap=出現の間隔、hp=敵の硬さ、atkMul=オークが塔を殴る強さ（修理を体験できるよう強め）
// startGold/lives=最初のお金とライフ（多め）、rest=休憩秒数、firstDelay=最初の敵が来るまで、guide=js/tutorial.js のガイドの種類
export const TUTORIAL_DEFS = [
  { name: 'チュートリアル1 塔を置こう', guide: 'place', path: PATH, pads: PADS, startGold: 175, lives: 30, rest: 12, firstDelay: 14,
    hp: 0.8, gap: 2.2, waves: [[['goblin', 4]], [['goblin', 6]], [['goblin', 8]]] },
  { name: 'チュートリアル2 修理と強化', guide: 'repair', path: PATH, pads: PADS, startGold: 260, lives: 30, rest: 14, firstDelay: 14,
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
  return { name: def.name, path: def.path, pads: def.pads, spawns, waveCount: def.waves.length, tutorial: def.guide,
    startGold: def.startGold, lives: def.lives, rest: def.rest, firstDelay: def.firstDelay, atkMul: def.atkMul || 1 };
}
export const TUTORIAL_COUNT = TUTORIAL_DEFS.length;
export const tutorialFor = i => makeTutorial(Math.min(Math.max(0, i), TUTORIAL_COUNT - 1));

// チュートリアル2のあとの魔王の登場。walkTime秒かけて道の入口から全長のwalkTo割まで歩いて止まる（だんだん遅くなる）。fade=画面が暗くなる秒数、hold=止まってから会話までの間
export const CUTSCENE = { walkTime: 4, walkTo: 0.18, appear: 0.8, hold: 0.8, fade: 1.2 };

// 遊ぶ順番（キャンペーン）。ステージを増やすときは、STAGE_DEFS に足してここに { id, stage: 番号 } を1行足し、会話は js/story.js に同じ id で足す。
// tutorial=TUTORIAL_DEFS の番号 / stage=STAGE_DEFS の番号。チュートリアルは難しさを選ばない
export const CAMPAIGN = [
  { id: 'tutorial1', tutorial: 0 },
  { id: 'tutorial2', tutorial: 1 },
  { id: 'stage1', stage: 0 },
  { id: 'stage2', stage: 1 },
  { id: 'stage3', stage: 2 },
];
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
