// 入力・ゲームループ・UI・セーブ
import { TOWER_ART, WIDTH, HEIGHT, TOWERS, TOWER_UPGRADE, STRIKE, WAVES, CUTSCENE, CHARGE, ULT_FX, BGM_SCENES, ENDING_VIEW, SCENE_ART, FACE_ART, GATE, CAMPAIGN, CAMPAIGN_NAMES, DIFFICULTY, DIFFICULTY_ORDER } from './config.js';
import { newCampaignGame, isTutorial, campaignId, migrateSave } from './campaign.js';
import { STORY, ENDING, storyFor, SPEAKERS } from './story.js';
import { tutorialHint } from './tutorial.js';
import * as art from './art.js';
import * as sound from './sound.js';
import * as bgm from './bgm.js';

const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');
const SAVE_KEY = 'mamono-td-save-v1';

let save = { cleared: 0 }; // 持ち越すのは「どのステージまで遊べるか」だけ。強さは毎回同じところから始まる
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* 壊れたセーブは無視 */ }
migrateSave(save);
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };

// 門でライフが1つ減るたびに、❤のところへ「−n」を飛ばして数字を弾ませる
let lifePop = null, lifePopAt = 0, lifePopSum = 0;
art.setLifeHandler(n => {
  const el = $('lives'), now = performance.now();
  if (lifePop && lifePop.isConnected && now - lifePopAt < GATE.merge * 1000) lifePopSum += n; // 続けて減るときは「−3」のように1つにまとめる
  else { if (lifePop) lifePop.remove(); lifePop = document.createElement('span'); lifePop.className = 'lifepop'; lifePopSum = n; el.appendChild(lifePop); }
  lifePopAt = now; lifePop.textContent = `−${lifePopSum}`;
  const pop = lifePop; clearTimeout(pop._t); pop._t = setTimeout(() => { pop.remove(); if (lifePop === pop) lifePop = null; }, 900);
  el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
});

let selPad = -1; // 強化・売却パネルを開いている塔の置き場
let game = null, selected = 'archer', hoverPad = -1, speed = 1, paused = false, rewarded = false, difficulty = 'normal', stageIndex = 0;
const TEST_MODE = new URLSearchParams(location.search).get('test') === '1'; // ?test=1 のときだけ全ステージを選べる確認モード
const unlocked = () => TEST_MODE ? CAMPAIGN.length : Math.min(CAMPAIGN.length, (save.cleared || 0) + 1); // 遊べるステージ数（チュートリアル込み）
let dialogOpen = false; // 会話中はゲームを止める
let cut = null; // クリア後の魔王登場シーン {t, done}。ゲーム画面で魔王が歩く間、操作はできない
const stageEl = $('stage'), fadeEl = $('fade');
const setFade = on => { fadeEl.style.transition = on ? `opacity ${CUTSCENE.fade}s` : 'none'; fadeEl.style.opacity = on ? '1' : '0'; };

// ストーリーの挿絵（画面いっぱい。会話の枠と顔は上に重なる）。出し入れは暗転→明転でゆっくり
const illustEl = $('illust'), shadeEl = $('shade');
const sceneImgs = {}; // 挿絵は読み込みに失敗しても裏で読み直す。読めたらその場で絵に切り替わる
const sceneImg = key => sceneImgs[key] || (sceneImgs[key] = art.loadImage(SCENE_ART[key].src));
let illustKey = null;
const showIllust = key => {
  const im = sceneImg(key), set = () => { if (illustKey === key) illustEl.style.backgroundImage = `url(${im.src})`; };
  illustKey = key; illustEl.style.backgroundImage = 'none'; illustEl.hidden = false; shadeEl.hidden = false;
  if (im.complete && im.naturalWidth) set(); else im.addEventListener('load', set, { once: true });
};
const hideIllust = () => { illustKey = null; illustEl.hidden = true; shadeEl.hidden = true; };
let sceneRun = 0, sceneSkip = false; // sceneRun=場面を途中でやめる（別のステージを始めた等）ための札。 sceneSkip=挿絵の場面で「スキップ」が押された（残りの場面も全部飛ばす）
const waitMs = sec => new Promise(r => setTimeout(r, sec * 1000));
// 挿絵つきの場面を順に見せる。steps=[{art, lines}]。暗転→挿絵→明転→会話→暗転…の順。最後は暗転して挿絵を消し、明転してから done
async function playIllustrated(steps, done) {
  const run = ++sceneRun, alive = () => run === sceneRun, F = CUTSCENE.fade;
  stageEl.classList.add('cutscene');
  sceneSkip = false;
  for (const st of steps) sceneImg(st.art); // 暗転のあいだに読んでおく
  for (const st of steps) {
    if (sceneSkip) break;
    setFade(true); await waitMs(F + 0.1); if (!alive()) return;
    showIllust(st.art); setFade(false); await waitMs(F); if (!alive()) return;
    await new Promise(r => playDialog(st.lines, r)); if (!alive()) return;
  }
  sceneSkip = false;
  setFade(true); await waitMs(F + 0.1); if (!alive()) return;
  hideIllust(); stageEl.classList.remove('cutscene'); setFade(false); await waitMs(F); if (!alive()) return;
  done();
}
// 確認モード用: 挿絵の5場面だけを順番に見る
function previewScenes() {
  const T = STORY.tutorial2;
  const steps = [{ art: 'departure', lines: T.after }, { art: 'helmet', lines: T.afterDark }, { art: 'sword', lines: STORY.stage4.after },
    ...ENDING.scenes.filter(sc => ENDING_VIEW.bgs[sc.bg].art).map(sc => ({ art: sc.bg, lines: sc.lines }))];
  $('overlay').style.display = 'none'; $('overlay').innerHTML = '';
  playIllustrated(steps, showMenu);
}

let starting = 0;
async function start() {
  stageIndex = Math.min(stageIndex, unlocked() - 1);
  const next = newCampaignGame(stageIndex, difficulty), token = ++starting;
  // 背景・塔・敵の絵を読み終えてから画面を出す（遅いときだけ「読み込み中」）
  const loading = art.preloadAssets(next.stage);
  const slow = setTimeout(() => { if (token === starting) { $('overlay').style.display = 'flex'; $('overlay').innerHTML = '<h1>読み込み中…</h1>'; } }, 150);
  await loading; clearTimeout(slow);
  if (token !== starting) return;
  $('airwarn').hidden = true;
  game = next;
  art.clearEffects(); sound.reset(); sound.unlock();
  cut = null; setFade(false); hideIllust(); sceneRun++;
  paused = false; rewarded = false; selPad = -1; $('tpanel').hidden = true;
  $('overlay').style.display = 'none';
  stageEl.classList.remove('title-mode', 'cutscene'); // 遊び始めたらHUD・ボタンを必ず出す（これを忘れると新規開始だけ消えていた）
  $('pause').textContent = '⏸';
  playDialog(storyFor(campaignId(stageIndex), 'before'));
}

// 最初に出るタイトル画面。背後（canvas）には砦と押し寄せる魔物の大群が動いている
let opening = false;
function showOpening() {
  opening = true; stageEl.classList.add('title-mode');
  const ov = $('overlay');
  ov.style.display = 'flex'; ov.classList.add('opening');
  ov.innerHTML = '<div class="titleblock"><div class="logo">魔物の大群を<br>吹き飛ばせ</div><div class="tagline">― 持ち場を守れ ―</div></div><button class="startbtn" id="startbtn">はじめる</button>';
  $('startbtn').onclick = leaveOpening;
}
function leaveOpening() {
  if (!opening) return;
  opening = false; stageEl.classList.remove('title-mode'); $('overlay').classList.remove('opening');
  sound.unlock(); showMenu();
}
addEventListener('keydown', e => { if (opening && (e.key === 'Enter' || e.code === 'Space')) { e.preventDefault(); leaveOpening(); } });

function showMenu() {
  const ov = $('overlay');
  ov.style.display = 'flex'; cut = null; stageEl.classList.remove('cutscene'); stageEl.classList.toggle('title-mode', !game); // まだ遊んでいない間はHUDを出さない
  const reach = game ? `<div>敵の最も進んだ所: 道の${Math.round(game.maxDist / game.pathLength * 100)}%（${DIFFICULTY[game.difficulty].name}）</div>` : '';
  const result = game && game.state === 'won' ? `<h1>ステージクリア！</h1><div>残りライフ ${game.lives}</div>${reach}`
    : game && game.state === 'lost' ? `<h1>ゲームオーバー</h1><div>塔を強化しながらもう一度！</div>${reach}`
    : '<h1>魔物の大群を吹き飛ばせ</h1>';
  const stages = CAMPAIGN_NAMES.map((name, i) => {
    const ok = i < unlocked();
    return `<button data-stage="${i}" class="${i === stageIndex ? 'sel' : ''}" ${ok ? '' : 'disabled'}>${ok ? name : '🔒 ???'}</button>`;
  }).join('');
  const diffs = isTutorial(stageIndex)
    ? '<div>チュートリアルは難しさなし。だれでもクリアできるよ</div><div class="diffs"><button data-go="1">はじめる</button></div>'
    : `<div>むずかしさをえらぶとスタート！</div><div class="diffs">${DIFFICULTY_ORDER.map(k => `<button data-diff="${k}" class="${k === difficulty ? 'sel' : ''}">${DIFFICULTY[k].name}<br><small>${DIFFICULTY[k].desc}</small></button>`).join('')}</div>`;
  const endBtn = TEST_MODE ? '<div><button data-ending="1">エンディングだけ見る（確認用）</button> <button data-scenes="1">挿絵の場面だけ見る（確認用）</button></div>' : '';
  ov.innerHTML = `${result}<div class="stages">${stages}</div>${endBtn}${diffs}`;
  ov.querySelectorAll('[data-scenes]').forEach(b => b.onclick = () => previewScenes());
  ov.querySelectorAll('[data-ending]').forEach(b => b.onclick = () => startEnding());
  ov.querySelectorAll('[data-go]').forEach(b => b.onclick = () => start());
  // 難しさボタンを押したらそのままゲーム開始（スマホでも1タップで始まる）
  ov.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { difficulty = b.dataset.diff; start(); });
  ov.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => { stageIndex = +b.dataset.stage; showMenu(); });
}

// 会話の枠。タップで次へ、スキップで全部飛ばす。終わったら done を呼ぶ（会話中はゲームが止まる）
const dlg = $('dialog');
let dlgState = null;
function playDialog(lines, done) {
  if (!lines.length) { if (done) done(); return; }
  dlgState = { lines, i: 0, done };
  dialogOpen = true; dlg.hidden = false; faceWho = null; showLine();
}
// 顔のカットイン。しゃべる人が変わったら横からすっと入る（同じ人が続くときはそのまま）。味方は左、魔王は右
const faceEl = { left: $('face-left'), right: $('face-right') };
let faceWho = null;
for (const k of Object.keys(FACE_ART)) art.loadImage(FACE_ART[k].src); // 先に読んでおく（軽い版。失敗したら裏で読み直す）
for (const side of ['left', 'right']) art.retryElement(faceEl[side].firstChild); // 顔の<img>自体が読めなかったときも読み直す
function showFace(who) {
  if (who === faceWho) return;
  faceWho = who;
  const A = FACE_ART[who];
  for (const side of ['left', 'right']) {
    const el = faceEl[side], on = A && A.side === side;
    el.hidden = !on; el.classList.remove('in');
    if (on) { const img = el.firstChild; img.src = A.src; img.classList.toggle('shadow', !!A.shadow); void el.offsetWidth; el.classList.add('in'); }
  }
  dlg.classList.toggle('with-left', !!A && A.side === 'left'); dlg.classList.toggle('with-right', !!A && A.side === 'right');
}
function showLine() {
  const [who, text] = dlgState.lines[dlgState.i]; showFace(who);
  $('dlg-who').textContent = who; $('dlg-who').style.color = SPEAKERS[who] || '#fff';
  dlg.style.borderColor = SPEAKERS[who] || '#ccc';
  $('dlg-text').textContent = '「' + text + '」';
}
function endDialog() {
  const d = dlgState; dlgState = null; dialogOpen = false; dlg.hidden = true; showFace(null); faceWho = null;
  if (d && d.done) d.done();
}
dlg.onclick = () => { if (!dlgState) return; if (++dlgState.i >= dlgState.lines.length) endDialog(); else showLine(); };
faceEl.left.onclick = faceEl.right.onclick = () => dlg.onclick();
$('dlg-skip').onclick = e => { e.stopPropagation(); if (stageEl.classList.contains('cutscene') && !illustEl.hidden) sceneSkip = true; endDialog(); };
addEventListener('keydown', e => { if (dlgState && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); dlg.onclick(); } });
[dlg, faceEl.left, faceEl.right].forEach(el => ['pointerdown', 'pointerup'].forEach(n => el.addEventListener(n, e => e.stopPropagation())));

// タワー選択ボタン
document.querySelectorAll('.tw').forEach(b => {
  const d = TOWERS[b.dataset.t];
  b.innerHTML = `<img class="twi" src="${TOWER_ART[b.dataset.t].src}" alt="">${d.name}<br>${d.cost}G<br><small>${d.desc}</small>`;
  b.onclick = () => { if (!dialogOpen) selected = b.dataset.t; };
});
$('callwave').onclick = () => game && !dialogOpen && game.callNextWave();
$('ult').onclick = () => game && !dialogOpen && game.castUltimate();
$('speed').onclick = () => { speed = speed === 1 ? 2 : 1; $('speed').textContent = '×' + speed; };
$('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? '▶' : '⏸'; };
const fsEl = document.documentElement;
if (!fsEl.requestFullscreen || document.fullscreenEnabled === false) $('fs').style.display = 'none'; // 全画面にできない所（iPhone、全画面を許していない埋め込み）では隠す
const muteBtn = $('mute');
const showMute = () => { muteBtn.textContent = sound.isMuted() ? '🔇' : '🔊'; };
showMute();
muteBtn.onclick = () => { sound.unlock(); sound.setMuted(!sound.isMuted()); showMute(); };
$('fs').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else fsEl.requestFullscreen().catch(() => {});
};
addEventListener('keydown', e => {
  if (e.key === '1') selected = 'archer';
  if (e.key === '2') selected = 'mage';
  if (e.key === '3') selected = 'ice';
  if (e.code === 'Space') { e.preventDefault(); game && game.castUltimate(); }
});

// キャンバス座標 → 置き場所
function padAt(ev) {
  const r = canvas.getBoundingClientRect();
  const x = (ev.clientX - r.left) * WIDTH / r.width, y = (ev.clientY - r.top) * HEIGHT / r.height;
  let best = -1, bd = 28;
  (game ? game.pads : []).forEach(([px, py], i) => { if (game.lockedPads.has(i)) return; const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } });
  return best;
}
// 置き場・塔のまわり（塔の背たけぶん上に広い）か。ここを押しても雷は出さない
function nearPad(p) {
  return (game ? game.pads : []).some(([px, py]) => Math.abs(p.x - px) < STRIKE.safeX && p.y > py - STRIKE.safeUp && p.y < py + STRIKE.safeDown);
}
canvas.addEventListener('pointermove', e => { hoverPad = padAt(e); });
canvas.addEventListener('pointerleave', () => { hoverPad = -1; });
const canvasPos = ev => {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * WIDTH / r.width, y: (ev.clientY - r.top) * HEIGHT / r.height };
};
// 何もない地面: タップ=雷、長押しして離す=隕石（指1本）
let hold = null;
canvas.addEventListener('pointerdown', e => {
  hoverPad = padAt(e);
  if (!game || game.state !== 'playing' || paused || dialogOpen) return;
  const wasOpen = selPad >= 0, prevSel = selPad; selPad = -1;
  if (hoverPad >= 0) {
    if (game.towers.some(t => t.pad === hoverPad)) {
      // 開いている塔をもう一度タップ＝強化（大きく押せる。お金が足りなければ何も起きない）。最初のタップはパネルを開くだけ
      if (wasOpen && prevSel === hoverPad && game.canUpgrade(hoverPad)) game.upgradeTower(hoverPad);
      selPad = hoverPad;
    } // 置いてある塔をタップ＝強化・売る・修理のパネル
    else game.placeTower(hoverPad, selected);
  } else if (wasOpen || nearPad(canvasPos(e))) {
    return; // パネルを閉じるだけ／置き場・塔のそば（雷は撃たない）
  } else {
    hold = { ...canvasPos(e), t0: performance.now(), id: e.pointerId };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
});
canvas.addEventListener('pointermove', e => { if (hold && hold.id === e.pointerId) Object.assign(hold, canvasPos(e)); });
const release = e => {
  if (!hold || hold.id !== e.pointerId) return;
  const h = hold; hold = null;
  if (!game || e.type === 'pointercancel') return;
  const long = (performance.now() - h.t0) / 1000 >= STRIKE.holdTime;
  if (long) { if (!game.castStrike(h.x, h.y, 'meteor')) game.castStrike(h.x, h.y, 'bolt'); }
  else game.castStrike(h.x, h.y, 'bolt');
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// 強化・売る・修理パネル（塔の上、置けなければ下に出す）
const panel = $('tpanel');
$('tp-up').onclick = () => { if (game && selPad >= 0) game.upgradeTower(selPad); };
$('tp-sell').onclick = () => { if (game && selPad >= 0) { game.sellTower(selPad); selPad = -1; } };
$('tp-fix').onclick = () => { if (game && selPad >= 0) game.repairTower(selPad); };
['pointerdown', 'pointerup'].forEach(n => panel.addEventListener(n, e => e.stopPropagation()));
function updatePanel() {
  const t = game && selPad >= 0 ? game.towers.find(x => x.pad === selPad) : null;
  if (!t || game.state !== 'playing') { selPad = -1; panel.hidden = true; return; }
  panel.hidden = false;
  const up = $('tp-up'), fix = $('tp-fix');
  const max = t.lv >= TOWER_UPGRADE.maxLevel;
  up.innerHTML = max ? `強化<small>Lv${t.lv} 最大</small>` : `強化 Lv${t.lv}→${t.lv + 1}<small>${game.upgradeCost(selPad)}G<br>塔を再タップでも</small>`;
  up.disabled = !game.canUpgrade(selPad);
  $('tp-sell').innerHTML = `売る<small>+${game.sellValue(selPad)}G</small>`;
  const cost = game.repairCost(selPad);
  fix.hidden = cost <= 0;
  fix.innerHTML = `修理<small>${cost}G</small>`;
  fix.disabled = !(game.gold >= cost && game.canRepair(selPad));
  const sx = stageEl.clientWidth / WIDTH, sy = stageEl.clientHeight / HEIGHT;
  const pw = panel.offsetWidth, ph = panel.offsetHeight;
  const x = Math.min(stageEl.clientWidth - pw / 2 - 4, Math.max(pw / 2 + 4, t.x * sx));
  const above = t.y * sy - 34 * sy - ph - 6;
  panel.style.left = x + 'px';
  panel.style.top = (above >= 30 ? above : t.y * sy + 24 * sy + 6) + 'px';
}

// エンディング: 暗転→場面の会話→暗転…→スタッフロール→「おしまい」→タップでタイトルへ。文は story.js の ENDING
let ending = null; // { scene: 背景キーまたはnull, credits: スタッフロール開始時刻 or null, over: 終了済み, token }
const wait = sec => new Promise(r => setTimeout(r, sec * 1000));
async function startEnding() {
  const token = {}; ending = { scene: null, credits: null, ready: false, token };
  art.preloadEnding(); sound.unlock();
  $('overlay').style.display = 'none'; $('overlay').innerHTML = '';
  stageEl.classList.remove('title-mode'); stageEl.classList.add('cutscene'); stageEl.classList.add('ending');
  const alive = () => ending && ending.token === token;
  const F = ENDING_VIEW.fade;
  setFade(true); await wait(F + 0.2); if (!alive()) return; // ゆっくり暗くなる
  for (const sc of ENDING.scenes) {
    ending.scene = sc.bg; shadeEl.hidden = !ENDING_VIEW.bgs[sc.bg].art; setFade(false); await wait(F); if (!alive()) return; // 場面を出してゆっくり明るくなる（挿絵は枠のうしろを暗く）
    await new Promise(r => playDialog(sc.lines, r)); if (!alive()) return;
    setFade(true); await wait(F + 0.2); if (!alive()) return;
  }
  ending.scene = null; shadeEl.hidden = true; ending.credits = performance.now(); setFade(false); await wait(F); if (!alive()) return;
  $('endskip').hidden = false;
}
// スタッフロールは飛ばせる（飛ばすと「おしまい」まで進む）
$('endskip').onclick = e => { e.stopPropagation(); if (ending && ending.credits != null) ending.credits = performance.now() - 1e6; };
function leaveEnding() {
  ending = null; game = null; shadeEl.hidden = true; $('endskip').hidden = true; dlg.hidden = true; dlgState = null; dialogOpen = false; showFace(null); faceWho = null;
  stageEl.classList.remove('ending', 'cutscene'); setFade(false);
  art.clearEffects(); showOpening();
}
canvas.addEventListener('click', () => { if (ending && ending.over) leaveEnding(); });

// 「横向きにしてね」はタッチ操作の端末(スマホ等)が縦向きのときだけ。style.css の #rotate と同じ条件
const portrait = () => matchMedia('(orientation: portrait) and (max-width: 900px) and (pointer: coarse) and (hover: none)').matches;

let afterCut = null;
// 魔王が道の入口から歩いてきて止まる（ゲーム画面の上に描く）。止まって少し間を置いたら会話へ
function drawCutBoss() {
  const C = CUTSCENE, k = Math.min(1, cut.t / C.walkTime), ease = 1 - (1 - k) * (1 - k); // 最初は速く、だんだんゆっくり止まる
  const d = ease * C.walkTo * game.pathLength, p = game.posAt(d), q = game.posAt(d + 2);
  const walk = k < 1 ? cut.t * 3.2 : 0;
  art.drawCutsceneBoss(ctx, p.x, p.y, walk, Math.min(1, cut.t / C.appear), q.x >= p.x ? 1 : -1);
  if (cut.t >= C.walkTime + C.hold) { cut = null; afterCut(); }
}

// 場面ごとの曲: タイトル/メニュー=title、ステージ中=battle、最後のウェーブ(ステージ10は魔王戦)=last、エンディング=ending
function sceneMusic() {
  if (ending) return BGM_SCENES.ending;
  if (!game || game.state !== 'playing') return BGM_SCENES.title;
  return game.waveStarted && game.wave + 1 >= game.waveCount ? BGM_SCENES.last : BGM_SCENES.battle;
}

let last = performance.now(), slowLeft = 0; // slowLeft=必殺魔法のスローモーションの残り(実時間の秒)
function frame(nowMs) {
  let dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  bgm.play(sceneMusic());
  if (slowLeft > 0) { slowLeft -= dt; dt *= ULT_FX.slowScale; } // 発動の瞬間だけ時間をゆっくりに（ゲームも演出も同じ速さで遅くなる）
  if (ending) {
    if (ending.credits != null) ending.over = art.drawCredits(ctx, ENDING.credits, (nowMs - ending.credits) / 1000, ENDING.fin);
    else art.drawEndingScene(ctx, ending.scene);
    if (ending.over) $('endskip').hidden = true;
    requestAnimationFrame(frame); return;
  }
  if (!game) art.drawTitleScene(ctx, nowMs / 1000);
  if (game) {
    if (!paused && !dialogOpen && !portrait() && game.state === 'playing') {
      for (let i = 0; i < speed; i++) game.update(dt);
    }
    for (const ev of game.events) { if (ev.type === 'ultimate') slowLeft = ULT_FX.slowTime; art.onEvent(ev); sound.onEvent(ev); if (ev.type === 'waveStart' && ev.air) showAirWarn(); }
    game.events.length = 0;
    art.updateEffects(dt); sound.tick(dt);
    updatePanel();
    if (cut) cut.t = (nowMs - cut.t0) / 1000; // 実際の経過時間で進める
    const hint = dialogOpen || cut ? null : tutorialHint(game, { selected, selPad });
    art.render(ctx, game, { hoverPad, selected, selPad, hintPad: hint && hint.pad != null ? hint.pad : -1, charge: hold ? { x: hold.x, y: hold.y, k: (performance.now() - hold.t0) / 1000 / STRIKE.holdTime } : null }, nowMs / 1000);

    if (cut && cut.kind === 'charge') {
      art.drawCharge(ctx, Math.min(cut.t, CHARGE.time));
      if (cut.t >= CHARGE.time && !cut.done) { cut.done = true; afterCut(); }
    } else if (cut) drawCutBoss();
    const hintEl = $('hint');
    hintEl.hidden = !hint; if (hint) hintEl.textContent = hint.text;
    document.querySelectorAll('.tw').forEach(b => b.classList.toggle('glow', !!hint && hint.button === b.dataset.t));
    $('tp-up').classList.toggle('glow', !!hint && hint.button === 'up');
    $('tp-fix').classList.toggle('glow', !!hint && hint.button === 'fix');
    $('gold').textContent = `💰 ${Math.floor(game.gold)}`;
    { const el = $('lives'), txt = `❤ ${game.lives + art.pendingLoss()}`; if (!el.firstChild || el.firstChild.nodeType !== 3) el.prepend(document.createTextNode(txt)); else if (el.firstChild.data !== txt) el.firstChild.data = txt; } // 門の演出に合わせて1つずつ減る
    const shown = Math.min(game.wave + 1, game.waveCount);
    const next = !game.waveStarted ? `開始まで ${Math.max(0, Math.ceil(-game.waveT))}秒` : game.resting ? `次の波まで ${Math.ceil(game.restLeft)}秒` : '戦闘中';
    $('timer').textContent = `WAVE ${game.resting ? Math.min(game.wave + 2, game.waveCount) : shown} / ${game.waveCount}　${next}`;
    const cw = $('callwave');
    cw.hidden = !(game.resting && game.state === 'playing');
    cw.classList.toggle('low', !!game.tutorial); // チュートリアル中は隠さず、説明と重ならないよう下にずらす
    if (!cw.hidden) cw.innerHTML = `▶ 次の波を早く呼ぶ<small>早いほどお金がもらえる 💰+${Math.floor(game.restLeft * WAVES.bonusPerSec)}</small>`;
    $('mana').style.width = (game.mana / STRIKE.manaMax * 100) + '%';
    $('gauge').style.width = (game.gauge / 100 * 100) + '%';
    $('ult').classList.toggle('ready', game.ultimateReady);
    document.querySelectorAll('.tw').forEach(b => {
      b.classList.toggle('sel', b.dataset.t === selected);
      b.disabled = game.gold < TOWERS[b.dataset.t].cost;
    });
    if (game.state !== 'playing' && !rewarded) {
      rewarded = true;
      if (game.state === 'won') {
        save.cleared = Math.max(save.cleared || 0, stageIndex + 1);
        persist();
        const id = campaignId(stageIndex);
        stageIndex = Math.min(stageIndex + 1, unlocked() - 1); // クリアしたら次のステージを選んでおく
        const sd = STORY[id] || {};
        const picture = sd.afterScene; // クリアのたびに毎回、会話の後ろに挿絵を出す（スキップで飛ばせる）
        const after = () => picture
          ? playIllustrated([{ art: sd.afterScene, lines: storyFor(id, 'after') }, ...(sd.afterDark ? [{ art: sd.afterDarkScene, lines: sd.afterDark }] : [])], showMenu)
          : playDialog(storyFor(id, 'after'), sd.afterDark ? darkScene : showMenu); // クリア後の会話（→暗転→会話）→結果画面
        const darkScene = () => { setFade(true); setTimeout(() => playDialog(sd.afterDark, () => { setFade(false); showMenu(); }), CUTSCENE.fade * 1000 + 300); };
        if (sd.bossAppears) setTimeout(() => { cut = { kind: 'boss', t: 0, t0: performance.now() }; }, 800); // 魔王が道の奥に姿を見せてから会話
        else if (sd.charge) setTimeout(() => { cut = { kind: 'charge', t: 0, t0: performance.now() }; stageEl.classList.add('cutscene'); }, 800); // 兵隊が城へ突入してから会話（会話中も最後の絵を出しておく）
        else setTimeout(after, 800);
        afterCut = sd.charge ? () => { cut = null; startEnding(); } : after; // ステージ10: 突入の場面のあとエンディング（場面1が今までの最後のせりふ）
      } else setTimeout(showMenu, 800);
    }
  }
  requestAnimationFrame(frame);
}

// テスト・デバッグ用に公開
let airWarnTimer = 0;
function showAirWarn() { const el = $('airwarn'); el.hidden = false; clearTimeout(airWarnTimer); airWarnTimer = setTimeout(() => { el.hidden = true; }, 3500); }
window.__td = { get game() { return game; }, start, showMenu, leaveOpening, get dialogOpen() { return dialogOpen; }, setStage: i => { stageIndex = i; }, save, setDifficulty: k => { difficulty = k; } };

if (TEST_MODE) $('testbadge').hidden = false;
art.preloadAssets(); // 塔・敵の絵を最初にまとめて読み込んでおく
showOpening();
requestAnimationFrame(frame);
