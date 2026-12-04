// 入力・ゲームループ・UI・セーブ
import { WIDTH, HEIGHT, TOWERS, TOWER_UPGRADE, STRIKE, META, MAGE_EVO, STAGES, STAGE_COUNT, DIFFICULTY, DIFFICULTY_ORDER } from './config.js';
import { Game } from './game.js';
import * as art from './art.js';
import * as sound from './sound.js';

const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');
const SAVE_KEY = 'mamono-td-save-v1';

let save = { points: 0, meta: { dmg: 0, gauge: 0, gold: 0, blast: 0, knock: 0, mageEvo: 0 }, cleared: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* 壊れたセーブは無視 */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };

let selPad = -1; // 強化・売却パネルを開いている塔の置き場
let game = null, selected = 'archer', hoverPad = -1, speed = 1, paused = false, rewarded = false, difficulty = 'normal', stageIndex = 0;
const unlocked = () => Math.min(STAGE_COUNT, (save.cleared || 0) + 1); // 遊べるステージ数

function start() {
  stageIndex = Math.min(stageIndex, unlocked() - 1);
  game = new Game(stageIndex, save.meta, difficulty);
  art.clearEffects(); sound.reset(); sound.unlock();
  paused = false; rewarded = false; selPad = -1; $('tpanel').hidden = true;
  $('overlay').style.display = 'none';
  $('pause').textContent = '⏸';
}

function showTitle() {
  const ov = $('overlay');
  ov.style.display = 'flex';
  const rows = Object.entries(META.upgrades).map(([k, u]) => {
    const lv = save.meta[k] || 0, cost = lv + 1;
    const dis = save.points < cost || lv >= META.maxLevel ? 'disabled' : '';
    return `<div class="up">${u.name} Lv${lv} <small>(${u.desc})</small> <button data-up="${k}" ${dis}>強化 (${cost}pt)</button></div>`;
  }).join('');
  // 魔法の塔の進化（1段ずつ）
  const evo = Math.min(save.meta.mageEvo || 0, MAGE_EVO.levels.length - 1);
  const nextEvo = MAGE_EVO.levels[evo + 1], evoCost = MAGE_EVO.costs[evo];
  const evoRow = `<div class="up evo">🔮 ${MAGE_EVO.levels[evo].name} ${'★'.repeat(evo)}${nextEvo
    ? ` → <b>${nextEvo.name}</b> <small>(爆発${Math.round(nextEvo.splash * 100)}% / 吹き飛ばし${Math.round(nextEvo.knock * 100)}%)</small> <button data-evo="1" ${save.points < evoCost ? 'disabled' : ''}>進化 (${evoCost}pt)</button>`
    : ' <small>(最大まで進化！)</small>'}</div>`;
  const reach = game ? `<div>敵の最も進んだ所: 道の${Math.round(game.maxDist / game.pathLength * 100)}%（${DIFFICULTY[game.difficulty].name}）</div>` : '';
  const result = game && game.state === 'won' ? `<h1>ステージクリア！</h1><div>+${game.rewardPoints()}pt 獲得（残りライフ ${game.lives}）</div>${reach}`
    : game && game.state === 'lost' ? `<h1>ゲームオーバー</h1><div>強さを育ててもう一度！</div>${reach}`
    : '<h1>魔物の大群を吹き飛ばせ</h1>';
  const stages = STAGES.map((st, i) => {
    const ok = i < unlocked();
    return `<button data-stage="${i}" class="${i === stageIndex ? 'sel' : ''}" ${ok ? '' : 'disabled'}>${ok ? st.name : '🔒 ???'}</button>`;
  }).join('');
  ov.innerHTML = `${result}<div>強化ポイント: ${save.points}pt</div>${evoRow}<div class="ups">${rows}</div><div class="stages">${stages}</div><div>むずかしさをえらぶとスタート！</div><div class="diffs">${DIFFICULTY_ORDER.map(k => `<button data-diff="${k}" class="${k === difficulty ? 'sel' : ''}">${DIFFICULTY[k].name}<br><small>${DIFFICULTY[k].desc}</small></button>`).join('')}</div>`;
  // 難しさボタンを押したらそのままゲーム開始（スマホでも1タップで始まる）
  ov.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { difficulty = b.dataset.diff; start(); });
  ov.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => { stageIndex = +b.dataset.stage; showTitle(); });
  ov.querySelectorAll('[data-up]').forEach(b => b.onclick = () => {
    const k = b.dataset.up, cost = (save.meta[k] || 0) + 1;
    if (save.points < cost) return;
    save.points -= cost; save.meta[k] = (save.meta[k] || 0) + 1;
    persist(); showTitle();
  });
  ov.querySelectorAll('[data-evo]').forEach(b => b.onclick = () => {
    if (!nextEvo || save.points < evoCost) return;
    save.points -= evoCost; save.meta.mageEvo = evo + 1;
    persist(); showTitle();
  });
}

// タワー選択ボタン
document.querySelectorAll('.tw').forEach(b => {
  const d = TOWERS[b.dataset.t];
  b.innerHTML = `${d.name}<br>${d.cost}G<br><small>${d.desc}</small>`;
  b.onclick = () => { selected = b.dataset.t; };
});
$('ult').onclick = () => game && game.castUltimate();
$('speed').onclick = () => { speed = speed === 1 ? 2 : 1; $('speed').textContent = '×' + speed; };
$('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? '▶' : '⏸'; };
const fsEl = document.documentElement;
if (!fsEl.requestFullscreen) $('fs').style.display = 'none';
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
  (game ? game.pads : []).forEach(([px, py], i) => { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } });
  return best;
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
  if (!game || game.state !== 'playing' || paused) return;
  const wasOpen = selPad >= 0; selPad = -1;
  if (hoverPad >= 0) {
    if (game.towers.some(t => t.pad === hoverPad)) selPad = hoverPad; // 置いてある塔をタップ＝強化・売る・修理のパネル
    else game.placeTower(hoverPad, selected);
  } else if (wasOpen) {
    return; // パネルを閉じるだけ（雷は撃たない）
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
const panel = $('tpanel'), stageEl = $('stage');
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
  up.innerHTML = max ? `強化<small>Lv${t.lv} 最大</small>` : `強化 Lv${t.lv}→${t.lv + 1}<small>${game.upgradeCost(selPad)}G</small>`;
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

const portrait = () => matchMedia('(orientation: portrait) and (max-width: 900px)').matches;

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  if (game) {
    if (!paused && !portrait() && game.state === 'playing') {
      for (let i = 0; i < speed; i++) game.update(dt);
    }
    for (const ev of game.events) { art.onEvent(ev); sound.onEvent(ev); }
    game.events.length = 0;
    art.updateEffects(dt); sound.tick(dt);
    updatePanel();
    art.render(ctx, game, { hoverPad, selected, selPad, charge: hold ? { x: hold.x, y: hold.y, k: (performance.now() - hold.t0) / 1000 / STRIKE.holdTime } : null }, nowMs / 1000);

    $('gold').textContent = `💰 ${Math.floor(game.gold)}`;
    $('lives').textContent = `❤ ${game.lives}`;
    const t = Math.max(0, Math.ceil(game.totalTime - game.time));
    $('timer').textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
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
        save.points += game.rewardPoints(); save.cleared = Math.max(save.cleared || 0, game.stageIndex + 1);
        stageIndex = Math.min(game.stageIndex + 1, unlocked() - 1); // クリアしたら次のステージを選んでおく
        persist();
      }
      setTimeout(showTitle, 800);
    }
  }
  requestAnimationFrame(frame);
}

// テスト・デバッグ用に公開
window.__td = { get game() { return game; }, start, save, setDifficulty: k => { difficulty = k; } };

showTitle();
requestAnimationFrame(frame);
