// 画面での実動確認: 12コースを順に始めてエラーが出ないか確かめる（要 chromium。無ければスキップ）
// 使い方: node test/smoke.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(fileURLToPath(import.meta.url), '..', '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/webp', '.json': 'application/json' };
const bin = ['chromium', 'chromium-browser', 'google-chrome'].find(b => spawnSync('which', [b]).status === 0);
if (!bin) { console.log('SKIP: chromium が見つからない'); process.exit(0); }
const server = createServer(async (req, res) => {
  try {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const data = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise(r => server.once('listening', r));
const url = `http://localhost:${server.address().port}/test/smoke.html`;
// 本物のブラウザ(chromium)を DevTools で操作し、smoke.html が結果を出すまで待つ
const port = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'td-smoke-')), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let text = '';
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); } catch {} }
  if (!target) { console.log('FAIL: chromium に繋がらない'); process.exit(1); }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const call = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await call('Page.navigate', { url });
  for (let i = 0; i < 180 && !text; i++) {
    await sleep(1000);
    const r = await call('Runtime.evaluate', { expression: 'document.getElementById("out") ? document.getElementById("out").textContent : ""', returnByValue: true });
    const v = r.result && r.result.result && r.result.result.value;
    if (v && v.startsWith('SMOKE_RESULT')) text = v;
  }
} finally { proc.kill(); server.close(); }
const m = text.match(/SMOKE_RESULT (\{.*\})/);
if (!m) { console.log('FAIL: 結果が取れなかった'); process.exit(1); }
const { results, errors } = JSON.parse(m[1]);
let bad = 0;
for (const r of results) { const ng = !r.started || r.errors.length; if (ng) bad++; console.log(`${ng ? 'NG' : 'ok'} コース${r.i}${r.errors.length ? ' ' + r.errors.join(' / ') : ''}${r.started ? '' : ' (始まらない)'}`); }
if (errors.length && !bad) bad++;
console.log(bad ? `FAIL: ${bad}件` : `PASS: ${results.length}コースとも始まり、エラーなし`);
process.exit(bad ? 1 : 0);
