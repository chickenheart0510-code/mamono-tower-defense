// 効果音。Web Audioでその場で合成する（音声ファイルなし）。ロジックには依存しない。
import { SOUND } from './config.js';

const MUTE_KEY = 'mamono-td-mute';
let ac = null, master = null, voices = 0, combo = 0, comboT = 0, muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* ignore */ }

// スマホ(iOS等)はユーザー操作の中でしか音を出せない。最初のタッチ/クリックで起こす。
export function unlock() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = muted ? 0 : SOUND.volume;
    const comp = ac.createDynamicsCompressor();
    master.connect(comp); comp.connect(ac.destination);
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, unlock, { passive: true });

export const isMuted = () => muted;
// BGM用: 音が出せる状態(ユーザー操作のあと)のときだけ、AudioContext と出力先(master)を渡す
export const audio = () => (ac && master && ac.state === 'running' ? { ac, out: master } : null);
// 画面が隠れたら止めて、戻ったら再開（バックグラウンドで電池を使わない）
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) ac.suspend().catch(() => {});
  else ac.resume().catch(() => {});
});
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch (e) { /* ignore */ }
  if (master) master.gain.value = m ? 0 : SOUND.volume;
}

// 1音: 周波数f0→f1に変化するトーン。type=波形, vol=音量, dur=長さ(秒), delay=開始遅れ
function tone(f0, f1, dur, { type = 'sine', vol = 0.3, delay = 0 } = {}) {
  if (!ac || muted || ac.state !== 'running' || voices >= SOUND.maxVoices) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  voices++;
  o.onended = () => { voices--; };
  o.start(t); o.stop(t + dur + 0.02);
}

// ノイズ（爆発の「ドン」用）。フィルタを閉じていく
function noise(dur, { vol = 0.4, f0 = 2000, f1 = 200, delay = 0 } = {}) {
  if (!ac || muted || ac.state !== 'running' || voices >= SOUND.maxVoices) return;
  const t = ac.currentTime + delay;
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf; f.type = 'lowpass';
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master);
  voices++;
  s.onended = () => { voices--; };
  s.start(t);
}

// コンボ段数 → 周波数（ペンタトニックで上がる）
export function comboFreq(c) {
  const step = Math.min(c, SOUND.maxSteps), n = SOUND.scale.length;
  const semis = SOUND.scale[step % n] + 12 * Math.floor(step / n);
  return SOUND.baseFreq * Math.pow(2, semis / 12);
}

const last = {};
const throttle = (k, ms) => { const n = performance.now(); if (n - (last[k] || 0) < ms) return false; last[k] = n; return true; };

export function tick(dt) { comboT -= dt; if (comboT <= 0) combo = 0; }
export function reset() { combo = 0; comboT = 0; }

export function onEvent(ev) {
  switch (ev.type) {
    case 'kill': {
      const big = ev.enemy === 'boss';
      const f = comboFreq(combo);
      combo++; comboT = SOUND.comboWindow;
      if (big) { noise(0.7, { vol: 0.6, f0: 3000, f1: 80 }); tone(160, 40, 0.8, { type: 'sawtooth', vol: 0.4 }); }
      tone(f, f * 1.5, 0.14, { type: 'triangle', vol: 0.22 });
      tone(f * 2, f * 2, 0.08, { type: 'sine', vol: 0.1 });
      // コンボが続くと「キラッ」と上のきらめきが重なる
      if (combo >= 5 && combo % 2 === 1 && throttle('sparkle', 60)) tone(f * 4, f * 4, 0.12, { type: 'sine', vol: 0.09, delay: 0.03 });
      // 節目のコンボは和音で盛り上げる
      if (combo === 10 || combo === 20 || combo === 30) {
        [1, 1.25, 1.5, 2].forEach((m, i) => tone(f * m, f * m, 0.35, { type: 'triangle', vol: 0.16, delay: i * 0.05 }));
      }
      break;
    }
    case 'impact':
      if (ev.radius && ev.tower === 'mage' && throttle('boom', 70)) {
        noise(0.28, { vol: 0.45, f0: 1800, f1: 120 });
        tone(140, 45, 0.25, { type: 'sine', vol: 0.4 });
      } else if (ev.radius && throttle('ice', 70)) tone(1200, 700, 0.12, { type: 'sine', vol: 0.12 });
      break;
    case 'shoot':
      if (ev.tower === 'archer' && throttle('arrow', 60)) tone(900, 500, 0.05, { type: 'square', vol: 0.03 });
      break;
    case 'strikeWarn': tone(ev.kind === 'meteor' ? 200 : 900, ev.kind === 'meteor' ? 90 : 500, ev.delay, { type: 'sine', vol: 0.12 }); break;
    case 'strike':
      if (ev.kind === 'meteor') { noise(0.9, { vol: 0.7, f0: 3500, f1: 60 }); tone(80, 28, 0.9, { type: 'sawtooth', vol: 0.5 }); }
      else { noise(0.35, { vol: 0.6, f0: 6000, f1: 200 }); tone(1400, 120, 0.25, { type: 'sawtooth', vol: 0.25 }); tone(110, 40, 0.3, { type: 'sine', vol: 0.4 }); }
      break;
    case 'ultimate': // 白い閃光の「キーン」→ 光が落ちて「ドォン」→ 衝撃波が広がる低い響き（演出だけ。強さは変わらない）
      tone(180, 2400, 0.22, { type: 'sawtooth', vol: 0.2 });
      tone(900, 3600, 0.22, { type: 'sine', vol: 0.16 });
      noise(1.4, { vol: 0.75, f0: 5000, f1: 50, delay: 0.2 });
      tone(110, 24, 1.3, { type: 'sine', vol: 0.65, delay: 0.2 });
      tone(70, 28, 1.1, { type: 'sawtooth', vol: 0.3, delay: 0.22 });
      [523, 784, 1047, 1568].forEach((f, i) => tone(f, f, 0.7, { type: 'triangle', vol: 0.12, delay: 0.3 + i * 0.05 }));
      break;
    case 'ultDone': // 「○体撃破！」の決めの音（0体なら鳴らさない）
      if (ev.count > 0) { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.5, { type: 'triangle', vol: 0.17, delay: 0.55 + i * 0.07 })); tone(130, 65, 0.4, { type: 'sine', vol: 0.4, delay: 0.55 }); }
      break;
    case 'gaugeFull': // 満タンのお知らせ: 上がるきらきら＋響き
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.35, { type: 'triangle', vol: 0.2, delay: i * 0.07 }));
      tone(1047, 1047, 0.9, { type: 'sine', vol: 0.12, delay: 0.4 });
      break;
    case 'leak': tone(220, 80, 0.35, { type: 'sawtooth', vol: 0.3 }); break;
    case 'towerWarn': [880, 880].forEach((f, i) => tone(f, f, 0.1, { type: 'square', vol: 0.12, delay: i * 0.15 })); break;
    case 'towerBreak': noise(0.4, { vol: 0.5, f0: 1500, f1: 100 }); tone(200, 50, 0.4, { type: 'sawtooth', vol: 0.3 }); break;
    case 'towerHit': if (throttle('thit', 120)) tone(160, 100, 0.06, { type: 'square', vol: 0.05 }); break;
    case 'repairStart': tone(300, 200, 0.1, { type: 'square', vol: 0.1 }); break;
    case 'repair': [440, 660, 880].forEach((f, i) => tone(f, f, 0.12, { type: 'triangle', vol: 0.15, delay: i * 0.06 })); break;
    case 'place': tone(500, 800, 0.1, { type: 'square', vol: 0.08 }); break;
  }
}
