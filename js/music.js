// 曲データの読み取り（音は出さない。Nodeでテストできる）。曲の中身は config.js の BGM_TRACKS
export const midiFreq = m => 440 * Math.pow(2, (m - 69) / 12);

// "0 . - 7+10" のような文字列 → ステップごとの { notes:[半音...], len:ステップ数 } または null
export function parseNotes(str) {
  const toks = str.trim().split(/\s+/), out = [];
  let last = null;
  for (const t of toks) {
    if (t === '-') { if (last) last.len++; out.push(null); continue; }
    if (t === '.') { out.push(null); last = null; continue; }
    const notes = t.split('+').map(Number);
    if (notes.some(n => !Number.isFinite(n))) throw new Error(`曲データの音が読めない: ${t}`);
    last = { notes, len: 1 }; out.push(last);
  }
  return out;
}

// 曲全体を読む。steps=ループの長さ(ステップ)、stepSec=1ステップの秒数
export function parseTrack(def) {
  const stepSec = 60 / def.bpm / def.spb, barSteps = 4 * def.spb;
  const parts = def.parts.map(p => ({ ...p, steps: parseNotes(p.notes) }));
  const drums = def.drums ? def.drums.trim().split(/\s+/) : null;
  const steps = parts[0].steps.length;
  for (const p of parts) if (p.steps.length !== steps) throw new Error(`パートの長さがそろっていない: ${p.steps.length} と ${steps}`);
  if (drums && drums.length !== steps) throw new Error(`ドラムの長さがそろっていない: ${drums.length} と ${steps}`);
  if (steps % barSteps) throw new Error('小節の長さで割り切れない');
  return { ...def, stepSec, barSteps, steps, parts, drums };
}
