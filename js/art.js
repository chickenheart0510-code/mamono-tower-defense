// 絵の差し替え口。見た目の描画はすべてこのファイルに集約。
// 画像に替えるときは、各 draw* 関数の中身を ctx.drawImage(...) に置き換えるだけでよい。
// ロジック(game.js)・数値(config.js)には触らなくてよい。
import { WIDTH, HEIGHT, PATH_WIDTH, TOWERS, TOWER_UPGRADE, ENEMIES, TOWER_HP, REPAIR, SWING_HIT, BODY_MAX, ULT_FX, AIR_ALT, THEMES, CHARGE, TOWER_ART, RUBBLE_ART, BASE_CUT, ENEMY_ART, ENEMY_MOTION, GATE, PRELOAD_TIMEOUT, IMAGE_RETRY, ENDING_VIEW, TITLE_ART } from './config.js';
import { makePath } from './game.js';

const particles = [];
// 砦の門: 敵が着くと中に入って消え、門が揺れて赤く光り、「−n」が出る。同時に着いても1体ずつ順にライフが減って見える
const leakQueue = [];      // 順番待ちの演出 {at, ev}
const gateHit = new Map(); // 門ごとの、最後に当たった時刻
let lastLeakAt = 0, lifeHandler = null;
const leakText = new Map(); // 門ごとの直近の「−n」（続けて着いたらまとめる）
export function setLifeHandler(fn) { lifeHandler = fn; }
export function pendingLoss() { return leakQueue.reduce((a, q) => a + q.ev.n, 0); } // まだ演出していない減りぶん（HUDを演出に合わせる）
const gateKey = (x, y) => Math.round(x) + ',' + Math.round(y);
function gateOf(path) { const r = makePath(path); return r.posAt(Math.max(1, r.length - GATE.back)); }
// 背景の絵がないステージの砦: 道の終点に石の壁と門を描く（ステージ1は背景の絵に砦がある）
function drawCastleGate(ctx, gx, gy, th) {
  const wall = '#8d8a92', dark = '#5f5c66', R = 74;
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(gx - 6, gy - R + 8, WIDTH, R * 2);
  ctx.fillStyle = wall; ctx.fillRect(gx, gy - R, WIDTH, R * 2);
  ctx.strokeStyle = dark; ctx.lineWidth = 2;
  for (let y = gy - R + 12; y < gy + R; y += 16) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(WIDTH, y); ctx.stroke(); }
  for (const cy of [gy - R, gy + R]) { // 角の塔
    ctx.fillStyle = '#a7a4ad'; ctx.beginPath(); ctx.arc(gx + 8, cy, 24, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(gx + 8, cy, 10, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#2a1a14'; ctx.beginPath(); ctx.moveTo(gx - 2, gy + 30); ctx.lineTo(gx - 2, gy - 8); ctx.arc(gx + 18, gy - 8, 20, Math.PI, 0); ctx.lineTo(gx + 38, gy + 30); ctx.closePath(); ctx.fill(); // 門のあな
  ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = th.dark ? '#8a1a2e' : '#b83a3a'; ctx.fillRect(gx + 44, gy - 52, 4, 20); ctx.fillRect(gx + 44, gy + 32, 4, 20); // 旗の柱
}
const TEXT_Y_ART = 8; // 絵の門では「−n」を門の真ん中あたりに出す（上の置き場に重ならない）
let gateText = false; // いまのステージが絵の門（木の柵）か。「−n」を門の上に出す
let artTime = 0; // 演出用の時計（塔の弓を引く/光るなどの経過時間）
const shotAt = new Map(); // 塔ごとの最後に撃った時刻
let flash = 0;
let shake = 0;
let ultFlash = 0; // 必殺魔法の発動で画面が真っ白になる強さ（1→0）
let combo = 0, comboTime = 0; // まとめて倒したときのコンボ表示
const COMBO_WINDOW = 0.8, COMBO_MIN = 3;

// ---- 背景（ステージごとの場所。一度だけ描いて使い回す）----
const bgCache = new Map();
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy); };
const pathDist = (paths, x, y) => Math.min(...paths.map(p => Math.min(...p.slice(1).map((q, i) => segDist(x, y, p[i], q)))));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function drawDeco(ctx, kind, x, y, r) {
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,.45)';
  if (kind === 'tree') {
    ctx.fillStyle = '#4a3320'; ctx.fillRect(x - 2, y, 4, 9);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 10, 11, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = `hsl(${118 + r * 20},40%,${22 + r * 8}%)`; ctx.beginPath(); ctx.arc(x, y - 4, 10 + r * 3, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.arc(x - 3, y - 7, 5, 0, 7); ctx.fill();
  } else if (kind === 'rock') {
    ctx.fillStyle = '#7d7a72'; ctx.beginPath(); ctx.ellipse(x, y, 9 + r * 6, 6 + r * 4, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.ellipse(x - 2, y - 2, 4, 2.5, 0, 0, 7); ctx.fill();
  } else if (kind === 'house') {
    ctx.fillStyle = '#d8c49a'; ctx.fillRect(x - 11, y - 4, 22, 14); ctx.strokeRect(x - 11, y - 4, 22, 14);
    ctx.fillStyle = r > 0.5 ? '#b04a3a' : '#8a5a3a'; ctx.beginPath(); ctx.moveTo(x - 14, y - 4); ctx.lineTo(x, y - 17); ctx.lineTo(x + 14, y - 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5a3a1e'; ctx.fillRect(x - 3, y + 2, 6, 8);
  } else if (kind === 'spike') {
    ctx.fillStyle = '#2c2630'; for (const [dx, h] of [[-7, 14], [0, 22], [7, 12]]) { ctx.beginPath(); ctx.moveTo(x + dx - 5, y + 6); ctx.lineTo(x + dx, y + 6 - h - r * 8); ctx.lineTo(x + dx + 5, y + 6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  } else if (kind === 'banner') {
    ctx.fillStyle = '#2a2230'; ctx.fillRect(x - 2, y - 24, 4, 32); ctx.strokeRect(x - 2, y - 24, 4, 32);
    ctx.fillStyle = '#8a1a2e'; ctx.beginPath(); ctx.moveTo(x + 2, y - 24); ctx.lineTo(x + 20, y - 20); ctx.lineTo(x + 2, y - 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8c070'; ctx.beginPath(); ctx.arc(x + 9, y - 18, 2.2, 0, 7); ctx.fill();
  }
}
function paintBackground(ctx, stage) {
  const th = THEMES[stage.theme] || THEMES.fort, paths = stage.paths || [stage.path], R = rng([...stage.name].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  ctx.fillStyle = th.ground; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < 90; i++) { // 地面のまだら
    ctx.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.08)';
    ctx.beginPath(); ctx.ellipse(R() * WIDTH, R() * HEIGHT, 20 + R() * 50, 10 + R() * 25, 0, 0, 7); ctx.fill();
  }
  const decos = [];
  const n = th.deco === 'tree' ? 34 : th.deco === 'house' ? 9 : 22;
  for (let k = 0; k < 400 && decos.length < n; k++) {
    const x = 16 + R() * (WIDTH - 32), y = 52 + R() * (HEIGHT - 110), r = R();
    if (pathDist(paths, x, y) < PATH_WIDTH / 2 + 26 || stage.pads.some(([px, py]) => Math.hypot(px - x, py - y) < 44) || decos.some(d => Math.hypot(d[0] - x, d[1] - y) < 34)) continue;
    decos.push([x, y, r]);
  }
  decos.sort((a, b) => a[1] - b[1]).forEach(([x, y, r]) => drawDeco(ctx, th.deco, x, y, r));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [col, w] of [[th.edge, PATH_WIDTH + 8], [th.road, PATH_WIDTH]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    for (const p of paths) { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
  }
  if (th.dark) { ctx.fillStyle = `rgba(8,10,40,${th.dark})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
  if (stage.theme === 'night') { // 月あかり
    const g = ctx.createRadialGradient(840, 90, 4, 840, 90, 150); g.addColorStop(0, 'rgba(210,225,255,.45)'); g.addColorStop(1, 'rgba(210,225,255,0)');
    ctx.fillStyle = g; ctx.fillRect(600, 0, 360, 240);
    ctx.fillStyle = '#eef3ff'; ctx.beginPath(); ctx.arc(840, 90, 20, 0, 7); ctx.fill();
  }
  // 出口（砦の門）
  const seen = new Set();
  for (const p of paths) { const g = gateOf(p), k = gateKey(g.x, g.y); if (!seen.has(k)) { seen.add(k); drawCastleGate(ctx, g.x, g.y, th); } }
}
// ---- 絵の読み込み直し ----
// 読み込みに失敗した絵（スマホの弱い回線など）は、遊んでいる間に裏で待ち時間を延ばしながら読み直す。読めた時点で、描く側が絵に切り替わる。
// 失敗した絵に同じ名前でつなぎ直すと失敗を覚えていることがあるので、読み直しは ?r=回数 を付けて新しく取りに行く
const withRetryTag = (src, n) => n ? src + (src.includes('?') ? '&' : '?') + 'r=' + n : src;
const retryDelay = n => Math.min(IMAGE_RETRY.base * 2 ** n, IMAGE_RETRY.cap) * 1000;
const stuckImgs = new Set(); // 読み直しをあきらめた絵（回線が戻ったら online でもう一度）
function watchRetry(el, src, setSrc) {
  let n = 0, timer = 0;
  const go = () => { timer = 0; setSrc(withRetryTag(src, n)); };
  el.addEventListener('error', () => {
    if (timer) return;
    if (n >= IMAGE_RETRY.max) { stuckImgs.add({ n: 0, go: () => { n = 0; go(); } }); return; }
    timer = setTimeout(go, retryDelay(n)); n++;
  });
  return go;
}
export function loadImage(src) { const im = new Image(); watchRetry(im, src, s => { im.src = s; })(); return im; }
// すでにある <img> 要素（顔のカットインなど）が読めなかったとき、同じ絵を読み直す（srcが変わったら回数を数え直す）
export function retryElement(img) {
  let base = '', n = 0, timer = 0;
  img.addEventListener('error', () => {
    const cur = img.getAttribute('src'); if (!cur || timer) return;
    if (cur !== base && !cur.startsWith(base + (base.includes('?') ? '&r=' : '?r='))) { base = cur; n = 0; }
    if (n >= IMAGE_RETRY.max) return;
    timer = setTimeout(() => { timer = 0; img.src = withRetryTag(base, n); }, retryDelay(n)); n++;
  });
}
if (typeof addEventListener === 'function') addEventListener('online', () => { for (const x of stuckImgs) x.go(); stuckImgs.clear(); });
// 絵の背景（stage.bg）。読み込み中はプログラム描きの背景で代用し、読めたら絵に切り替える
const bgImages = new Map();
function bgImage(src) {
  let im = bgImages.get(src);
  if (!im) { im = loadImage(src); bgImages.set(src, im); }
  return im.complete && im.naturalWidth ? im : null;
}
// 絵を先にまとめて読み込む。待つのはそのステージの背景と塔・敵の絵だけ。
// 読めなくても止まらず、PRELOAD_TIMEOUT 秒待っても読めなければあきらめて始める（読めた絵は後から差し替わる）。
// がれきの絵は塔が壊れるまで使わないので待たず、裏で読み込んでおく
export function preloadAssets(stage) {
  for (const t of Object.keys(RUBBLE_ART)) if (RUBBLE_ART[t].src) rubbleSprite(t);
  const waits = [];
  const wait = im => { if (!im.complete) waits.push(new Promise(r => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); })); };
  for (const t of Object.keys(TOWER_ART)) { if (!TOWER_ART[t].src) continue; let im = towerImgs.get(t); if (!im) { im = loadImage(TOWER_ART[t].src); towerImgs.set(t, im); } wait(im); }
  for (const t of Object.keys(ENEMY_ART)) { if (!ENEMY_ART[t].src) continue; let e = enemyImgs.get(t); if (!e) { e = { im: loadImage(ENEMY_ART[t].src), white: null }; enemyImgs.set(t, e); } wait(e.im); }
  if (stage && stage.bg) { bgImage(stage.bg); wait(bgImages.get(stage.bg)); }
  return Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, PRELOAD_TIMEOUT * 1000))]);
}
// 絵に土台がない置き場には、背景の絵の中の別の石の土台を切り取って貼る（BASE_CUT=背景の絵の中の切り取り範囲）
function drawStoneBase(ctx, im, x, y, cut = BASE_CUT) {
  const { sx, sy, size } = cut, k = WIDTH / im.naturalWidth, d = size * k;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, sx, sy, size, size, x - d / 2, y - d / 2, d, d);
}
// 絵の中で敵の道に見えてしまう所を暗くして目立たなくする（ふちをぼかした多角形。d={ poly:[[x,y]...], a:暗さ0〜1 }）
function dimArea(c, d) {
  c.save(); c.filter = 'blur(10px)'; c.fillStyle = `rgba(30,22,16,${d.a})`;
  c.beginPath(); d.poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); c.restore();
}
function drawBackground(ctx, stage) {
  const im = stage.bg ? bgImage(stage.bg) : null;
  const key = stage.name + (im ? '#img' : '');
  let cv = bgCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = WIDTH; cv.height = HEIGHT;
    const c = cv.getContext('2d');
    if (im) { c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, WIDTH, HEIGHT); for (const d of stage.bgDim || []) dimArea(c, d); (stage.drawnBases || []).forEach(i => drawStoneBase(c, im, ...stage.pads[i], stage.baseCut)); }
    else paintBackground(c, stage);
    bgCache.set(key, cv);
  }
  ctx.drawImage(cv, 0, 0);
}

// コース一覧ページ用: 背景・道・置き場・入口とゴールを1枚に描く。lock=lockInfo(stage)の結果
export function drawCourse(ctx, stage, lock) {
  if (stage.bg && !bgImage(stage.bg)) bgImages.get(stage.bg).addEventListener('load', () => drawCourse(ctx, stage, lock), { once: true }); // 絵が読めたら描き直す
  drawBackground(ctx, stage);
  stage.pads.forEach(([x, y], i) => { if (!lock.locked.includes(i)) drawPad(ctx, x, y, false, true, stage); });
  ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = '#000';
  for (const p of stage.paths || [stage.path]) {
    const lab = (txt, [x, y], fill) => { const cx = Math.min(WIDTH - 30, Math.max(30, x)), cy = Math.min(HEIGHT - 20, Math.max(20, y)); ctx.fillStyle = fill; ctx.strokeText(txt, cx, cy); ctx.fillText(txt, cx, cy); };
    lab('入口', p[0], '#ff8'); lab('ゴール', p[p.length - 1], '#f99');
  }
}
function drawPad(ctx, x, y, hover, canBuild, stage) {
  if (stage && stage.bg && bgImage(stage.bg)) { // 絵の土台の上に「置ける」目印だけ重ねる（土台の絵は隠さない）
    const s = 21, k = (Math.sin(artTime * 3) + 1) / 2;
    ctx.save();
    if (hover) { ctx.fillStyle = canBuild ? 'rgba(255,255,255,.35)' : 'rgba(255,80,80,.4)'; ctx.fillRect(x - s, y - s, s * 2, s * 2); }
    ctx.strokeStyle = hover ? (canBuild ? '#fff' : '#f66') : `rgba(255,240,150,${0.5 + k * 0.25})`; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.strokeRect(x - s, y - s, s * 2, s * 2); ctx.restore();
    return;
  }
  ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.fillStyle = hover ? (canBuild ? 'rgba(255,255,255,.55)' : 'rgba(255,80,80,.5)') : 'rgba(0,0,0,.25)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.stroke();
}

// チュートリアル: 押す場所を光らせる（ふくらむ輪と、上下にはねる矢印）
function drawHintRing(ctx, x, y, now) {
  const k = (Math.sin(now * 6) + 1) / 2;
  ctx.save();
  ctx.strokeStyle = `rgba(255,230,80,${0.6 + k * 0.4})`; ctx.lineWidth = 4; ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(x, y, 26 + k * 8, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd84a';
  const ay = y - 56 - k * 8;
  ctx.beginPath(); ctx.moveTo(x, ay + 18); ctx.lineTo(x - 11, ay); ctx.lineTo(x + 11, ay); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawRepairBar(ctx, t, game) {
  const ty = t.y - towerTop(t, t.lv || 1) - 8;
  if (t.repairing > 0) { // 修理中: 進み具合のバー
    const r = 1 - t.repairing / REPAIR.time;
    ctx.fillStyle = '#123'; ctx.fillRect(t.x - 18, ty, 36, 6);
    ctx.fillStyle = '#6cf'; ctx.fillRect(t.x - 18, ty, 36 * r, 6);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.strokeRect(t.x - 18, ty, 36, 6);
    ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🔧', t.x, ty - 4);
  } else if (t.hp < t.maxHp && game.isUnderAttack(t)) { // 殴られ中は直せない
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💢', t.x + 18, ty + 12);
  }
}

const SHAKE_TIME = 0.3;
// 煙: 粒を作らず時間から位置を決めるだけ（塔ごと3つの丸。HPが少ないほど濃い）
function drawSmoke(ctx, t, now) {
  const lv = t.lv || 1, top = towerTop(t, lv), dark = t.hp / t.maxHp <= TOWER_HP.warnRatio ? 0.55 : 0.35;
  ctx.fillStyle = '#555';
  for (let i = 0; i < 3; i++) {
    const ph = (now * 0.6 + i / 3 + (t.x * 0.013 % 1)) % 1;
    ctx.globalAlpha = dark * (1 - ph);
    ctx.beginPath(); ctx.arc(t.x + Math.sin(ph * 5 + i) * 5 + ph * 6, t.y - top * 0.55 - ph * 34, 3.5 + ph * 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
// 足もとの★（Lv=★の数）。小さい画面でも見えるよう、黒ふちつきで大きめ
function drawStars(ctx, x, y, n) {
  const R = 6.5, gap = 14, x0 = x - (n - 1) * gap / 2;
  ctx.lineJoin = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = '#000';
  ctx.fillStyle = ['#fff3a0', '#ffe14a', '#ffc21a'][n - 1];
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? R * 0.45 : R; ctx.lineTo(x0 + i * gap + Math.cos(a) * r, y + Math.sin(a) * r); }
    ctx.closePath(); ctx.stroke(); ctx.fill();
  }
}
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
  if (k >= 0 && k < 0.5 && !t.broken) { // 殴られた瞬間: 塔が赤く光る（塔の上に重ねる）
    const kk = (t.lv || 1) >= 2 ? TOWER_UPGRADE.levels[(t.lv || 1) - 1].size : 1, f = 1 - k / 0.5;
    ctx.fillStyle = `rgba(255,40,30,${0.55 * f})`; ctx.beginPath(); ctx.ellipse(t.x, t.y - 12 * kk, 20 * kk, 30 * kk, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (!t.broken && t.hp / t.maxHp <= 0.5) drawSmoke(ctx, t, now); // HPが減ると煙
  drawRepairBar(ctx, t, game);
  ctx.restore();
}

// ---- がれきの絵（images/rubble-*.png）。読めるまではプログラム描きで代用 ----
const rubbleImgs = new Map();
function rubbleSprite(type) {
  let im = rubbleImgs.get(type);
  if (!im) { im = loadImage(RUBBLE_ART[type].src); rubbleImgs.set(type, im); }
  return im.complete && im.naturalWidth ? im : null;
}
// 絵のがれきを足もと(置き場の中心から foot 下)にそろえて描く。魔法の塔は紫にうっすら脈打って光る
function drawRubbleSprite(ctx, t, im, now) {
  const A = RUBBLE_ART[t.type], [x0, y0, x1, y1] = A.box, sc = RUBBLE_ART.w / (x1 - x0), FOOT = TOWER_ART.foot;
  const dw = (x1 - x0) * sc, dh = (y1 - y0) * sc, dx = t.x - dw / 2, dy = t.y + FOOT - dh;
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(t.x, t.y + FOOT - 3, RUBBLE_ART.w * 0.42, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (A.glow) {
    const cy = t.y + FOOT - (y1 - y0) * sc * 0.45, g = ctx.createRadialGradient(t.x, cy, 2, t.x, cy, RUBBLE_ART.w * 0.6), pu = 0.7 + 0.3 * Math.sin(now * 3);
    g.addColorStop(0, `rgba(${A.glow},${0.55 * pu})`); g.addColorStop(1, `rgba(${A.glow},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(t.x, cy, RUBBLE_ART.w * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, dx, dy, dw, dh);
}
function drawRubbleCode(ctx, x, y) {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 15, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = 1.2; ctx.strokeStyle = '#1a1612';
    for (const [pts, c] of [
      [[[-22, 16], [-14, 6], [-6, 16]], '#6a665e'], [[[-8, 16], [-2, 0], [8, 3], [14, 16]], '#8a867c'],
      [[[10, 16], [18, 8], [24, 16]], '#6a665e'], [[[-14, 6], [-6, -4], [2, 6]], '#9a968c'],
      [[[-1, 4], [6, -5], [10, 4]], '#7a766c']]) {
      ctx.fillStyle = c; ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(x + px, y + py) : ctx.moveTo(x + px, y + py)); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#4a3a2a'; ctx.save(); ctx.translate(x + 15, y + 2); ctx.rotate(-0.5); ctx.fillRect(-9, -2, 18, 3.5); ctx.restore(); // 折れた木材
    ctx.fillStyle = '#3a342c'; for (const [px, py] of [[-26, 17], [-18, 18], [20, 18], [28, 16]]) ctx.fillRect(x + px, y + py - 2, 4, 3);
}

function drawTowerBody(ctx, t, game, now) {
  const def = TOWERS[t.type];
  if (t.broken) { // 壊れた塔: がれきの絵（読めるまではプログラム描き）、細い煙。修理費を表示
    const x = t.x, y = t.y, rub = rubbleSprite(t.type);
    if (rub) drawRubbleSprite(ctx, t, rub, now); else drawRubbleCode(ctx, x, y);
    for (let i = 0; i < 2; i++) { const ph = (artTime * 0.5 + i / 2) % 1; ctx.globalAlpha = 0.3 * (1 - ph); ctx.fillStyle = '#666'; ctx.beginPath(); ctx.arc(x + 2 + Math.sin(ph * 4 + i) * 4, y - 6 - ph * 22, 3 + ph * 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    const cost = game.repairCost(t.pad), ok = game.gold >= cost;
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(t.repairing > 0 ? '修理中' : `🔧${cost}G`, t.x, t.y - 28);
    ctx.fillStyle = ok ? '#ffe36a' : '#ff8a8a'; ctx.fillText(t.repairing > 0 ? '修理中' : `🔧${cost}G`, t.x, t.y - 28);
    return;
  }
  const lv = t.lv || 1, k = TOWER_UPGRADE.levels[lv - 1].size, LVCOL = ['#fff', '#cfe8ff', '#ffd84a'][lv - 1];
  if (lv >= 2) { // 強化: 足元の光。Lvが上がるほど塔が大きく、輝く
    ctx.save(); ctx.globalAlpha = 0.18 + 0.08 * Math.sin(now * 4);
    ctx.fillStyle = LVCOL; ctx.beginPath(); ctx.ellipse(t.x, t.y + 12, 18 * k + 6, 8 * k + 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  if (lv >= 3) { // Lv3: まわりがうっすら金色に光る
    const g = ctx.createRadialGradient(t.x, t.y - 8 * k, 6, t.x, t.y - 8 * k, 44 * k), pu = 0.8 + 0.2 * Math.sin(now * 3);
    g.addColorStop(0, `rgba(255,216,74,${0.22 * pu})`); g.addColorStop(1, 'rgba(255,216,74,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(t.x, t.y - 8 * k, 44 * k, 0, Math.PI * 2); ctx.fill();
  }
  const st = game.towerStats(t.type, lv);
  const kick = artTime - (shotAt.get(towerKey(t)) ?? -9), recoil = Math.max(0, 1 - kick / 0.3);
  const ratio = t.hp / t.maxHp;
  ctx.save(); ctx.translate(t.x, t.y); ctx.scale(k, k);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.2;
  const spr = towerSprite(t.type);
  if (spr) {
    const pull = t.type === 'archer' ? (t.cd > 0 ? Math.pow(Math.max(0, Math.min(1, 1 - t.cd / st.cooldown)), 1.5) : 0.1) : 0;
    drawTowerSprite(ctx, t, spr, lv, { now, recoil, dmg: ratio < 0.8 ? Math.min(1, (0.8 - ratio) / 0.8) : 0, pull, charge: t.cd > 0 ? 1 - Math.min(1, t.cd / st.cooldown) : 0.5, face: Math.cos(t.angle) >= 0 ? 1 : -1, col: EVO_COLORS[game.mageLook(lv)] });
  } else if (t.type === 'archer') {
    const pull = t.cd > 0 ? Math.pow(Math.max(0, Math.min(1, 1 - t.cd / st.cooldown)), 1.5) : 0.1;
    drawArcherTower(ctx, lv, { face: Math.cos(t.angle) >= 0 ? 1 : -1, aim: Math.max(-0.6, Math.min(0.6, Math.atan2(Math.sin(t.angle), Math.abs(Math.cos(t.angle))))), pull, recoil });
  } else if (t.type === 'mage') {
    const look = game.mageLook(lv);
    drawMageTower(ctx, lv, { now, recoil, col: EVO_COLORS[look], charge: t.cd > 0 ? 1 - Math.min(1, t.cd / st.cooldown) : 0.5 });
  } else drawIceTower(ctx, lv, { now, recoil });
  if (ratio < 0.8) drawDamageFx(ctx, t, ratio, now);
  ctx.restore();
  drawStars(ctx, t.x, t.y + (TOWER_ART.foot + 8) * k, lv); // Lv=★の数
  if (t.type === 'mage' && game.mageLook(lv) > 0) drawMageEvo(ctx, t, game.mageLook(lv), now);
  if (t.hp < t.maxHp) { // 傷んだときだけHPバー（塔の足元）
    const low = ratio <= TOWER_HP.warnRatio, by = t.y + 19 * k;
    ctx.fillStyle = '#400'; ctx.fillRect(t.x - 16, by, 32, 5);
    ctx.fillStyle = low ? '#f44' : '#ec4'; ctx.fillRect(t.x - 16, by, 32 * ratio, 5);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.strokeRect(t.x - 16, by, 32, 5);
    if (low) { // 赤い点滅
      ctx.fillStyle = `rgba(255,0,0,${0.12 + 0.12 * Math.sin(now * 12)})`;
      ctx.beginPath(); ctx.ellipse(t.x, t.y - 6, 17 * k, 24 * k, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}


// ---- 塔の絵（images/tower-*.png）。読めるまではプログラム描きの塔で代用 ----
const towerImgs = new Map();
function towerSprite(type) {
  let im = towerImgs.get(type);
  if (!im) { im = loadImage(TOWER_ART[type].src); towerImgs.set(type, im); }
  return im.complete && im.naturalWidth ? im : null;
}
// 絵を足もと(0,foot)にそろえて描く。呼び出し側で translate(t.x,t.y)+scale(Lvの大きさ)済み。
// 絵の上に重ねる演出（撃つ動き・Lvの変化）もここ。傷みの石かけら・土ぼこりは drawDamageFx
function drawTowerSprite(ctx, t, im, lv, a) {
  const A = TOWER_ART[t.type], [x0, y0, x1, y1] = A.box, sc = A.h / (y1 - y0), cx = (x0 + x1) / 2, FOOT = TOWER_ART.foot;
  const P = (fx, fy) => [(fx - cx) * sc, FOOT + (fy - y1) * sc]; // 絵(1024基準)の座標→塔の座標
  const top = P(cx, y0)[1], mid = (top + FOOT) / 2;
  ctx.save();
  if (lv >= 2) { // Lv2〜: 塔の後ろの光（Lv3は金色で大きく脈打つ）
    const col = lv >= 3 ? '255,216,74' : '190,225,255', R = lv >= 3 ? 40 : 32, pulse = 0.8 + 0.2 * Math.sin(a.now * 3);
    const g = ctx.createRadialGradient(0, mid, 4, 0, mid, R * 1.4);
    g.addColorStop(0, `rgba(${col},${0.5 * pulse})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.fillRect(-R * 1.5, top - 14, R * 3, FOOT - top + 30);
  }
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, FOOT - 1, 20, 6, 0, 0, Math.PI * 2); ctx.fill(); // 足もとの影
  const dx = P(0, 0)[0], dy = P(0, 0)[1], dw = 1024 * sc;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, dx, dy - a.recoil * 1.5, dw, dw);
  if (a.dmg > 0) { const dk = dullSprite(t.type, im); if (dk) { ctx.globalAlpha = 0.62 * a.dmg; ctx.drawImage(dk, dx, dy - a.recoil * 1.5, dw, dw); ctx.globalAlpha = 1; } } // 傷むほど暗くくすむ
  const [ox, oy] = P(512, 0); // 以降の重ね絵は塔の中心線(x=0)基準
  if (t.type === 'archer') { // 弓を引くと矢じりの光、放つと閃光
    const [fx, fy] = P(cx, 300), d = a.face;
    if (a.pull > 0.15 && a.recoil < 0.2) { ctx.strokeStyle = `rgba(255,245,200,${a.pull})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(fx - 4 * d, fy - 2); ctx.lineTo(fx + 14 * d, fy - 2 - 4 * a.pull); ctx.stroke(); }
    if (a.recoil > 0) { ctx.fillStyle = `rgba(255,240,170,${a.recoil * 0.8})`; ctx.beginPath(); ctx.arc(fx + 12 * d, fy - 3, 3 + a.recoil * 5, 0, Math.PI * 2); ctx.fill(); }
  } else if (t.type === 'mage') { // てっぺんの玉が光り、撃つと強く光る
    const [fx, fy] = P(512, 150), glow = 0.35 + 0.12 * Math.sin(a.now * 4) + a.charge * 0.2 + a.recoil;
    ctx.globalCompositeOperation = 'lighter';
    for (const [m, al] of [[11, 0.25], [7, 0.4], [4, 0.6]]) { ctx.fillStyle = a.col; ctx.globalAlpha = Math.min(1, al * glow * 1.6); ctx.beginPath(); ctx.arc(fx, fy, m * (0.85 + glow * 0.5), 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  } else { // 氷: 撃つと結晶が白く光り、冷気がふわっと出る
    const [fx, fy] = P(cx, 250);
    if (a.recoil > 0) {
      ctx.fillStyle = `rgba(230,250,255,${a.recoil * 0.55})`; ctx.beginPath(); ctx.ellipse(fx, fy, 15, 26, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(210,240,255,${a.recoil * 0.5})`; ctx.beginPath(); ctx.arc(fx + (i - 1.5) * 9, FOOT - 6 - (1 - a.recoil) * 12 - i % 2 * 4, 4 + (1 - a.recoil) * 4, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  ctx.globalAlpha = 1;
  if (lv >= 2) { // Lv2〜: 塔のてっぺんの旗（Lv3は金の旗が2本・きらめく星）
    const fl = (x, col) => {
      ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, top + 8); ctx.lineTo(x, top - 12); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, top - 12); ctx.lineTo(x + 11, top - 9 + Math.sin(a.now * 5 + x) * 1.5); ctx.lineTo(x, top - 4); ctx.closePath(); ctx.fill();
    };
    if (t.type === 'mage') fl(-16, lv >= 3 ? '#ffd84a' : '#d86bff'); else fl(t.type === 'archer' ? 14 : -18, lv >= 3 ? '#ffd84a' : '#c8302a');
    if (lv >= 3) {
      fl(t.type === 'mage' ? 16 : (t.type === 'archer' ? -16 : 18), '#ffd84a');
      for (let i = 0; i < 3; i++) { const an = a.now * 1.5 + i * 2.1, sx = Math.cos(an) * 22, sy = mid + Math.sin(an * 1.3) * 22, tw = 0.5 + 0.5 * Math.sin(a.now * 6 + i * 2);
        ctx.fillStyle = `rgba(255,236,130,${0.4 + 0.6 * tw})`; ctx.fillRect(sx - 0.8, sy - 3, 1.6, 6); ctx.fillRect(sx - 3, sy - 0.8, 6, 1.6); }
    }
  }
  ctx.restore();
}

const towerKey = t => `${Math.round(t.x)}|${Math.round(t.y)}`;
const towerTop = (t, lv) => towerSprite(t.type) ? (TOWER_ART[t.type].h - TOWER_ART.foot) * TOWER_UPGRADE.levels[lv - 1].size : ({ archer: lv >= 3 ? 46 : 34, mage: 40 + lv * 4 + 8, ice: lv >= 3 ? 56 : 44 })[t.type] * (TOWER_UPGRADE.levels[lv - 1].size);
function line(ctx, pts, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; }

// 弓兵の塔: 石の土台＋木の見張り台。上の弓兵が狙って弓を引き、放つ。Lvで石の段・旗・屋根が増える
function drawArcherTower(ctx, lv, a) {
  const WOOD = '#a06f38', WOOD2 = '#6e4a22', ST = '#9a968c', ST2 = '#7a766c';
  poly(ctx, [[-14, 16], [14, 16], [10, -2], [-10, -2]], ST);
  line(ctx, [[-12, 9], [12, 9]], 'rgba(0,0,0,.35)', 1); line(ctx, [[-11, 3], [11, 3]], 'rgba(0,0,0,.35)', 1);
  line(ctx, [[-3, 9], [-3, 16]], 'rgba(0,0,0,.3)', 1); line(ctx, [[5, 3], [5, 9]], 'rgba(0,0,0,.3)', 1);
  if (lv >= 2) poly(ctx, [[-16, 16], [16, 16], [15, 11], [-15, 11]], ST2); // 石の台座の段
  poly(ctx, [[-12, -2], [12, -2], [12, -12], [-12, -12]], WOOD);
  for (const x of [-6, 0, 6]) line(ctx, [[x, -12], [x, -2]], WOOD2, 1);
  poly(ctx, [[-14, -12], [14, -12], [14, -15], [-14, -15]], WOOD2);
  for (const x of [-12, -6, 0, 6, 12]) { ctx.fillStyle = WOOD; ctx.fillRect(x - 1.5, -19, 3, 4); ctx.strokeRect(x - 1.5, -19, 3, 4); }
  if (lv >= 2) { // 赤い旗
    line(ctx, [[-13, -15], [-13, -36]], WOOD2, 1.6);
    poly(ctx, [[-13, -36], [-3, -33 + Math.sin(artTime * 5) * 1.2], [-13, -29]], '#c8302a');
  }
  ctx.save(); ctx.translate(0, -15); ctx.scale(a.face, 1);
  oval(ctx, 0, -4, 3.6, 4.5, '#3f7a2c');
  oval(ctx, 0, -10.5, 3, 3, '#f0c89a');
  poly(ctx, [[-3.5, -10], [0, -16], [3.5, -10]], '#2f6a22');
  ctx.rotate(a.aim); // 狙う向きに弓が傾く
  const px = 7 - a.pull * 6;
  line(ctx, [[1, -5], [px, -5]], '#f0c89a', 2); // 弦を引く腕
  ctx.strokeStyle = '#5a3a18'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(7, -13); ctx.quadraticCurveTo(12 + a.recoil * 1.5, -5, 7, 3); ctx.stroke();
  line(ctx, [[7, -13], [px, -5], [7, 3]], '#eee', 0.8);
  if (a.pull > 0.15 && a.recoil < 0.2) line(ctx, [[px, -5], [16, -5]], '#d8c8a0', 1); // 矢
  ctx.restore();
  if (lv >= 3) { // 屋根つき（木の柱＋赤い瓦）
    line(ctx, [[-12, -15], [-12, -36]], WOOD2, 1.8); line(ctx, [[12, -15], [12, -36]], WOOD2, 1.8);
    poly(ctx, [[-16, -34], [0, -46], [16, -34]], '#b8382a');
    line(ctx, [[-8, -40], [8, -40]], 'rgba(0,0,0,.3)', 1);
    ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0, -47, 2, 0, Math.PI * 2); ctx.fill();
  }
}

// 魔法の塔: とがった屋根。てっぺんの玉が光り、撃つときに強く光る
function drawMageTower(ctx, lv, a) {
  const glow = 0.35 + 0.12 * Math.sin(a.now * 4) + a.charge * 0.2 + a.recoil;
  poly(ctx, [[-12, 16], [12, 16], [8, -16], [-8, -16]], '#8b7bb5');
  line(ctx, [[-11, 8], [11, 8]], 'rgba(0,0,0,.25)', 1); line(ctx, [[-10, 0], [10, 0]], 'rgba(0,0,0,.25)', 1); line(ctx, [[-9, -8], [9, -8]], 'rgba(0,0,0,.25)', 1);
  poly(ctx, [[-4, 16], [4, 16], [4, 10], [0, 7], [-4, 10]], '#3a2a58'); // 入口
  ctx.globalAlpha = Math.min(1, 0.55 + glow * 0.5); // 光る窓
  oval(ctx, 0, -4, 2.4, 3.6, a.recoil > 0.2 ? '#fff' : '#ffe9a0'); ctx.globalAlpha = 1;
  const H = 22 + lv * 4, top = -16 - H;
  if (lv >= 3) for (const s of [-1, 1]) { // 左右の小さなとんがり
    poly(ctx, [[s * 9, -4], [s * 17, -4], [s * 13, -26]], '#5b2b8c');
    poly(ctx, [[s * 9, 16], [s * 17, 16], [s * 17, -4], [s * 9, -4]], '#7d6aa6');
  }
  poly(ctx, [[-13, -15], [13, -15], [11, -19], [-11, -19]], lv >= 2 ? '#d6a93a' : '#3d1c60'); // つば（Lv2〜は金）
  poly(ctx, [[-10.5, -18], [0, top], [10.5, -18]], '#5b2b8c');
  poly(ctx, [[0, top], [10.5, -18], [4, -18]], '#7a3fb0');
  if (lv >= 2) { ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0, -18 - H * 0.35, 1.8, 0, Math.PI * 2); ctx.fill(); }
  const r = 3.4 + (lv - 1) * 0.7, oy = top - r + 1;
  ctx.save();
  for (const [m, al] of [[3.2, 0.12], [2.2, 0.2], [1.5, 0.32]]) { ctx.globalAlpha = Math.min(1, al * glow * 2); ctx.fillStyle = a.col; ctx.beginPath(); ctx.arc(0, oy, r * m * (0.85 + glow * 0.4), 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.fillStyle = a.col; ctx.beginPath(); ctx.arc(0, oy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = `rgba(255,255,255,${Math.min(1, 0.4 + glow * 0.6)})`; ctx.beginPath(); ctx.arc(-r * 0.25, oy - r * 0.25, r * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// 氷の塔: 氷の結晶が生えた塔。撃つときに冷気がふわっと出る（粒は onEvent）
function drawIceTower(ctx, lv, a) {
  const LIGHT = '#c9eeff', MID = '#7cc4ee', DARK = '#4a96c8';
  poly(ctx, [[-14, 16], [14, 16], [10, 6], [-10, 6]], '#a9c9d8');
  ctx.fillStyle = '#fff'; for (const x of [-9, -2, 6, 11]) { ctx.beginPath(); ctx.ellipse(x, 6.5, 3.2, 1.8, 0, 0, Math.PI * 2); ctx.fill(); }
  const shard = (x, h, w, tilt) => {
    poly(ctx, [[x - w, 8], [x + tilt - w * 0.6, 8 - h * 0.7], [x + tilt, 8 - h], [x + tilt + w * 0.6, 8 - h * 0.7], [x + w, 8]], LIGHT);
    poly(ctx, [[x + tilt, 8 - h], [x + tilt + w * 0.6, 8 - h * 0.7], [x + w, 8], [x, 8]], MID);
    line(ctx, [[x + tilt, 8 - h], [x, 8]], DARK, 0.8);
  };
  if (lv >= 3) { shard(-13, 20, 4, -3); shard(13, 20, 4, 3); }
  if (lv >= 2) { shard(-8, 24, 4.5, -3); shard(8, 24, 4.5, 3); }
  if (lv >= 3) { shard(-4, 34, 4, -1); shard(4, 34, 4, 1); }
  shard(-10, 14, 3.5, -3); shard(10, 14, 3.5, 3);
  shard(0, lv >= 3 ? 46 : 36, 6, 0);
  const top = 8 - (lv >= 3 ? 46 : 36);
  if (a.recoil > 0) { // 撃った瞬間に結晶が白く光る
    ctx.fillStyle = `rgba(230,250,255,${a.recoil * 0.7})`; ctx.beginPath(); ctx.ellipse(0, -8, 14, 26, 0, 0, Math.PI * 2); ctx.fill();
  }
  const tw = 0.5 + 0.5 * Math.sin(a.now * 3.5); // きらめき
  ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * tw})`; ctx.fillRect(-1, top + 8 - 3, 2, 6); ctx.fillRect(-3, top + 8, 6, 2);
  if (lv >= 3) { // 浮かぶ雪の結晶
    ctx.save(); ctx.translate(0, top - 9 + Math.sin(a.now * 2) * 1.5); ctx.rotate(a.now);
    ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke(); }
    ctx.restore(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2;
  }
}

// 傷んだ塔: 絵を暗くくすませる（dullSprite）＋石のかけらがぽろぽろ落ち、土ぼこりがうっすら出る。
// 粒は作らず時間から描くだけなので軽い（かけら最大5個＋ほこり3つ）。呼び出し側で translate(t.x,t.y)+scale(Lv) 済み
const dullImgs = new Map();
function dullSprite(type, im) { // くすんだ茶灰色にぬった版を最初に1回だけ作って使い回す
  let c = dullImgs.get(type);
  if (!c) {
    c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(58,46,38,0.85)'; g.fillRect(0, 0, c.width, c.height);
    dullImgs.set(type, c);
  }
  return c;
}
function drawDamageFx(ctx, t, r, now) {
  const dmg = Math.min(1, (0.8 - r) / 0.8), seed = t.x * 0.13 + t.y * 0.07, top = -(TOWER_ART.h - TOWER_ART.foot) * 0.6, F = TOWER_ART.foot;
  const n = r < 0.35 ? 5 : r < 0.6 ? 3 : 2;
  ctx.save();
  for (let i = 0; i < n; i++) { // 石のかけら: 塔の壁から落ちて足もとで消える
    const per = 1.1 + (i % 3) * 0.35, u = ((now + seed * (i + 1) * 1.7) / per) % 1;
    const x0 = (((seed * 7 + i * 3.7) % 1) - 0.5) * 22, y0 = top * (0.2 + 0.15 * ((i * 5) % 4)), y = y0 + u * u * (F - y0);
    ctx.globalAlpha = u < 0.85 ? 1 : (1 - u) / 0.15; ctx.fillStyle = i % 2 ? '#8a8277' : '#6b645a';
    ctx.fillRect(x0 + u * (i % 2 ? 4 : -4), y, 2.4 - (i % 2) * 0.6, 2 + (i % 3) * 0.4);
  }
  for (let i = 0; i < 3; i++) { // 土ぼこり: 足もとからふわっと上がって消える
    const u = ((now * 0.5 + i / 3 + seed) % 1), x = (i - 1) * 11 + Math.sin(now + i) * 3;
    ctx.globalAlpha = 0.22 * dmg * Math.sin(u * Math.PI); ctx.fillStyle = '#b9a98e';
    ctx.beginPath(); ctx.ellipse(x, F - 2 - u * 16, 6 + u * 8, 3.5 + u * 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// 魔法の塔の進化: 段が上がるほど、周りを回る魔法の玉・オーラ・星が増える
const EVO_COLORS = ['#9b4fd8', '#d86bff', '#ff7ad9', '#ffd84a'];
function drawMageEvo(ctx, t, evo, now) {
  const col = EVO_COLORS[evo];
  const cx = t.x, cy = t.y - 6;
  ctx.save();
  ctx.globalAlpha = 0.18 + 0.08 * Math.sin(now * 5);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(cx, cy, 20 + evo * 4, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  for (let i = 0; i < evo; i++) { // 周りを回る魔法の玉
    const a = now * 2.5 + i * (Math.PI * 2 / evo);
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (24 + evo * 2), cy + Math.sin(a) * 9 - 4, 3 + evo * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('★'.repeat(evo), cx, cy + 36);
  ctx.fillStyle = '#ffd84a'; ctx.fillText('★'.repeat(evo), cx, cy + 36);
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

// 敵の絵（ENEMY_ART）。読めるまではプログラム描きで代用。当たったときの白い光は、白くぬった版を最初に1回だけ作って使い回す（毎フレームの処理は drawImage 1回）
const enemyImgs = new Map();
function enemySprite(type) {
  const A = ENEMY_ART[type]; if (!A) return null;
  let e = enemyImgs.get(type);
  if (!e) { e = { im: loadImage(A.src), white: null }; enemyImgs.set(type, e); }
  if (!(e.im.complete && e.im.naturalWidth)) return null;
  if (!e.white) {
    const c = document.createElement('canvas'); c.width = e.im.naturalWidth; c.height = e.im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(e.im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    e.white = c;
    if (A.glow) { // 暗い背景でも見分けられるよう、ふちをうっすら光らせた版（最初に1回だけ作る）
      const P = 24, W = e.im.naturalWidth, H = e.im.naturalHeight, g2 = document.createElement('canvas'); g2.width = W + P * 2; g2.height = H + P * 2;
      const x = g2.getContext('2d'); x.shadowColor = A.glow; x.shadowBlur = P * 0.7;
      for (let i = 0; i < 3; i++) x.drawImage(e.white, P, P); // 白い形にぼかした光をつける
      x.shadowBlur = 0; x.globalCompositeOperation = 'destination-out'; x.drawImage(e.im, P, P); // 本体の部分は抜いて、まわりの光だけ残す
      e.glowImg = g2; e.pad = P;
    }
  }
  return e;
}
// 絵を、歩きの上下の揺れ・殴る動きつきで描く。原点=体の中心（足もとは y=+0.95s）
function drawMonsterSprite(ctx, type, s, o, e) {
  const A = ENEMY_ART[type], im = e.im, ar = im.naturalWidth / im.naturalHeight;
  const h = A.h ? A.h * s : A.w * s / ar, w = h * ar;
  const heavy = type !== 'goblin' && type !== 'wolf';
  const M = o.m; // 個体ごとの歩き方（drawEnemy が渡す）。なければ従来どおり
  const step = Math.abs(Math.sin(o.walk)); // 0=足が地面に着く瞬間
  const air = o.air ? 1.8 : 1;
  const bob = M ? Math.pow(step, M.hop > 0.5 ? 0.7 : 1) * M.bob * o.k * air : step * (heavy ? (type === 'boss' ? 1.6 : 2.4) : type === 'wolf' ? 1.4 : 1.6) * air;
  const sway = Math.sin(o.walk) * (M ? M.tilt * o.k2 : heavy ? 0.035 : 0.06); // 歩くたびに体を左右にかたむける
  let lean = sway;
  if (heavy && o.swing >= 0) lean = (swingAngle(o.swing) + 0.5) * 0.12; // 振りかぶって（のけぞり）→振り下ろす（前のめり）
  let sx = 1, sy = 1;
  if (M && o.swing < 0 && !o.air) { const q = Math.pow(1 - step, 4) * M.squash * o.k; sy = 1 - q + (1 - Math.pow(1 - step, 4)) * M.squash * 0.35; sx = 1 + q * 0.7; } // 着地でつぶれ、空中で伸びる
  let cy = 0; // 絵の下端の位置の調整（コウモリは体の中心を支点にする）
  if (A.flap && !o.air) { // はばたき: 上下に伸び縮み、わずかに横にも
    const f = Math.sin(o.walk * A.flap.rate);
    sy = 1 + f * A.flap.amp; sx = 1 - f * A.flap.amp * 0.45; cy = h * 0.5 * (1 - sy); lean = f * 0.04;
  }
  ctx.save(); ctx.translate(0, s * 0.95 - bob); ctx.rotate(lean); ctx.scale(sx, sy); // 足もとを支点に傾ける・つぶす
  if (e.glowImg && !o.flash) { const k = w / im.naturalWidth, gw = e.glowImg.width * k, gh = e.glowImg.height * k, pd = e.pad * k; ctx.globalAlpha *= 0.9; ctx.drawImage(e.glowImg, -w / 2 - pd, -h - pd + cy, gw, gh); ctx.globalAlpha /= 0.9; }
  ctx.drawImage(o.flash ? e.white : im, -w / 2, -h + cy, w, h);
  ctx.restore();
}

// o = {walk(歩きの位相), flash, swing(0〜1 or -1=殴っていない)}。色は flash 中ぜんぶ白（当たった瞬間に白く光る）
function drawMonster(ctx, type, s, o) {
  const spr = enemySprite(type);
  if (spr) { drawMonsterSprite(ctx, type, s, o, spr); return; }
  const F = o.flash, c = col => F ? '#fff' : col;
  const amp = o.air ? 1.8 : 1, w = Math.sin(o.walk) * amp, w2 = Math.sin(o.walk + Math.PI) * amp;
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
  } else if (type === 'bat') { // 空を飛ぶ。はばたく翼
    const wy = Math.sin(o.walk * 1.3) * s * 1.0;
    for (const sd of [-1, 1]) poly(ctx, [[sd * s * 0.3, -s * 0.15], [sd * s * 1.9, -s * 0.8 + wy], [sd * s * 1.6, s * 0.1 + wy * 0.6], [sd * s * 1.15, s * 0.0], [sd * s * 0.95, s * 0.4], [sd * s * 0.45, s * 0.25]], c('#7a5aa0'));
    oval(ctx, 0, 0, s * 0.55, s * 0.7, c('#4a3068'));
    poly(ctx, [[-s * 0.4, -s * 0.5], [-s * 0.5, -s * 1.1], [-s * 0.1, -s * 0.65]], c('#4a3068'));
    poly(ctx, [[s * 0.4, -s * 0.5], [s * 0.5, -s * 1.1], [s * 0.1, -s * 0.65]], c('#4a3068'));
    if (!F) { ctx.fillStyle = '#ff4a4a'; ctx.fillRect(-s * 0.32, -s * 0.3, s * 0.2, s * 0.16); ctx.fillRect(s * 0.12, -s * 0.3, s * 0.2, s * 0.16); ctx.fillStyle = '#fff'; ctx.fillRect(-s * 0.12, s * 0.05, s * 0.07, s * 0.14); ctx.fillRect(s * 0.05, s * 0.05, s * 0.07, s * 0.14); }
  } else { // orc / swordorc / troll / boss: 腕を振り下ろす
    const boss = type === 'boss', sw = o.swing >= 0, ang = sw ? swingAngle(o.swing) : -0.5 + w * 0.12;
    const sword = type === 'swordorc', troll = type === 'troll';
    const skin = boss ? '#8a3fb0' : sword ? '#9a3e3e' : troll ? '#6f9aa8' : '#b0653a', dark = boss ? '#4a1666' : sword ? '#4a1c1c' : troll ? '#3a5560' : '#6e3a1c';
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
    if (sword) { // かぶと
      poly(ctx, [[-s * 0.3, -s * 0.85], [s * 0.1, -s * 1.3], [s * 0.55, -s * 0.85]], c('#aab2bd'));
      ctx.fillStyle = c('#cc3030'); ctx.fillRect(s * 0.02, -s * 1.5, s * 0.16, s * 0.28);
    }
    if (troll) { // 苔のような髪
      oval(ctx, s * 0.1, -s * 1.15, s * 0.4, s * 0.16, c('#4f8a3a'));
      oval(ctx, s * 0.1, s * 0.12, s * 0.55, s * 0.3, c('#8fb8c4'));
    }
    if (boss) { // 角
      poly(ctx, [[-s * 0.15, -s * 1.05], [-s * 0.5, -s * 1.75], [s * 0.05, -s * 1.15]], c('#f0e6c8'));
      poly(ctx, [[s * 0.3, -s * 1.1], [s * 0.7, -s * 1.8], [s * 0.45, -s * 1.0]], c('#f0e6c8'));
    }
    if (!F) { ctx.fillStyle = boss ? '#ff3a3a' : '#ffec3a'; ctx.fillRect(s * 0.0, -s * 0.9, s * 0.22, s * 0.14); ctx.fillRect(s * 0.3, -s * 0.9, s * 0.22, s * 0.14); }
    // 腕とこん棒（肩を支点に回す）
    ctx.save(); ctx.translate(s * 0.85, -s * 0.35); ctx.rotate(ang);
    limb(ctx, 0, 0, s * 0.95, 0, s * 0.36, c(skin));
    ctx.translate(s * 0.9, 0);
    if (sword) { // ガルド隊長の剣
      ctx.fillStyle = c('#7a5a30'); ctx.fillRect(0, -s * 0.07, s * 0.4, s * 0.14); ctx.strokeRect(0, -s * 0.07, s * 0.4, s * 0.14);
      poly(ctx, [[s * 0.38, -s * 0.34], [s * 0.5, -s * 0.34], [s * 0.5, s * 0.34], [s * 0.38, s * 0.34]], c('#d8b040'));
      poly(ctx, [[s * 0.5, -s * 0.13], [s * 2.2, -s * 0.06], [s * 2.45, 0], [s * 2.2, s * 0.06], [s * 0.5, s * 0.13]], c('#eef2f8'));
    } else if (troll) { // 石の棍棒
      ctx.fillStyle = c('#6a5a40'); ctx.fillRect(0, -s * 0.09, s * 0.9, s * 0.18); ctx.strokeRect(0, -s * 0.09, s * 0.9, s * 0.18);
      oval(ctx, s * 1.15, 0, s * 0.55, s * 0.42, c('#8a8a8a'));
      oval(ctx, s * 1.05, -s * 0.1, s * 0.2, s * 0.14, c('#a8a8a8'));
    } else {
    ctx.fillStyle = c('#7a5a30'); ctx.fillRect(0, -s * 0.09, s * 1.1, s * 0.18); ctx.strokeRect(0, -s * 0.09, s * 1.1, s * 0.18);
    oval(ctx, s * 1.25, 0, s * 0.42, s * 0.3, c('#5c4020'));
    if (!F) { ctx.fillStyle = '#ccc'; for (const sy of [-0.2, 0.2]) { ctx.fillRect(s * 1.15, s * sy - 2, 3, 4); ctx.fillRect(s * 1.4, s * sy - 2, 3, 4); } }
    }
    ctx.restore();
  }
}

function drawEnemy(ctx, e, game, now) {
  const def = ENEMIES[e.type], s = def.size;
  const sw = e.target && def.swing ? e.swingT / def.swing : -1;
  const M = ENEMY_MOTION[e.type === 'goblin' || e.type === 'wolf' ? e.type : 'heavy'], k = 1 + ((e.jit ?? 0.5) - 0.5) * 2 * ENEMY_MOTION.var, k2 = 1 + ((e.jit2 ?? 0.5) - 0.5) * 2 * ENEMY_MOTION.var;
  const walk = e.dist / (s * 1.3) * 3.2 * M.gait * k + (e.jit2 ?? 0) * 6.28; // 道を進んだ距離で足が動く（遅くなれば足もゆっくり）。速さ・位相は1体ずつ違う
  const alt = def.air ? AIR_ALT + Math.sin(now * 4 + e.id * 1.7) * 6 : 0; // 空の敵は浮いている（体はふわふわ上下、影は地面にくっきり）
  const safe = game.isSafe(e); // 入口の10%の間は攻撃が当たらない: うっすら半透明
  ctx.globalAlpha = safe ? 0.38 : 1;
  ctx.fillStyle = def.air ? 'rgba(0,0,0,.42)' : 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(e.x, e.y + s * 0.95, s * (e.type === 'wolf' ? 1.6 : def.air ? 0.95 * (1 - (alt - AIR_ALT) / 90) : 1.1), s * (def.air ? 0.34 : 0.3), 0, 0, Math.PI * 2); ctx.fill();
  let face = e.face || 1;
  if (e.target) face = e.target.x >= e.x ? 1 : -1; // 殴るときは塔の方を向く
  ctx.save(); ctx.translate(e.x, e.y - alt); ctx.scale(face, 1);
  drawMonster(ctx, e.type, s, { walk, flash: e.flash > 0, swing: sw, m: M, k, k2 });
  ctx.restore();
  const top = e.y - alt - s * (def.boss ? 1.8 : e.type === 'wolf' ? 1.1 : 1.3);
  if (e.hp < e.maxHp || def.boss) { // HPバー（魔王は常に）
    const bw = Math.max(s * 1.6, 22);
    ctx.fillStyle = '#400'; ctx.fillRect(e.x - bw / 2, top - 6, bw, 4);
    ctx.fillStyle = def.boss ? '#e5e' : '#4e4'; ctx.fillRect(e.x - bw / 2, top - 6, bw * Math.max(0, e.hp / e.maxHp), 4);
  }
  if (e.slowActive) { ctx.strokeStyle = '#8ef'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(e.x, e.y + s * 0.2, s * 1.5, s * 1.2, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.globalAlpha = 1;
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

// 倒れた魔物の体（すべて時間tから姿勢を決める。物理の積分はしないので軽い）
// 軽い敵: 当たってつぶれる → 伸びて飛ぶ(最初が速く、だんだん遅く／手足ばたばた) → 1〜2回はねる → 転がって止まる → 煙で消える
// 重い敵(オーク・魔王): つぶれて、よろけて、倒れる → 煙で消える
const GRAV = 1500;
const SQ = 0.07, B1 = 0.2, B2 = 0.13, ROLL = 0.28, LIE = 0.3, FADE = 0.25; // 各段階の秒数
function spawnBody(ev, def) {
  let n = 0; for (const p of particles) if (p.body) n++;
  const ult = !!ev.ult; // 必殺魔法で倒れた敵は、いつもより大きく吹き飛ぶ（数は同じ上限）
  if (n >= BODY_MAX) return; // 同時に飛ぶ数に上限
  const f = ult ? { ...def.fly, dist: def.fly.dist * ULT_FX.flyDist, up: def.fly.up * ULT_FX.flyUp } : def.fly, heavy = def.fly.dist < 60;
  const T = heavy ? 0.4 : Math.max(0.35, 2 * f.up / GRAV);
  const dir = ev.bx > 0 ? 1 : -1;
  const total = heavy ? SQ + T + 0.3 + 0.12 + 0.55 : SQ + T + B1 + B2 + ROLL + LIE;
  particles.push({ body: true, type: ev.enemy, size: def.size, x0: ev.x, y0: ev.y, x: ev.x, y: ev.y, t: 0, dir, face: ev.face || 1, dist: f.dist,
    H: f.up * f.up / (2 * GRAV), T, R: Math.PI * 2 * Math.max(1, Math.round(f.spin * T / (Math.PI * 2) * 0.6)), heavy, boss: !!def.boss,
    rot: 0, sx: 1, sy: 1, walk: 0, air: false, fade: 1, life: total, max: total, puffed: false });
}
const eo = u => 1 - (1 - u) * (1 - u); // 最初が速く、だんだん遅く
const arc = u => 4 * u * (1 - u);
function updateBody(p, dt) {
  p.t += dt;
  let t = p.t, d = p.dir, D = p.dist;
  p.sx = 1; p.sy = 1; p.air = false; p.walk = 0; p.fade = 1; p.flash = false;
  let dx = 0, h = 0, yoff = 0;
  const land = (strength) => { dust(p.x0 + dx * d, p.y0 + p.size * 0.9, strength, p.size); }; // 着地の砂煙
  if (t < SQ) { // 当たった瞬間: ぎゅっとつぶれて白く光る
    const k = t / SQ; p.sx = 1 + 0.35 * k; p.sy = 1 - 0.35 * k; p.flash = true; yoff = p.size * 0.3 * k;
  } else if (p.heavy) {
    t -= SQ;
    if (t < p.T) { // よろける: のけぞって、ふらふら
      const u = t / p.T; dx = D * eo(u); p.rot = d * (0.28 * Math.sin(u * Math.PI) - 0.1 * Math.sin(u * Math.PI * 3)); p.walk = t * 9; p.sx = 1.08 - 0.08 * u; p.sy = 0.92 + 0.08 * u;
    } else if (t < p.T + 0.3) { // 倒れる（だんだん加速）
      const u = (t - p.T) / 0.3; dx = D; p.rot = d * (Math.PI / 2 * 0.95) * u * u; yoff = p.size * 0.35 * u * u; p.walk = 0;
    } else if (t < p.T + 0.42) { // どすん＋ちいさくはねる
      const u = (t - p.T - 0.3) / 0.12; dx = D; p.rot = d * Math.PI / 2 * 0.95; yoff = p.size * 0.35 - arc(u) * p.size * 0.18;
      if (!p.landed) { p.landed = true; land(p.boss ? 14 : 7); particles.push({ ring: true, x: p.x0 + dx * d, y: p.y0 + p.size * 0.9, r: p.size * 2.2, life: 0.25, max: 0.25, color: '#d8c8a0' }); }
    } else { // 横たわる → 煙でぽわっと消える
      const u = t - p.T - 0.42; dx = D; p.rot = d * Math.PI / 2 * 0.95; yoff = p.size * 0.35;
      if (u > 0.2 && !p.puffed) { p.puffed = true; dust(p.x0 + dx * d, p.y0 + p.size * 0.5, p.boss ? 14 : 7, p.size * 0.8, '#8a7a66'); }
      p.fade = Math.max(0, 1 - Math.max(0, u - 0.25) / 0.3);
    }
    p.x = p.x0 + dx * d; p.y = p.y0 + yoff - h; return;
  } else {
    t -= SQ; p.walk = (p.t) * 38; // 手足がばたばた
    if (t < p.T) { // 飛ぶ: 最初が速く、だんだんゆっくり。始めは細長く伸びる
      const u = t / p.T; dx = 0.7 * D * eo(u); h = p.H * arc(u); p.rot = d * p.R * eo(u); p.air = true;
      const st = Math.max(0, 1 - u * 3); p.sx = 1 + 0.3 * st; p.sy = 1 - 0.22 * st;
    } else if (t < p.T + B1) { // 1回目のはね
      const u = (t - p.T) / B1; dx = D * (0.7 + 0.12 * u); h = p.H * 0.28 * arc(u); p.rot = d * (p.R + Math.PI / 3 * u); p.air = true;
      if (!p.b1) { p.b1 = true; land(5); } if (u < 0.15) { p.sx = 1.18; p.sy = 0.82; }
    } else if (t < p.T + B1 + B2) { // 2回目の小さなはね
      const u = (t - p.T - B1) / B2; dx = D * (0.82 + 0.06 * u); h = p.H * 0.1 * arc(u); p.rot = d * (p.R + Math.PI / 3 + (Math.PI / 6) * u); p.walk = p.t * 20;
      if (!p.b2) { p.b2 = true; land(3); }
    } else if (t < p.T + B1 + B2 + ROLL) { // ころころ転がって止まる
      const u = (t - p.T - B1 - B2) / ROLL; dx = D * (0.88 + 0.12 * eo(u)); p.rot = d * (p.R + Math.PI / 2 + Math.PI * 2 * eo(u) * (u < 1 ? 1 : 1)); yoff = p.size * 0.3 * Math.min(1, u * 3); p.walk = p.t * 8 * (1 - u);
    } else { // 止まって、煙になって消える
      const u = t - p.T - B1 - B2 - ROLL; dx = D; p.rot = d * (p.R + Math.PI / 2 + Math.PI * 2); yoff = p.size * 0.3;
      if (u > 0.08 && !p.puffed) { p.puffed = true; dust(p.x0 + dx * d, p.y0 + p.size * 0.5, 6, p.size * 0.9, '#b9a77f'); }
      p.fade = Math.max(0, 1 - Math.max(0, u - (LIE - FADE)) / FADE);
    }
  }
  p.x = p.x0 + dx * d; p.y = p.y0 + yoff - h;
}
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
  const pieces = big ? 14 : ev.enemy === 'orc' ? 3 : ev.enemy === 'swordorc' || ev.enemy === 'troll' ? 5 : 0;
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
    case 'shoot':
      shotAt.set(`${Math.round(ev.x)}|${Math.round(ev.y)}`, artTime);
      if (ev.tower === 'ice') dust(ev.x, ev.y - 14, 4, 8, '#d8f4ff'); // 冷気
      break;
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
    case 'ultimate': { // 画面が白く光る → 空から光の柱が何本も落ちる → 衝撃波が画面いっぱいに広がる
      const U = ULT_FX;
      ultFlash = 1; flash = 0.7; shake = 1;
      for (let i = 0; i < U.pillars; i++) {
        const x = WIDTH * (i + 0.5) / U.pillars + (Math.random() - 0.5) * 60, d = Math.random() * 0.03;
        particles.push({ fx: 'pillar', x, y: HEIGHT * (0.5 + Math.random() * 0.4), w: U.pillarWidth * (0.7 + Math.random() * 0.6), delay: d, life: d + U.pillarLife, max: d + U.pillarLife });
      }
      particles.push({ fx: 'wave', x: WIDTH / 2, y: HEIGHT * 0.55, delay: U.pillarFall, color: '#fff', life: U.pillarFall + U.waveLife, max: U.pillarFall + U.waveLife });
      particles.push({ fx: 'wave', x: WIDTH / 2, y: HEIGHT * 0.55, delay: U.pillarFall + 0.1, color: '#ffd84a', life: U.pillarFall + 0.1 + U.waveLife, max: U.pillarFall + 0.1 + U.waveLife });
      burst(WIDTH / 2, HEIGHT * 0.55, '#fff', 30, 900, 0.8, 5);
      break;
    }
    case 'ultDone': // 終わったら大きく「○体撃破！」
      if (ev.count > 0) particles.push({ fx: 'banner', text: `${ev.count}体撃破！`, delay: ULT_FX.bannerDelay, life: ULT_FX.bannerDelay + ULT_FX.bannerLife, max: ULT_FX.bannerDelay + ULT_FX.bannerLife });
      break;
    case 'ultHit': burst(ev.x, ev.y, '#ffd84a', 8, 300, 0.6, 4); break;
    case 'leak': { // 順番に1体ずつ門へ入る演出を予約（同時に着いても減りが1つずつ見える）
      lastLeakAt = Math.min(Math.max(lastLeakAt + GATE.queue, artTime), artTime + GATE.queueMax);
      leakQueue.push({ at: lastLeakAt, ev });
      break;
    }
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
    case 'towerBreak': burst(ev.x, ev.y, '#777', 24, 260, 0.6, 4); dust(ev.x, ev.y, 8, 16, '#8a8680'); shake = Math.max(shake, 0.3); break;
    case 'repair': burst(ev.x, ev.y, '#8f8', 14, 140, 0.5, 3); particles.push({ ring: true, x: ev.x, y: ev.y, r: 30, life: 0.35, max: 0.35, color: '#8f8' }); break;
    case 'upgrade': // 強化: 光の柱と輪、「Lv◯!」
      particles.push({ ring: true, x: ev.x, y: ev.y, r: 44, life: 0.45, max: 0.45, color: '#ffd84a' });
      particles.push({ ring: true, x: ev.x, y: ev.y, r: 70, life: 0.6, max: 0.6, color: '#fff' });
      burst(ev.x, ev.y - 6, '#ffd84a', 24 + ev.lv * 10, 260, 0.6, 4);
      particles.push({ pillar: true, x: ev.x, y: ev.y + 14, life: 0.9, max: 0.9 });
      particles.push({ text: 'LEVEL UP!', x: ev.x, y: ev.y - 50, vx: 0, vy: -38, life: 1.2, max: 1.2, size: 20 + ev.lv * 3, color: '#ffe14a' });
      shake = Math.max(shake, 0.15); break;
    case 'sell':
      burst(ev.x, ev.y, '#ffd84a', 14, 180, 0.5, 4);
      particles.push({ text: `+${ev.value}G`, x: ev.x, y: ev.y - 20, vx: 0, vy: -45, life: 0.9, max: 0.9, size: 20, color: '#ffe36a' }); break;
    case 'place': burst(ev.x, ev.y, '#fff', 12, 120, 0.4, 3); break;
  }
}

function playLeak(ev) {
  gateHit.set(gateKey(ev.gx, ev.gy), artTime);
  particles.push({ enter: true, type: ev.enemy, face: ev.face || 1, x: ev.x, y: ev.y, gx: ev.gx, gy: ev.gy, life: GATE.enter, max: GATE.enter });
  // 続けて着いたときは重ねず、直前の「−n」に足して「−3」のようにまとめる（読みやすくする）
  const key = gateKey(ev.gx, ev.gy), prev = leakText.get(key);
  if (prev && particles.includes(prev) && prev.life > 0 && prev.max - prev.life < GATE.merge) {
    prev.sum += ev.n; prev.text = `−${prev.sum}`; prev.size = Math.min(48, 24 + prev.sum * 3);
    prev.life = Math.max(prev.life, prev.max * 0.8); prev.y = ev.gy - (gateText ? TEXT_Y_ART : 34); // 増えるたびに出る位置へ戻す（上へ逃げ続けない）
  } else {
    const t = { text: `−${ev.n}`, sum: ev.n, x: gateText ? ev.gx + 18 : ev.gx - 6, y: ev.gy - (gateText ? TEXT_Y_ART : 34), vx: 0, vy: gateText ? -14 : -48, life: 1, max: 1, size: 24 + ev.n * 3, color: '#ff4a4a' };
    particles.push(t); leakText.set(key, t);
  }
  burst(ev.gx + 10, ev.gy, '#ff5a4a', 8, 200, 0.4, 3);
  flash = Math.max(flash, 0.12); shake = Math.max(shake, 0.12);
  if (lifeHandler) lifeHandler(ev.n);
}
// 門: 当たった直後は少し揺れて赤く光る
function drawGates(ctx, game) {
  for (const [k, t] of gateHit) {
    const a = 1 - (artTime - t) / GATE.shake;
    if (a <= 0) { gateHit.delete(k); continue; }
    const [gx, gy] = k.split(',').map(Number), sx = Math.sin(artTime * 60) * 4 * a;
    const g = ctx.createRadialGradient(gx + 14, gy, 4, gx + 14, gy, 70);
    g.addColorStop(0, `rgba(255,50,40,${0.75 * a})`); g.addColorStop(1, 'rgba(255,50,40,0)');
    ctx.fillStyle = g; ctx.fillRect(gx - 60, gy - 80, 150, 160);
    ctx.save(); ctx.translate(sx, 0); ctx.strokeStyle = `rgba(255,70,60,${a})`; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(gx - 2, gy + 30); ctx.lineTo(gx - 2, gy - 8); ctx.arc(gx + 18, gy - 8, 20, Math.PI, 0); ctx.lineTo(gx + 38, gy + 30); ctx.stroke(); ctx.restore();
  }
}

export function updateEffects(dt) {
  artTime += dt;
  while (leakQueue.length && leakQueue[0].at <= artTime) playLeak(leakQueue.shift().ev);
  for (const p of particles) {
    p.life -= dt;
    if (p.body) updateBody(p, dt);
    else if (p.puff) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
    else if (p.chunk) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.rot += p.vr * dt; }
    else if (p.text) { p.y += p.vy * dt; }
    else if (p.body || p.puff) { /* 上で更新済み */ }
    else if (!p.ring && !p.enter && !p.blast && !p.warn && !p.bolt && !p.fall && !p.streak && !p.ghost && !p.pillar && !p.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; }
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
  comboTime -= dt; if (comboTime <= 0) combo = 0;
  flash = Math.max(0, flash - dt); ultFlash = Math.max(0, ultFlash - dt * ULT_FX.flashDecay); shake = Math.max(0, shake - dt);
}

// チュートリアル2のあと、道の奥に姿を見せる魔王（歩いて止まる）。alpha=現れる濃さ、face=向き
export function drawCutsceneBoss(ctx, x, y, walk, alpha, face = 1) {
  const s = ENEMIES.boss.size;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.95, s * 1.1, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, y); ctx.scale(face, 1);
  drawMonster(ctx, 'boss', s, { walk, flash: false, swing: -1 });
  ctx.restore();
}

export function clearEffects() { leakQueue.length = 0; gateHit.clear(); leakText.clear(); lastLeakAt = 0; shotAt.clear(); combo = 0; comboTime = 0; particles.length = 0; flash = 0; shake = 0; ultFlash = 0; }

// 1フレーム分を全部描く。ui = {hoverPad, selected}
// 必殺魔法の演出（光の柱・衝撃波・「○体撃破！」）。p.delay 秒たってから出る
function drawUltFx(ctx, p) {
  const t = p.max - p.life - p.delay; // 出てからの経過秒
  if (t < 0) return;
  const U = ULT_FX;
  if (p.fx === 'pillar') { // 光の柱: 空から一気に落ちて、地面で広がって消える
    const u = Math.min(1, t / U.pillarFall), fade = Math.max(0, 1 - Math.max(0, t - U.pillarFall) / (U.pillarLife - U.pillarFall));
    const w = p.w * (0.55 + 0.45 * fade), x0 = p.x - w / 2, h = p.y * u;
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, 'rgba(255,200,80,0)'); g.addColorStop(0.3, `rgba(255,236,150,${0.8 * fade})`); g.addColorStop(0.5, `rgba(255,255,255,${fade})`); g.addColorStop(0.7, `rgba(255,236,150,${0.8 * fade})`); g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g; ctx.fillRect(x0, 0, w, h);
    if (u >= 1) { // 着地の光
      ctx.globalAlpha = fade * 0.8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.w * (0.8 + 0.8 * (1 - fade)), p.w * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p.fx === 'wave') { // 衝撃波: 地面をなめるように画面いっぱいへ
    const u = Math.min(1, t / U.waveLife), r = U.waveR * (1 - (1 - u) * (1 - u)), a = 1 - u;
    ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = 6 + 22 * a;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (p.fx === 'banner') { // 「○体撃破！」: どんと大きく出て、少し縮んで止まり、すっと消える
    const k = t, pop = k < 0.18 ? 2.4 - 1.4 * (k / 0.18) : 1 + Math.sin((k - 0.18) * 6) * 0.015 * Math.max(0, 1 - k), a = Math.min(1, k / 0.08) * Math.min(1, (U.bannerLife - k) / 0.4);
    ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.translate(WIDTH / 2, HEIGHT * 0.38); ctx.scale(pop, pop); ctx.rotate(-0.04);
    ctx.font = `900 ${U.bannerSize}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 16; ctx.strokeStyle = '#7a1fa2'; ctx.strokeText(p.text, 0, 0);
    ctx.lineWidth = 7; ctx.strokeStyle = '#000'; ctx.strokeText(p.text, 0, 0);
    const g = ctx.createLinearGradient(0, -U.bannerSize / 2, 0, U.bannerSize / 2); g.addColorStop(0, '#fff7c2'); g.addColorStop(1, '#ffb020');
    ctx.fillStyle = g; ctx.fillText(p.text, 0, 0); ctx.restore();
  }
}

export function render(ctx, game, ui, now) { // ui.charge = {x,y,k(0〜1)} 長押し中の溜め表示
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16);
  gateText = !!game.stage.gateArt; // 'drawn'=背景の絵に門が描いてある
  drawBackground(ctx, game.stage);
  game.pads.forEach(([x, y], i) => {
    if (game.towers.some(t => t.pad === i)) return;
    if (game.lockedPads.has(i)) return; // 置けない置き場は描かない
    drawPad(ctx, x, y, ui.hoverPad === i, ui.selected && game.gold >= TOWERS[ui.selected].cost, game.stage);
  });
  if (ui.hoverPad >= 0 && ui.selected && !game.lockedPads.has(ui.hoverPad)) {
    const [x, y] = game.pads[ui.hoverPad];
    drawRange(ctx, x, y, TOWERS[ui.selected].range);
  }
  const st = ui.selPad >= 0 ? game.towers.find(x => x.pad === ui.selPad) : null;
  if (st) { // 選んでいる塔の射程と選択の輪
    drawRange(ctx, st.x, st.y, game.towerStats(st.type, st.lv).range);
    ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(st.x, st.y - 6, 30, 0, Math.PI * 2); ctx.stroke();
  }
  for (const t of game.towers) drawTower(ctx, t, game, now);
  if (ui.hintPad >= 0 && game.pads[ui.hintPad]) drawHintRing(ctx, game.pads[ui.hintPad][0], game.pads[ui.hintPad][1], now);
  for (const e of [...game.enemies].sort((a, b) => a.y - b.y)) { e.slowActive = game.time < e.slowUntil; drawEnemy(ctx, e, game, now); } // 手前（下）の敵ほど前に描く
  drawGates(ctx, game);
  for (const p of game.projectiles) drawProjectile(ctx, p);
  for (const p of particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    if (p.fx) { drawUltFx(ctx, p); ctx.globalAlpha = 1; continue; }
    if (p.body) { // 飛んでいく魔物（つぶれ・伸び・手足ばたばた・はね・転がり）
      ctx.globalAlpha = p.fade;
      const hh = Math.max(0, p.y0 + 0 - p.y);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y0 + p.size * 0.95, p.size * (1.1 - Math.min(0.5, hh / 300)), p.size * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(p.face * p.sx, p.sy);
      drawMonster(ctx, p.type, p.size, { walk: p.walk, flash: p.flash, swing: p.air ? 0.5 : -1, air: p.air });
      ctx.restore();
    } else if (p.enter) { // 門に吸い込まれて、すっと消える
      const k = 1 - a, sc = 1 - 0.55 * k, ex = p.x + (p.gx + 16 - p.x) * k, ey = p.y + (p.gy - p.y) * k, s = ENEMIES[p.type].size;
      ctx.globalAlpha = a; ctx.save(); ctx.translate(ex, ey); ctx.scale(p.face * sc, sc);
      drawMonster(ctx, p.type, s, { walk: k * 6, flash: false, swing: -1, air: !!ENEMIES[p.type].air });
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
    } else if (p.pillar) { // 光の柱: 一瞬で立ち上がり、細くなって消える
      const w = 18 * (0.4 + 0.6 * a), h = 190, g = ctx.createLinearGradient(0, p.y - h, 0, p.y);
      g.addColorStop(0, 'rgba(255,240,150,0)'); g.addColorStop(1, 'rgba(255,230,110,0.9)');
      ctx.fillStyle = g; ctx.fillRect(p.x - w, p.y - h, w * 2, h);
      ctx.fillStyle = '#fff'; ctx.globalAlpha = a * 0.8; ctx.fillRect(p.x - w * 0.35, p.y - h * 0.8, w * 0.7, h * 0.8);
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
  if (ultFlash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(1, ultFlash * 1.1)})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
  if (flash > 0) { ctx.fillStyle = `rgba(255,240,180,${Math.min(0.8, flash)})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
}

// ---- 魔王を倒したあと: 兵隊たちが城へ突入する場面（数秒）。t=経過秒、CHARGE.time で全員が門に入る ----
function drawSoldier(ctx, x, y, ph, flag) {
  const bob = Math.abs(Math.sin(ph)) * 3, w = Math.sin(ph);
  ctx.lineWidth = 1.5; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + 13, 11, 3.5, 0, 0, 7); ctx.fill();
  limb(ctx, x - 3, y + 4, x - 3 + w * 5, y + 13, 3.4, '#34406a'); limb(ctx, x + 3, y + 4, x + 3 - w * 5, y + 13, 3.4, '#34406a');
  y -= bob;
  limb(ctx, x + 4, y - 4, x + 14, y - 15, 2.6, '#e0b890'); // 武器を掲げる腕
  line(ctx, [[x + 14, y - 14], [x + 17, y - 38]], '#bbb', 2.2);
  if (flag) poly(ctx, [[x + 17, y - 38], [x + 35, y - 33 + Math.sin(ph * 1.5) * 3], [x + 17, y - 26]], '#d83a3a');
  else poly(ctx, [[x + 15, y - 38], [x + 17, y - 46], [x + 19, y - 38]], '#e8eef5');
  oval(ctx, x, y - 2, 8, 11, '#4a68b8');
  oval(ctx, x, y - 14, 6.2, 6.2, '#e0b890');
  poly(ctx, [[x - 7, y - 15], [x, y - 25], [x + 7, y - 15]], '#aab4c4'); // かぶと
}
export function drawCharge(ctx, t) {
  const T = CHARGE.time, k = Math.min(1, t / 0.5);
  ctx.save(); ctx.globalAlpha = k;
  const sky = ctx.createLinearGradient(0, 0, 0, 400); sky.addColorStop(0, '#1a1030'); sky.addColorStop(0.7, '#6a2a3a'); sky.addColorStop(1, '#c0602a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#2c2030'; ctx.fillRect(0, 400, WIDTH, HEIGHT - 400); // 地面
  ctx.fillStyle = '#3a2c36'; ctx.fillRect(0, 400, WIDTH, 8);
  // 魔王の城（右）
  const gx = 760, open = Math.min(1, Math.max(0, (t - 0.6) / 1.2));
  ctx.lineWidth = 2; ctx.strokeStyle = OUT;
  for (const [x, w, h] of [[640, 70, 230], [880, 80, 250], [700, 200, 150]]) { // 塔と壁
    ctx.fillStyle = '#241a2c'; ctx.fillRect(x, 400 - h, w, h); ctx.strokeRect(x, 400 - h, w, h);
    for (let bx = x; bx < x + w - 6; bx += 16) ctx.fillRect(bx, 400 - h - 10, 10, 10);
  }
  poly(ctx, [[630, 170], [675, 90], [720, 170]], '#3a1a3a'); poly(ctx, [[870, 150], [920, 60], [970, 150]], '#3a1a3a');
  ctx.fillStyle = '#ffb030'; for (const [wx, wy] of [[668, 210], [668, 270], [915, 190], [915, 260], [770, 300], [840, 300]]) ctx.fillRect(wx, wy, 8, 14);
  ctx.fillStyle = '#0c0810'; ctx.fillRect(gx - 30, 320, 60, 80); // 門
  if (open > 0) { const g = ctx.createLinearGradient(0, 320, 0, 400); g.addColorStop(0, `rgba(255,190,80,${0.9 * open})`); g.addColorStop(1, `rgba(255,120,40,${0.5 * open})`); ctx.fillStyle = g; ctx.fillRect(gx - 26 * open, 324, 52 * open, 76); }
  ctx.strokeRect(gx - 30, 320, 60, 80);
  // 突入する兵隊たち（順に走って門の中へ消える）
  const n = CHARGE.soldiers, speed = 300, travel = (gx + 60) / speed, stagger = Math.max(0.05, (T - 0.9 - travel) / n);
  for (let i = n - 1; i >= 0; i--) {
    const t0 = 0.5 + i * stagger, x = -50 + (t - t0) * speed;
    if (t < t0 || x > gx + 8) continue;
    const y = 372 + (i * 37 % 5) * 14, a = x > gx - 40 ? Math.max(0, (gx + 8 - x) / 48) : 1;
    ctx.globalAlpha = k * a;
    drawSoldier(ctx, x, y, t * 14 + i, i % 7 === 0);
    ctx.fillStyle = 'rgba(200,180,150,.3)'; ctx.beginPath(); ctx.arc(x - 12 - (i % 3) * 5, y + 12, 3 + (i % 4), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = k;
  const shout = Math.min(1, Math.max(0, (t - 0.3) / 0.3)) * (t < T - 0.5 ? 1 : Math.max(0, (T - t) / 0.5)); // 「突入！」
  if (shout > 0) { ctx.globalAlpha = shout; ctx.font = 'bold 64px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.strokeStyle = '#000'; const ty = 150 + Math.sin(t * 20) * 3; ctx.strokeText('突入！', 300, ty); ctx.fillStyle = '#ffe070'; ctx.fillText('突入！', 300, ty); }
  ctx.restore();
}

// ---- タイトル画面の背景: 夕暮れの砦と、遠くから押し寄せる魔物の大群（絵はすべてプログラム描画） ----
const TITLE_ROAD = [[1010, 262], [860, 270], [700, 300], [560, 350], [440, 400], [330, 450], [250, 520]]; // 地平線から手前（砦の前）へ
let titleMobs = null;
function titleInit() {
  const R = rng(20260);
  titleMobs = [];
  for (let i = 0; i < 96; i++) {
    const r = R();
    titleMobs.push({ u0: R(), side: (R() - 0.5) * 2, type: r < 0.5 ? 'goblin' : r < 0.75 ? 'wolf' : r < 0.9 ? 'orc' : 'swordorc', sp: 0.028 + R() * 0.012, ph: R() * 6.28 });
  }
  for (let i = 0; i < 9; i++) titleMobs.push({ u0: R(), side: 0, type: 'bat', sp: 0.02, ph: R() * 6.28, sky: 40 + R() * 90 });
}
const lerp = (a, b, u) => a + (b - a) * u;
function roadAt(u) { // u: 0=遠く 1=手前
  const f = u * (TITLE_ROAD.length - 1), i = Math.min(TITLE_ROAD.length - 2, Math.floor(f)), k = f - i;
  return [lerp(TITLE_ROAD[i][0], TITLE_ROAD[i + 1][0], k), lerp(TITLE_ROAD[i][1], TITLE_ROAD[i + 1][1], k)];
}
function drawFortScene(ctx, now) {
  const base = 436;
  ctx.lineWidth = 2; ctx.strokeStyle = OUT;
  ctx.fillStyle = '#6e6a66'; ctx.fillRect(10, 300, 330, base - 300); ctx.strokeRect(10, 300, 330, base - 300); // 石垣
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
  for (let y = 312, r = 0; y < base; y += 16, r++) { ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(340, y); ctx.stroke(); for (let x = 10 + (r % 2) * 20; x < 340; x += 40) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 16); ctx.stroke(); } }
  ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.fillStyle = '#7d7974';
  for (let x = 10; x < 330; x += 28) { ctx.fillRect(x, 286, 18, 16); ctx.strokeRect(x, 286, 18, 16); } // 胸壁
  for (const [x, h] of [[30, 150], [250, 130]]) { // 塔2つ
    ctx.fillStyle = '#85817b'; ctx.fillRect(x, 300 - h, 66, h + 40); ctx.strokeRect(x, 300 - h, 66, h + 40);
    ctx.fillStyle = '#8a3a2a'; ctx.beginPath(); ctx.moveTo(x - 8, 300 - h); ctx.lineTo(x + 33, 300 - h - 56); ctx.lineTo(x + 74, 300 - h); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#10080a'; ctx.fillRect(x + 27, 300 - h + 28, 12, 22);
    const fl = 0.75 + Math.sin(now * 9 + x) * 0.15; ctx.fillStyle = `rgba(255,190,70,${fl})`; ctx.fillRect(x + 28, 300 - h + 34, 10, 14);
  }
  const fx = 63, fy = 300 - 150 - 56; line(ctx, [[fx, fy], [fx, fy - 40]], '#4a3a2a', 3); // 旗（はためく）
  ctx.fillStyle = '#d83a3a'; ctx.beginPath(); ctx.moveTo(fx, fy - 40);
  for (let i = 0; i <= 8; i++) ctx.lineTo(fx + i * 5, fy - 40 + Math.sin(now * 5 - i * 0.7) * 3 * (i / 8));
  for (let i = 8; i >= 0; i--) ctx.lineTo(fx + i * 5, fy - 22 + Math.sin(now * 5 - i * 0.7) * 3 * (i / 8));
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4a321e'; ctx.beginPath(); ctx.moveTo(150, base); ctx.lineTo(150, 372); ctx.quadraticCurveTo(190, 330, 230, 372); ctx.lineTo(230, base); ctx.closePath(); ctx.fill(); ctx.stroke(); // 門
  ctx.strokeStyle = 'rgba(0,0,0,.4)'; for (let x = 160; x < 230; x += 14) { ctx.beginPath(); ctx.moveTo(x, 360); ctx.lineTo(x, base); ctx.stroke(); }
  for (const tx of [128, 252]) { // たいまつ（ゆらめく）
    const fl = 1 + Math.sin(now * 11 + tx) * 0.15 + Math.sin(now * 17 + tx) * 0.1;
    const g = ctx.createRadialGradient(tx, 350, 2, tx, 350, 46 * fl); g.addColorStop(0, 'rgba(255,200,90,.65)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.fillRect(tx - 50, 300, 100, 100);
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(tx - 2, 352, 4, 16);
    ctx.fillStyle = '#ffb030'; ctx.beginPath(); ctx.ellipse(tx, 346, 5 * fl, 9 * fl, 0, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
  for (const [sx, i] of [[110, 0], [290, 1], [320, 2]]) { // 壁の上で見張る兵
    const y = 286 - Math.abs(Math.sin(now * 1.5 + i)) * 1.2;
    oval(ctx, sx, y - 8, 6, 8, '#4a68b8'); oval(ctx, sx, y - 20, 5, 5, '#e0b890'); poly(ctx, [[sx - 6, y - 21], [sx, y - 30], [sx + 6, y - 21]], '#aab4c4');
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx + 8, y - 12, 10, -1.2, 1.2); ctx.stroke(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
  }
}
// タイトルの絵（TITLE_ART）。ゆっくり近づいて戻る静かな動き。読めるまでは下のプログラム描きで代用
export function drawTitleScene(ctx, now) {
  const im = bgImage(TITLE_ART.src);
  if (!im) { drawTitleSceneFallback(ctx, now); return; }
  const z = 1 + TITLE_ART.zoom * (0.5 - 0.5 * Math.cos(now * 2 * Math.PI / TITLE_ART.period)), [ox, oy] = TITLE_ART.origin;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.save(); ctx.translate(WIDTH * ox, HEIGHT * oy); ctx.scale(z, z); ctx.translate(-WIDTH * ox, -HEIGHT * oy);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, 0, 0, WIDTH, HEIGHT); ctx.restore();
  const v = ctx.createLinearGradient(0, 0, 0, HEIGHT); v.addColorStop(0, 'rgba(0,0,0,.28)'); v.addColorStop(0.4, 'rgba(0,0,0,0)'); v.addColorStop(0.8, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.3)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, WIDTH, HEIGHT);
}
function drawTitleSceneFallback(ctx, now) {
  if (!titleMobs) titleInit();
  const sky = ctx.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, '#2a1840'); sky.addColorStop(0.55, '#8a3a4a'); sky.addColorStop(1, '#f0884a'); // 夕焼け
  ctx.fillStyle = sky; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const sun = ctx.createRadialGradient(780, 262, 6, 780, 262, 190); sun.addColorStop(0, 'rgba(255,230,150,.95)'); sun.addColorStop(0.25, 'rgba(255,170,80,.5)'); sun.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = sun; ctx.fillRect(560, 60, 400, 260);
  ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(780, 262, 26, 0, 7); ctx.fill();
  for (let i = 0; i < 6; i++) { // 雲（ゆっくり流れる）
    const cx = ((i * 211 + now * (6 + i * 2)) % (WIDTH + 300)) - 150, cy = 70 + (i * 47) % 130;
    ctx.fillStyle = `rgba(60,30,70,${0.28 + (i % 3) * 0.08})`;
    for (const [dx, dy, r] of [[0, 0, 34], [30, -8, 28], [-30, 4, 24], [58, 6, 20]]) { ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, r * 1.6, r * 0.5, 0, 0, 7); ctx.fill(); }
  }
  ctx.fillStyle = '#3a2038'; ctx.beginPath(); ctx.moveTo(380, 270); ctx.lineTo(500, 215); ctx.lineTo(600, 250); ctx.lineTo(700, 200); ctx.lineTo(820, 252); ctx.lineTo(930, 214); ctx.lineTo(960, 232); ctx.lineTo(960, 275); ctx.lineTo(380, 275); ctx.closePath(); ctx.fill(); // 遠い山と魔王の城
  ctx.fillStyle = '#1c1020';
  for (const [x, w, h] of [[880, 14, 50], [900, 20, 70], [926, 12, 44], [860, 12, 36]]) { ctx.fillRect(x, 262 - h, w, h + 10); ctx.beginPath(); ctx.moveTo(x - 2, 262 - h); ctx.lineTo(x + w / 2, 262 - h - 16); ctx.lineTo(x + w + 2, 262 - h); ctx.fill(); }
  ctx.fillStyle = '#ffb030'; ctx.fillRect(906, 230, 3, 5); ctx.fillRect(930, 236, 3, 5);
  const gr = ctx.createLinearGradient(0, 262, 0, HEIGHT); gr.addColorStop(0, '#4a3a38'); gr.addColorStop(0.5, '#3a3a2c'); gr.addColorStop(1, '#262a1e');
  ctx.fillStyle = gr; ctx.fillRect(0, 262, WIDTH, HEIGHT - 262);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; // 道（遠くは細く、手前は太い）
  for (const [col, extra] of [['#7a5e3a', 8], ['#b8946a', 0]]) for (let i = 0; i < 40; i++) {
    const u = i / 40, [x1, y1] = roadAt(u), [x2, y2] = roadAt((i + 1) / 40);
    ctx.strokeStyle = col; ctx.lineWidth = 6 + 70 * u * u + extra * (0.4 + u); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  const list = titleMobs.filter(m => m.type !== 'bat').map(m => ({ m, u: (m.u0 + now * m.sp) % 1 })).sort((a, b) => a.u - b.u); // 大群（遠い順に描く）
  for (const { m, u } of list) {
    const [rx, ry] = roadAt(u), sc = 0.2 + 0.74 * Math.pow(u, 1.6), off = m.side * (8 + 46 * u * u);
    const x = rx + off * 0.9, y = ry + off * 0.25 - 4;
    if (x < 300 && y > 400) continue; // 砦の門の前で止まる
    const def = ENEMIES[m.type];
    ctx.save(); ctx.globalAlpha = Math.min(1, u * 5); ctx.translate(x, y); ctx.scale(-sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, def.size * 0.95, def.size * 1.2, def.size * 0.3, 0, 0, 7); ctx.fill();
    drawMonster(ctx, m.type, def.size, { walk: now * (m.type === 'wolf' ? 12 : 7) + m.ph, flash: false, swing: -1 });
    ctx.restore();
  }
  for (let i = 0; i < 14; i++) { // 砂ぼこり
    const u = ((i / 14) + now * 0.03) % 1, [rx, ry] = roadAt(u);
    ctx.fillStyle = `rgba(190,150,110,${0.1 + 0.08 * Math.sin(now + i)})`; ctx.beginPath(); ctx.ellipse(rx + Math.sin(now * 0.6 + i) * 12, ry - 14 - 20 * u, 30 + 80 * u, 8 + 18 * u, 0, 0, 7); ctx.fill();
  }
  for (const m of titleMobs) if (m.type === 'bat') { // 空を飛ぶコウモリ
    const x = WIDTH + 100 - ((m.u0 * 1400 + now * (40 + m.sp * 1500)) % 1500), y = m.sky + Math.sin(now * 1.3 + m.ph) * 14;
    ctx.save(); ctx.translate(x, y); ctx.scale(-0.8, 0.8); drawMonster(ctx, 'bat', 9, { walk: now * 9 + m.ph, flash: false, swing: -1 }); ctx.restore();
  }
  drawFortScene(ctx, now);
  const v = ctx.createLinearGradient(0, 0, 0, HEIGHT); v.addColorStop(0, 'rgba(0,0,0,.35)'); v.addColorStop(0.45, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.4)'); // タイトル文字が読みやすいように
  ctx.fillStyle = v; ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

// エンディング: 今ある背景を暗く／夕焼け色にして使い回す。scene は ENDING_VIEW.bgs のキー（null なら黒）
export function drawEndingScene(ctx, key) {
  const v = ENDING_VIEW.bgs[key];
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (!v) return;
  const im = bgImage(v.src);
  if (im) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, 0, 0, WIDTH, HEIGHT); }
  else { ctx.fillStyle = '#2a2030'; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
  if (v.tint) { ctx.fillStyle = v.tint; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
  if (v.dim) { ctx.fillStyle = `rgba(0,0,10,${v.dim})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
}
export function preloadEnding() { for (const k of Object.keys(ENDING_VIEW.bgs)) bgImage(ENDING_VIEW.bgs[k].src); }
// スタッフロール: 下から上へ流れる。t=経過秒。全部流れて「おしまい」が出きったら true
export function drawCredits(ctx, lines, t, fin) {
  const E = ENDING_VIEW, size = { title: 46, role: 20, name: 30 };
  ctx.fillStyle = '#05050f'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const rows = [];
  for (const [kind, text] of lines) for (const part of String(text).split('\n')) rows.push({ kind, text: part, h: kind === 'gap' ? E.gap : kind === 'title' ? size.title + 8 : kind === 'role' ? size.role + 10 : size.name + 12 });
  const total = rows.reduce((a, r) => a + r.h, 0);
  const maxScroll = HEIGHT + 30 + total - HEIGHT * 0.5; // 最後の行が画面の真ん中あたりで止まる
  const scroll = Math.min(t * E.speed, maxScroll);
  let y = HEIGHT + 30 - scroll;
  for (const r of rows) {
    if (r.kind !== 'gap' && y > -40 && y < HEIGHT + 40) {
      ctx.font = `bold ${size[r.kind]}px sans-serif`;
      ctx.fillStyle = r.kind === 'title' ? '#ffe9a8' : r.kind === 'role' ? '#9fb4d8' : '#fff';
      if (r.kind === 'title') { ctx.shadowColor = '#ff7a2a'; ctx.shadowBlur = 14; }
      ctx.fillText(r.text, WIDTH / 2, y);
      ctx.shadowBlur = 0;
    }
    y += r.h;
  }
  const k = Math.min(1, (t - maxScroll / E.speed) / 1.2); // 流れきったら「おしまい」
  if (k <= 0 || !fin) return false;
  ctx.globalAlpha = k; ctx.font = 'bold 56px sans-serif'; ctx.fillStyle = '#ffe9a8'; ctx.shadowColor = '#ff7a2a'; ctx.shadowBlur = 16;
  ctx.fillText(fin, WIDTH / 2, HEIGHT * 0.78); ctx.shadowBlur = 0;
  if (k >= 1) { ctx.font = '16px sans-serif'; ctx.fillStyle = '#aaa'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5); ctx.fillText('▼ タップでタイトルへ', WIDTH / 2, HEIGHT * 0.9); }
  ctx.globalAlpha = 1;
  return k >= 1;
}
