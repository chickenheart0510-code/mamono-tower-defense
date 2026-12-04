import assert from 'node:assert/strict';
import { Game, PATH_LENGTH, posAt } from '../js/game.js';
import { PATH, PATH_WIDTH, PADS, TOWERS, ULTIMATE, START, TOWER_HP, ENEMIES, REPAIR, DIFFICULTY, STAGE_DEFS, STAGE_COUNT, MAGE_EVO, META, STRIKE, TOWER_UPGRADE } from '../js/config.js';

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
  g.impact({ tx: a.x, ty: a.y, target: a, tower: 'mage' }, TOWERS.mage);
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
  assert.ok(DIFFICULTY.hard.hp <= 1.5, 'むずかしいは1体を極端に固くしない');
  assert.ok(DIFFICULTY.oni.hp > DIFFICULTY.hard.hp, '鬼は雷・隕石の分、1体も固い');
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

// ---- 天罰タップ（雷・隕石） ----
const mkEnemy = (g, x, y, dist, hp = 1e6) => { const e = { id: g.nextId++, type: 'goblin', hp, maxHp: hp, dist, spd: 1, x, y, slowUntil: 0, slow: 1, flash: 0 }; g.enemies.push(e); return e; };
t('雷: 魔力を使い、着弾の遅れのあとに範囲の敵が吹き飛ぶ', () => {
  const g = new Game(); const p = g.posAt(400);
  const e = mkEnemy(g, p.x, p.y, 400), far = mkEnemy(g, p.x + 300, p.y + 200, 900);
  assert.equal(g.castStrike(p.x, p.y, 'bolt'), true);
  assert.equal(g.mana, STRIKE.manaStart - STRIKE.bolt.cost);
  assert.ok(g.events.some(x => x.type === 'strikeWarn'));
  g.update(0.01); assert.equal(e.hp, 1e6, '着弾前はまだ当たらない');
  g.update(STRIKE.bolt.delay);
  assert.ok(e.hp < 1e6, 'ダメージ'); assert.ok(e.dist < 400 - STRIKE.bolt.knock * 0.5, '道を戻される');
  assert.equal(far.hp, 1e6, '範囲外は無傷');
  assert.ok(g.events.some(x => x.type === 'strike' && x.kind === 'bolt' && x.count === 1));
  assert.ok(g.events.some(x => x.type === 'knock' && x.tower === 'strike'), '吹き飛びの演出イベント');
});
t('隕石は雷より広く・強く・遠くへ飛ばす。魔力不足なら撃てない', () => {
  assert.ok(STRIKE.meteor.radius > STRIKE.bolt.radius * 2 && STRIKE.meteor.knock > STRIKE.bolt.knock * 2 && STRIKE.meteor.damage > STRIKE.bolt.damage * 2);
  const g = new Game(); g.mana = STRIKE.bolt.cost - 1;
  assert.equal(g.castStrike(100, 100, 'bolt'), false);
  g.mana = STRIKE.meteor.cost; assert.equal(g.castStrike(100, 100, 'meteor'), true); assert.equal(g.mana, 0);
  assert.equal(g.castStrike(100, 100, 'meteor'), false);
});
t('魔力は時間と撃破で回復し、上限を超えない。強化(攻撃力・爆発・吹き飛ばし)も雷に効く', () => {
  const g = new Game(); g.mana = 0; g.update(1); assert.ok(Math.abs(g.mana - STRIKE.regenPerSec) < 1e-6);
  g.mana = 0; const e = mkEnemy(g, 0, 0, 10, 1); g.damage(e, 5); assert.ok(g.mana >= STRIKE.killRegen);
  g.mana = 1e9; g.update(0.1); assert.equal(g.mana, STRIKE.manaMax);
  const up = new Game(0, { dmg: 5, blast: 5, knock: 5 }); up.castStrike(0, 0, 'bolt');
  assert.ok(up.strikes[0].radius > STRIKE.bolt.radius);
});
t('雷はボスを吹き飛ばさない（ダメージのみ）', () => {
  const g = new Game(); const p = g.posAt(300);
  const b = { id: 99, type: 'boss', hp: 1500, maxHp: 1500, dist: 300, spd: 1, x: p.x, y: p.y, slowUntil: 0, slow: 1, flash: 0 }; g.enemies.push(b);
  g.castStrike(p.x, p.y, 'meteor'); g.update(STRIKE.meteor.delay + 0.01);
  assert.ok(b.hp < 1500 && b.dist >= 300);
});
t('鬼: 雷ありの上手なボットでも、鬼は ふつう より明らかに手強い', () => {
  const strong = k => { const g = new Game(0, { dmg: 0, gauge: 0, gold: 0 }, k); return g.stage.spawns.reduce((a, s) => a + ENEMIES[s.type].hp * (s.hpMult || 1), 0); };
  assert.ok(strong('oni') > strong('normal') * 8, '総HPが大きく増える');
});

// ---- ステージ2・3 と 魔法の塔の進化 ----
function distTo(path, x, y) {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [x1, y1] = path[i], [x2, y2] = path[i + 1];
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const u = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l2));
    best = Math.min(best, Math.hypot(x - (x1 + u * (x2 - x1)), y - (y1 + u * (y2 - y1))));
  }
  return best;
}
t('ステージは3つ。道の形が違い、置き場は道から離れ画面内に収まる', () => {
  assert.equal(STAGE_COUNT, 3);
  const lens = new Set();
  STAGE_DEFS.forEach((d, i) => {
    const g = new Game(i);
    lens.add(Math.round(g.pathLength));
    for (const [x, y] of d.pads) {
      assert.ok(distTo(d.path, x, y) >= PATH_WIDTH / 2 + 22, `${d.name} pad ${x},${y}`);
      assert.ok(x > 20 && x < 940 && y > 55 && y < 495, `${d.name} 画面外 ${x},${y}`);
    }
    assert.deepEqual(g.posAt(0), { x: d.path[0][0], y: d.path[0][1] });
  });
  assert.equal(lens.size, 3, '道の長さがステージごとに違う');
});
t('ステージごとに出てくる敵の顔ぶれが変わる', () => {
  const share = (i, type) => { const sp = new Game(i).stage.spawns; return sp.filter(s => s.type === type).length / sp.length; };
  assert.ok(share(1, 'wolf') > share(0, 'wolf') * 2, 'ステージ2はウルフが多い');
  assert.ok(share(2, 'orc') > share(0, 'orc') * 1.3, 'ステージ3はオークが多い');
  for (let i = 0; i < 3; i++) {
    const g = new Game(i);
    assert.ok(g.totalTime > 240 && g.totalTime < 300, '約5分');
    assert.equal(g.stage.spawns.filter(s => s.type === 'boss').length, 1);
  }
});
t('ステージ2・3でも塔を置いて敵がその道を歩く', () => {
  for (const i of [1, 2]) {
    const g = new Game(i); assert.equal(g.placeTower(0, 'archer'), true);
    assert.equal(g.placeTower(g.pads.length, 'archer'), false, '範囲外の置き場は不可');
    run(g, 30);
    assert.ok(g.enemies.length > 0 && g.enemies[0].dist > 0);
    const e = g.enemies[0], p = g.posAt(e.dist);
    assert.ok(Math.hypot(e.x - p.x, e.y - p.y) < 1e-6);
  }
});
t('魔法の塔の進化: 爆発が広がり、吹き飛ばしが大きくなる', () => {
  const prev = { r: 0, k: 0, d: 0 };
  MAGE_EVO.levels.forEach((_, lv) => {
    const st = new Game(0, { dmg: 0, gauge: 0, gold: 0, mageEvo: lv }).towerStats('mage');
    if (lv > 0) assert.ok(st.splash > prev.r && st.knock > prev.k && st.damage > prev.d, `Lv${lv}`);
    Object.assign(prev, { r: st.splash, k: st.knock, d: st.damage });
  });
  assert.ok(prev.r >= TOWERS.mage.splash * 1.8 && prev.k >= TOWERS.mage.knock * 3, '最大進化ではっきり違う');
  assert.equal(new Game(0, { mageEvo: 0 }).towerStats('mage').splash, TOWERS.mage.splash, '未進化は従来どおり');
});
t('進化すると同じ爆発で巻き込む敵が増え、遠くまで飛ぶ', () => {
  const hit = evo => {
    const g = new Game(0, { dmg: 0, gauge: 0, gold: 0, mageEvo: evo });
    const c = posAt(400);
    const es = [0, 1, 2, 3].map(k => ({ id: k, type: 'goblin', hp: 1e6, maxHp: 1e6, dist: 400, x: c.x + k * 40, y: c.y, slowUntil: 0, slow: 1, flash: 0 }));
    es.forEach(e => g.enemies.push(e));
    g.impact({ tx: c.x, ty: c.y, target: es[0], tower: 'mage' }, TOWERS.mage);
    const ev = g.events.find(x => x.type === 'impact');
    return { n: es.filter(e => e.hp < 1e6).length, back: 400 - es[0].dist, radius: ev.radius, knocks: g.events.filter(x => x.type === 'knock').length };
  };
  const a = hit(0), b = hit(3);
  assert.ok(b.n > a.n, `巻き込み ${a.n}→${b.n}`);
  assert.ok(b.back > a.back * 3, `吹き飛ばし ${a.back}→${b.back}`);
  assert.ok(b.radius > a.radius * 1.8);
  assert.equal(b.knocks, b.n, '飛んだ敵ごとに演出イベントが出る');
});
t('爆発の広さ・吹き飛ばし強化は魔法・氷に効く', () => {
  const base = new Game(0, {}), up = new Game(0, { blast: 5, knock: 5 });
  assert.ok(up.towerStats('ice').splash > base.towerStats('ice').splash);
  assert.ok(up.towerStats('mage').knock > base.towerStats('mage').knock);
  assert.equal(up.towerStats('archer').splash, 0);
});
t('古いセーブ(新しい強化の項目なし)でも動く', () => {
  const g = new Game(1, { dmg: 1, gauge: 0, gold: 0 });
  assert.equal(g.mageEvo, 0); assert.equal(g.towerStats('mage').splash, TOWERS.mage.splash);
  assert.ok(META.upgrades.blast && META.upgrades.knock);
});
t('ステージ2・3: 育てて遊べばクリアできる (ボット)', () => {
  const grown = (evo, dmg) => ({ dmg, gauge: 0, gold: 0, mageEvo: evo, blast: 0, knock: 0 });
  const play = (si, meta, diff) => {
    const g = new Game(si, meta, diff);
    const cover = g.pads.map(([x, y], i) => { let c = 0; for (let d = 0; d < g.pathLength; d += 10) { const p = g.posAt(d); if (Math.hypot(p.x - x, p.y - y) < 140) c++; } return [c, i]; }).sort((a, b) => b[0] - a[0]).map(a => a[1]);
    const types = ['mage', 'archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'archer'];
    let k = 0;
    for (let i = 0; i < 20000 && g.state === 'playing'; i++) {
      if (k < cover.length && g.gold >= TOWERS[types[k]].cost && g.placeTower(cover[k], types[k])) k++;
      if (g.ultimateReady && g.enemies.length > 8) g.castUltimate();
      if (i % 10 === 0) for (const tw of g.towers) if (tw.broken || tw.hp < tw.maxHp * 0.5) g.repairTower(tw.pad);
      g.update(0.05);
    }
    return g;
  };
  for (const [si, meta] of [[1, grown(2, 2)], [2, grown(3, 3)]]) {
    const g = play(si, meta, 'normal');
    console.log('   ステージ' + (si + 1), g.state, 'lives', g.lives, 'time', g.time.toFixed(0) + 's');
    assert.equal(g.state, 'won'); assert.ok(g.time > 240 && g.time < 450);
  }
  const weak = play(2, grown(0, 0), 'normal');
  assert.equal(weak.state, 'lost', '育てていないとステージ3は厳しい');
});


t('雷は切り札: 満タンで雷2発・隕石1発、撃破では回復しない', () => {
  assert.equal(Math.floor(STRIKE.manaMax / STRIKE.bolt.cost), 2);
  assert.equal(Math.floor(STRIKE.manaMax / STRIKE.meteor.cost), 1);
  assert.equal(STRIKE.killRegen, 0);
});
t('塔の強化: Lv3まで、お金が要り、射程・爆発・攻撃が育つ', () => {
  const g = new Game(); g.gold = 1000;
  g.placeTower(0, 'mage');
  const c1 = g.upgradeCost(0), c2 = (g.upgradeTower(0), g.upgradeCost(0));
  assert.equal(c1, Math.ceil(TOWERS.mage.cost * TOWER_UPGRADE.costRatio[0]));
  assert.equal(g.towers[0].lv, 2); assert.ok(c2 > c1);
  assert.equal(g.upgradeTower(0), true); assert.equal(g.towers[0].lv, 3);
  assert.equal(g.upgradeTower(0), false, 'Lv3が上限'); assert.equal(g.upgradeCost(0), 0);
  const a = g.towerStats('mage', 1), b = g.towerStats('mage', 3);
  assert.ok(b.splash > a.splash * 1.5 && b.knock > a.knock && b.damage > a.damage && b.range > a.range && b.cooldown < a.cooldown);
  const g2 = new Game(); g2.gold = 0; g2.placeTower(0, 'archer'); g2.gold = 1; assert.equal(g2.upgradeTower(0), false, '金不足');
});
t('強化した塔の爆発は広い（impactイベントに半径とLv）', () => {
  const g = new Game(); g.gold = 1000; g.placeTower(0, 'mage');
  const radius = lv => { const t = g.towers[0]; g.events.length = 0; g.impact({ tx: 0, ty: 0, tower: 'mage', lv, target: { hp: 0 } }, TOWERS.mage); return g.events.find(e => e.type === 'impact'); };
  const e1 = radius(1), e3 = radius(3);
  assert.ok(e3.radius > e1.radius * 1.5 && e3.lv === 3);
});
t('塔を売る: 払った分の一部が戻り、同じ場所に置き直せる', () => {
  const g = new Game(); g.gold = 1000; g.placeTower(0, 'mage'); g.upgradeTower(0);
  const invested = TOWERS.mage.cost + g.towers[0].invested - TOWERS.mage.cost;
  const before = g.gold, v = g.sellValue(0);
  assert.equal(v, Math.floor(invested * TOWER_UPGRADE.sellRatio));
  assert.equal(g.sellTower(0), true); assert.equal(g.gold, before + v); assert.equal(g.towers.length, 0);
  assert.equal(g.placeTower(0, 'ice'), true);
  assert.equal(g.sellTower(5), false);
});
t('壊れた塔は強化できないが売れる', () => {
  const g = new Game(); g.gold = 1000; g.placeTower(0, 'archer');
  g.hurtTower(g.towers[0], 1e6);
  assert.equal(g.upgradeTower(0), false); assert.equal(g.sellTower(0), true);
});

console.log(`\n${n} tests passed`);
