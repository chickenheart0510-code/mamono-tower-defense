// 絵の差し替え口。見た目の描画はすべてこのファイルに集約。
// 画像に替えるときは、各 draw* 関数の中身を ctx.drawImage(...) に置き換えるだけでよい。
// ロジック(game.js)・数値(config.js)には触らなくてよい。
import { WIDTH, HEIGHT, PATH_WIDTH, TOWERS, MAGE_EVO, ENEMIES, TOWER_HP, REPAIR } from './config.js';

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

function drawTower(ctx, t, game, now) {
  drawTowerBody(ctx, t, game, now);
  drawRepairBar(ctx, t, game);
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
  ctx.fillStyle = '#555'; ctx.fillRect(t.x - 14, t.y - 4, 28, 20);
  ctx.fillStyle = def.color;
  ctx.beginPath(); ctx.arc(t.x, t.y - 6, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save(); ctx.translate(t.x, t.y - 6); ctx.rotate(t.angle);
  ctx.fillStyle = '#fff'; ctx.fillRect(4, -2, 14, 4);
  ctx.restore();
  if (t.type === 'mage' && game.mageEvo > 0) drawMageEvo(ctx, t, game.mageEvo, now);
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

function drawEnemy(ctx, e, now) {
  const def = ENEMIES[e.type];
  const s = def.size;
  const bob = Math.sin(now * 10 + e.id) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(e.x, e.y + s * 0.8, s, s * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = e.flash > 0 ? '#fff' : def.color;
  ctx.beginPath(); ctx.arc(e.x, e.y + bob, s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff'; // 目
  ctx.fillRect(e.x - s * 0.5, e.y + bob - s * 0.3, s * 0.35, s * 0.35);
  ctx.fillRect(e.x + s * 0.15, e.y + bob - s * 0.3, s * 0.35, s * 0.35);
  if (e.hp < e.maxHp) { // HPバー
    ctx.fillStyle = '#400'; ctx.fillRect(e.x - s, e.y - s - 8, s * 2, 4);
    ctx.fillStyle = '#4e4'; ctx.fillRect(e.x - s, e.y - s - 8, s * 2 * Math.max(0, e.hp / e.maxHp), 4);
  }
  if (e.slowActive) { ctx.strokeStyle = '#8ef'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y + bob, s + 3, 0, Math.PI * 2); ctx.stroke(); }
}

let mageEvoNow = 0;
function drawProjectile(ctx, p) {
  ctx.fillStyle = p.tower === 'mage' ? EVO_COLORS[mageEvoNow] : TOWERS[p.tower].color;
  const r = p.tower === 'mage' ? 7 + mageEvoNow * 2.5 : p.tower === 'ice' ? 5 : 3;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
}

function burst(x, y, color, n, speed, life, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, size });
  }
}

// 倒したとき: 破片が回転しながら飛び、光がはじけ、コンボが数えられる
function killEffect(ev) {
  const def = ENEMIES[ev.enemy];
  const big = !!def.boss;
  burst(ev.x, ev.y, def.color, big ? 70 : 12, 240, 0.55, 4);
  burst(ev.x, ev.y, '#fff', big ? 30 : 5, 320, 0.25, 3);
  particles.push({ ring: true, x: ev.x, y: ev.y, r: def.size * (big ? 6 : 2.6), life: 0.28, max: 0.28, color: '#ffe9a8' });
  const pieces = big ? 14 : 4;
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
        const evo = ev.evo || 0, col = ev.tower === 'mage' ? EVO_COLORS[evo] : TOWERS[ev.tower].color;
        // 爆発の範囲そのものを光る円で見せる（進化・強化で半径が大きくなるのが一目で分かる）
        particles.push({ blast: true, x: ev.x, y: ev.y, r: ev.radius, life: 0.35, max: 0.35, color: col });
        particles.push({ ring: true, x: ev.x, y: ev.y, r: ev.radius, life: 0.3, max: 0.3, color: col });
        for (let k = 1; k <= evo; k++) particles.push({ ring: true, x: ev.x, y: ev.y, r: ev.radius * (1 + k * 0.18), life: 0.3 + k * 0.08, max: 0.3 + k * 0.08, color: '#fff' });
        burst(ev.x, ev.y, col, 14 + evo * 14, 200 + evo * 90, 0.4 + evo * 0.1, 4 + evo);
        if (ev.tower === 'mage') { shake = Math.max(shake, 0.12 + evo * 0.14); if (evo >= 2) flash = Math.max(flash, 0.05 + evo * 0.04); }
      } else burst(ev.x, ev.y, '#fff', 3, 80, 0.2, 2);
      break;
    case 'knock': { // 吹き飛ばされた軌跡: 元の位置から飛んだ先まで光の筋と砂煙
      if (ev.dist < 8) break;
      const col = ev.tower === 'mage' ? EVO_COLORS[mageEvoNow] : '#ffd84a';
      particles.push({ streak: true, x: ev.x, y: ev.y, x2: ev.x2, y2: ev.y2, life: 0.35, max: 0.35, color: col, w: 3 + Math.min(6, ev.dist / 25) });
      particles.push({ ghost: true, x: ev.x, y: ev.y, life: 0.3, max: 0.3 });
      burst(ev.x, ev.y, '#d8c8a0', 3, 160, 0.4, 3);
      break;
    }
    case 'kill':
      killEffect(ev);
      break;
    case 'ultimate': flash = 0.7; shake = 0.8; break;
    case 'ultHit': burst(ev.x, ev.y, '#ffd84a', 8, 300, 0.6, 4); break;
    case 'leak': flash = Math.max(flash, 0.15); break;
    case 'towerHit': burst(ev.x, ev.y - 6, '#c9a56a', 4, 120, 0.3, 3); break;
    case 'towerWarn': particles.push({ ring: true, x: ev.x, y: ev.y, r: 36, life: 0.5, max: 0.5, color: '#ff4040' });
      particles.push({ text: '⚠', x: ev.x, y: ev.y - 34, vx: 0, vy: -20, life: 1.2, max: 1.2, size: 26, color: '#ff4040' }); break;
    case 'towerBreak': burst(ev.x, ev.y, '#777', 24, 260, 0.6, 4); shake = Math.max(shake, 0.3); break;
    case 'repair': burst(ev.x, ev.y, '#8f8', 14, 140, 0.5, 3); particles.push({ ring: true, x: ev.x, y: ev.y, r: 30, life: 0.35, max: 0.35, color: '#8f8' }); break;
    case 'place': burst(ev.x, ev.y, '#fff', 12, 120, 0.4, 3); break;
  }
}

export function updateEffects(dt) {
  for (const p of particles) {
    p.life -= dt;
    if (p.chunk) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.rot += p.vr * dt; }
    else if (p.text) { p.y += p.vy * dt; }
    else if (!p.ring && !p.blast && !p.streak && !p.ghost) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; }
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
  comboTime -= dt; if (comboTime <= 0) combo = 0;
  flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt);
}

export function clearEffects() { combo = 0; comboTime = 0; particles.length = 0; flash = 0; shake = 0; }

// 1フレーム分を全部描く。ui = {hoverPad, selected}
export function render(ctx, game, ui, now) {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16);
  drawBackground(ctx);
  mageEvoNow = game.mageEvo;
  drawPath(ctx, game.stage.path);
  game.pads.forEach(([x, y], i) => {
    if (game.towers.some(t => t.pad === i)) return;
    drawPad(ctx, x, y, ui.hoverPad === i, ui.selected && game.gold >= TOWERS[ui.selected].cost);
  });
  if (ui.hoverPad >= 0 && ui.selected) {
    const [x, y] = game.pads[ui.hoverPad];
    drawRange(ctx, x, y, TOWERS[ui.selected].range);
  }
  for (const t of game.towers) drawTower(ctx, t, game, now);
  for (const e of game.enemies) { e.slowActive = game.time < e.slowUntil; drawEnemy(ctx, e, now); }
  for (const p of game.projectiles) drawProjectile(ctx, p);
  for (const p of particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    if (p.blast) { // 爆発の範囲を示す光る円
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
  ctx.restore();
  if (flash > 0) { ctx.fillStyle = `rgba(255,240,180,${Math.min(0.8, flash)})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
}
