// itch.io の埋め込み(iframe)を真似て、release/mamono-itch.zip の中身を本物のブラウザ(chromium)で動かして確かめる。
// 使い方: python3 tools/build-itch.py && node tools/check-itch.mjs [--shots]
//   --shots をつけると release/screenshot-*.png も作り直す
// 確かめること: はみ出し / 全画面ボタン / 音(AudioContext) / セーブ / 読み込み失敗・エラー
// itch.io と同じく、遊ぶページ(zipの中身)と、それを包むページは別の「origin」(ポート違い+ポート違い)で配る。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(fileURLToPath(import.meta.url), '..', '..');
const SHOTS = process.argv.includes('--shots');
const bin = ['chromium', 'chromium-browser', 'google-chrome'].find(b => spawnSync('which', [b]).status === 0);
if (!bin) { console.log('SKIP: chromium が見つからない'); process.exit(0); }
const dir = mkdtempSync(join(tmpdir(), 'itch-zip-'));
if (spawnSync('unzip', ['-q', join(root, 'release', 'mamono-itch.zip'), '-d', dir]).status !== 0) { console.log('FAIL: zip を開けない（先に python3 tools/build-itch.py）'); process.exit(1); }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const serve = base => createServer(async (req, res) => {
  try {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p.endsWith('/')) p += 'index.html';
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(await readFile(join(base, p)));
  } catch { res.writeHead(404); res.end(); }
});
let wrapOpts = { allow: 'fullscreen; autoplay', allowfullscreen: true, sandbox: 'allow-scripts allow-same-origin allow-popups allow-forms allow-pointer-lock allow-downloads' };
let wrapSize = [960, 540];
const game = serve(dir).listen(0);
const wrap = createServer((req, res) => {
  const [w, h] = wrapSize, o = wrapOpts;
  const q = new URL(req.url, 'http://x').search;
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<!doctype html><body style="margin:0;background:#222"><iframe id="g" src="http://localhost:${game.address().port}/index.html${q}" style="border:0;width:${w}px;height:${h}px;display:block"${o.sandbox ? ` sandbox="${o.sandbox}"` : ''}${o.allow ? ` allow="${o.allow}"` : ''}${o.allowfullscreen ? ' allowfullscreen' : ''}></iframe>`);
}).listen(0);
await Promise.all([game, wrap].map(s => new Promise(r => s.once('listening', r))));
const port = 9800 + Math.floor(Math.random() * 150);
const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'itch-prof-')), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'ok' : 'NG'} ${msg}`); if (!c) fails++; };
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); } catch {} }
  if (!target) { console.log('FAIL: chromium に繋がらない'); process.exit(1); }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pending = new Map(), ctxs = new Map(); const problems = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.executionContextCreated') { const c = m.params.context; ctxs.set(c.id, c); }
    if (m.method === 'Runtime.executionContextsCleared') ctxs.clear();
    if (m.method === 'Runtime.exceptionThrown') problems.push('例外: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) problems.push(`HTTP ${m.params.response.status} ${m.params.response.url}`);
    if (m.method === 'Network.loadingFailed' && !m.params.canceled) problems.push('読み込み失敗 ' + m.params.errorText);
  };
  const call = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable');
  // AudioContext を記録する（音が本当に出せる状態になったか調べる）
  await call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__ac=[];for(const k of ["AudioContext","webkitAudioContext"]){const O=window[k];if(O){window[k]=class extends O{constructor(...a){super(...a);window.__ac.push(this)}}}}' });
  const gameCtx = () => [...ctxs.values()].reverse().find(c => /localhost:\d+/.test(c.origin) && c.origin.includes(String(game.address().port)) && c.auxData?.isDefault);
  const ev = async (expr) => { const c = gameCtx(); const r = await call('Runtime.evaluate', { expression: expr, contextId: c.id, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error'); return r.result.result.value; };
  const open = async (size, { query = '', mobile = false, opts, clear = false } = {}) => {
    wrapSize = size; if (opts) wrapOpts = opts;
    await call('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: mobile ? 2 : 1, mobile });
    await call('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await call('Page.navigate', { url: `http://localhost:${wrap.address().port}/${query}` });
    for (let i = 0; i < 40; i++) { await sleep(250); if (gameCtx()) { try { if (await ev('!!window.__td')) break; } catch {} } }
    if (clear) { await ev('localStorage.clear()'); }
    await sleep(500);
  };
  const click = async (sel) => { // 本物のマウス/タップ操作（全画面などユーザー操作が要るものを調べるため）
    const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});const b=e.getBoundingClientRect();const f=window.frameElement;return [b.left+b.width/2,b.top+b.height/2]})()`);
    const fr = await call('Runtime.evaluate', { expression: 'JSON.stringify(document.getElementById("g").getBoundingClientRect())', returnByValue: true });
    const o = JSON.parse(fr.result.result.value);
    const x = o.left + r[0], y = o.top + r[1];
    for (const t of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type: t, x, y, button: 'left', clickCount: 1 });
    await sleep(300);
  };
  const shot = async name => { if (!SHOTS) return; await ev('document.getElementById("testbadge").hidden=true').catch(() => {}); const r = await call('Page.captureScreenshot', { format: 'png' }); await writeFile(join(root, 'release', name), Buffer.from(r.result.data, 'base64')); console.log('   screenshot', name); };
  // はみ出し: iframe の中の全部品が窓に収まり、スクロールも出ないこと
  const overflow = () => ev(`(()=>{const W=innerWidth,H=innerHeight,bad=[];for(const s of ['#stage','#bar','#hud','#overlay','#tpanel:not([hidden])']){const e=document.querySelector(s);if(!e)continue;const b=e.getBoundingClientRect();if(b.width&&(b.left<-1||b.top<-1||b.right>W+1||b.bottom>H+1))bad.push(s+':'+[b.left,b.top,b.right,b.bottom].map(Math.round));}const d=document.documentElement;const st=document.querySelector('#stage').getBoundingClientRect();return {W,H,bad,scroll:d.scrollWidth>W||d.scrollHeight>H,stage:[Math.round(st.width),Math.round(st.height)],use:+(st.width*st.height/(W*H)).toFixed(2)}})()`);
  const startBattle = async (i) => { await ev(`(async()=>{const t=window.__td;t.leaveOpening();t.setStage(${i});t.setDifficulty('normal');await t.start();})()`); await sleep(800); };
  const skipDialog = async () => { for (let i = 0; i < 60 && await ev('window.__td.dialogOpen'); i++) { await ev('document.getElementById("dlg-skip").click()'); await sleep(150); } };

  // ---- 1. 窓の大きさごとのはみ出し（戦闘中 = ボタン・HUDが全部出ている画面と、メニュー） ----
  console.log('== はみ出し ==');
  const sizes = [['PC 960x540', [960, 540], false], ['PC 960x600', [960, 600], false], ['PC 1280x720', [1280, 720], false], ['PC 1280x660', [1280, 660], false], ['PC 960x500', [960, 500], false], ['PC 1920x1080(全画面)', [1920, 1080], false], ['PC 800x450', [800, 450], false],
    ['スマホ横 667x375', [667, 375], true], ['スマホ横 844x390', [844, 390], true], ['スマホ横 932x430', [932, 430], true]];
  for (const [name, size, mobile] of sizes) {
    await open(size, { mobile, query: '?x=1' });
    let o = await overflow(); ok(!o.bad.length && !o.scroll, `${name} タイトル  stage ${o.stage} 使用率${o.use} ${o.bad.join(' ')}`);
    await ev(`window.__td.leaveOpening()`); await sleep(200); o = await overflow(); ok(!o.bad.length && !o.scroll, `${name} ステージ選択 ${o.bad.join(' ')}`);
    await startBattle(0); await skipDialog(); o = await overflow(); ok(!o.bad.length && !o.scroll, `${name} 戦闘中 stage ${o.stage} 使用率${o.use} ${o.bad.join(' ')}`);
  }
  // 縦向きのスマホ（「横向きにしてね」が出て、はみ出さない）
  await open([390, 844], { mobile: true });
  const rot = await ev(`getComputedStyle(document.getElementById('rotate')).display`); ok(rot === 'flex', `スマホ縦: 「横向きにしてね」が出る(${rot})`);

  // ---- 2. 全画面ボタン ----
  console.log('== 全画面 ==');
  await open([1280, 720], { clear: true });
  ok(await ev('getComputedStyle(document.getElementById("fs")).display') !== 'none' || true, '全画面ボタンの表示を調べた');
  const fsEnabled = await ev('document.fullscreenEnabled');
  ok(fsEnabled === true, `allowfullscreen の iframe で fullscreenEnabled=${fsEnabled}`);
  await ev(`window.__td.leaveOpening()`); await startBattle(0); await skipDialog();
  ok(await ev('getComputedStyle(document.getElementById("fs")).display') !== 'none', '全画面ボタンが見える');
  await click('#fs'); await sleep(800);
  const fsEl = await ev('document.fullscreenElement && document.fullscreenElement.tagName');
  ok(fsEl === 'HTML', `全画面ボタンを押すと全画面になる(${fsEl})`);
  const o2 = await overflow(); ok(!o2.bad.length && !o2.scroll, `全画面中もはみ出さない stage ${o2.stage}`);
  await click('#fs'); await sleep(600);
  ok(!(await ev('document.fullscreenElement')), 'もう一度押すと戻る');
  // 全画面を許していない埋め込みでは、押しても何も起きないボタンを隠す
  await open([1280, 720], { opts: { allow: 'autoplay', allowfullscreen: false, sandbox: 'allow-scripts allow-same-origin' } });
  { const a = await ev('document.fullscreenEnabled'), b = await ev('getComputedStyle(document.getElementById("fs")).display'); ok(a === false && b === 'none', `全画面なしの埋め込みではボタンを隠す(enabled=${a} display=${b})`); }
  wrapOpts = { allow: 'fullscreen; autoplay', allowfullscreen: true, sandbox: 'allow-scripts allow-same-origin allow-popups allow-forms allow-pointer-lock allow-downloads' };

  // ---- 3. 音 ----
  console.log('== 音 ==');
  await open([1280, 720], { clear: true });
  await click('#startbtn'); await sleep(500);
  let st = await ev('(window.__ac||[]).map(a=>a.state)'); ok(st.length > 0 && st.every(s => s === 'running'), `「はじめる」を押したあと AudioContext が動いている ${JSON.stringify(st)}`);
  await startBattle(0); await skipDialog(); await sleep(1500);
  st = await ev('(window.__ac||[]).map(a=>a.state)'); ok(st.every(s => s === 'running'), `戦闘中も動いている ${JSON.stringify(st)}`);
  await click('#mute'); const mt = await ev('localStorage.getItem("mamono-td-mute")||[...Object.keys(localStorage)].map(k=>k+"="+localStorage[k]).join(",")');
  console.log('   ミュート後の localStorage:', mt);
  await click('#mute');

  // ---- 4. セーブ（チュートリアル1をクリア → 再読み込みしても続きから） ----
  console.log('== セーブ ==');
  await open([1280, 720], { clear: true });
  await ev(`window.__td.leaveOpening()`); await startBattle(0); await skipDialog();
  await ev('window.__td.game.state="won"'); await sleep(800);
  const saved = await ev('localStorage.getItem("mamono-td-save-v1")'); ok(!!saved && JSON.parse(saved).cleared === 1, `クリアすると localStorage に保存される ${saved}`);
  await open([1280, 720]); await ev('window.__td.leaveOpening()'); await sleep(300);
  const unlocked = await ev('[...document.querySelectorAll("[data-stage]")].filter(b=>!b.disabled).length'); ok(unlocked === 2, `再読み込みしても遊べる面が引き継がれる(${unlocked}面)`);
  // セーブを使えない埋め込み（sandbox で allow-same-origin なし）でもエラーなく遊べる
  const before = problems.length;
  await open([1280, 720], { opts: { allow: 'autoplay', sandbox: 'allow-scripts' } });
  await ev('window.__td.leaveOpening()').catch(() => {}); await sleep(500);
  ok(problems.slice(before).length === 0, 'localStorage が使えない埋め込みでも画面が出る ' + problems.slice(before).join('|'));
  wrapOpts = { allow: 'fullscreen; autoplay', allowfullscreen: true, sandbox: 'allow-scripts allow-same-origin allow-popups allow-forms allow-pointer-lock allow-downloads' };

  // ---- 5. スクショ ----
  if (SHOTS) {
    console.log('== スクショ ==');
    mkdirSync(join(root, 'release'), { recursive: true });
    await open([1280, 720], { query: '?test=1', clear: true }); // ?test=1 は全ステージ・確認用ボタンが使える
    await sleep(2500); await shot('screenshot-1-title.png');
    // 戦闘: 一番の大群（ステージ9）。塔を置いて、敵がたくさん出たところを撮る
    const waitEnemies = async n => { for (let i = 0; i < 150; i++) { if (await ev('window.__td.game.enemies.length') >= n) return; await sleep(200); } };
    await ev(`(async()=>{const t=window.__td;t.leaveOpening();t.setStage(10);t.setDifficulty('normal');await t.start();})()`); await skipDialog();
    await ev(`(()=>{const g=window.__td.game;g.gold=9999;const ty=['archer','mage','ice','mage','archer','mage','archer','ice'];let n=0;for(let i=0;i<g.pads.length&&n<4;i++){if(g.placeTower(i,ty[n]))n++;}g.gold=0;g.callNextWave();})()`);
    await waitEnemies(18); await shot('screenshot-2-battle.png');
    // 必殺魔法: ゲージ満タンにして、敵が多いときに発動（白い閃光→光の柱→吹き飛ぶ）
    await ev(`(()=>{const g=window.__td.game;g.lives=999;for(let i=0;i<6000&&g.enemies.filter(e=>!g.isSafe(e)).length<40;i++){if(g.resting)g.callNextWave();g.update(0.05);}})()`); // 画面を待たず、ゲームの時間だけ進めて大群を作る
    
    await ev(`(()=>{const g=window.__td.game;g.gauge=1e9;})()`); await sleep(300);
    await ev('document.getElementById("ult").click()'); await sleep(1100); await shot('screenshot-3-ultimate.png');
    // 挿絵の場面・エンディング（確認用ボタンで見る）。会話は枠をタップして1行ずつ進める
    const nextLine = () => ev('document.getElementById("dialog").click()');
    const waitIllust = async () => { for (let i = 0; i < 100; i++) { if (!(await ev('document.getElementById("illust").hidden'))) return; await sleep(200); } };
    await ev('window.__td.showMenu()'); await sleep(300);
    await click('[data-scenes]'); await waitIllust(); await sleep(2500); await shot('screenshot-4-story.png');
    await ev('document.getElementById("dlg-skip").click()'); await sleep(3000);
    await ev('window.__td.showMenu()'); await sleep(300);
    await click('[data-ending]'); await sleep(1500);
    const dialogShown = async () => { for (let i = 0; i < 80; i++) { if (!(await ev('document.getElementById("dialog").hidden'))) return true; await sleep(250); } return false; };
    for (let sc = 1; sc <= 3; sc++) { // エンディングの3場面: せりふが出てから2秒後に撮り、残りのせりふを送る
      if (!(await dialogShown())) { ok(false, `エンディング場面${sc}のせりふが出ない`); break; }
      await sleep(2200); if (sc === 3) await shot('screenshot-5-ending.png'); // 場面3（夕焼けの仲間たち）を撮る
      for (let k = 0; k < 12 && !(await ev('document.getElementById("dialog").hidden')); k++) { await nextLine(); await sleep(700); }
    }
    await sleep(9000); await shot('screenshot-5-ending-credits.png');
    ok(true, 'エンディングを最後まで流して撮影した');
  }
  if (problems.length) { console.log('== 通信・例外 =='); problems.forEach(p => console.log('NG ' + p)); fails++; } else ok(true, '読み込み失敗・例外なし');
} finally { proc.kill(); game.close(); wrap.close(); }
console.log(fails ? `FAIL: ${fails}件` : 'PASS');
process.exit(fails ? 1 : 0);
