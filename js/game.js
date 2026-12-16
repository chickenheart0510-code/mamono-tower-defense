// ゲームロジック。描画・DOMには依存しない（Nodeでテスト可能）。
import { PATH, TOWERS, TOWER_UPGRADE, PAD_LOCK, ENEMIES, TOWER_HP, REPAIR, SWING_HIT, ULTIMATE, STRIKE, START, WAVES, DIFFICULTY, KNOCK_RESIST, AIR_ALT, ENEMY_MOTION, GATE, stageFor } from './config.js';

// 道（折れ線）から「進んだ距離 → 座標」を引く関数と全長を作る
export function makePath(path) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [x1, y1] = path[i], [x2, y2] = path[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    segs.push({ x1, y1, x2, y2, len, start: total });
    total += len;
  }
  const posAt = d => {
    d = Math.max(0, Math.min(total, d));
    for (const s of segs) {
      if (d <= s.start + s.len) {
        const t = (d - s.start) / s.len;
        return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t };
      }
    }
    const l = segs[segs.length - 1];
    return { x: l.x2, y: l.y2 };
  };
  return { posAt, length: total };
}
// 入口の置けない範囲。stage = { paths, pads }。
// prefixes=各道の入口〜ratio までの折れ線 / locked=置けない置き場の番号の配列。ゲームとコース一覧ページの両方が使う
export function lockInfo(stage) {
  const paths = stage.paths || [stage.path], locked = new Set();
  const prefixes = paths.map(path => {
    const r = makePath(path), end = r.length * PAD_LOCK.ratio, pts = [];
    for (let d = 0; d < end; d += 4) { const q = r.posAt(d); pts.push([q.x, q.y]); }
    const e = r.posAt(end); pts.push([e.x, e.y]);
    stage.pads.forEach(([px, py], i) => {
      let dp = Infinity, dr = Infinity;
      for (let d = 0; d <= r.length; d += 4) { const q = r.posAt(d), h = Math.hypot(q.x - px, q.y - py); if (d <= end) dp = Math.min(dp, h); else dr = Math.min(dr, h); }
      if (dp - dr <= PAD_LOCK.slack) locked.add(i);
    });
    return pts;
  });
  return { prefixes, locked: [...locked].sort((a, b) => a - b) };
}
const stage1Path = makePath(PATH);
export const PATH_LENGTH = stage1Path.length;
export const posAt = stage1Path.posAt; // ステージ1の道（テスト用）

export class Game {
  constructor(stageIndex = 0, difficulty = 'normal', stage = null) { // stage=作り済みのステージ（チュートリアル用）
    this.difficulty = difficulty;
    this.stageIndex = stageIndex;
    this.stage = stage || stageFor(stageIndex, difficulty);
    this.tutorial = this.stage.tutorial || null;
    this.pads = this.stage.pads;
    const lk = lockInfo(this.stage);
    this.lockedPads = new Set(lk.locked);   // 入口に近くて塔を置けない置き場
    this.lockZones = lk.prefixes;           // 置けない範囲の道（描画用）
    this.roads = (this.stage.paths || [this.stage.path]).map(makePath); // 道が2本以上のステージは敵が lane ごとの道を歩く
    this.goalDist = this.roads.map(r => Math.max(1, r.length - GATE.back)); // 門までの距離（これ以上は歩かない）
    this.gates = this.goalDist.map((d, i) => this.roads[i].posAt(d)); // 門の場所
    this.posAt = this.roads[0].posAt;
    this.pathLength = this.goalDist[0];
    this.maxDist = 0; // 敵が道のどこまで来たか（最大の進行距離）
    this.state = 'playing'; // playing | won | lost
    this.time = 0;
    this.gold = (this.stage.startGold ?? START.gold) + (DIFFICULTY[difficulty].startGold || 0);
    this.lives = this.stage.lives ?? START.lives;
    this.gauge = 0;
    this.enemies = [];
    this.towers = []; // {type,pad,x,y,cd}
    this.projectiles = [];
    this.events = []; // 描画側が消費する {type,x,y,...}
    this.nextSpawn = 0;
    this.nextId = 1;
    this.kills = 0;
    this.wasReady = false;
    this.mana = STRIKE.manaStart;
    this.strikes = []; // 着弾待ちの雷・隕石
    this.leaked = 0;   // ゴールまで抜けた敵の数
    this.wave = 0;          // 今の（または次の）ウェーブ番号(0始まり)
    this.waveT = -(this.stage.firstDelay ?? WAVES.firstDelay); // 今のウェーブが始まってからの秒数（負=開始待ち）
    this.resting = false;   // 休憩中か
    this.restLeft = 0;
    this.waveStarted = false;
  }

  // 入口の10%を歩いている間は、塔・雷・隕石・必殺魔法のどれも当たらない（まだ攻撃できない）
  isSafe(e) { return e.dist < this.roads[e.lane || 0].length * PAD_LOCK.ratio; }
  // 空の敵が来るウェーブか（w=ウェーブ番号 0始まり）
  waveHasAir(w) { return this.stage.spawns.some(s => s.wave === w && ENEMIES[s.type].air); }
  get hasAir() { return this.stage.spawns.some(s => ENEMIES[s.type].air); }
  // 敵 e が lane の道で距離 d 進んだ所
  posOn(e, d) { return this.roads[e.lane || 0].posAt(d); }
  // 塔 type が敵 e を撃てるか（空の敵は弓兵の塔だけ）
  canHit(type, e) { return !ENEMIES[e.type].air || type === 'archer'; }

  // 塔の種類ごとの実効値。強化するほど爆発・吹き飛ばし・攻撃が育つ（魔法の塔は特に大きく育つ）
  towerStats(type, lv = 1) {
    const def = TOWERS[type];
    const i = Math.min(Math.max(1, lv), TOWER_UPGRADE.maxLevel) - 1;
    const up = TOWER_UPGRADE.levels[i];
    // 魔法の塔は爆発・吹き飛ばし・攻撃が専用の表で育つ（ほかの塔の共通倍率とは掛け合わせない）
    const m = type === 'mage' ? TOWER_UPGRADE.mage[i] : up;
    const splash = def.splash * m.splash, knock = def.knock * m.knock, damage = def.damage * m.damage;
    return { splash, knock, damage, range: def.range * up.range, cooldown: def.cooldown * up.rate };
  }

  // 見た目の段(魔法の塔のLvごとの飾り)
  mageLook(lv = 1) { return TOWER_UPGRADE.mage[Math.min(Math.max(1, lv), TOWER_UPGRADE.maxLevel) - 1].look; }
  get ultimateReady() { return this.gauge >= ULTIMATE.max; }
  get waveCount() { return this.stage.waveCount; }
  get totalTime() { return Math.max(...this.stage.spawns.map(s => s.t)); }

  placeTower(padIndex, type) {
    const def = TOWERS[type];
    if (this.state !== 'playing' || !def || !this.pads[padIndex]) return false;
    if (this.towers.some(t => t.pad === padIndex) || this.lockedPads.has(padIndex)) return false;
    if (this.gold < def.cost) return false;
    this.gold -= def.cost;
    const [x, y] = this.pads[padIndex];
    this.towers.push({ type, pad: padIndex, x, y, lv: 1, invested: def.cost, cd: 0, angle: 0, hp: TOWER_HP.hp, maxHp: TOWER_HP.hp, broken: false, warned: false, hitCd: 0, repairing: 0, lastHit: -99 });
    this.events.push({ type: 'place', x, y, tower: type });
    return true;
  }

  // 塔の強化（Lv3まで）。お金が足りない・最大Lv・壊れている/修理中は不可
  upgradeCost(padIndex) {
    const t = this.towers.find(x => x.pad === padIndex);
    if (!t || t.lv >= TOWER_UPGRADE.maxLevel) return 0;
    return Math.ceil(TOWERS[t.type].cost * TOWER_UPGRADE.costRatio[t.lv - 1]);
  }
  canUpgrade(padIndex) {
    const t = this.towers.find(x => x.pad === padIndex);
    return this.state === 'playing' && !!t && t.lv < TOWER_UPGRADE.maxLevel && !t.broken && t.repairing <= 0 && this.gold >= this.upgradeCost(padIndex);
  }
  upgradeTower(padIndex) {
    if (!this.canUpgrade(padIndex)) return false;
    const t = this.towers.find(x => x.pad === padIndex), cost = this.upgradeCost(padIndex);
    this.gold -= cost; t.invested += cost; t.lv++;
    this.events.push({ type: 'upgrade', x: t.x, y: t.y, tower: t.type, lv: t.lv });
    return true;
  }
  // 売ると払ったお金の一部が戻り、その場所に別の塔を置き直せる（壊れていても売れる）
  sellValue(padIndex) {
    const t = this.towers.find(x => x.pad === padIndex);
    return t ? Math.floor(t.invested * TOWER_UPGRADE.sellRatio) : 0;
  }
  sellTower(padIndex) {
    if (this.state !== 'playing') return false;
    const i = this.towers.findIndex(x => x.pad === padIndex);
    if (i < 0) return false;
    const t = this.towers[i], v = this.sellValue(padIndex);
    this.gold += v; this.towers.splice(i, 1);
    this.projectiles = this.projectiles.filter(p => p.from !== t);
    this.events.push({ type: 'sell', x: t.x, y: t.y, value: v });
    return true;
  }

  // 修理費。壊れた塔・傷んだ塔は、減った分に比例（無傷なら0）
  repairCost(padIndex) {
    const t = this.towers.find(x => x.pad === padIndex);
    if (!t || t.hp >= t.maxHp) return 0;
    return Math.max(1, Math.ceil(TOWERS[t.type].cost * TOWER_HP.repairCost * (1 - t.hp / t.maxHp)));
  }

  // 殴られている最中（直前に殴られた）か
  isUnderAttack(t) { return this.time - t.lastHit < REPAIR.hitLock; }
  canRepair(padIndex) {
    const t = this.towers.find(x => x.pad === padIndex);
    return !!t && t.repairing <= 0 && t.hp < t.maxHp && !this.isUnderAttack(t);
  }

  // 修理開始。お金は先払い、REPAIR.time 秒かかり、その間その塔は撃てない
  repairTower(padIndex) {
    if (this.state !== 'playing') return false;
    const t = this.towers.find(x => x.pad === padIndex);
    const cost = this.repairCost(padIndex);
    if (!t || cost <= 0 || this.gold < cost || !this.canRepair(padIndex)) return false;
    this.gold -= cost;
    t.repairing = REPAIR.time;
    this.events.push({ type: 'repairStart', x: t.x, y: t.y });
    return true;
  }

  hurtTower(t, amount) {
    if (t.broken || t.repairing > 0) return;
    t.hp -= amount;
    if (amount > 0) t.lastHit = this.time;
    if (t.hitCd <= 0) { t.hitCd = 0.4; this.events.push({ type: 'towerHit', x: t.x, y: t.y }); }
    if (t.hp <= 0) {
      t.hp = 0; t.broken = true;
      this.events.push({ type: 'towerBreak', x: t.x, y: t.y });
    } else if (!t.warned && t.hp <= t.maxHp * TOWER_HP.warnRatio) {
      t.warned = true;
      this.events.push({ type: 'towerWarn', x: t.x, y: t.y });
    }
  }

  // 吹き飛ばし後の道の位置。続けて飛ばされるほど疲れて飛びにくくなる（入口で永遠に押し戻す手詰まりを防ぐ）
  knockedDist(e, amount) {
    const fatigue = Math.max(0, (e.knockFatigue || 0) - (this.time - (e.knockedAt ?? this.time)) * KNOCK_RESIST.recover);
    const d = amount * (e.knockMul ?? 1) / (1 + KNOCK_RESIST.per * fatigue);
    e.knockFatigue = fatigue + 1; e.knockedAt = this.time;
    return Math.max(0, e.dist - d);
  }
  // 敵が道を歩いた割合（0〜1）
  progress(e) { return Math.min(1, e.dist / this.goalDist[e.lane || 0]); }

  // 天罰タップ。kind='bolt'|'meteor'。魔力が足りなければ撃てない。着弾は delay 秒後（その時いる敵が対象）
  castStrike(x, y, kind = 'bolt') {
    const def = STRIKE[kind];
    if (this.state !== 'playing' || !def || this.mana < def.cost) return false;
    this.mana -= def.cost;
    const radius = def.radius;
    this.strikes.push({ kind, x, y, radius, t: def.delay });
    this.events.push({ type: 'strikeWarn', kind, x, y, radius, delay: def.delay });
    return true;
  }

  resolveStrike(s) {
    const def = STRIKE[s.kind];
    const victims = this.enemies.filter(e => e.hp > 0 && !this.isSafe(e) && Math.hypot(e.x - s.x, e.y - s.y) <= s.radius + ENEMIES[e.type].size);
    this.events.push({ type: 'strike', kind: s.kind, x: s.x, y: s.y, radius: s.radius, count: victims.length });
    const kb = def.knock;
    for (const e of victims) {
      const boss = !!ENEMIES[e.type].boss;
      if (!boss) {
        const to = this.knockedDist(e, kb);
        const q = this.posOn(e, to);
        this.events.push({ type: 'knock', x: e.x, y: e.y, x2: q.x, y2: q.y, dist: e.dist - to, tower: 'strike' });
        e.dist = to;
      }
      this.damage(e, (boss ? def.bossDamage : def.damage));
    }
  }

  // 休憩中に「次の波を呼ぶ」。残り時間に応じてお金がもらえる
  callNextWave() {
    if (this.state !== 'playing' || !this.resting) return false;
    const bonus = Math.floor(this.restLeft * WAVES.bonusPerSec);
    this.gold += bonus;
    this.events.push({ type: 'callWave', bonus });
    this.startNextWave();
    return true;
  }
  startNextWave() {
    this.resting = false; this.restLeft = 0;
    this.wave++; this.waveT = 0; this.waveStarted = true;
    this.events.push({ type: 'waveStart', wave: this.wave + 1, air: this.waveHasAir(this.wave) });
  }

  castUltimate() {
    if (this.state !== 'playing' || !this.ultimateReady) return false;
    this.gauge = 0;
    const killsBefore = this.kills;
    this.events.push({ type: 'ultimate' });
    this.casting = true; // この間に倒れた敵の kill イベントに ult=true を付ける（見た目だけ。強さは変えない）
    for (const e of this.enemies.slice()) {
      if (this.isSafe(e)) continue;
      const def = ENEMIES[e.type];
      this.events.push({ type: 'ultHit', x: e.x, y: e.y });
      const kb = ULTIMATE.knock * (e.knockMul ?? 1);
      const q = this.posOn(e, Math.max(0, e.dist - kb));
      this.events.push({ type: 'knock', x: e.x, y: e.y, x2: q.x, y2: q.y, dist: kb, tower: 'ult' });
      e.dist = Math.max(0, e.dist - kb);
      this.damage(e, def.boss ? ULTIMATE.bossDamage : ULTIMATE.damage, true);
    }
    this.casting = false;
    this.events.push({ type: 'ultDone', count: this.kills - killsBefore });
    return true;
  }

  damage(e, amount, noFlash) {
    if (e.hp <= 0) return;
    e.hp -= amount;
    e.flash = noFlash ? 0 : 0.08;
    if (e.hp <= 0) {
      const def = ENEMIES[e.type];
      this.gold += def.gold * (DIFFICULTY[this.difficulty].gold || 1);
      this.gauge = Math.min(ULTIMATE.max, this.gauge + def.gauge);
      this.kills++;
      this.mana = Math.min(STRIKE.manaMax, this.mana + (def.boss ? STRIKE.bossKillRegen : STRIKE.killRegen));
      const back = this.posOn(e, Math.max(0, e.dist - 30)), bl = Math.hypot(back.x - e.x, back.y - e.y) || 1;
      this.events.push({ type: 'kill', x: e.x, y: e.y - (def.air ? AIR_ALT : 0), enemy: e.type, bx: (back.x - e.x) / bl, by: (back.y - e.y) / bl, face: e.face, ...(this.casting ? { ult: true } : {}) });
    }
  }

  update(dt) {
    if (this.state !== 'playing') return;
    this.time += dt;
    this.mana = Math.min(STRIKE.manaMax, this.mana + STRIKE.regenPerSec * (this.resting ? WAVES.restManaMult : 1) * dt);
    for (const s of this.strikes) { s.t -= dt; if (s.t <= 0) { s.done = true; this.resolveStrike(s); } }
    this.strikes = this.strikes.filter(s => !s.done);
    this.gauge = Math.min(ULTIMATE.max, this.gauge + ULTIMATE.passivePerSec * dt);

    const sp = this.stage.spawns;
    if (this.resting) {
      this.restLeft -= dt;
      if (this.restLeft <= 0) this.startNextWave();
    } else {
      this.waveT += dt;
      if (!this.waveStarted && this.waveT >= 0) { this.waveStarted = true; this.events.push({ type: 'waveStart', wave: this.wave + 1, air: this.waveHasAir(this.wave) }); }
    }
    while (!this.resting && this.waveStarted && this.nextSpawn < sp.length && sp[this.nextSpawn].wave === this.wave && sp[this.nextSpawn].rt <= this.waveT) {
      const def = ENEMIES[sp[this.nextSpawn].type];
      const hp = def.hp * (sp[this.nextSpawn].hpMult || 1);
      const lane = sp[this.nextSpawn].lane || 0, p = this.roads[lane].posAt(0);
      this.enemies.push({
        id: this.nextId++, type: sp[this.nextSpawn].type, hp, maxHp: hp, lane,
        dist: 0, spd: (sp[this.nextSpawn].speedMult || 1) * (1 + (hash01(this.nextId, 3) - 0.5) * 2 * ENEMY_MOTION.spdVar),
        jit: hash01(this.nextId, 1), jit2: hash01(this.nextId, 2), lat: ((this.nextId * 0.6180339887) % 1 - 0.5) * 2 * Math.min(ENEMY_MOTION.latMax, def.size * ENEMY_MOTION.lat), x: p.x, y: p.y, slowUntil: 0, slow: 1, flash: 0, face: 1, swingT: 0, target: null, knockMul: sp[this.nextSpawn].knockMul ?? def.knockMul ?? 1,
      });
      this.nextSpawn++;
    }

    for (const e of this.enemies) {
      const def = ENEMIES[e.type];
      const m = this.time < e.slowUntil ? e.slow : 1;
      e.dist += def.speed * (e.spd || 1) * m * dt;
      e.flash = Math.max(0, e.flash - dt);
      const p = this.posOn(e, e.dist);
      const ahead = this.posOn(e, e.dist + 4); // 進む向き（絵が向きを変えるため）
      { const dx = ahead.x - p.x, dy = ahead.y - p.y, L = Math.hypot(dx, dy) || 1; // 道の幅の中で左右にずらす（固まりに見えないように）
        const la = e.lat || 0; e.x = p.x - dy / L * la; e.y = p.y + dx / L * la; }
      if (Math.abs(ahead.x - p.x) > 0.5) e.face = ahead.x > p.x ? 1 : -1;
      this.maxDist = Math.max(this.maxDist, this.progress(e) * this.pathLength);
      if (e.dist >= this.goalDist[e.lane || 0]) { // 門に着いた: 中に入ってライフが減る
        this.lives -= def.leak;
        e.hp = 0; e.leaked = true; this.leaked++;
        const g = this.gates[e.lane || 0];
        this.events.push({ type: 'leak', x: e.x, y: e.y, gx: g.x, gy: g.y, enemy: e.type, face: e.face, n: def.leak, lives: Math.max(0, this.lives) });
        continue;
      }
      if (def.atk) { // 通りがかりに最も近い塔を殴る
        let near = null, nd = def.atkRange;
        for (const t of this.towers) {
          if (t.broken || t.repairing > 0) continue;
          const d = Math.hypot(t.x - e.x, t.y - e.y);
          if (d <= nd) { nd = d; near = t; }
        }
        if (near) {
          this.hurtTower(near, def.atk * (DIFFICULTY[this.difficulty].atk || 1) * (this.stage.atkMul ?? 1) * dt);
          // 腕を振り下ろす動き。当たる瞬間に smash（塔が揺れ、火花と破片が飛ぶ）
          const hitAt = def.swing * SWING_HIT, prev = e.swingT;
          e.target = near; e.swingT += dt;
          if (prev < hitAt && e.swingT >= hitAt) {
            near.smashAt = this.time;
            this.events.push({ type: 'smash', x: near.x, y: near.y, big: !!def.boss, enemy: e.type });
          }
          if (e.swingT >= def.swing) e.swingT -= def.swing;
        } else { e.target = null; e.swingT = 0; }
      }
    }

    for (const t of this.towers) {
      const def = TOWERS[t.type], st = this.towerStats(t.type, t.lv);
      t.hitCd -= dt;
      if (t.repairing > 0) {
        t.repairing -= dt;
        if (t.repairing <= 0) {
          t.repairing = 0; t.hp = t.maxHp; t.broken = false; t.warned = false;
          this.events.push({ type: 'repair', x: t.x, y: t.y });
        }
        continue;
      }
      if (t.broken) continue;
      t.cd -= dt;
      if (t.cd > 0) continue;
      let best = null;
      for (const e of this.enemies) {
        if (e.hp <= 0 || this.isSafe(e) || !this.canHit(t.type, e)) continue;
        if (Math.hypot(e.x - t.x, e.y - t.y) > st.range) continue;
        if (def.slow && this.time < e.slowUntil && best && this.time >= best.slowUntil) continue;
        if (!best || e.dist > best.dist) best = e;
      }
      if (!best) continue;
      t.cd = st.cooldown;
      t.angle = Math.atan2(best.y - t.y, best.x - t.x);
      this.projectiles.push({ x: t.x, y: t.y, tx: best.x, ty: best.y, target: best, tower: t.type, lv: t.lv, evo: t.type === 'mage' ? this.mageLook(t.lv) : 0, from: t });
      this.events.push({ type: 'shoot', x: t.x, y: t.y, tower: t.type });
    }

    for (const p of this.projectiles) {
      const def = TOWERS[p.tower];
      if (p.target.hp > 0) { p.tx = p.target.x; p.ty = p.target.y - (ENEMIES[p.target.type].air ? AIR_ALT : 0); }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), step = def.projSpeed * dt;
      if (d <= step) { this.impact(p, def); p.done = true; }
      else { p.x += dx / d * step; p.y += dy / d * step; }
    }

    this.enemies = this.enemies.filter(e => e.hp > 0);
    this.projectiles = this.projectiles.filter(p => !p.done);

    if (this.ultimateReady && !this.wasReady) this.events.push({ type: 'gaugeFull' });
    this.wasReady = this.ultimateReady;

    if (this.lives <= 0) { this.lives = 0; this.state = 'lost'; }
    else if (this.nextSpawn >= sp.length && this.enemies.length === 0) this.state = 'won';
    else if (!this.resting && this.waveStarted && this.enemies.length === 0 && (this.nextSpawn >= sp.length || sp[this.nextSpawn].wave !== this.wave)) {
      // この波の敵が全員いなくなった（倒した・抜けた）→ 休憩
      this.resting = true; this.restLeft = this.stage.rest ?? WAVES.rest;
      this.events.push({ type: 'waveClear', wave: this.wave + 1 });
    }
  }

  impact(p, def) {
    const st = this.towerStats(p.tower, p.lv);
    const victims = st.splash
      ? this.enemies.filter(e => e.hp > 0 && !this.isSafe(e) && this.canHit(p.tower, e) && Math.hypot(e.x - p.tx, e.y - p.ty) <= st.splash)
      : (p.target.hp > 0 && !this.isSafe(p.target) ? [p.target] : []);
    this.events.push({ type: 'impact', x: p.tx, y: p.ty, tower: p.tower, lv: p.lv, radius: st.splash, evo: p.tower === 'mage' ? this.mageLook(p.lv) : 0, count: victims.length });
    for (const e of victims) {
      if (def.slow) { e.slow = def.slow; e.slowUntil = this.time + def.slowTime; }
      if (st.knock && !ENEMIES[e.type].boss) {
        const to = this.knockedDist(e, st.knock);
        const q = this.posOn(e, to);
        this.events.push({ type: 'knock', x: e.x, y: e.y, x2: q.x, y2: q.y, dist: e.dist - to, tower: p.tower, evo: p.tower === 'mage' ? this.mageLook(p.lv) : 0 });
        e.dist = to;
      }
      this.damage(e, st.damage);
    }
  }
}

// 敵ごとの決まった乱数(0〜1)。Math.randomを使わないのでテストが安定する
function hash01(n, k) { const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }
