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
    name: '弓兵の塔', cost: 50, range: 150, cooldown: 0.45, damage: 9,
    projSpeed: 520, splash: 0, knock: 0, slow: 0, slowTime: 0, color: '#3fae4f',
    desc: '速いが弱め',
  },
  mage: {
    name: '魔法の塔', cost: 100, range: 140, cooldown: 1.8, damage: 28,
    projSpeed: 300, splash: 75, knock: 45, slow: 0, slowTime: 0, color: '#9b4fd8',
    desc: '遅いが範囲攻撃・吹き飛ばし',
  },
  ice: {
    name: '氷の塔', cost: 80, range: 120, cooldown: 1.0, damage: 3,
    projSpeed: 380, splash: 55, knock: 0, slow: 0.5, slowTime: 2.2, color: '#4fb8e8',
    desc: '敵を遅くする',
  },
};

export const ENEMIES = {
  goblin: { name: 'ゴブリン', hp: 30, speed: 60, gold: 6, gauge: 2, leak: 1, size: 11, color: '#6aa84f' },
  wolf:   { name: 'ウルフ',   hp: 22, speed: 105, gold: 5, gauge: 2, leak: 1, size: 10, color: '#8a8a8a' },
  orc:    { name: 'オーク',   hp: 140, speed: 40, gold: 14, gauge: 4, leak: 2, size: 16, color: '#a0522d' },
  boss:   { name: '魔王',     hp: 1500, speed: 28, gold: 100, gauge: 20, leak: 20, size: 28, color: '#7a1fa2', boss: true },
};

export const ULTIMATE = {
  max: 100, passivePerSec: 0.3, damage: 120, bossDamage: 300, knock: 140,
};

export const START = { gold: 150, lives: 20 };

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

// ステージ1: 約5分。waves 10本 + ボス
function makeStage1() {
  const spawns = [];
  for (let w = 0; w < 10; w++) {
    const start = 5 + w * 25;
    const count = 8 + w * 3;
    const gap = Math.max(0.35, 1.0 - w * 0.06);
    for (let i = 0; i < count; i++) {
      let type = 'goblin';
      if (w >= 2 && i % 4 === 3) type = 'wolf';
      if (w >= 4 && i % 6 === 5) type = 'orc';
      if (w >= 7 && i % 3 === 2) type = 'orc';
      spawns.push({ t: start + i * gap, type });
    }
  }
  spawns.push({ t: 250, type: 'boss' });
  spawns.sort((a, b) => a.t - b.t);
  return { name: 'ステージ1 はじまりの街道', spawns };
}
export const STAGES = [makeStage1()];
