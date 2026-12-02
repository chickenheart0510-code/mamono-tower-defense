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

export const ULTIMATE = {
  max: 100, passivePerSec: 0.3, damage: 120, bossDamage: 300, knock: 140,
};

export const START = { gold: 175, lives: 20 };

// 強さの持ち越し（クリア報酬ポイントで強化）
export const META = {
  clearPoints: 3, perfectBonus: 1, perfectLives: 15,
  upgrades: {
    dmg:   { name: 'タワー攻撃力', per: 0.10, desc: '+10% / Lv' },
    gauge: { name: '必殺ゲージ増加', per: 0.15, desc: '+15% / Lv' },
    gold:  { name: '初期ゴールド', per: 20, desc: '+20 / Lv' },
  },
  maxLevel: 10,
};

// ステージ1: 約4.5分。waves 10本 + ボス前の大群 + ボス
// 数を増やして1体を弱くし、後半はHP(2次曲線)・速さ・オーク比率で難しくする。序盤は緩く、塔の置き方が悪いと後半で抜ける
export const WAVE = { baseCount: 16, countPerWave: 9, hpPerWave: 0.2, hpQuad: 0.13, speedPerWave: 0.065, gapStart: 0.6, gapStep: 0.035, gapMin: 0.2 };
export const HORDE = { t: 245, count: 14, gap: 0.5, hpMult: 3.2, speedMult: 1.3 }; // ボス前の強敵団体
export const BOSS_TIME = 262;

function makeStage1() {
  const spawns = [];
  for (let w = 0; w < 10; w++) {
    const start = 5 + w * 25;
    const count = WAVE.baseCount + w * WAVE.countPerWave;
    const gap = Math.max(WAVE.gapMin, WAVE.gapStart - w * WAVE.gapStep);
    const speedMult = 1 + w * WAVE.speedPerWave;
    const hpMult = 1 + w * WAVE.hpPerWave + w * w * WAVE.hpQuad;
    for (let i = 0; i < count; i++) {
      let type = 'goblin';
      if (w >= 2 && i % 4 === 3) type = 'wolf';
      if (w >= 3 && i % 6 === 5) type = 'orc';
      if (w >= 6 && i % 3 === 2) type = 'orc';
      if (w >= 8 && i % 2 === 1) type = 'orc';
      spawns.push({ t: start + i * gap, type, hpMult, speedMult });
    }
  }
  for (let i = 0; i < HORDE.count; i++) spawns.push({ t: HORDE.t + i * HORDE.gap, type: 'orc', hpMult: HORDE.hpMult, speedMult: HORDE.speedMult });
  spawns.push({ t: BOSS_TIME, type: 'boss' });
  spawns.sort((a, b) => a.t - b.t);
  return { name: 'ステージ1 はじまりの街道', spawns };
}
export const STAGES = [makeStage1()];

// 音（すべてプログラムで合成。ファイルは使わない）
export const SOUND = {
  volume: 0.5,          // 全体音量
  comboWindow: 1.2,     // この秒数以内に倒し続けるとコンボ継続
  baseFreq: 330,        // コンボ0の撃破音の高さ(Hz)
  scale: [0, 2, 4, 7, 9], // ペンタトニックで上がっていく（半音単位）
  maxSteps: 15,         // 上がる段数の上限（約3オクターブ）
  maxVoices: 14,        // 同時に鳴らす音の上限（大量撃破でも割れない）
};
