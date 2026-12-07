// 絵の差し替え口。見た目の描画はすべてこのファイルに集約。
// 画像に替えるときは、各 draw* 関数の中身を ctx.drawImage(...) に置き換えるだけでよい。
// ロジック(game.js)・数値(config.js)には触らなくてよい。
import { WIDTH, HEIGHT, PATH_WIDTH, TOWERS, TOWER_UPGRADE, ENEMIES, TOWER_HP, REPAIR, SWING_HIT, BODY_MAX } from './config.js';

const particles = [];
let flash = 0;
let shake = 0;
let combo = 0, comboTime = 0; // まとめて倒したときのコンボ表示
const COMBO_WINDOW = 0.8, COMBO_MIN = 3;

function drawBackground(ctx) {
  ctx.fillStyle = '#2f5d34';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawPath(ctx, path) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = '#8b6b3e'; ctx.lineWidth = PATH_WIDTH + 8; ctx.stroke();
  ctx.strokeStyle = '#c9a56a'; ctx.lineWidth = PATH_WIDTH; ctx.stroke();
}

function drawPad(ctx, x, y, hover, canBuild) {
  ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.fillStyle = hover ? (canBuild ? 'rgba(255,255,255,.55)' : 'rgba(255,80,80,.5)') : 'rgba(0,0,0,.25)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawRepairBar(ctx, t, game) {
  if (t.repairing > 0) { // 修理中: 進み具合のバー
    const r = 1 - t.repairing / REPAIR.time;
    ctx.fillStyle = '#123'; ctx.fillRect(t.x - 18, t.y - 36, 36, 6);
    ctx.fillStyle = '#6cf'; ctx.fillRect(t.x - 18, t.y - 36, 36 * r, 6);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.strokeRect(t.x - 18, t.y - 36, 36, 6);
    ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🔧', t.x, t.y - 40);
  } else if (t.hp < t.maxHp && game.isUnderAttack(t)) { // 殴られ中は直せない
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💢', t.x + 18, t.y - 24);
  }
}

const SHAKE_TIME = 0.3;
function drawTower(ctx, t, game, now) {
  const k = (game.time - (t.smashAt ?? -99)) / SHAKE_TIME; // 殴られた瞬間の揺れ
  const hit = game.isUnderAttack(t) && !t.broken;
  ctx.save();
  if (k >= 0 && k < 1) ctx.translate(Math.sin(k * 40) * 5 * (1 - k), -Math.max(0, Math.sin(k * 20)) * 2);
  if (hit) { // 殴られ中の塔: 赤く脈打つ輪（小さい画面でも見える）
    ctx.strokeStyle = `rgba(255,60,40,${0.55 + 0.35 * Math.sin(now * 14)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(t.x, t.y - 6, 26, 0, Math.PI * 2); ctx.stroke();
  }
  drawTowerBody(ctx, t, game, now);
  if (k >= 0 && k < 0.35) { ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - k / 0.35)})`; ctx.beginPath(); ctx.arc(t.x, t.y - 6, 18, 0, Math.PI * 2); ctx.fill(); }
  drawRepairBar(ctx, t, game);
  ctx.restore();
}

function drawTowerBody(ctx, t, game, now) {
  const def = TOWERS[t.type];
  if (t.broken) { // 壊れた塔: 灰色の瓦礫。修理費を表示
    ctx.fillStyle = '#444'; ctx.fillRect(t.x - 14, t.y - 2, 28, 18);
    ctx.fillStyle = '#777';
    ctx.beginPath(); ctx.moveTo(t.x - 14, t.y - 2); ctx.lineTo(t.x - 4, t.y - 12); ctx.lineTo(t.x + 2, t.y - 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(t.x + 4, t.y - 2); ctx.lineTo(t.x + 12, t.y - 8); ctx.lineTo(t.x + 14, t.y - 2); ctx.fill();
    const cost = game.repairCost(t.pad), ok = game.gold >= cost;
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(t.repairing > 0 ? '修理中' : `🔧${cost}G`, t.x, t.y - 20);
    ctx.fillStyle = ok ? '#ffe36a' : '#ff8a8a'; ctx.fillText(t.repairing > 0 ? '修理中' : `🔧${cost}G`, t.x, t.y - 20);
    return;
  }
  const lv = t.lv || 1, k = TOWER_UPGRADE.levels[lv - 1].size, LVCOL = ['#fff', '#cfe8ff', '#ffd84a'][lv - 1];
  if (lv >= 2) { // 強化: 足元の光とオーラ。Lvが上がるほど塔が大きく、輝く
    ctx.save(); ctx.globalAlpha = 0.22 + 0.1 * Math.sin(now * 4);
    ctx.fillStyle = LVCOL; ctx.beginPath(); ctx.arc(t.x, t.y - 6, 16 * k + 8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = lv >= 3 ? '#8a6a20' : '#555'; ctx.fillRect(t.x - 14 * k, t.y - 4, 28 * k, 20 + (k - 1) * 20);
  ctx.fillStyle = def.color;
  ctx.beginPath(); ctx.arc(t.x, t.y - 6, 16 * k, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = LVCOL; ctx.lineWidth = 2 + (lv - 1); ctx.stroke();
  ctx.save(); ctx.translate(t.x, t.y - 6); ctx.rotate(t.angle);
  ctx.fillStyle = '#fff'; ctx.fillRect(4, -2 - (lv - 1), 14 * k, 4 + (lv - 1) * 2);
  ctx.restore();
  if (lv >= 2) { // Lvの印（右上に ▲ を段数ぶん）
    ctx.fillStyle = LVCOL; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    for (let i = 0; i < lv - 1; i++) {
      const bx = t.x + 14 * k - 2, by = t.y - 20 * k - i * 9;
      ctx.beginPath(); ctx.moveTo(bx - 5, by + 4); ctx.lineTo(bx, by - 5); ctx.lineTo(bx + 5, by + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  if (t.type === 'mage' && game.mageLook(lv) > 0) drawMageEvo(ctx, t, game.mageLook(lv), now);
  if (t.hp < t.maxHp) { // 傷んだときだけHPバー
    const r = t.hp / t.maxHp, low = r <= TOWER_HP.warnRatio;
    ctx.fillStyle = '#400'; ctx.fillRect(t.x - 16, t.y - 30, 32, 5);
    ctx.fillStyle = low ? '#f44' : '#ec4'; ctx.fillRect(t.x - 16, t.y - 30, 32 * r, 5);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.strokeRect(t.x - 16, t.y - 30, 32, 5);
    if (low) { // ひび割れ＋赤い点滅
      ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(t.x - 8, t.y - 18); ctx.lineTo(t.x - 2, t.y - 8); ctx.lineTo(t.x - 8, t.y - 2); ctx.lineTo(t.x - 2, t.y + 8);
      ctx.moveTo(t.x + 6, t.y - 16); ctx.lineTo(t.x + 2, t.y - 8); ctx.lineTo(t.x + 8, t.y); ctx.stroke();
      ctx.fillStyle = `rgba(255,0,0,${0.15 + 0.15 * Math.sin(now * 12)})`;
      ctx.beginPath(); ctx.arc(t.x, t.y - 6, 17, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// 魔法の塔の進化: 段が上がるほど、浮かぶ魔法の玉・オーラ・王冠が増えて、見た目で進化が分かる
const EVO_COLORS = ['#9b4fd8', '#d86bff', '#ff7ad9', '#ffd84a'];
function drawMageEvo(ctx, t, evo, now) {
  const col = EVO_COLORS[evo];
  const cx = t.x, cy = t.y - 6;
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.1 * Math.sin(now * 5);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(cx, cy, 20 + evo * 4, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  for (let i = 0; i < evo; i++) { // 周りを回る魔法の玉
    const a = now * 2.5 + i * (Math.PI * 2 / evo);
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (24 + evo * 2), cy + Math.sin(a) * 9 - 4, 3 + evo * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; // 王冠（とんがり）
  const spikes = evo + 1;
  for (let i = 0; i < spikes; i++) {
    const x = cx - 10 + (20 / Math.max(1, spikes - 1)) * i;
    ctx.beginPath(); ctx.moveTo(x - 3, cy - 14); ctx.lineTo(x, cy - 24 - evo * 2); ctx.lineTo(x + 3, cy - 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('★'.repeat(evo), cx, cy + 28);
  ctx.fillStyle = '#ffd84a'; ctx.fillText('★'.repeat(evo), cx, cy + 28);
  ctx.restore();
}

function drawRange(ctx, x, y, range) {
  ctx.beginPath(); ctx.arc(x, y, range, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.stroke();
}

// ---- 魔物の絵（すべてプログラムで描く。素材なし）。原点=体の中心、右向きで描いて face で反転 ----
const OUT = '#1a1410';
function poly(ctx, pts, fill) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); }
function oval(ctx, x, y, rx, ry, fill, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); }
function limb(ctx, x1, y1, x2, y2, w, col) { ctx.strokeStyle = OUT; ctx.lineWidth = w + 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.lineWidth = 1.5; ctx.strokeStyle = OUT; }

// 振り下ろしの腕の角度: 構え → 振りかぶる → 一気に振り下ろす(SWING_HITで命中) → 戻る
function swingAngle(ph) {
  const rest = -0.5, up = -2.3, down = 1.15;
  if (ph < SWING_HIT * 0.65) { const k = ph / (SWING_HIT * 0.65); return rest + (up - rest) * k * k * (3 - 2 * k); }
  if (ph < SWING_HIT) { const k = (ph - SWING_HIT * 0.65) / (SWING_HIT * 0.35); return up + (down - up) * k * k; }
  if (ph < SWING_HIT + 0.12) return down;
  const k = (ph - SWING_HIT - 0.12) / (1 - SWING_HIT - 0.12); return down + (rest - down) * Math.min(1, k);
}

// o = {walk(歩きの位相), flash, swing(0〜1 or -1=殴っていない)}。色は flash 中ぜんぶ白（当たった瞬間に白く光る）
function drawMonster(ctx, type, s, o) {
  const F = o.flash, c = col => F ? '#fff' : col;
  const w = Math.sin(o.walk), w2 = Math.sin(o.walk + Math.PI);
  ctx.lineWidth = 1.5; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (type === 'goblin') { // 小さくて緑、とがった耳、短剣
    const hop = Math.abs(w) * 1.6;
    limb(ctx, -s * 0.25, s * 0.5, -s * 0.25 + w * s * 0.35, s * 0.95, 2.4, c('#3f7a2c'));
    limb(ctx, s * 0.25, s * 0.5, s * 0.25 + w2 * s * 0.35, s * 0.95, 2.4, c('#3f7a2c'));
    ctx.translate(0, -hop);
    oval(ctx, 0, s * 0.15, s * 0.6, s * 0.62, c('#7cc35a'));
    poly(ctx, [[-s * 0.35, -s * 0.5], [-s * 1.35, -s * 0.95 + w * 1.5], [-s * 0.45, -s * 0.15]], c('#7cc35a')); // とがった耳
    poly(ctx, [[s * 0.35, -s * 0.5], [s * 1.35, -s * 0.95 + w * 1.5], [s * 0.45, -s * 0.15]], c('#7cc35a'));
    oval(ctx, 0, -s * 0.38, s * 0.62, s * 0.55, c('#8fd668'));
    if (!F) { ctx.fillStyle = '#ffec3a'; ctx.fillRect(-s * 0.4, -s * 0.5, s * 0.28, s * 0.22); ctx.fillRect(s * 0.12, -s * 0.5, s * 0.28, s * 0.22);
      ctx.fillStyle = '#000'; ctx.fillRect(-s * 0.3, -s * 0.45, s * 0.1, s * 0.14); ctx.fillRect(s * 0.22, -s * 0.45, s * 0.1, s * 0.14); }
    limb(ctx, s * 0.5, s * 0.1, s * 1.05, s * 0.05 - w * 2, 2.4, c('#7cc35a')); // 短剣
    poly(ctx, [[s * 1.0, -s * 0.05 - w * 2], [s * 1.7, -s * 0.2 - w * 2], [s * 1.05, s * 0.15 - w * 2]], c('#ddd'));
  } else if (type === 'wolf') { // 横長・四つ足・しっぽ
    const run = Math.abs(w) * 1.4;
    for (const [lx, ph, d] of [[-s * 0.85, w, '#555'], [s * 0.7, w, '#555'], [-s * 0.5, w2, '#777'], [s * 1.0, w2, '#777']])
      limb(ctx, lx, s * 0.25, lx + ph * s * 0.55, s * 0.95, 2.6, c(d));
    ctx.translate(0, -run);
    poly(ctx, [[-s * 1.1, s * 0.0], [-s * 2.0, -s * 0.5 + w2 * 3], [-s * 2.3, -s * 0.15 + w2 * 3], [-s * 1.2, s * 0.35]], c('#9a9a9a')); // しっぽ
    oval(ctx, 0, 0, s * 1.35, s * 0.62, c('#a8a8a8'));
    oval(ctx, s * 0.2, s * 0.2, s * 0.9, s * 0.3, c('#d0d0d0'));
    oval(ctx, s * 1.2, -s * 0.38, s * 0.58, s * 0.5, c('#a8a8a8'));
    poly(ctx, [[s * 1.55, -s * 0.5], [s * 2.2, -s * 0.2], [s * 1.5, -s * 0.05]], c('#bbb')); // 口もと
    poly(ctx, [[s * 0.95, -s * 0.75], [s * 1.05, -s * 1.3], [s * 1.35, -s * 0.8]], c('#8a8a8a')); // 耳
    if (!F) { ctx.fillStyle = '#ff5a3a'; ctx.fillRect(s * 1.3, -s * 0.55, s * 0.28, s * 0.2); ctx.fillStyle = '#fff'; ctx.fillRect(s * 1.7, -s * 0.12, s * 0.12, s * 0.12); }
  } else { // orc / boss: 腕を振り下ろす
    const boss = type === 'boss', sw = o.swing >= 0, ang = sw ? swingAngle(o.swing) : -0.5 + w * 0.12;
    const skin = boss ? '#8a3fb0' : '#b0653a', dark = boss ? '#4a1666' : '#6e3a1c';
    const step = boss ? 0.28 : 0.4, hop = Math.abs(w) * (boss ? 1.6 : 2.4);
    if (boss) { // マント（なびく）
      const fl = Math.sin(o.walk * 0.7) * s * 0.18;
      poly(ctx, [[-s * 0.55, -s * 0.7], [-s * 1.5 + fl, s * 0.2], [-s * 1.7 + fl * 1.5, s * 1.0], [-s * 0.9, s * 0.85], [-s * 0.3, s * 0.9], [s * 0.3, -s * 0.65]], c('#b01c2e'));
    }
    limb(ctx, -s * 0.35, s * 0.45, -s * 0.35 + w * s * step, s * 0.98, s * 0.38, c(dark));
    limb(ctx, s * 0.35, s * 0.45, s * 0.35 + w2 * s * step, s * 0.98, s * 0.38, c(dark));
    ctx.translate(0, -hop);
    poly(ctx, [[-s * 0.95, -s * 0.5], [s * 0.95, -s * 0.5], [s * 0.6, s * 0.65], [-s * 0.6, s * 0.65]], c(skin)); // 肩幅の広い体
    oval(ctx, -s * 0.9, -s * 0.38, s * 0.38, s * 0.34, c(dark)); // 肩
    oval(ctx, s * 0.9, -s * 0.38, s * 0.38, s * 0.34, c(dark));
    ctx.fillStyle = c(dark); ctx.fillRect(-s * 0.6, s * 0.28, s * 1.2, s * 0.16);
    oval(ctx, s * 0.1, -s * 0.78, s * 0.42, s * 0.38, c(skin)); // 頭（小さめ）
    poly(ctx, [[s * 0.28, -s * 0.55], [s * 0.4, -s * 0.2], [s * 0.5, -s * 0.55]], c('#fffbe0')); // 牙
    if (boss) { // 角
      poly(ctx, [[-s * 0.15, -s * 1.05], [-s * 0.5, -s * 1.75], [s * 0.05, -s * 1.15]], c('#f0e6c8'));
      poly(ctx, [[s * 0.3, -s * 1.1], [s * 0.7, -s * 1.8], [s * 0.45, -s * 1.0]], c('#f0e6c8'));
    }
    if (!F) { ctx.fillStyle = boss ? '#ff3a3a' : '#ffec3a'; ctx.fillRect(s * 0.0, -s * 0.9, s * 0.22, s * 0.14); ctx.fillRect(s * 0.3, -s * 0.9, s * 0.22, s * 0.14); }
    // 腕とこん棒（肩を支点に回す）
    ctx.save(); ctx.translate(s * 0.85, -s * 0.35); ctx.rotate(ang);
    limb(ctx, 0, 0, s * 0.95, 0, s * 0.36, c(skin));
    ctx.translate(s * 0.9, 0);
    ctx.fillStyle = c('#7a5a30'); ctx.fillRect(0, -s * 0.09, s * 1.1, s * 0.18); ctx.strokeRect(0, -s * 0.09, s * 1.1, s * 0.18);
    oval(ctx, s * 1.25, 0, s * 0.42, s * 0.3, c('#5c4020'));
    if (!F) { ctx.fillStyle = '#ccc'; for (const sy of [-0.2, 0.2]) { ctx.fillRect(s * 1.15, s * sy - 2, 3, 4); ctx.fillRect(s * 1.4, s * sy - 2, 3, 4); } }
    ctx.restore();
  }
}

function drawEnemy(ctx, e, game, now) {
  const def = ENEMIES[e.type], s = def.size;
  const sw = e.target && def.swing ? e.swingT / def.swing : -1;
  const walk = e.dist / (s * 1.3) * 3.2; // 道を進んだ距離で足が動く（遅くなれば足もゆっくり）
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(e.x, e.y + s * 0.95, s * (e.type === 'wolf' ? 1.6 : 1.1), s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  let face = e.face || 1;
  if (e.target) face = e.target.x >= e.x ? 1 : -1; // 殴るときは塔の方を向く
  ctx.save(); ctx.translate(e.x, e.y); ctx.scale(face, 1);
  drawMonster(ctx, e.type, s, { walk, flash: e.flash > 0, swing: sw });
  ctx.restore();
  const top = e.y - s * (def.boss ? 1.8 : e.type === 'wolf' ? 1.1 : 1.3);
  if (e.hp < e.maxHp || def.boss) { // HPバー（魔王は常に）
    const bw = Math.max(s * 1.6, 22);
    ctx.fillStyle = '#400'; ctx.fillRect(e.x - bw / 2, top - 6, bw, 4);
    ctx.fillStyle = def.boss ? '#e5e' : '#4e4'; ctx.fillRect(e.x - bw / 2, top - 6, bw * Math.max(0, e.hp / e.maxHp), 4);
  }
  if (e.slowActive) { ctx.strokeStyle = '#8ef'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(e.x, e.y + s * 0.2, s * 1.5, s * 1.2, 0, 0, Math.PI * 2); ctx.stroke(); }
  if (e.target) { // 今どの塔を殴っているか: 敵から塔へ赤い点線
    ctx.strokeStyle = 'rgba(255,70,50,.7)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.target.x, e.target.y - 6); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawProjectile(ctx, p) {
  ctx.fillStyle = p.tower === 'mage' ? EVO_COLORS[p.evo || 0] : TOWERS[p.tower].color;
  const r = (p.tower === 'mage' ? 7 + (p.evo || 0) * 2.5 : p.tower === 'ice' ? 5 : 3) * (1 + ((p.lv || 1) - 1) * 0.35);
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
}

const PART_CAP = 500; // 敵が大量でもスマホが重くならないよう、粒の総数に上限
function burst(x, y, color, n, speed, life, size = 3) {
  n = Math.min(n, Math.max(0, PART_CAP - particles.length));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, size });
  }
}

// 倒れた魔物の体: 軽い敵はくるくる回って弧を描いて飛び、地面に落ちたら砂煙。重い敵(オーク・魔王)はその場で倒れる
function spawnBody(ev, def) {
  let n = 0; for (const p of particles) if (p.body) n++;
  if (n >= BODY_MAX) return; // 同時に飛ぶ数に上限
  const f = def.fly, T = f.up > 0 ? 2 * f.up / GRAV : 0;
  const dir = ev.bx > 0 ? 1 : -1;
  const heavy = f.dist < 60;
  particles.push({ body: true, type: ev.enemy, size: def.size, x: ev.x, y: ev.y, y0: ev.y, vx: T ? ev.bx * f.dist / T : 0, vy: -f.up,
    rot: 0, vr: dir * f.spin * (0.8 + Math.random() * 0.4), face: ev.face || 1, heavy, boss: !!def.boss, landed: false, life: heavy ? 1.4 : 2, max: heavy ? 1.4 : 2, lie: 0 });
}
const GRAV = 1500;
function dust(x, y, n, size, col = '#c9b48a') {
  for (let i = 0; i < n && particles.length < PART_CAP; i++) {
    const a = -Math.PI * (0.1 + 0.8 * Math.random()), v = 40 + Math.random() * 90;
    particles.push({ puff: true, x: x + (Math.random() - 0.5) * size, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, life: 0.5, max: 0.5, size: size * (0.5 + Math.random() * 0.6), color: col });
  }
}

// 倒したとき: 破片が回転しながら飛び、光がはじけ、コンボが数えられる
function killEffect(ev) {
  const def = ENEMIES[ev.enemy];
  const big = !!def.boss;
  burst(ev.x, ev.y, def.color, big ? 70 : 5, 240, 0.45, 4);
  burst(ev.x, ev.y, '#fff', big ? 30 : 3, 320, 0.2, 3);
  particles.push({ ring: true, x: ev.x, y: ev.y, r: def.size * (big ? 6 : 2.6), life: 0.28, max: 0.28, color: '#ffe9a8' });
  spawnBody(ev, def);
  const pieces = big ? 14 : ev.enemy === 'orc' ? 3 : 0;
  for (let i = 0; i < pieces; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 160 + Math.random() * 220;
    particles.push({ chunk: true, x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 24, life: 0.8, max: 0.8, color: def.color, size: def.size * (0.35 + Math.random() * 0.35) });
  }
  shake = Math.max(shake, big ? 0.6 : 0.05 + Math.min(0.2, combo * 0.01));
  if (big) flash = 0.6;
  combo++; comboTime = COMBO_WINDOW;
  if (combo >= COMBO_MIN && combo % 2 === 1) {
    
    particles.push({ text: `${combo}コンボ!`, x: ev.x, y: ev.y - def.size - 6, vx: 0, vy: -50, life: 0.9, max: 0.9,
      size: Math.min(44, 16 + combo * 1.2), color: combo >= 20 ? '#ff5a3c' : combo >= 10 ? '#ffd84a' : '#fff' });
  }
}

// ゲームロジックのイベントを演出に変換（爽快感の演出はここ）
export function onEvent(ev) {
  switch (ev.type) {
    case 'impact':
      if (ev.radius) {
        const evo = ev.evo || 0, lv = ev.lv || 1, col = ev.tower === 'mage' ? EVO_COLORS[evo] : TOWERS[ev.tower].color;
        // 爆発の範囲そのものを光る円で見せる（進化・強化で半径が大きくなるのが一目で分かる）
        particles.push({ blast: true, x: ev.x, y: ev.y, r: ev.radius, life: 0.35, max: 0.35, color: col });
        particles.push({ ring: true, x: ev.x, y: ev.y, r: ev.radius, life: 0.3, max: 0.3, color: col });
        for (let k = 1; k <= evo; k++) particles.push({ ring: true, x: ev.x, y: ev.y, r: ev.radius * (1 + k * 0.18), life: 0.3 + k * 0.08, max: 0.3 + k * 0.08, color: '#fff' });
        for (let k = 1; k < lv; k++) particles.push({ ring: true, x: ev.x, y: ev.y, r: ev.radius * (1 + k * 0.25), life: 0.35 + k * 0.1, max: 0.35 + k * 0.1, color: '#ffd84a' });
        burst(ev.x, ev.y, col, 14 + evo * 14 + (lv - 1) * 18, 200 + evo * 90 + (lv - 1) * 60, 0.4 + evo * 0.1, 4 + evo + (lv - 1));
        if (lv > 1) shake = Math.max(shake, 0.06 * lv);
        if (ev.tower === 'mage') { shake = Math.max(shake, 0.12 + evo * 0.14); if (evo >= 2) flash = Math.max(flash, 0.05 + evo * 0.04); }
      } else burst(ev.x, ev.y, '#fff', 3, 80, 0.2, 2);
      break;
    case 'knock': { // 吹き飛ばされた軌跡: 元の位置から飛んだ先まで光の筋と砂煙
      if (ev.dist < 8) break;
      const col = ev.tower === 'mage' ? EVO_COLORS[ev.evo || 0] : ev.tower === 'strike' ? '#bff' : '#ffd84a';
      particles.push({ streak: true, x: ev.x, y: ev.y, x2: ev.x2, y2: ev.y2, life: ev.tower === 'strike' ? 0.5 : 0.35, max: ev.tower === 'strike' ? 0.5 : 0.35, color: col, w: (ev.tower === 'strike' ? 5 : 3) + Math.min(6, ev.dist / 25) });
      particles.push({ ghost: true, x: ev.x, y: ev.y, life: 0.3, max: 0.3 });
      burst(ev.x, ev.y, '#d8c8a0', 3, 160, 0.4, 3);
      break;
    }
    case 'kill':
      killEffect(ev);
      break;
    case 'strikeWarn': { // 着弾地点の予告: 縮む赤い輪。隕石は空から落ちてくる火の玉も見える
      const meteor = ev.kind === 'meteor';
      particles.push({ warn: true, x: ev.x, y: ev.y, r: ev.radius, life: ev.delay, max: ev.delay, color: meteor ? '#ff6a2a' : '#8fd8ff' });
      if (meteor) particles.push({ fall: true, x: ev.x, y: ev.y, r: 26, life: ev.delay, max: ev.delay });
      break;
    }
    case 'strike': { // 雷・隕石の着弾。敵が吹き飛ぶのが見えるよう、光・輪・衝撃を盛る
      const meteor = ev.kind === 'meteor', col = meteor ? '#ff8a3a' : '#9fe8ff', R = ev.radius;
      if (!meteor) {
        const pts = [[ev.x, ev.y]]; let bx = ev.x, by = ev.y;
        while (by > -20) { by -= 24 + Math.random() * 26; bx += (Math.random() - 0.5) * 46; pts.push([bx, by]); }
        particles.push({ bolt: true, pts, life: 0.35, max: 0.35 });
      }
      particles.push({ blast: true, x: ev.x, y: ev.y, r: R, life: 0.45, max: 0.45, color: col });
      particles.push({ ring: true, x: ev.x, y: ev.y, r: R, life: 0.4, max: 0.4, color: '#fff' });
      particles.push({ ring: true, x: ev.x, y: ev.y, r: R * 1.5, life: 0.55, max: 0.55, color: col });
      if (meteor) particles.push({ ring: true, x: ev.x, y: ev.y, r: R * 2.1, life: 0.7, max: 0.7, color: '#ffd84a' });
      burst(ev.x, ev.y, col, meteor ? 90 : 36, meteor ? 520 : 380, 0.7, meteor ? 6 : 4);
      burst(ev.x, ev.y, '#fff', meteor ? 40 : 14, 460, 0.3, 3);
      shake = Math.max(shake, meteor ? 0.9 : 0.35);
      flash = Math.max(flash, meteor ? 0.55 : 0.22);
      if (ev.count > 0) particles.push({ text: `${ev.count}体!`, x: ev.x, y: ev.y - R - 6, vx: 0, vy: -55, life: 0.9, max: 0.9, size: Math.min(46, 20 + ev.count * 2), color: meteor ? '#ffb347' : '#bff' });
      break;
    }
    case 'ultimate': flash = 0.7; shake = 0.8; break;
    case 'ultHit': burst(ev.x, ev.y, '#ffd84a', 8, 300, 0.6, 4); break;
    case 'leak': flash = Math.max(flash, 0.15); break;
    case 'towerHit': break;
    case 'smash': { // こん棒が当たった瞬間: 白い衝撃・火花・破片（塔の揺れは render 側）
      const k = ev.big ? 2 : 1;
      particles.push({ ring: true, x: ev.x, y: ev.y - 6, r: 26 * k, life: 0.25, max: 0.25, color: '#fff' });
      burst(ev.x, ev.y - 6, '#ffd24a', 8 * k, 330, 0.3, 3);
      burst(ev.x, ev.y - 6, '#fff', 4 * k, 260, 0.2, 2);
      for (let i = 0; i < 3 * k && particles.length < PART_CAP; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 120 + Math.random() * 160;
        particles.push({ chunk: true, x: ev.x, y: ev.y - 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20,
          life: 0.6, max: 0.6, color: Math.random() < 0.5 ? '#777' : '#c9a56a', size: 4 + Math.random() * 4 });
      }
      shake = Math.max(shake, ev.big ? 0.25 : 0.06);
      break;
    }
    case 'towerWarn': particles.push({ ring: true, x: ev.x, y: ev.y, r: 36, life: 0.5, max: 0.5, color: '#ff4040' });
      particles.push({ text: '⚠', x: ev.x, y: ev.y - 34, vx: 0, vy: -20, life: 1.2, max: 1.2, size: 26, color: '#ff4040' }); break;
    case 'towerBreak': burst(ev.x, ev.y, '#777', 24, 260, 0.6, 4); shake = Math.max(shake, 0.3); break;
    case 'repair': burst(ev.x, ev.y, '#8f8', 14, 140, 0.5, 3); particles.push({ ring: true, x: ev.x, y: ev.y, r: 30, life: 0.35, max: 0.35, color: '#8f8' }); break;
    case 'upgrade': // 強化: 光の柱と輪、「Lv◯!」
      particles.push({ ring: true, x: ev.x, y: ev.y, r: 44, life: 0.45, max: 0.45, color: '#ffd84a' });
      particles.push({ ring: true, x: ev.x, y: ev.y, r: 70, life: 0.6, max: 0.6, color: '#fff' });
      burst(ev.x, ev.y - 6, '#ffd84a', 24 + ev.lv * 10, 260, 0.6, 4);
      particles.push({ text: `Lv${ev.lv}!`, x: ev.x, y: ev.y - 44, vx: 0, vy: -40, life: 1, max: 1, size: 22 + ev.lv * 4, color: '#ffd84a' });
      shake = Math.max(shake, 0.15); break;
    case 'sell':
      burst(ev.x, ev.y, '#ffd84a', 14, 180, 0.5, 4);
      particles.push({ text: `+${ev.value}G`, x: ev.x, y: ev.y - 20, vx: 0, vy: -45, life: 0.9, max: 0.9, size: 20, color: '#ffe36a' }); break;
    case 'place': burst(ev.x, ev.y, '#fff', 12, 120, 0.4, 3); break;
  }
}

function updateBody(p, dt) {
  if (p.landed) { // 重い敵: 倒れて少し横たわり、消えるときに煙
    p.lie += dt;
    if (p.lie > 0.7 && !p.puffed) { p.puffed = true; dust(p.x, p.y + p.size * 0.9, p.boss ? 14 : 6, p.size * 0.8, '#8a7a66'); }
    return;
  }
  p.x += p.vx * dt; p.y += p.vy * dt; p.vy += GRAV * dt; p.rot += p.vr * dt;
  if (p.vy > 0 && p.y >= p.y0) {
    p.y = p.y0; p.landed = true;
    dust(p.x, p.y + p.size * 0.9, p.heavy ? (p.boss ? 12 : 6) : 5, p.size);
    if (p.heavy) { p.rot = p.face * Math.PI / 2 * 0.95; p.life = Math.min(p.life, 1.0); p.max = p.life + 0; }
    else p.life = 0; // 軽い敵は着地で煙になって消える
  }
}

export function updateEffects(dt) {
  for (const p of particles) {
    p.life -= dt;
    if (p.body) updateBody(p, dt);
    else if (p.puff) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
    else if (p.chunk) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.rot += p.vr * dt; }
    else if (p.text) { p.y += p.vy * dt; }
    else if (p.body || p.puff) { /* 上で更新済み */ }
    else if (!p.ring && !p.blast && !p.warn && !p.bolt && !p.fall && !p.streak && !p.ghost) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; }
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
  comboTime -= dt; if (comboTime <= 0) combo = 0;
  flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt);
}

export function clearEffects() { combo = 0; comboTime = 0; particles.length = 0; flash = 0; shake = 0; }

// 1フレーム分を全部描く。ui = {hoverPad, selected}
export function render(ctx, game, ui, now) { // ui.charge = {x,y,k(0〜1)} 長押し中の溜め表示
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16);
  drawBackground(ctx);
  drawPath(ctx, game.stage.path);
  game.pads.forEach(([x, y], i) => {
    if (game.towers.some(t => t.pad === i)) return;
    drawPad(ctx, x, y, ui.hoverPad === i, ui.selected && game.gold >= TOWERS[ui.selected].cost);
  });
  if (ui.hoverPad >= 0 && ui.selected) {
    const [x, y] = game.pads[ui.hoverPad];
    drawRange(ctx, x, y, TOWERS[ui.selected].range);
  }
  const st = ui.selPad >= 0 ? game.towers.find(x => x.pad === ui.selPad) : null;
  if (st) { // 選んでいる塔の射程と選択の輪
    drawRange(ctx, st.x, st.y, game.towerStats(st.type, st.lv).range);
    ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(st.x, st.y - 6, 30, 0, Math.PI * 2); ctx.stroke();
  }
  for (const t of game.towers) drawTower(ctx, t, game, now);
  for (const e of game.enemies) { e.slowActive = game.time < e.slowUntil; drawEnemy(ctx, e, game, now); }
  for (const p of game.projectiles) drawProjectile(ctx, p);
  for (const p of particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    if (p.body) { // 飛んでいく魔物: 回転しながら。重い敵は倒れたあと後半でうすれる
      const fade = p.landed ? Math.max(0, 1 - Math.max(0, p.lie - 0.4) / 0.6) : 1;
      ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; const hh = Math.max(0, p.y0 - p.y);
      ctx.beginPath(); ctx.ellipse(p.x, p.y0 + p.size * 0.95, p.size * (1.1 - Math.min(0.5, hh / 400)), p.size * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(p.x, p.y + (p.landed ? p.size * 0.35 : 0)); ctx.rotate(p.rot); ctx.scale(p.face, 1);
      drawMonster(ctx, p.type, p.size, { walk: 0.6, flash: !p.landed && p.life > p.max - 0.08, swing: p.landed ? -1 : 0.5 });
      ctx.restore();
    } else if (p.puff) { // 砂煙
      ctx.fillStyle = p.color; ctx.globalAlpha = a * 0.7;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.8), 0, Math.PI * 2); ctx.fill();
    } else if (p.warn) { // 着弾予告の輪（だんだん縮んで着弾）
      ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.55 + 0.45 * a), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.18; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (p.fall) { // 隕石: 右上の空から落ちてくる火の玉
      const k = 1 - a, fx = p.x + 260 * a, fy = p.y - 420 * a;
      ctx.strokeStyle = '#ff9a3a'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.moveTo(fx + 70, fy - 110); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = '#ffdf7a'; ctx.beginPath(); ctx.arc(fx, fy, p.r * (0.5 + k * 0.5), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff5a1a'; ctx.beginPath(); ctx.arc(fx, fy, p.r * (0.3 + k * 0.3), 0, Math.PI * 2); ctx.fill();
    } else if (p.bolt) { // 雷: 空から地面へのぎざぎざの稲妻
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const [w, c] of [[16, '#6ab8ff'], [6, '#fff']]) {
        ctx.strokeStyle = c; ctx.lineWidth = w * a; ctx.globalAlpha = a;
        ctx.beginPath(); p.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      }
    } else if (p.blast) { // 爆発の範囲を示す光る円
      ctx.fillStyle = p.color; ctx.globalAlpha = a * 0.35;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (p.streak) {
      ctx.strokeStyle = p.color; ctx.lineWidth = p.w * a; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
    } else if (p.ghost) { // 吹き飛ばされる前の位置に残る残像
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 12 * (2 - a), 0, Math.PI * 2); ctx.stroke();
    } else if (p.ring) {
      ctx.strokeStyle = p.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - a * 0.5), 0, Math.PI * 2); ctx.stroke();
    } else if (p.chunk) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    } else if (p.text) {
      ctx.font = `bold ${p.size}px sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
    } else { ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.size, p.size); }
  }
  ctx.globalAlpha = 1;
  if (ui.charge) { // 長押しで隕石を溜めている輪
    const c = ui.charge, r = 140 * game.blastMult, ok = c.k >= 1;
    ctx.strokeStyle = ok ? '#ff8a3a' : '#bff'; ctx.lineWidth = ok ? 5 : 3;
    ctx.setLineDash(ok ? [] : [8, 6]);
    ctx.beginPath(); ctx.arc(c.x, c.y, 20 + (r - 20) * Math.min(1, c.k), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(255,240,180,${Math.min(0.8, flash)})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
}
