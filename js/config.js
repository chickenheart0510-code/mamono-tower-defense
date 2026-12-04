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
};

export const ENEMIES = {
  goblin: { name: 'ゴブリン', hp: 26, speed: 64, gold: 4, gauge: 1, leak: 1, size: 11, color: '#6aa84f' },
  wolf:   { name: 'ウルフ',   hp: 16, speed: 110, gold: 4, gauge: 1, leak: 1, size: 10, color: '#8a8a8a' },
  orc:    { name: 'オーク',   hp: 170, speed: 46, gold: 7, gauge: 3, leak: 2, size: 16, color: '#a0522d', atk: 1.2, atkRange: 90 },
  boss:   { name: '魔王',     hp: 1500, speed: 28, gold: 100, gauge: 20, leak: 20, size: 28, color: '#7a1fa2', boss: true, atk: 25, atkRange: 120 },
};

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
export const DIFFICULTY = {
  normal: { name: 'ふつう',     desc: '標準',                 count: 1,   hp: 1,    speed: 1 },
  hard:   { name: 'むずかしい', desc: '敵の数と強さが約1.5倍', count: 1.5, hp: 1.36,  speed: 1.05 },
  oni:    { name: '鬼',         desc: '大群が超高速で押し寄せ、抜けてくる',     count: 5,   hp: 3,   speed: 1.35, bossHp: 1.3, hordeHp: 1.3, hordeCount: 3 },
};
export const DIFFICULTY_ORDER = ['normal', 'hard', 'oni'];
// 鬼だけ、最後のウェーブ(w=9)を特に強くする。うまく遊んでも数体は抜けてくる山場にする
export const ONI_FINAL = { wave: 9, count: 1.4, hp: 1.8, speed: 1.1 };
export const GAP_MIN_ABS = 0.08; // 大群でも出現間隔はこれ以下にしない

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

export const START = { gold: 175, lives: 20 };

// 強さの持ち越し（クリア報酬ポイントで強化）
export const META = {
  clearPoints: 3, perfectBonus: 1, perfectLives: 15,
  upgrades: {
    dmg:   { name: 'タワー攻撃力', per: 0.10, desc: '+10% / Lv' },
    gauge: { name: '必殺ゲージ増加', per: 0.15, desc: '+15% / Lv' },
    gold:  { name: '初期ゴールド', per: 20, desc: '+20 / Lv' },
    blast: { name: '爆発の広さ', per: 0.08, desc: '魔法・氷の爆発 +8% / Lv' },
    knock: { name: '吹き飛ばし力', per: 0.12, desc: '魔法の塔・必殺 +12% / Lv' },
  },
  maxLevel: 10,
};

// 魔法の塔の進化（クリア報酬ポイントで1段ずつ）。爆発の広さ(splash)・吹き飛ばし(knock)・攻撃力(damage)は倍率
// 進化するほど、爆発が大きく、敵が遠くまで吹き飛ぶ
export const MAGE_EVO = {
  costs: [2, 4, 6], // 次の段に進化するためのポイント
  levels: [
    { name: '魔法の塔',     splash: 1,    knock: 1,   damage: 1 },
    { name: '大魔法の塔',   splash: 1.35, knock: 1.9, damage: 1.2 },
    { name: '爆裂魔法の塔', splash: 1.6, knock: 2.5, damage: 1.35 },
    { name: '星砕きの塔',   splash: 2,    knock: 3.4, damage: 1.6 },
  ],
};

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
    mix: mix2, hpScale: 1.15, countScale: 1.05, oniHp: 0.6,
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
    mix: mix3, hpScale: 1.1, countScale: 0.9, oniHp: 2.2,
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
    const count = Math.round((WAVE.baseCount + w * WAVE.countPerWave) * D.count * def.countScale * F.count);
    const gap = Math.max(GAP_MIN_ABS, Math.max(WAVE.gapMin, WAVE.gapStart - w * WAVE.gapStep) / D.count);
    const speedMult = (1 + w * WAVE.speedPerWave) * D.speed * F.speed;
    const hpMult = (1 + w * WAVE.hpPerWave + w * w * WAVE.hpQuad) * D.hp * def.hpScale * F.hp;
    for (let i = 0; i < count; i++) spawns.push({ t: start + i * gap, type: def.mix(w, i), hpMult, speedMult });
  }
  const H = def.horde;
  const hc = D.hordeCount || D.count;
  const hordeCount = Math.round(H.count * hc);
  for (let i = 0; i < hordeCount; i++) spawns.push({ t: H.t + i * H.gap / hc, type: H.type, hpMult: H.hpMult * (D.hordeHp || D.hp) * def.hpScale, speedMult: H.speedMult * D.speed });
  spawns.push({ t: BOSS_TIME, type: 'boss', hpMult: (D.bossHp || D.hp) * def.bossHp });
  spawns.sort((a, b) => a.t - b.t);
  return { name: def.name, path: def.path, pads: def.pads, spawns };
}
export const STAGE_COUNT = STAGE_DEFS.length;
export const STAGES = STAGE_DEFS.map((_, i) => makeStage(i));
export const stageFor = (i, diffKey = 'normal') => makeStage(Math.min(Math.max(0, i), STAGE_COUNT - 1), diffKey);

// 音（すべてプログラムで合成。ファイルは使わない）
export const SOUND = {
  volume: 0.5,          // 全体音量
  comboWindow: 1.2,     // この秒数以内に倒し続けるとコンボ継続
  baseFreq: 330,        // コンボ0の撃破音の高さ(Hz)
  scale: [0, 2, 4, 7, 9], // ペンタトニックで上がっていく（半音単位）
  maxSteps: 15,         // 上がる段数の上限（約3オクターブ）
  maxVoices: 14,        // 同時に鳴らす音の上限（大量撃破でも割れない）
};
