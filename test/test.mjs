import assert from 'node:assert/strict';
import { Game, PATH_LENGTH, posAt, lockInfo } from '../js/game.js';
import { PATH, PATH_WIDTH, PADS, TOWERS, ULTIMATE, START, TOWER_HP, ENEMIES, REPAIR, DIFFICULTY, STAGE_DEFS, STAGE_COUNT, STRIKE, WAVES, TOWER_UPGRADE } from '../js/config.js';

import { BGM_TRACKS, BGM_SCENES } from '../js/config.js';
import { parseTrack, midiFreq } from '../js/music.js';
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
  assert.equal(g.placeTower(2, 'mage'), true);
  assert.equal(g.placeTower(2, 'archer'), false);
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
  const g = new Game(); g.placeTower(2, 'archer'); run(g, 40);
  assert.ok(g.kills > 0);
});
t('氷の塔は敵を遅くする', () => {
  const g = new Game(); g.placeTower(2, 'ice'); let slowed = false;
  for (let i = 0; i < 800; i++) { g.update(0.05); if (g.enemies.some(e => g.time < e.slowUntil)) slowed = true; }
  assert.ok(slowed);
});
t('魔法の塔は範囲攻撃で複数に当たる', () => {
  const g = new Game(); g.placeTower(2, 'mage');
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
// 簡易ボット: 5基置いたら強化に回し、全部Lv3になったら残りを置く。必殺は溜まり次第使う
function bot(_unused, ultimate = true, repair = true, diff = 'normal') {
  const g = new Game(0, diff);
  const order = ['archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'archer', 'mage', 'ice'];
  const padOrder = [4, 2, 8, 6, 1, 7, 10, 11, 3, 9, 12, 5, 13, 14];
  let k = 0;
  for (let i = 0; i < 20000 && g.state === 'playing'; i++) {
    if (k < 5 || g.towers.every(x => x.lv >= TOWER_UPGRADE.maxLevel)) { if (k < order.length && g.gold >= TOWERS[order[k]].cost && g.placeTower(padOrder[k], order[k])) k++; }
    else { const tw = g.towers.filter(x => x.lv < TOWER_UPGRADE.maxLevel).sort((a, b) => a.lv - b.lv || (a.type === 'mage' ? -1 : 1))[0]; if (tw) g.upgradeTower(tw.pad); }
    if (ultimate && g.ultimateReady && g.enemies.length > 8) g.castUltimate();
    if (repair && i % 10 === 0) for (const tw of g.towers) if (tw.broken || tw.hp < tw.maxHp * 0.5) g.repairTower(tw.pad);
    g.update(0.05);
  }
  return g;
}
t('ステージ1: 普通に遊べばクリアできる (ボット)', () => {
  const g = bot(null);
  console.log('   bot結果:', g.state, 'lives', g.lives, 'time', g.time.toFixed(0) + 's', 'kills', g.kills);
  assert.equal(g.state, 'won');
  assert.ok(g.lives >= 8, '大きくは負けない');
  assert.ok(g.time > 240 && g.time < 760, '約5分');
});
t('ステージ1: 必殺なし・強化なしだと必殺ありでも悪化しない', () => {
  const a = bot(null, true), b = bot(null, false);
  console.log('   必殺あり lives', a.lives, '/ なし', b.state, b.lives);
  assert.ok(a.lives >= b.lives);
});

t('塔が少ない(弓だけ)と負ける', () => {
  const g = new Game();
  const pads = [4, 2, 8, 6, 1, 7, 10, 11, 3, 9, 12, 5, 13, 14];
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
  const g = new Game(); g.placeTower(2, 'mage');
  const tw = g.towers[0]; g.events.length = 0;
  g.hurtTower(tw, TOWER_HP.hp * (1 - TOWER_HP.warnRatio) + 1);
  assert.ok(g.events.some(e => e.type === 'towerWarn'));
  g.hurtTower(tw, 1000);
  assert.ok(tw.broken && tw.hp === 0);
  assert.ok(g.events.some(e => e.type === 'towerBreak'));
  tw.cd = 0; g.update(0.05); assert.equal(g.projectiles.length, 0, '壊れた塔は撃たない');
  const cost = g.repairCost(2);
  assert.equal(cost, Math.ceil(TOWERS.mage.cost * TOWER_HP.repairCost));
  g.time += 10; // 殴られ直後ではない
  g.gold = cost - 1; assert.equal(g.repairTower(2), false);
  g.gold = cost; assert.equal(g.repairTower(2), true);
  assert.ok(tw.broken && g.gold === 0, '修理は時間がかかる(すぐには直らない)');
  run(g, REPAIR.time + 0.2);
  assert.ok(!tw.broken && tw.hp === tw.maxHp);
  assert.equal(g.repairTower(2), false, '無傷は修理できない');
  assert.equal(tw.warned, false);
});
t('ステージ1: 修理しないと塔が壊れて厳しくなる', () => {
  const a = bot(null, true, true), b = bot(null, true, false);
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
  const c = k => new Game(0, k).stage.spawns.length;
  const n = c('normal'), h = c('hard'), o = c('oni');
  assert.ok(h > n * 1.4 && o > h * 1.1, `${n}/${h}/${o}`);
  assert.ok(DIFFICULTY.hard.hp <= 1.5, 'むずかしいは1体を極端に固くしない');
  assert.ok(DIFFICULTY.oni.hp > DIFFICULTY.hard.hp, '鬼は雷・隕石の分、1体も固い');
});
t('難しさ別ボット: ふつう・むずかしい=勝つ / 鬼=少し抜けてくる', () => {
  for (const k of ['normal', 'hard', 'oni']) {
    const a = bot(null, true, true, k), b = playStage(0, k, true);
    console.log('   ', k, '簡易ボット', a.state, a.lives, '/ 強化あり', b.state, b.lives, '敵の最遠', Math.round(a.maxDist / PATH_LENGTH * 100) + '%');
  }
  assert.equal(bot(null, true, true, 'normal').state, 'won');
  assert.equal(playStage(0, 'hard', true).state, 'won');
  const o = playStage(0, 'oni', true);
  assert.ok(o.leaked > 0 && o.maxDist > o.pathLength * 0.99, '鬼は少し抜けてくる（簡易ボットは勝つか負けるかギリギリ）');
});

t('入口の10%には塔を置けない（チュートリアル・全ステージ）', () => {
  assert.equal(CAMPAIGN.length, 12);
  CAMPAIGN.forEach((c, i) => {
    const g = newCampaignGame(i), lk = lockInfo(g.stage);
    assert.ok(lk.locked.length < g.pads.length, c.id + ' 置けない場所は全部ではない'); // 入口の近くに置き場を作らないコース(ステージ7)は0個でよい
    assert.ok(COURSE_INFO[c.id], c.id + ' の説明');
    const bad = lk.locked[0]; g.gold = 9999;
    if (bad != null) assert.equal(g.placeTower(bad, 'archer'), false, c.id + ' 置けない');
    const ok = [...g.pads.keys()].find(k => !g.lockedPads.has(k));
    assert.equal(g.placeTower(ok, 'archer'), true, c.id + ' 他は置ける');
    // 置けない範囲の道は全長の ratio ぶん
    lk.prefixes.forEach((pts, li) => { let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); assert.ok(Math.abs(len / g.roads[li].length - PAD_LOCK.ratio) < 0.02); });
  });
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
t('魔力は時間と撃破で回復し、上限を超えない', () => {
  const g = new Game(); g.mana = 0; g.update(1); assert.ok(Math.abs(g.mana - STRIKE.regenPerSec) < 1e-6);
  g.mana = 0; const e = mkEnemy(g, 0, 0, 10, 1); g.damage(e, 5); assert.ok(g.mana >= STRIKE.killRegen);
  g.mana = 1e9; g.update(0.1); assert.equal(g.mana, STRIKE.manaMax);
});
t('雷はボスを吹き飛ばさない（ダメージのみ）', () => {
  const g = new Game(); const p = g.posAt(300);
  const b = { id: 99, type: 'boss', hp: 1500, maxHp: 1500, dist: 300, spd: 1, x: p.x, y: p.y, slowUntil: 0, slow: 1, flash: 0 }; g.enemies.push(b);
  g.castStrike(p.x, p.y, 'meteor'); g.update(STRIKE.meteor.delay + 0.01);
  assert.ok(b.hp < 1500 && b.dist >= 300);
});
t('鬼: 雷ありの上手なボットでも、鬼は ふつう より明らかに手強い', () => {
  const strong = k => { const g = new Game(0, k); return g.stage.spawns.reduce((a, s) => a + ENEMIES[s.type].hp * (s.hpMult || 1), 0); };
  assert.ok(strong('oni') > strong('normal') * 2.5, '総HPが大きく増える');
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
t('ステージは10。道の形が違い、置き場はどの道からも離れ画面内に収まる', () => {
  assert.equal(STAGE_COUNT, 10);
  const lens = new Set();
  STAGE_DEFS.forEach((d, i) => {
    const g = new Game(i);
    lens.add(g.roads.map(r => Math.round(r.length)).join('/'));
    const paths = d.paths || [d.path];
    for (const [x, y] of d.pads) {
      for (const p of paths) assert.ok(distTo(p, x, y) >= PATH_WIDTH / 2 + 22, `${d.name} pad ${x},${y}`);
      assert.ok(x > 20 && x < 940 && y > 55 && y < 495, `${d.name} 画面外 ${x},${y}`);
    }
    assert.deepEqual(g.posAt(0), { x: paths[0][0][0], y: paths[0][0][1] });
    assert.ok(d.pads.length >= 12, `${d.name} 置き場`);
  });
  assert.equal(lens.size, 10, '道の長さがステージごとに違う');
});
t('ステージ2は二股、ステージ6は2か所から来る。敵は交互に別の道へ', () => {
  for (const i of [1, 5]) {
    const g = new Game(i); assert.equal(g.roads.length, 2);
    const lanes = new Set(g.stage.spawns.map(s => s.lane)); assert.equal(lanes.size, 2);
    run(g, 20); assert.ok(new Set(g.enemies.map(e => e.lane)).size === 2, '両方の道に敵がいる');
    for (const e of g.enemies) { const p = g.posOn(e, e.dist); assert.ok(Math.hypot(e.x - p.x, e.y - p.y) <= Math.abs(e.lat || 0) + 1e-6); }
  }
  assert.deepEqual(new Game(1).roads.map(r => Math.round(r.posAt(0).x)), [-20, -20], '二股は同じ入口');
  const s6 = new Game(5); assert.notDeepEqual(s6.roads[0].posAt(0), s6.roads[1].posAt(0), 'ステージ6は入口が別');
  assert.equal(new Game(0).roads.length, 1);
});
t('ステージごとに出てくる敵の顔ぶれが変わる', () => {
  const share = (i, type) => { const sp = new Game(i).stage.spawns; return sp.filter(s => s.type === type).length / sp.length; };
  assert.ok(share(2, 'wolf') > share(0, 'wolf') * 2, 'ステージ3はウルフが多い');
  assert.ok(share(9, 'orc') > share(0, 'orc') * 1.3 || share(9, 'orc') > 0.3, 'ステージ10はオークが多い');
  assert.ok(share(3, 'swordorc') > 0 && share(0, 'swordorc') === 0, 'ステージ4から剣のオーク');
  assert.ok(share(4, 'bat') > 0.2 && share(3, 'bat') === 0, 'ステージ5から空の敵');
  assert.ok(share(6, 'troll') > 0 && share(5, 'troll') === 0, 'ステージ7から新しい強敵');
  for (let i = 0; i < STAGE_COUNT; i++) {
    const g = new Game(i);
    assert.ok(g.totalTime > 240 && g.totalTime < 300, '約5分');
    assert.equal(g.stage.spawns.filter(s => s.type === 'boss').length, i === 9 ? 1 : 0, '魔王はステージ10だけ');
    assert.equal(g.waveCount, i === 9 ? 12 : 11);
  }
});
t('後ろのステージほど少しずつ難しい（敵の総HPが増える）', () => {
  const hp = i => new Game(i).stage.spawns.reduce((a, s) => a + ENEMIES[s.type].hp * (s.hpMult || 1), 0);
  const v = Array.from({ length: STAGE_COUNT }, (_, i) => hp(i));
  console.log('   総HP', v.map(x => Math.round(x / 1000) + 'k').join(' '));
  assert.ok(v[9] > v[0] && v[8] > v[3] && v[7] > v[2], '後半は前半より多い');
  const avg = (a, b) => v.slice(a, b).reduce((x, y) => x + y, 0) / (b - a);
  assert.ok(avg(6, 10) > avg(0, 3), '終盤>序盤');
});
t('空の敵は弓兵の塔だけが撃てる（魔法・氷の塔の弾も爆発も当たらない）', () => {
  const mk = type => { const g = new Game(4); const p = g.posAt(300); const e = { id: 1, type: 'bat', hp: 1e6, maxHp: 1e6, dist: 300, lane: 0, spd: 1, x: p.x, y: p.y, slowUntil: 0, slow: 1, flash: 0 }; g.enemies.push(e); g.towers.push({ type, pad: 0, x: p.x + 20, y: p.y + 60, lv: 1, invested: 0, cd: 0, angle: 0, hp: 250, maxHp: 250, broken: false, warned: false, hitCd: 0, repairing: 0, lastHit: -99 }); return { g, e }; };
  for (const [type, hit] of [['archer', true], ['mage', false], ['ice', false]]) {
    const { g, e } = mk(type); g.update(0.05);
    assert.equal(g.projectiles.length > 0, hit, type);
  }
  const g = new Game(4), p = g.posAt(300), bat = { id: 1, type: 'bat', hp: 1e6, maxHp: 1e6, dist: 300, lane: 0, spd: 1, x: p.x, y: p.y, slowUntil: 0, slow: 1, flash: 0 };
  g.enemies.push(bat); g.impact({ tx: p.x, ty: p.y, target: bat, tower: 'mage', lv: 1 }, TOWERS.mage);
  assert.equal(bat.hp, 1e6, '魔法の爆発は空に届かない');
  g.castStrike(p.x, p.y, 'bolt'); g.update(STRIKE.bolt.delay + 0.01);
  assert.ok(bat.hp < 1e6, '天罰の雷は空にも当たる');
});
t('魔王戦はステージ10。旧ステージ3の道に魔王が出る', () => {
  const g = new Game(9); assert.ok(g.stage.spawns.some(s => s.type === 'boss'));
  assert.equal(g.stage.name, 'ステージ10 魔王の城');
  assert.ok(STORY.stage10.charge, '魔王を倒したら突入の場面');
  assert.equal(CAMPAIGN.length, 12);
});
t('全ステージで塔を置いて敵がその道を歩く', () => {
  for (let i = 0; i < STAGE_COUNT; i++) {
    const g = new Game(i); assert.equal(g.placeTower([...g.pads.keys()].find(k => !g.lockedPads.has(k)), 'archer'), true);
    assert.equal(g.placeTower(g.pads.length, 'archer'), false, '範囲外の置き場は不可');
    run(g, 12);
    assert.ok(g.enemies.length > 0 && g.enemies[0].dist > 0);
    const e = g.enemies[0], p = g.posOn(e, e.dist);
    assert.ok(Math.hypot(e.x - p.x, e.y - p.y) <= Math.abs(e.lat || 0) + 1e-6);
  }
});
t('魔法の塔のLv: 強化するほど爆発が広がり、吹き飛ばしが大きくなる。Lv3は旧・星砕きの塔', () => {
  const g = new Game(0), prev = { r: 0, k: 0, d: 0 };
  [1, 2, 3].forEach(lv => {
    const st = g.towerStats('mage', lv);
    if (lv > 1) assert.ok(st.splash > prev.r && st.knock > prev.k && st.damage > prev.d, `Lv${lv}`);
    Object.assign(prev, { r: st.splash, k: st.knock, d: st.damage });
  });
  assert.ok(prev.r >= TOWERS.mage.splash * 1.8 && prev.k >= TOWERS.mage.knock * 2.5, 'Lv3ではっきり違う');
  assert.equal(g.towerStats('mage', 1).splash, TOWERS.mage.splash, 'Lv1は素の値');
  assert.equal(g.mageLook(1), 0); assert.equal(g.mageLook(3), 3, 'Lv3は旧・最大進化の見た目');
});
t('Lv3にすると同じ爆発で巻き込む敵が増え、遠くまで飛ぶ', () => {
  const hit = lv => {
    const g = new Game(0);
    const c = posAt(400);
    const es = [0, 1, 2, 3].map(k => ({ id: k, type: 'goblin', hp: 1e6, maxHp: 1e6, dist: 400, x: c.x + k * 40, y: c.y, slowUntil: 0, slow: 1, flash: 0 }));
    es.forEach(e => g.enemies.push(e));
    g.impact({ tx: c.x, ty: c.y, target: es[0], tower: 'mage', lv }, TOWERS.mage);
    const ev = g.events.find(x => x.type === 'impact');
    return { n: es.filter(e => e.hp < 1e6).length, back: 400 - es[0].dist, radius: ev.radius, knocks: g.events.filter(x => x.type === 'knock').length };
  };
  const a = hit(1), b = hit(3);
  assert.ok(b.n > a.n, `巻き込み ${a.n}→${b.n}`);
  assert.ok(b.back > a.back * 2.4, `吹き飛ばし ${a.back}→${b.back}`);
  assert.ok(b.radius > a.radius * 1.8);
  assert.equal(b.knocks, b.n, '飛んだ敵ごとに演出イベントが出る');
});
t('強さの持ち越しはない: 毎回同じ強さで始まる', () => {
  const a = new Game(0), b = new Game(2, 'oni');
  assert.equal(a.gold, START.gold); assert.equal(b.gold, START.gold + DIFFICULTY.oni.startGold, '持ち越しではなく難しさごとの固定値');
  assert.equal(a.gauge, 0); assert.equal(a.rewardPoints, undefined);
  assert.equal(a.towerStats('mage', 1).damage, TOWERS.mage.damage);
});
// 全ステージ用ボット。道に近い場所から塔を置き、upgrade=true なら余ったお金で強化もする（人の「うまい遊び」の目安）
function playStage(si, diff, upgrade = true, cap = 5) {
  const g = new Game(si, diff);
  // 道が2本あるステージは、道ごとに近い置き場を交互に使う（二手に分かれる）
  const byLane = g.roads.map(r => g.pads.map(([x, y], i) => { let c = 0; for (let d = 0; d < r.length; d += 10) { const p = r.posAt(d); if (Math.hypot(p.x - x, p.y - y) < 140) c++; } return [c, i]; }).sort((a, b) => b[0] - a[0]).map(a => a[1]));
  const cover = []; for (let j = 0; j < g.pads.length; j++) for (const l of byLane) if (!cover.includes(l[j]) && !g.lockedPads.has(l[j])) cover.push(l[j]);
  const air = g.stage.spawns.filter(s => ENEMIES[s.type].air).length / g.stage.spawns.length; // 空の敵が多いステージは弓兵を多めに
  const types = air > 0.15 ? ['archer', 'mage', 'archer', 'archer', 'ice', 'archer', 'mage', 'archer', 'archer', 'mage', 'archer', 'archer', 'mage', 'archer', 'archer']
    : ['mage', 'archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'ice', 'archer', 'mage', 'archer', 'mage', 'archer', 'archer'];
  let k = 0;
  for (let i = 0; i < 20000 && g.state === 'playing'; i++) {
    const placing = !upgrade || k < cap || g.towers.every(x => x.lv >= TOWER_UPGRADE.maxLevel);
    if (placing) { if (k < cover.length && g.gold >= TOWERS[types[k]].cost && g.placeTower(cover[k], types[k])) k++; }
    else { const tw = g.towers.filter(x => x.lv < TOWER_UPGRADE.maxLevel).sort((a, b) => a.lv - b.lv || (a.type === 'mage' ? -1 : 1))[0]; if (tw) g.upgradeTower(tw.pad); }
    if (g.ultimateReady && g.enemies.length > 8) g.castUltimate();
    if (i % 10 === 0) for (const tw of g.towers) if (tw.broken || tw.hp < tw.maxHp * 0.5) g.repairTower(tw.pad);
    g.update(0.05);
  }
  return g;
}
t('ステージ1〜10: 塔を強化しながら遊べばクリアできる (ボット)', () => {
  for (let si = 0; si < STAGE_COUNT; si++) {
    const g = playStage(si, 'normal');
    console.log('   ステージ' + (si + 1), g.state, 'lives', g.lives, 'time', g.time.toFixed(0) + 's');
    assert.equal(g.state, 'won'); assert.ok(g.time > 240 && g.time < 760);
  }
});

t('鬼: ボットは負け、敵は道の最後まで抜けてくる（入口の塔だけでは守れない）', () => {
  for (let si = 0; si < STAGE_COUNT; si++) {
    const weak = playStage(si, 'oni', false), strong = playStage(si, 'oni', true);
    console.log('   鬼 ステージ' + (si + 1), '弱ボット', weak.state, weak.lives, '/ 強化ボット', strong.state, strong.lives, 'leaked', strong.leaked);
    assert.equal(weak.state, 'lost');
    assert.ok(weak.maxDist > weak.pathLength * 0.99, '抜けてくる');
  }
});
t('吹き飛ばしの手詰まり防止: 続けて飛ばされる敵は飛びにくく、時間がたつと戻る', () => {
  const g = new Game(); const e = mkEnemy(g, 0, 0, 500);
  const first = 500 - g.knockedDist(e, 100);
  assert.equal(first, 100, '1発目は全部飛ぶ');
  const second = 500 - g.knockedDist(e, 100); assert.ok(second < first, '続けると飛距離が減る');
  g.time += 20; const later = 500 - g.knockedDist(e, 100); assert.ok(later > second, '時間がたつと戻る');
});
t('後半のオークは柔らかく数が多く吹き飛びにくい（全体の硬さは同じ）', () => {
  const sp = new Game(0).stage.spawns.filter(x => x.type === 'orc' && x.wave === 8);
  const hp = sp.reduce((a, x) => a + ENEMIES.orc.hp * x.hpMult, 0);
  assert.ok(sp.every(x => x.knockMul < 1));
  const g = new Game(0); const heavy = mkEnemy(g, 0, 0, 500); heavy.knockMul = 0.3;
  assert.ok(500 - g.knockedDist(heavy, 100) <= 30.01, '重いオークは飛ばない');
  assert.ok(hp > 0 && sp.length > 20);
});
t('雷は切り札: 満タンで雷2発・隕石1発、撃破では回復しない', () => {
  assert.equal(Math.floor(STRIKE.manaMax / STRIKE.bolt.cost), 2);
  assert.equal(Math.floor(STRIKE.manaMax / STRIKE.meteor.cost), 1);
  assert.equal(STRIKE.killRegen, 0);
});
t('塔の強化: Lv3まで、お金が要り、射程・爆発・攻撃が育つ', () => {
  const g = new Game(); g.gold = 1000;
  g.placeTower(2, 'mage');
  const c1 = g.upgradeCost(2), c2 = (g.upgradeTower(2), g.upgradeCost(2));
  assert.equal(c1, Math.ceil(TOWERS.mage.cost * TOWER_UPGRADE.costRatio[0]));
  assert.equal(g.towers[0].lv, 2); assert.ok(c2 > c1);
  assert.equal(g.upgradeTower(2), true); assert.equal(g.towers[0].lv, 3);
  assert.equal(g.upgradeTower(2), false, 'Lv3が上限'); assert.equal(g.upgradeCost(2), 0);
  const a = g.towerStats('mage', 1), b = g.towerStats('mage', 3);
  assert.ok(b.splash > a.splash * 1.5 && b.knock > a.knock && b.damage > a.damage && b.range > a.range && b.cooldown < a.cooldown);
  const g2 = new Game(); g2.gold = 0; g2.placeTower(2, 'archer'); g2.gold = 1; assert.equal(g2.upgradeTower(2), false, '金不足');
});
t('強化した塔の爆発は広い（impactイベントに半径とLv）', () => {
  const g = new Game(); g.gold = 1000; g.placeTower(2, 'mage');
  const radius = lv => { const t = g.towers[0]; g.events.length = 0; g.impact({ tx: 0, ty: 0, tower: 'mage', lv, target: { hp: 0 } }, TOWERS.mage); return g.events.find(e => e.type === 'impact'); };
  const e1 = radius(1), e3 = radius(3);
  assert.ok(e3.radius > e1.radius * 1.5 && e3.lv === 3);
});
t('塔を売る: 払った分の一部が戻り、同じ場所に置き直せる', () => {
  const g = new Game(); g.gold = 1000; g.placeTower(2, 'mage'); g.upgradeTower(2);
  const invested = TOWERS.mage.cost + g.towers[0].invested - TOWERS.mage.cost;
  const before = g.gold, v = g.sellValue(2);
  assert.equal(v, Math.floor(invested * TOWER_UPGRADE.sellRatio));
  assert.equal(g.sellTower(2), true); assert.equal(g.gold, before + v); assert.equal(g.towers.length, 0);
  assert.equal(g.placeTower(2, 'ice'), true);
  assert.equal(g.sellTower(5), false);
});
t('壊れた塔は強化できないが売れる', () => {
  const g = new Game(); g.gold = 1000; g.placeTower(2, 'archer');
  g.hurtTower(g.towers[0], 1e6);
  assert.equal(g.upgradeTower(2), false); assert.equal(g.sellTower(2), true);
});


// ---- ウェーブ制 ----
t('ウェーブ: 群れが全滅したら休憩、時間が来るか「呼ぶ」と次の波が来る', () => {
  const g = new Game(); assert.equal(g.waveCount, 11);
  run(g, WAVES.firstDelay + 0.5); assert.equal(g.wave, 0); assert.ok(g.waveStarted && g.enemies.length > 0);
  g.towers.length = 0;
  g.gold = 0; g.mana = 0;
  // 出し切って全員を倒す→休憩
  for (let i = 0; i < 4000 && !g.resting; i++) { g.update(0.05); for (const e of g.enemies) e.hp = 0; }
  assert.ok(g.resting, '休憩に入る'); assert.equal(g.restLeft, WAVES.rest);
  assert.ok(g.events.some(e => e.type === 'waveClear'));
  const sp = g.nextSpawn; g.update(WAVES.rest / 2); assert.equal(g.nextSpawn, sp, '休憩中は敵が出ない');
  assert.equal(g.enemies.length, 0);
  const left = g.restLeft, gold = g.gold;
  assert.equal(g.callNextWave(), true);
  assert.equal(g.gold, gold + Math.floor(left * WAVES.bonusPerSec), '残り時間に応じてお金');
  assert.equal(g.wave, 1); assert.equal(g.resting, false);
  assert.equal(g.callNextWave(), false, '休憩中でなければ呼べない');
  // 呼ばなくても時間で次へ
  for (let i = 0; i < 4000 && !g.resting; i++) { g.update(0.05); for (const e of g.enemies) e.hp = 0; }
  g.update(WAVES.rest + 0.1); assert.equal(g.wave, 2);
});
t('ウェーブ: 修理は休憩中にできる（殴る敵がいない）', () => {
  const g = new Game(); g.placeTower(2, 'mage'); const tw = g.towers[0];
  g.hurtTower(tw, 100); g.gold = 100; g.towers[0].lastHit = -99;
  g.resting = true; g.restLeft = WAVES.rest; g.waveStarted = true;
  assert.equal(g.repairTower(2), true);
});
t('鬼: オークが塔を殴る強さは ふつう より弱い', () => {
  assert.ok(DIFFICULTY.oni.atk < 1);
});
t('見た目: オークが塔を殴ると振り下ろしの瞬間に smash が出て、倒れた敵には飛ぶ向きがつく', () => {
  const g = new Game(); g.placeTower(2, 'mage'); const tw = g.towers[0];
  g.nextSpawn = 0; g.waveStarted = true; g.waveT = 0;
  const p = g.posAt(0);
  g.enemies.push({ id: 99, type: 'orc', hp: 1000, maxHp: 1000, dist: 0, spd: 1, x: tw.x, y: tw.y + 20, slowUntil: 0, slow: 1, flash: 0, face: 1, swingT: 0, target: null, knockMul: 1 });
  g.enemies[0].dist = 100; const q = g.posAt(100); tw.x = q.x + 20; tw.y = q.y; let smashes = 0;
  for (let i = 0; i < 40; i++) { g.update(0.05); smashes += g.events.filter(e => e.type === 'smash').length; g.events.length = 0; g.enemies[0].dist = 100; }
  assert.ok(smashes >= 1 && smashes <= 3, '周期ごとに1回当たる: ' + smashes);
  const e = g.enemies[0]; g.damage(e, 99999);
  const k = g.events.find(x => x.type === 'kill');
  assert.ok(k && Math.abs(Math.hypot(k.bx, k.by) - 1) < 1e-6, '飛ぶ向きは単位ベクトル');
});
t('見た目: 軽い敵ほど遠くへ飛び、重い敵は近い', () => {
  assert.ok(ENEMIES.wolf.fly.dist > ENEMIES.goblin.fly.dist);
  assert.ok(ENEMIES.goblin.fly.dist > ENEMIES.orc.fly.dist * 3);
  assert.ok(ENEMIES.boss.fly.dist <= ENEMIES.orc.fly.dist);
});

// ---- チュートリアルとストーリー ----
import { CAMPAIGN, TUTORIAL_DEFS, STAGE_DEFS as SD } from '../js/config.js';
import { STORY, SPEAKERS, storyFor } from '../js/story.js';
import { newCampaignGame, migrateSave, isTutorial } from '../js/campaign.js';
import { PAD_LOCK, COURSE_INFO } from '../js/config.js';
import { tutorialHint } from '../js/tutorial.js';
t('キャンペーン: チュートリアル2つ→ステージ1〜10、どれも会話の前後がある', () => {
  assert.deepEqual(CAMPAIGN.map(c => c.id), ['tutorial1', 'tutorial2', ...Array.from({ length: 10 }, (_, i) => 'stage' + (i + 1))]);
  assert.equal(CAMPAIGN.filter(c => c.tutorial != null).length, TUTORIAL_DEFS.length);
  for (const c of CAMPAIGN) for (const w of ['before', 'after']) {
    const lines = storyFor(c.id, w);
    assert.ok(lines.length >= 1 && lines.length <= 3, `${c.id}.${w}`);
    for (const [who, text] of lines) assert.ok(SPEAKERS[who] && text, `${c.id}.${w} ${who}`);
  }
  assert.deepEqual(storyFor('nothing', 'before'), []);
  assert.ok(STORY.tutorial2.bossAppears, '魔王がゲーム画面で姿を見せる');
  assert.equal(STORY.tutorial2.after[0][0], 'ガルド隊長');
  assert.equal(STORY.tutorial2.afterDark[0][0], '弓兵', '暗くなったあとの会話');
});
t('チュートリアル1: ゴブリンだけで少なめ、難しさは選べず誰でもクリアできる', () => {
  const g = newCampaignGame(0, 'oni');
  assert.equal(g.difficulty, 'normal');
  assert.ok(g.stage.spawns.every(s => s.type === 'goblin'));
  assert.ok(g.stage.spawns.length <= 20);
  const idle = newCampaignGame(0); run(idle, 400);
  assert.equal(idle.state, 'won', '塔を置かなくても負けない');
  const g2 = newCampaignGame(0); g2.placeTower(2, 'archer'); run(g2, 400);
  assert.equal(g2.state, 'won'); assert.equal(g2.leaked, 0);
});
t('チュートリアル2: オークが塔を殴って傷つけ、修理と強化ができてクリアできる', () => {
  const g = newCampaignGame(1);
  assert.ok(g.stage.spawns.some(s => s.type === 'orc'));
  g.placeTower(2, 'archer'); g.placeTower(4, 'archer');
  let hurt = false, fixed = false;
  for (let i = 0; i < 20000 && g.state === 'playing'; i++) {
    g.update(0.05);
    if (g.towers.some(x => x.hp < x.maxHp)) hurt = true;
    for (const tw of g.towers) if (tw.hp < tw.maxHp && g.repairTower(tw.pad)) fixed = true;
    if (g.towers[0].lv < 2) g.upgradeTower(g.towers[0].pad);
  }
  assert.ok(hurt, '塔が傷む'); assert.ok(fixed, '修理できる'); assert.ok(g.towers[0].lv >= 2, '強化できる');
  assert.equal(g.state, 'won');
});
t('チュートリアルのガイド: 置く→（修理）→強化の順に、光らせる場所を出す', () => {
  const g = newCampaignGame(0), ui = { selected: 'mage', selPad: -1 };
  assert.equal(tutorialHint(g, ui).button, 'archer');
  ui.selected = 'archer'; assert.equal(tutorialHint(g, ui).pad, 2);
  g.placeTower(2, 'archer'); assert.equal(tutorialHint(g, ui).pad, 4);
  assert.equal(tutorialHint(new Game(), ui), null, '通常ステージはガイドなし');
  const r = newCampaignGame(1); r.placeTower(2, 'archer'); r.placeTower(4, 'archer');
  const tw = r.towers[0]; tw.hp = 100;
  assert.equal(tutorialHint(r, ui).pad, 2, '傷んだ塔を光らせる');
  ui.selPad = 2; assert.equal(tutorialHint(r, ui).button, 'fix');
  tw.lastHit = r.time; assert.ok(!tutorialHint(r, ui).button, '殴られている間は待つ');
  tw.hp = tw.maxHp; tw.lastHit = -99; ui.selPad = -1;
  assert.ok(tutorialHint(r, ui).pad >= 0, '強化する塔を光らせる');
  ui.selPad = 2; assert.equal(tutorialHint(r, ui).button, 'up');
});
t('セーブ移行: 古いセーブはチュートリアル分ずれる / 新規はそのまま', () => {
  assert.equal(migrateSave({ cleared: 2 }).cleared, 4);
  assert.equal(migrateSave({}).cleared, 0);
  const s = migrateSave({ cleared: 3, ver: 2 }); assert.equal(s.cleared, 3);
  assert.ok(isTutorial(0) && isTutorial(1) && !isTutorial(2));
  assert.equal(newCampaignGame(2).stage.name, SD[0].name);
});
t('入口の10%の敵には塔・雷・隕石・必殺魔法が当たらない（チュートリアル・全ステージ）', () => {
  for (let i = 0; i < CAMPAIGN.length; i++) {
    const g = newCampaignGame(i); g.gold = 9999; g.gauge = 100; g.mana = 999;
    const ok = [...g.pads.keys()].filter(k => !g.lockedPads.has(k));
    for (const k of ok.slice(0, 4)) g.placeTower(k, 'archer');
    for (const type of ['goblin', 'bat']) {
      const lim = g.roads[0].length * PAD_LOCK.ratio;
      const e = { id: 99, type, hp: 50, maxHp: 50, lane: 0, dist: lim * 0.5, spd: 1, x: 0, y: 0, slowUntil: 0, slow: 1, flash: 0, face: 1, swingT: 0, target: null };
      const p = g.posOn(e, e.dist); e.x = p.x; e.y = p.y; g.enemies = [e];
      assert.ok(g.isSafe(e));
      g.castStrike(e.x, e.y, 'meteor'); for (let k = 0; k < 120; k++) { e.dist = lim * 0.5; g.update(0.05); }
      assert.equal(e.hp, 50, CAMPAIGN[i].id + ' ' + type + ' 入口では無傷');
      g.castUltimate(); assert.equal(e.hp, 50);
      e.dist = lim + 5; assert.ok(!g.isSafe(e));
    }
  }
});
console.log(`\n${n} tests passed`);
import { ENDING } from '../js/story.js';
import { ENDING_VIEW } from '../js/config.js';
t('エンディング: 3場面の会話（2〜3行以内）とスタッフロール', () => {
  assert.equal(ENDING.scenes.length, 4);
  assert.deepEqual(ENDING.scenes[0].lines, [['主人公', 'みんな、続け！']], '突入の場面のあとの新しいせりふ');
  assert.deepEqual(ENDING.scenes[1].lines, STORY.stage10.after, '場面1は今の最後のせりふ');
  for (const s of ENDING.scenes) { assert.ok(ENDING_VIEW.bgs[s.bg], s.bg); assert.ok(s.lines.length >= 1 && s.lines.length <= 3); for (const [w] of s.lines) assert.ok(SPEAKERS[w], w); }
  const txt = ENDING.credits.map(c => c[1]).join('|');
  for (const w of ['吹き飛ばせ', 'やす', 'Claude', 'Gemini']) assert.ok(txt.includes(w), w);
  assert.equal(ENDING.fin, 'おしまい');
});

t('必殺魔法: ultDone に倒した数が入り、倒れた敵の kill に ult が付く（強さは同じ）', () => {
  const g = new Game(); g.gold = 0;
  const near = []; for (let i = 0; i < 6; i++) { g.enemies.push({ id: 900 + i, type: 'goblin', hp: 26, maxHp: 26, dist: 400 + i * 10, x: 0, y: 0, face: 1, slowUntil: 0, flash: 0, hitT: 0, lat: 0 }); }
  for (const e of g.enemies) { const p = g.posOn(e, e.dist); e.x = p.x; e.y = p.y; }
  g.gauge = ULTIMATE.max; g.events.length = 0;
  assert.equal(g.castUltimate(), true);
  const done = g.events.filter(e => e.type === 'ultDone');
  assert.equal(done.length, 1);
  assert.equal(done[0].count, g.events.filter(e => e.type === 'kill').length);
  assert.ok(done[0].count >= 1);
  assert.ok(g.events.filter(e => e.type === 'kill').every(e => e.ult === true));
  assert.equal(g.events.filter(e => e.type === 'ultimate').length, 1);
});

t('BGM: 4曲とも読めて、パートの長さがそろい、音が高すぎ・低すぎない', () => {
  for (const k of ['title', 'battle', 'last', 'ending']) assert.ok(BGM_TRACKS[BGM_SCENES[k]], k);
  for (const [name, def] of Object.entries(BGM_TRACKS)) {
    const T = parseTrack(def);
    assert.ok(T.steps >= 4 * T.barSteps, name + ' は4小節以上');
    for (const p of T.parts) for (const s of p.steps) if (s) for (const m of s.notes) { const f = midiFreq(T.root + (p.sh || 0) + m); assert.ok(f > 30 && f < 3000, `${name}: ${f}Hz`); }
    assert.ok(T.stepSec > 0.05 && T.stepSec < 0.6);
  }
});
