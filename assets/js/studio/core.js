/* ClipMint Studio core logic — pure functions, no DOM. Imported by the
   browser app and by the Node unit tests. The loudness/silence helpers are
   adapted from CutMint's core.js (same fleet engine); the moment scoring,
   script timing, karaoke captions, crop geometry and hook helpers are
   Studio's own. Everything here is deterministic and testable. */

export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
export function round3(v) { return Math.round(v * 1000) / 1000; }

export function fmtTime(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
export function fmtClock(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = Math.floor(t - m * 60);
  return m + ':' + String(s).padStart(2, '0');
}
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- Loudness / silence (adapted from CutMint core.js) ---------- */
export function loudnessWindows(samples, sampleRate, winSec = 0.05) {
  const win = Math.max(1, Math.round(sampleRate * winSec));
  const out = [];
  for (let i = 0; i < samples.length; i += win) {
    let sum = 0, n = 0;
    const end = Math.min(samples.length, i + win);
    for (let j = i; j < end; j++) { sum += samples[j] * samples[j]; n++; }
    const rms = n ? Math.sqrt(sum / n) : 0;
    out.push({ t: i / sampleRate, db: rms <= 1e-7 ? -80 : 20 * Math.log10(rms) });
  }
  return out;
}

export function silentRegions(windows, thresholdDb = -45, minSec = 0.35) {
  const regions = [];
  let start = null, lastT = 0;
  const winSec = windows.length > 1 ? windows[1].t - windows[0].t : 0.05;
  for (const w of windows) {
    if (w.db < thresholdDb) { if (start === null) start = w.t; lastT = w.t; }
    else {
      if (start !== null && lastT + winSec - start >= minSec) regions.push({ start, end: lastT + winSec });
      start = null;
    }
  }
  if (start !== null && lastT + winSec - start >= minSec) regions.push({ start, end: lastT + winSec });
  return regions;
}

export function silenceFraction(regions, a, b) {
  if (b <= a) return 0;
  let covered = 0;
  for (const r of regions) {
    const s = Math.max(a, r.start), e = Math.min(b, r.end);
    if (e > s) covered += e - s;
  }
  return clamp(covered / (b - a), 0, 1);
}

export function meanDb(windows, a, b) {
  let sum = 0, n = 0;
  for (const w of windows) if (w.t >= a && w.t < b) { sum += Math.pow(10, w.db / 10); n++; }
  if (!n) return -80;
  return 10 * Math.log10(sum / n);
}

export function percentileDb(windows, a, b, p = 0.9) {
  const vals = [];
  for (const w of windows) if (w.t >= a && w.t < b) vals.push(w.db);
  if (!vals.length) return -80;
  vals.sort((x, y) => x - y);
  return vals[Math.min(vals.length - 1, Math.floor(p * vals.length))];
}

export function meanMotion(motion, a, b) {
  let sum = 0, n = 0;
  for (const m of motion) if (m.t >= a && m.t < b) { sum += m.v; n++; }
  return n ? sum / n : null;
}

/* ---------- Scene changes ----------
   Motion samples are tiny-frame diffs (CutMint sampling): still frames sit
   near 0–3, ordinary movement ~4–18, a hard cut spikes far higher. A sample
   counts as a scene change when it clears an absolute floor AND dwarfs the
   clip's median motion. Returns scene start times (seconds). */
export function sceneChanges(motion, floor = 22, medianMult = 2.5, minGap = 1) {
  if (!motion || motion.length < 3) return [];
  const vals = motion.map(m => m.v).sort((x, y) => x - y);
  const median = vals[Math.floor(vals.length / 2)] || 0;
  const thresh = Math.max(floor, median * medianMult);
  const out = [];
  for (const m of motion) {
    if (m.v >= thresh && (out.length === 0 || m.t - out[out.length - 1] >= minGap)) out.push(round3(m.t));
  }
  return out;
}

/* ---------- Moment scoring ----------
   analysis: { duration, windows, silences, motion, scenes, hasAudio }
   A candidate window is scored on loudness (mean + peaks), motion, scene
   density and a "hook" term (how strong its first 2 seconds are), with a
   hard penalty for silence. Scores are 0..1 and comparable across windows.
   scoreComponents exposes the individual terms so the UI can show the
   visitor WHY a moment scored as it did — the real components, honestly
   labelled, never a "virality" number. */
export function scoreComponents(analysis, a, b) {
  const { windows = [], silences = [], motion = [], scenes = [], hasAudio = true } = analysis || {};
  const len = b - a;
  if (len <= 0) return { loudness: 0, peak: 0, motion: 0, hook: 0, scenes: 0, silence: 0, score: 0 };
  let loudScore = 0.45, peakScore = 0.45, hookAudio = 0.45;
  if (hasAudio && windows.length) {
    loudScore = clamp((meanDb(windows, a, b) + 55) / 40, 0, 1);          // -55..-15 dB
    peakScore = clamp((percentileDb(windows, a, b, 0.9) + 45) / 35, 0, 1); // -45..-10 dB
    hookAudio = clamp((meanDb(windows, a, Math.min(b, a + 2)) + 50) / 35, 0, 1);
  }
  const mm = meanMotion(motion, a, b);
  const motionScore = mm === null ? 0.3 : clamp(mm / 24, 0, 1);
  const mh = meanMotion(motion, a, Math.min(b, a + 2));
  const hookMotion = mh === null ? 0.3 : clamp(mh / 24, 0, 1);
  const scenesIn = scenes.filter(t => t >= a && t < b).length;
  const sceneScore = clamp(scenesIn / Math.max(2, len / 12), 0, 1);
  const hookScene = scenes.some(t => t >= a && t < a + 1.5) ? 1 : 0;
  const hookScore = clamp(0.5 * hookAudio + 0.3 * hookMotion + 0.2 * hookScene, 0, 1);
  const sil = hasAudio ? silenceFraction(silences, a, b) : 0;
  const score = 0.30 * loudScore + 0.15 * peakScore + 0.25 * motionScore
              + 0.10 * sceneScore + 0.20 * hookScore - 0.50 * sil;
  return {
    loudness: round3(loudScore), peak: round3(peakScore), motion: round3(motionScore),
    hook: round3(hookScore), scenes: round3(sceneScore), silence: round3(sil),
    score: round3(clamp(score, 0, 1))
  };
}

export function scoreWindow(analysis, a, b) {
  return scoreComponents(analysis, a, b).score;
}

/* ---------- Silent-edge trim for candidate windows ----------
   A grid window can straddle a silent span: dead air at its head or
   tail. Using the analysis's silence regions, pull each edge in to the
   silence boundary — but only when real content survives: if trimming
   would leave less than minLen seconds (the 30s Shorts floor), the
   window is mostly dead air at its edges and is rejected outright
   (ok:false) rather than offered as-is. A sub-half-second nibble is
   not worth moving an edge for and leaves the window untouched. */
export function trimSilentEdges(analysis, a, b, minLen = 30) {
  const silences = (analysis && analysis.silences) || [];
  let s = a, e = b;
  for (const r of silences) {
    if (r.start <= s && r.end > s) s = Math.max(s, Math.min(r.end, b));
    if (r.start < e && r.end >= e) e = Math.min(e, Math.max(r.start, a));
  }
  s = round3(s); e = round3(e);
  if ((s - a) + (b - e) < 0.5) return { start: a, end: b, trimmed: false, ok: true };
  if (e - s < minLen - 1e-9) return { start: a, end: b, trimmed: true, ok: false };
  return { start: s, end: e, trimmed: true, ok: true };
}

/* Rank candidate windows (30–60s, the Shorts promise) and choose the set
   of `count` non-overlapping windows with the highest TOTAL score —
   weighted interval scheduling, so one sprawling pick cannot strand the
   remaining slots in dead air. Before scoring, every grid window has
   its silent head/tail trimmed to the silence boundary
   (trimSilentEdges); a window that trimming would gut is dropped, so
   a half-silent straddler is never offered as-is. A video shorter than
   30s yields the whole video as its single moment. Picks after the
   first must clear a quality floor (0.30) — one strong moment beats
   three weak ones. Every pick carries its score components (`parts`)
   so the UI can show honest reasons for the score. */
export function pickMoments(analysis, count = 3) {
  const duration = analysis.duration || 0;
  if (duration < 3) return [];
  if (duration < 30) {
    const end = round3(duration);
    return [{ start: 0, end, score: scoreWindow(analysis, 0, duration), parts: scoreComponents(analysis, 0, duration), rank: 1 }];
  }
  let lens = [60, 45, 30].filter(l => l <= duration);
  if (duration <= 75) lens.push(Math.min(60, Math.floor(duration)));
  lens = [...new Set(lens)];
  const cands = [];
  const seen = new Set();
  for (const len of lens) {
    for (let a = 0; a + len <= duration + 1e-6; a += 2) {
      const tr = trimSilentEdges(analysis, round3(a), round3(a + len));
      if (!tr.ok) continue;
      const key = tr.start + ':' + tr.end;
      if (seen.has(key)) continue;   // trimming can collapse neighbours into one window
      seen.add(key);
      cands.push({ start: tr.start, end: tr.end, score: scoreWindow(analysis, tr.start, tr.end), parts: scoreComponents(analysis, tr.start, tr.end) });
    }
  }
  cands.sort((x, y) => x.end - y.end || x.start - y.start);
  const n = cands.length;
  // p[i] = number of candidates (from the front) compatible with candidate i
  const p = new Array(n);
  for (let i = 0; i < n; i++) {
    let lo = 0, hi = i;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cands[mid].end <= cands[i].start) lo = mid + 1; else hi = mid; }
    p[i] = lo;
  }
  // dp[k][i] = best total score using the first i candidates with ≤k picks
  const K = Math.max(1, count);
  const dp = Array.from({ length: K + 1 }, () => new Float64Array(n + 1));
  for (let k = 1; k <= K; k++) {
    for (let i = 1; i <= n; i++) {
      const take = cands[i - 1].score + dp[k - 1][p[i - 1]];
      dp[k][i] = Math.max(dp[k][i - 1], take);
    }
  }
  const picked = [];
  let i = n, k = K;
  while (i > 0 && k > 0) {
    if (dp[k][i] === dp[k][i - 1]) { i--; continue; }
    picked.push(cands[i - 1]);
    i = p[i - 1]; k--;
  }
  picked.sort((x, y) => y.score - x.score);
  const strong = picked.filter((p2, idx) => idx === 0 || p2.score >= 0.3);
  return strong.map((p2, idx) => ({ ...p2, rank: idx + 1 }));
}

/* ---------- Captions: script → timed word-by-word cues ----------
   The script is chunked into caption lines (≤5 words, ≤40 chars, broken on
   sentence/line boundaries first). Words are timed across [start, end]
   weighted by character length, which tracks real speech pacing closely
   enough for burned captions. Returns chunks plus one event per word —
   an event displays its chunk with that word highlighted. */
export function chunkScript(text) {
  const chunks = [];
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  for (const line of lines) {
    const sentences = line.split(/(?<=[.!?…])\s+/);
    for (const s of sentences) {
      const words = s.trim().split(/\s+/).filter(Boolean);
      let cur = [];
      const flush = () => { if (cur.length) { chunks.push(cur); cur = []; } };
      for (const w of words) {
        const joined = [...cur, w].join(' ');
        if (cur.length && (cur.length >= 5 || joined.length > 40)) flush();
        cur.push(w);
      }
      flush();
    }
  }
  return chunks;
}

export function buildCaptions(text, start, end) {
  const wordChunks = chunkScript(text);
  const totalWeight = wordChunks.flat().reduce((a, w) => a + w.length + 1, 0);
  const dur = Math.max(0.1, end - start);
  const chunks = [];
  const events = [];
  let t = start;
  wordChunks.forEach((words, ci) => {
    const chunkStart = t;
    const timed = words.map(w => {
      const wDur = dur * (w.length + 1) / totalWeight;
      const tw = { w, start: round3(t), end: round3(t + wDur) };
      t += wDur;
      return tw;
    });
    const chunk = { start: round3(chunkStart), end: round3(t), text: words.join(' '), words: timed };
    chunks.push(chunk);
    timed.forEach((tw, wi) => events.push({ start: tw.start, end: tw.end, chunk: ci, wordIndex: wi }));
  });
  if (chunks.length) chunks[chunks.length - 1].end = round3(end);
  if (events.length) events[events.length - 1].end = round3(end);
  return { chunks, events };
}

/* Phrase-timed captions (speech recognition results): each phrase gets the
   same chunking/timing treatment inside its own [start, end] window. */
export function buildCaptionsFromPhrases(phrases) {
  const chunks = [], events = [];
  for (const p of phrases) {
    if (!p.text || !p.text.trim() || p.end <= p.start) continue;
    const sub = buildCaptions(p.text, p.start, p.end);
    const off = chunks.length;
    for (const c of sub.chunks) chunks.push(c);
    for (const e of sub.events) events.push({ ...e, chunk: e.chunk + off });
  }
  return { chunks, events };
}

/* ---------- ASS subtitle rendering (reference implementation) ----------
   NOTE: the export path does NOT use this — the pinned @ffmpeg/core
   wasm ships no fonts, so libass renders nothing there and captions
   are burned in as PNG overlays instead (see studio.js renderShort).
   This renderer is kept as the tested reference for the caption
   presets' parameters (size / alignment / margin / highlight), which
   the PNG path mirrors. PlayRes is the export frame (720×1280). One
   Dialogue event per word: the chunk is shown with the spoken word
   in ClipMint violet. */
export function assEscape(s) { return String(s).replace(/\n/g, '\\N').replace(/[{}\\]/g, ''); }
const ASS_VIOLET = '&H00ED3A7C'; // #7C3AED in AABBGGRR
const ASS_WHITE = '&H00FFFFFF';
export function captionsToAss(captions, style = {}) {
  const size = style.size || 46;
  const alignment = [1, 2, 3, 4, 5, 6, 7, 8, 9].includes(style.alignment) ? style.alignment : 2;
  const marginV = Math.max(0, Math.round(style.marginV != null ? style.marginV : 170));
  const highlight = style.highlight !== false;
  const assT = (t) => {
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = (t % 60);
    return `${h}:${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
  };
  let out = `[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: CM,Arial,${size},${ASS_WHITE},&H000000FF,&H00000000,&H7D000000,-1,0,0,0,100,100,0,0,3,1.5,0,${alignment},30,30,${marginV},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  for (const ev of captions.events) {
    const chunk = captions.chunks[ev.chunk];
    if (!chunk) continue;
    const relStart = Math.max(0, ev.start - (captions.offset || 0));
    const relEnd = Math.max(relStart + 0.05, ev.end - (captions.offset || 0));
    const text = highlight
      ? chunk.words.map((tw, i) =>
          i === ev.wordIndex ? `{\\1c${ASS_VIOLET}}${assEscape(tw.w)}{\\1c${ASS_WHITE}}` : assEscape(tw.w)
        ).join(' ')
      : assEscape(chunk.text);
    out += `Dialogue: 0,${assT(relStart)},${assT(relEnd)},CM,,0,0,0,,${text}\n`;
  }
  return out;
}

/* ---------- 9:16 crop geometry ----------
   Largest 9:16 window inside the source at the given zoom, positioned by
   pan (0..1 on each axis). All values even-rounded for libx264. Shared by
   the ffmpeg crop filter and the CSS preview so they always agree. */
export function cropGeometry(srcW, srcH, panX = 0.5, panY = 0.5, zoom = 1) {
  const target = 9 / 16;
  let w = Math.min(srcW, srcH * target);
  let h = w / target;
  if (h > srcH) { h = srcH; w = h * target; }
  w /= Math.max(1, zoom); h /= Math.max(1, zoom);
  const even = (v) => Math.max(16, Math.floor(v / 2) * 2);
  w = even(w); h = even(h);
  const x = Math.round(clamp(panX, 0, 1) * (srcW - w) / 2) * 2;
  const y = Math.round(clamp(panY, 0, 1) * (srcH - h) / 2) * 2;
  return { w, h, x: clamp(x, 0, srcW - w), y: clamp(y, 0, srcH - h) };
}

/* ---------- Hook line ----------
   Default hook text from the video's own title: tightened to a punchy
   first-2-seconds line (≤ 8 words / 64 chars), user-editable in the UI. */
export function hookFromTitle(title) {
  const t = String(title || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const words = t.split(' ');
  let hook = words.slice(0, 8).join(' ');
  if (words.length > 8 || hook.length > 64) {
    while (hook.length > 64 && hook.includes(' ')) hook = hook.slice(0, hook.lastIndexOf(' '));
    hook = hook.replace(/[\s,;:.!?-]+$/, '') + '…';
  }
  return hook;
}
