// ステージの下書き画像（道=太い白線、置き場=四角い枠、砦=丸印、他は灰色）をPNGで書き出す。
// 使い方: node tools/make-layout.mjs [ステージ番号=1]  → images/stage<番号>-layout.png
// 道・置き場・置けない場所はゲームと同じデータ（config.js / game.js の lockInfo）から作る。
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { WIDTH, HEIGHT, PATH_WIDTH, STAGES } from '../js/config.js';
import { lockInfo } from '../js/game.js';

const n = Number(process.argv[2] || 1);
const stage = STAGES[n - 1];
if (!stage) { console.error(`ステージ${n}はありません（1〜${STAGES.length}）`); process.exit(1); }

const S = 2; // 2倍で描いて縮める（なめらかにする）
const W = WIDTH * S, H = HEIGHT * S;
const px = new Float32Array(W * H * 3).fill(0.5); // 無地の灰色
const put = (x, y, c, a) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) px[i + k] = px[i + k] * (1 - a) + c[k] * a; };
const WHITE = [1, 1, 1], BLUE = [0.1, 0.45, 1], RED = [0.95, 0.15, 0.15], GREEN = [0.1, 0.8, 0.25];

function segDist(x, y, [x1, y1], [x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
}
const paths = stage.paths || [stage.path];
for (const p of paths) { // 道（丸い端で太い線）
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = x / S, gy = y / S;
    let d = Infinity; for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segDist(gx, gy, p[i], p[i + 1]));
    if (d <= PATH_WIDTH / 2) put(x, y, WHITE, 1);
  }
}
const lock = lockInfo(stage);
const rect = (cx, cy, half, th, c) => { // 四角い枠
  for (let y = Math.floor((cy - half - th) * S); y <= (cy + half + th) * S; y++) for (let x = Math.floor((cx - half - th) * S); x <= (cx + half + th) * S; x++) {
    const dx = Math.abs(x / S - cx), dy = Math.abs(y / S - cy), m = Math.max(dx, dy);
    if (m <= half + th / 2 && m >= half - th / 2) put(x, y, c, 1);
  }
};
stage.pads.forEach(([x, y], i) => { if (!lock.locked.includes(i)) rect(x, y, 22, 4, BLUE); }); // ゲームの置き場(半径22)に外接する正方形
for (const p of paths) { // 砦=道の出口。画面のふちにかかる分は画面内に寄せる（ゲームのゴール表示と同じ）
  const [ex, ey] = p[p.length - 1], cx = Math.min(WIDTH - 14, Math.max(14, ex)), cy = Math.min(HEIGHT - 14, Math.max(14, ey)), r = PATH_WIDTH / 2 + 4;
  for (let y = Math.floor((cy - r - 5) * S); y <= (cy + r + 5) * S; y++) for (let x = Math.floor((cx - r - 5) * S); x <= (cx + r + 5) * S; x++) {
    const d = Math.hypot(x / S - cx, y / S - cy); if (Math.abs(d - r) <= 2.5) put(x, y, RED, 1);
  }
}
for (const p of paths) { // 入口=道の始まり。三角印（敵の進む向きへとがる）。画面の外から始まる道は画面内に寄せる
  const [sx, sy] = p[0], [nx, ny] = p[1], len = Math.hypot(nx - sx, ny - sy) || 1, ux = (nx - sx) / len, uy = (ny - sy) / len;
  const cx = Math.min(WIDTH - 30, Math.max(30, sx)), cy = Math.min(HEIGHT - 30, Math.max(30, sy)), r = 24;
  const A = [cx + ux * r, cy + uy * r], B = [cx - ux * r * 0.7 - uy * r * 0.8, cy - uy * r * 0.7 + ux * r * 0.8], C = [cx - ux * r * 0.7 + uy * r * 0.8, cy - uy * r * 0.7 - ux * r * 0.8];
  const side = (p1, p2, x, y) => (p2[0] - p1[0]) * (y - p1[1]) - (p2[1] - p1[1]) * (x - p1[0]);
  for (let y = Math.floor((cy - r - 2) * S); y <= (cy + r + 2) * S; y++) for (let x = Math.floor((cx - r - 2) * S); x <= (cx + r + 2) * S; x++) {
    const gx = x / S, gy = y / S, s1 = side(A, B, gx, gy), s2 = side(B, C, gx, gy), s3 = side(C, A, gx, gy);
    if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) put(x, y, GREEN, 1);
  }
}

// 縮小してPNGに
const raw = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
for (let y = 0; y < HEIGHT; y++) {
  raw[y * (WIDTH * 3 + 1)] = 0;
  for (let x = 0; x < WIDTH; x++) for (let k = 0; k < 3; k++) {
    let s = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) s += px[((y * S + j) * W + x * S + i) * 3 + k];
    raw[y * (WIDTH * 3 + 1) + 1 + x * 3 + k] = Math.round(255 * s / (S * S));
  }
}
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(WIDTH, 0); ihdr.writeUInt32BE(HEIGHT, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
mkdirSync('images', { recursive: true });
const out = `images/stage${n}-layout.png`;
writeFileSync(out, png);
console.log(`${out}: 横${WIDTH} x 縦${HEIGHT} px（${stage.name}）`);
