/* ClipMint Studio — Beyond-Winners Wave A pure logic (no DOM):
   caption style presets, waveform peaks for the silence map, the
   silence-edge trim maths, and the batch-export queue. Imported by the
   browser app and by the Node unit tests. Everything here runs on the
   visitor's own file, decoded on their own device — nothing is uploaded
   and nothing is faked: when audio cannot be decoded the app hides the
   waveform strip instead of drawing one. */
import { clamp, round3 } from './core.js';

/* ---------- Caption style presets ----------
   Each preset is a set of REAL rendering parameters consumed by both
   caption engines: the libass burn-in (core.captionsToAss) and the PNG
   fallback (studio.captionPng), plus the live preview overlay.
   alignment is the ASS numpad alignment: 2 = bottom-centre,
   8 = top-centre, 5 = dead centre. highlight=false renders every word
   in plain white (no karaoke colour sweep). */
export const CAPTION_PRESETS = [
  { id: 'bold-bottom', name: 'Bold Bottom', size: 46, alignment: 2, marginV: 170, highlight: true, previewPos: 'bottom', previewScale: 1 },
  { id: 'karaoke', name: 'Karaoke Highlight', size: 56, alignment: 2, marginV: 210, highlight: true, previewPos: 'bottom', previewScale: 1.2 },
  { id: 'clean-top', name: 'Clean Top', size: 40, alignment: 8, marginV: 110, highlight: false, previewPos: 'top', previewScale: 0.88 },
  { id: 'big-centre', name: 'Big Centre', size: 64, alignment: 5, marginV: 0, highlight: true, previewPos: 'centre', previewScale: 1.4 }
];
export const DEFAULT_PRESET_ID = 'bold-bottom';

export function getCaptionPreset(id) {
  return CAPTION_PRESETS.find(p => p.id === id) || CAPTION_PRESETS[0];
}

/* The style object core.captionsToAss understands. */
export function presetAssStyle(preset) {
  const p = preset || CAPTION_PRESETS[0];
  return { size: p.size, alignment: p.alignment, marginV: p.marginV, highlight: p.highlight };
}

/* ---------- Waveform peaks ----------
   Reduce a PCM channel to `buckets` peak amplitudes (0..1) for drawing.
   Peaks are normalised against the loudest bucket so quiet-but-real
   audio still draws a visible shape; an all-silent buffer stays flat. */
export function waveformPeaks(pcm, buckets = 240) {
  const n = Math.max(1, Math.floor(buckets));
  const peaks = new Array(n).fill(0);
  if (!pcm || !pcm.length) return peaks;
  const per = pcm.length / n;
  let max = 0;
  for (let b = 0; b < n; b++) {
    const a = Math.floor(b * per), z = Math.max(a + 1, Math.floor((b + 1) * per));
    let peak = 0;
    for (let i = a; i < z && i < pcm.length; i++) { const v = Math.abs(pcm[i]); if (v > peak) peak = v; }
    peaks[b] = peak;
    if (peak > max) max = peak;
  }
  if (max > 0) for (let b = 0; b < n; b++) peaks[b] = Math.round((peaks[b] / max) * 1000) / 1000;
  return peaks;
}

/* ---------- Silence-edge trim ----------
   Clicking a shaded (silent) span on the waveform trims the SELECTED
   moment's edge to the silence boundary — and only an edge: a silent
   span that covers the moment's start pushes the start to the span's
   end (dead air before the first word is cut); a span that covers the
   end pulls the end back to the span's start. A span in the middle or
   outside the moment changes nothing — the caller says so honestly.
   The moment always keeps at least minLen seconds. */
export function silenceTrim(silences, start, end, minLen = 1) {
  let s = start, e = end, changed = false;
  for (const r of (silences || [])) {
    if (r.start <= s && r.end > s && r.end < e - minLen + 1e-9) {
      // span covers the start edge (and does not swallow the moment)
      if (r.end - s > 0.05 && e - r.end >= minLen) { s = r.end; changed = true; }
    }
    if (r.start < e && r.end >= e) {
      if (e - r.start > 0.05 && r.start - s >= minLen) { e = r.start; changed = true; }
    }
  }
  return { start: round3(s), end: round3(e), changed };
}

/* Which silent span (if any) contains time t? Used by the waveform
   click handler to turn a click x-position into a trim offer. */
export function silenceAt(silences, t) {
  for (const r of (silences || [])) if (t >= r.start && t < r.end) return r;
  return null;
}

/* ---------- Batch export queue ----------
   Renders items strictly one after another, in order. A failed item
   does not kill the queue — it is reported in the results and the next
   item still renders. onItem(index, total, item, phase) reports
   'start' | 'done' | 'error' so the UI can show per-item progress. */
export async function runBatch(items, renderOne, onItem) {
  const results = [];
  const list = Array.isArray(items) ? items : [];
  for (let i = 0; i < list.length; i++) {
    if (onItem) onItem(i, list.length, list[i], 'start');
    try {
      const value = await renderOne(list[i], i);
      results.push({ item: list[i], ok: true, value });
      if (onItem) onItem(i, list.length, list[i], 'done');
    } catch (err) {
      results.push({ item: list[i], ok: false, error: err && err.message ? err.message : String(err) });
      if (onItem) onItem(i, list.length, list[i], 'error');
    }
  }
  return results;
}

export { clamp };
