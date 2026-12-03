import assert from 'node:assert/strict';
import { Game, PATH_LENGTH, posAt } from '../js/game.js';
import { PATH, PATH_WIDTH, PADS, TOWERS, ULTIMATE, START, TOWER_HP, ENEMIES, REPAIR, DIFFICULTY } from '../js/config.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const run = (g, sec, dt = 0.05) => { for (let i = 0; i < sec / dt && g.state === 'playing'; i++) g.update(dt); };

function distToPath(x, y) {
  let best = Infinity;
  for (let i = 0; i < PATH.length - 1; i++) {
    const [x1, y1] = PATH[i], [x2, y2] = PATH[i + 1];
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const u = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l2));
    best = Math.min(best, Math.hypot(x - (x1 + u * (x2 - x1)), y - (y1 + u * (y2 - y1))));
  }
  return best;
}

t('置き場所は道から十分離れている', () => {
  for (const [x, y] of PADS) assert.ok(distToPath(x, y) >= PATH_WIDTH / 2 + 22, `pad ${x},${y}`);
});
t('道の長さと座標', () => {
  assert.ok(PATH_LENGTH > 1500);
  assert.deepEqual(posAt(0), { x: PATH[0][0], y: PATH[0][1] });
});
t('お金が足りないと置けない / 同じ場所に二重に置けない', () => {
  const g = new Game();
  assert.equal(g.placeTower(0, 'mage'), true);
  assert.equal(g.placeTower(0, 'archer'), false);
  g.gold = 0;
  assert.equal(g.placeTower(1, 'archer'), false);
});
t('敵が出現して道を歩く', () => {
  const g = new Game(); run(g, 10);
  assert.ok(g.enemies.length > 0 && g.enemies[0].dist > 0);
});
t('何も置かないと負ける', () => {
  const g = new Game(); run(g, 400); assert.equal(g.state, 'lost');
});
t('弓は敵にダメージを与える', () => {
  const g = new Game(); g.placeTower(0, 'archer'); run(g, 40);
  assert.ok(g.kills > 0);
});
t('氷の塔は敵を遅くする', () => {
  const g = new Game(); g.placeTower(0, 'ice'); let slowed = false;
  for (let i = 0; i < 800; i++) { g.update(0.05); if (g.enemies.some(e => g.time < e.slowUntil)) slowed = true; }
  assert.ok(slowed);
});
t('魔法の塔は範囲攻撃で複数に当たる', () => {
  const g = new Game(); g.placeTower(0, 'mage');
  const mk = d => ({ id: d, type: 'goblin', hp: 30, maxHp: 30, dist: d, x: 0, y: 0, slowUntil: 0, slow: 1, flash: 0 });
  const a = mk(300), b = mk(310); [a, b].forEach(e => { Object.assign(e, posAt(e.dist)); g.enemies.push(e); });
  g.impact({ tx: a.x, ty: a.y, target: a }, TOWERS.mage);
  assert.ok(a.hp < 30 && b.hp < 30);
  assert.ok(a.dist < 300, '吹き飛ばされる');
});
t('必殺: ゲージ満タンで一掃、ゲージは0に', () => {
  const g = new Game();
  assert.equal(g.castUltimate(), false);
  run(g, 20); const before = g.enemies.length; assert.ok(before > 3);
  g.gauge = ULTIMATE.max;
  assert.equal(g.castUltimate(), true);
  g.update(0.01);
  assert.ok(g.gauge < ULTIMATE.max, "撃つとゲージは減る(倒した分は少し戻る)");
  assert.ok(g.enemies.every(e => e.type === 'boss' || e.hp > 0));
  assert.equal(g.enemies.length, 0);
});
t('強化で攻撃力・初期ゴールドが上がる', () => {
  const g = new Game(0, { dmg: 3, gauge: 0, gold: 2 });
  assert.equal(g.gold, START.gold + 40);
  assert.ok(Math.abs(g.dmgMult - 1.3) < 1e-9);
});

// 簡易ボット: 全パッドに 弓/魔法/氷 をお金が貯まり次第置く。必殺は溜まり次第使う
function bot(meta, ultimate = true, repair = true, diff = 'normal') {
  const g = new Game(0, meta, diff);
  const order = ['archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'archer', 'mage', 'ice'];
  const padOrder = [4, 0, 8, 6, 2, 1, 7, 10, 11, 3, 9, 12, 5, 13, 14];
  let k = 0;
  for (let i = 0; i < 20000 && g.state === 'playing'; i++) {
    if (k < order.length && g.gold >= TOWERS[order[k]].cost && g.placeTower(padOrder[k], order[k])) k++;
    if (ultimate && g.ultimateReady && g.enemies.length > 8) g.castUltimate();
    if (repair && i % 10 === 0) for (const tw of g.towers) if (tw.broken || tw.hp < tw.maxHp * 0.5) g.repairTower(tw.pad);
    g.update(0.05);
  }
  return g;
}
t('ステージ1: 普通に遊べばクリアできる (ボット)', () => {
  const g = bot({ dmg: 0, gauge: 0, gold: 0 });
  console.log('   bot結果:', g.state, 'lives', g.lives, 'time', g.time.toFixed(0) + 's', 'kills', g.kills);
  assert.equal(g.state, 'won');
  assert.ok(g.lives < START.lives && g.lives >= 8, '少しライフが減る(後半で抜けてくる)');
  assert.ok(g.time > 240 && g.time < 400, '約5分');
});
t('ステージ1: 必殺なし・強化なしだと必殺ありでも悪化しない', () => {
  const a = bot({ dmg: 0, gauge: 0, gold: 0 }, true), b = bot({ dmg: 0, gauge: 0, gold: 0 }, false);
  console.log('   必殺あり lives', a.lives, '/ なし', b.state, b.lives);
  assert.ok(a.lives >= b.lives);
});

t('塔が少ない(弓だけ)と負ける', () => {
  const g = new Game();
  const pads = [4, 0, 8, 6, 2, 1, 7, 10, 11, 3, 9, 12, 5, 13, 14];
  let k = 0;
  for (let i = 0; i < 20000 && g.state === 'playing'; i++) { if (k < pads.length && g.placeTower(pads[k], 'archer')) k++; g.update(0.05); }
  assert.equal(g.state, 'lost');
});
t('ゲージが満タンになると gaugeFull イベントが1回出る', () => {
  const g = new Game(); g.gauge = ULTIMATE.max - 0.01; g.update(0.1);
  assert.equal(g.events.filter(e => e.type === 'gaugeFull').length, 1);
  g.events.length = 0; g.update(0.1);
  assert.equal(g.events.filter(e => e.type === 'gaugeFull').length, 0);
});

t('オークは近くの塔を殴り、壊れると撃たなくなる', () => {
  const g = new Game(); g.placeTower(4, 'archer');
  const tw = g.towers[0];
  g.enemies.push({ id: 99, type: 'orc', hp: 1e6, maxHp: 1e6, dist: 0, spd: 1, x: tw.x + 20, y: tw.y, slowUntil: 0, slow: 1, flash: 0 });
  g.enemies[0].dist = 1; // 位置は update で道上に戻るため、塔のそばに置けるよう PATH 上の点を探す
  let near = 0; for (let d = 0; d < PATH_LENGTH; d += 5) { const p = posAt(d); if (Math.hypot(p.x - tw.x, p.y - tw.y) < 95) { near = d; break; } }
  g.enemies[0].dist = near;
  run(g, 30, 0.05);
  assert.ok(tw.hp < tw.maxHp, '傷つく');
});
t('ゴブリンは塔を殴らない', () => {
  const g = new Game(); g.placeTower(4, 'archer');
  assert.equal(ENEMIES.goblin.atk, undefined);
  g.hurtTower(g.towers[0], 0);
  assert.equal(g.towers[0].hp, TOWER_HP.hp);
});
t('警告→壊れる→お金で修理（減った分だけ・足りないと失敗）', () => {
  const g = new Game(); g.placeTower(0, 'mage');
  const tw = g.towers[0]; g.events.length = 0;
  g.hurtTower(tw, TOWER_HP.hp * (1 - TOWER_HP.warnRatio) + 1);
  assert.ok(g.events.some(e => e.type === 'towerWarn'));
  g.hurtTower(tw, 1000);
  assert.ok(tw.broken && tw.hp === 0);
  assert.ok(g.events.some(e => e.type === 'towerBreak'));
  tw.cd = 0; g.update(0.05); assert.equal(g.projectiles.length, 0, '壊れた塔は撃たない');
  const cost = g.repairCost(0);
  assert.equal(cost, Math.ceil(TOWERS.mage.cost * TOWER_HP.repairCost));
  g.time += 10; // 殴られ直後ではない
  g.gold = cost - 1; assert.equal(g.repairTower(0), false);
  g.gold = cost; assert.equal(g.repairTower(0), true);
  assert.ok(tw.broken && g.gold === 0, '修理は時間がかかる(すぐには直らない)');
  run(g, REPAIR.time + 0.2);
  assert.ok(!tw.broken && tw.hp === tw.maxHp);
  assert.equal(g.repairTower(0), false, '無傷は修理できない');
  assert.equal(tw.warned, false);
});
t('ステージ1: 修理しないと塔が壊れて厳しくなる', () => {
  const a = bot({ dmg: 0, gauge: 0, gold: 0 }, true, true), b = bot({ dmg: 0, gauge: 0, gold: 0 }, true, false);
  console.log('   修理あり', a.state, a.lives, '/ 修理なし', b.state, b.lives, 'broken', b.towers.filter(x => x.broken).length);
  assert.ok(b.towers.some(x => x.broken), '放置すると壊れる塔が出る');
  assert.ok(a.lives >= b.lives);
});

t('修理中は撃てず、完了で撃てる', () => {
  const g = new Game(); g.placeTower(4, 'archer'); const tw = g.towers[0];
  g.hurtTower(tw, 100); g.time += 10; g.gold = 100;
  assert.equal(g.repairTower(4), true);
  g.enemies.push({ id: 1, type: 'goblin', hp: 1e6, maxHp: 1e6, dist: 0, spd: 0, x: tw.x + 30, y: tw.y, slowUntil: 0, slow: 1, flash: 0 });
  g.update(0.05); assert.equal(g.projectiles.length, 0, '修理中は撃たない');
  assert.ok(tw.repairing > 0);
  g.time += 0; g.update(REPAIR.time); assert.equal(tw.repairing, 0);
});
t('オークに殴られている最中は修理できない', () => {
  const g = new Game(); g.placeTower(4, 'archer'); const tw = g.towers[0]; g.gold = 100;
  g.hurtTower(tw, 50); assert.equal(g.repairTower(4), false, '殴られた直後');
  g.time += REPAIR.hitLock + 0.1; assert.equal(g.repairTower(4), true, '少し経てば可');
  assert.equal(g.repairTower(4), false, '修理中に二重には始められない');
});
t('難しさ: 敵の数が増え、1体は極端に固くならない', () => {
  const c = k => new Game(0, undefined, k).stage.spawns.length;
  const n = c('normal'), h = c('hard'), o = c('oni');
  assert.ok(h > n * 1.4 && o > h * 2, `${n}/${h}/${o}`);
  for (const k of ['hard', 'oni']) assert.ok(DIFFICULTY[k].hp <= 1.5, '1体を極端に固くしない');
});
t('難しさ別ボット: ふつう=勝つ / むずかしい=ぎりぎり勝つ / 鬼=負ける', () => {
  const m = { dmg: 0, gauge: 0, gold: 0 };
  for (const k of ['normal', 'hard', 'oni']) {
    const g = bot(m, true, true, k);
    console.log('   ', k, g.state, 'lives', g.lives, 'kills', g.kills, '敵の最遠', Math.round(g.maxDist / PATH_LENGTH * 100) + '%');
  }
  const h = bot(m, true, true, 'hard'), o = bot(m, true, true, 'oni');
  assert.equal(h.state, 'won'); assert.ok(h.lives <= 15, 'むずかしいは余裕がない');
  assert.equal(o.state, 'lost'); assert.ok(o.maxDist > PATH_LENGTH * 0.99, '鬼は抜けてくる');
});

console.log(`\n${n} tests passed`);
