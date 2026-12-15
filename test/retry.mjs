// 絵の読み込み直しの確認: 画像の最初の2回を失敗(503)させ、残りも遅くして、遊んでいる間に裏で読み直して全部読めるか調べる（要 chromium。無ければスキップ）
// 使い方: node test/retry.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(fileURLToPath(import.meta.url), '..', '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/webp' };
const bin = ['chromium', 'chromium-browser', 'google-chrome'].find(b => spawnSync('which', [b]).status === 0);
if (!bin) { console.log('SKIP: chromium が見つからない'); process.exit(0); }
const FAILS = 2, SLOW = 500, tries = new Map(), ok = new Set();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), p = normalize(decodeURIComponent(u.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p.startsWith('/images/')) {
      await sleep(SLOW);
      const n = (tries.get(p) || 0) + 1; tries.set(p, n);
      if (n <= FAILS) { res.writeHead(503); res.end(); return; }
      ok.add(p);
    }
    const data = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise(r => server.once('listening', r));
const port = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'td-retry-')), 'about:blank'], { stdio: 'ignore' });
let bad = '';
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); } catch {} }
  if (!target) throw new Error('chromium に繋がらない');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const call = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async expression => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.result.value;
  await call('Page.navigate', { url: `http://localhost:${server.address().port}/index.html?test=1` });
  await sleep(1500);
  // ステージ4（番号5）を始める。絵が読めなくても始まること（PRELOAD_TIMEOUT）
  await ev('__td.leaveOpening(); __td.setStage(5); __td.setDifficulty("normal"); __td.start(); 1');
  await sleep(5000);
  if (!(await ev('!!__td.game'))) bad += ' ゲームが始まらない';
  // 挿絵の場面（確認モードのボタン）→挿絵も失敗から読み直されること
  await ev('document.querySelector("[data-scenes]") ? 0 : (__td.showMenu(), 0)');
  await ev('(document.querySelector("[data-scenes]")||{click(){}}).click(); 1');
  await sleep(26000); // 待ち 1+2+... 秒の読み直しが終わるまで
  const need = ['/images/stage4-bg.png', '/images/tower-archer-s.png', '/images/enemy-goblin-s.png', '/images/face-', '-departure'];
  for (const k of need) { const hit = [...tries.keys()].filter(p => p.includes(k.replace('.png', ''))); if (!hit.length) bad += ` 要求なし:${k}`; else if (!hit.some(p => ok.has(p))) bad += ` 読み直せず:${k}`; }
  console.log(`画像 ${tries.size} 枚中 ${ok.size} 枚が最終的に読めた（最初の${FAILS}回は失敗させた）`);
} catch (e) { bad += ' ' + e.message; }
proc.kill(); server.close();
console.log(bad ? 'FAIL:' + bad : 'OK: 失敗・遅い回線でも裏で読み直して全部読めた');
process.exit(bad ? 1 : 0);
