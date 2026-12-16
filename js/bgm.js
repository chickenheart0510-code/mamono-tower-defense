// BGM。Web Audioでその場で合成して、音符を少し先まで予約して流す（音声ファイルなし）。
// 曲の切り替えは、前の曲をゆっくり小さくしながら次の曲をゆっくり大きくする。
// 音量は効果音と同じ master を通る（ミュートも一緒に効く）。ロジックには依存しない。
import { BGM, BGM_TRACKS } from './config.js';
import { parseTrack, midiFreq } from './music.js';
import { audio, isMuted } from './sound.js';

const parsed = {};
const get = name => parsed[name] || (parsed[name] = parseTrack(BGM_TRACKS[name]));
let desired = null, cur = null, noiseBuf = null, bus = null;
const olds = new Set();

export const current = () => (cur ? cur.name : null);
export function play(name) { desired = name && BGM_TRACKS[name] ? name : null; }

function bgmBus(a) { // BGM全体の音量。効果音の master につなぐ
  if (!bus || bus.ac !== a.ac) { const g = a.ac.createGain(); g.gain.value = BGM.volume; g.connect(a.out); bus = { ac: a.ac, g }; }
  return bus.g;
}
function noiseBuffer(ac) { // 1秒の白色雑音を1つだけ作って使い回す（ハット・スネア用）
  if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function startTrack(a, name) {
  const { ac } = a, t0 = ac.currentTime, T = get(name);
  const g = ac.createGain(); g.gain.value = 0.0001; g.connect(bgmBus(a));
  const delay = cur ? BGM.overlap : 0; // 前の曲が小さくなり始めてから、すこし遅れて次の曲が入ってくる
  g.gain.setValueAtTime(0.0001, t0 + delay); g.gain.linearRampToValueAtTime(T.vol, t0 + delay + BGM.fadeIn);
  const filters = T.parts.map(p => { if (!p.lp) return g; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.lp; f.connect(g); return f; });
  const hat = ac.createBiquadFilter(); hat.type = 'highpass'; hat.frequency.value = 7000; hat.connect(g);
  const snr = ac.createBiquadFilter(); snr.type = 'bandpass'; snr.frequency.value = 1900; snr.Q.value = 0.7; snr.connect(g);
  if (cur) fadeOut(cur, t0);
  cur = { name, T, g, filters, hat, snr, step: 0, nextT: t0 + delay + 0.08, ac };
}
function fadeOut(tr, t0) {
  tr.stopping = true;
  tr.g.gain.cancelScheduledValues(t0); tr.g.gain.setValueAtTime(Math.max(0.0001, tr.g.gain.value), t0);
  tr.g.gain.linearRampToValueAtTime(0.0001, t0 + BGM.fadeOut);
  olds.add(tr);
  setTimeout(() => { olds.delete(tr); try { tr.g.disconnect(); tr.hat.disconnect(); tr.snr.disconnect(); tr.filters.forEach(f => f.disconnect()); } catch (e) { /* ignore */ } }, (BGM.fadeOut + BGM.ahead + 0.6) * 1000);
}

function osc(ac, dest, T, p, freq, t, dur) {
  const o = ac.createOscillator(), e = ac.createGain();
  o.type = p.w; o.frequency.value = freq;
  const a = p.a ?? 0.012, peak = p.v * 0.5, end = p.ring ? t + p.ring : t + Math.max(a + 0.03, dur * (p.g ?? 0.9));
  e.gain.setValueAtTime(0.0001, t);
  e.gain.linearRampToValueAtTime(peak, t + a);
  if (p.ring) e.gain.exponentialRampToValueAtTime(0.0001, end); // 鳴ってすっと消える（オルゴール・ハープ風）
  else { e.gain.setValueAtTime(peak, end); e.gain.linearRampToValueAtTime(0.0001, end + 0.07); }
  o.connect(e); e.connect(dest);
  o.start(t); o.stop(end + 0.1);
}
function noiseHit(ac, dest, vol, t, dur) {
  const s = ac.createBufferSource(), e = ac.createGain();
  s.buffer = noiseBuffer(ac);
  e.gain.setValueAtTime(vol, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(e); e.connect(dest); s.start(t, Math.random() * 0.8, dur + 0.02);
}
function drum(tr, ch, t) {
  const { ac, T } = tr, v = T.drumVol;
  if (ch === 'k' || ch === 'K') { // バス: 低い音がすっと下がる
    const o = ac.createOscillator(), e = ac.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    e.gain.setValueAtTime(0.55 * v, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    o.connect(e); e.connect(tr.g); o.start(t); o.stop(t + 0.2);
  }
  if (ch === 's' || ch === 'S') noiseHit(ac, tr.snr, (ch === 'S' ? 0.5 : 0.3) * v, t, 0.13);
  if (ch === 'h' || ch === 'K' || ch === 'S') noiseHit(ac, tr.hat, 0.16 * v, t, 0.04);
}

function scheduleStep(tr, i, t, muted) {
  if (muted) return; // ミュート中は音を作らない（軽くする）。時計だけ進める
  const { ac, T } = tr;
  T.parts.forEach((p, pi) => {
    const n = p.steps[i];
    if (!n) return;
    const dur = n.len * T.stepSec;
    for (const m of n.notes) osc(ac, tr.filters[pi], T, p, midiFreq(T.root + (p.sh || 0) + m), t, dur);
  });
  if (T.drums && T.drums[i] !== '.') drum(tr, T.drums[i], t);
}

function tick() {
  const a = audio();
  if (!a) return;
  if (desired !== (cur && !cur.stopping ? cur.name : null)) {
    if (desired) startTrack(a, desired);
    else if (cur) { fadeOut(cur, a.ac.currentTime); cur = null; }
  }
  if (!cur || cur.stopping) return;
  const now = a.ac.currentTime, muted = isMuted();
  if (cur.nextT < now - 0.25) cur.nextT = now + 0.05; // タブを閉じていた等で遅れたときは、取り戻そうとせず今から
  while (cur.nextT < now + BGM.ahead) {
    scheduleStep(cur, cur.step % cur.T.steps, cur.nextT, muted);
    cur.step++; cur.nextT += cur.T.stepSec;
  }
}
setInterval(tick, BGM.tick);
