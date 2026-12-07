/* ClipMint Studio media analysis (browser side) — adapted from CutMint's
   analysis.js. Audio: the file's audio is extracted with FFmpeg.wasm to a
   small mono WAV, decoded, and turned into loudness windows + silence
   regions. Motion + scene changes: frames sampled on a tiny canvas from
   the local object URL. The video file never leaves the device. */
import { loudnessWindows, silentRegions, sceneChanges } from './core.js';
import { waveformPeaks } from './beyond.js';
import * as ffw from './ffwrap.js';
import { extractAudioArgs } from './ffargs.js';

let actx = null;
function audioCtx() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); return actx; }

async function decodePcm(arrayBuffer) {
  const buf = await audioCtx().decodeAudioData(arrayBuffer.slice(0));
  const ch0 = buf.getChannelData(0);
  if (buf.numberOfChannels > 1) {
    const ch1 = buf.getChannelData(1);
    const mix = new Float32Array(ch0.length);
    for (let i = 0; i < ch0.length; i++) mix[i] = (ch0[i] + ch1[i]) / 2;
    return { pcm: mix, sampleRate: buf.sampleRate, duration: buf.duration };
  }
  return { pcm: ch0, sampleRate: buf.sampleRate, duration: buf.duration };
}

const tick = () => new Promise(r => setTimeout(r, 0));

function seekTo(video, t) {
  return new Promise(res => {
    let done = false;
    const fin = () => { if (!done) { done = true; res(); } };
    video.onseeked = fin;
    setTimeout(fin, 1500);
    try { video.currentTime = t; } catch (e) { fin(); }
  });
}

/* Step a muted video through the file, diffing tiny 64×36 frames.
   Returns [{t, v}] — v is the mean absolute frame diff (0..255 scale). */
export async function sampleMotion(url, duration, onFrac) {
  const step = Math.min(4, Math.max(0.5, duration / 240));
  const N = Math.max(6, Math.floor(duration / step));
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 36;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const motion = [];
  try {
    await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = () => rej(new Error('metadata')); setTimeout(res, 4000); });
    let prev = null;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) * (duration / N);
      await seekTo(video, Math.min(t, Math.max(0, duration - 0.05)));
      try {
        ctx.drawImage(video, 0, 0, 64, 36);
        const d = ctx.getImageData(0, 0, 64, 36).data;
        const gray = new Float32Array(64 * 36);
        for (let p = 0, j = 0; p < d.length; p += 4, j++) gray[j] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        let v = 0;
        if (prev) { let s = 0; for (let j = 0; j < gray.length; j++) s += Math.abs(gray[j] - prev[j]); v = s / gray.length; }
        motion.push({ t: Math.round(t * 100) / 100, v: Math.round(v * 100) / 100 });
        prev = gray;
      } catch (e) { motion.push({ t: Math.round(t * 100) / 100, v: 8 }); }
      if (onFrac && i % 6 === 5) { onFrac(i / N); await tick(); }
    }
  } finally { video.removeAttribute('src'); video.load(); }
  return motion;
}

/* Grab one frame at time t, cropped by geometry g ({w,h,x,y} in source
   pixels), drawn to an outW×outH canvas. Used for candidate thumbnails
   and the Save-thumbnail export. */
export async function grabFrame(url, t, g, outW = 216, outH = 384) {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
  const canvas = document.createElement('canvas');
  canvas.width = outW; canvas.height = outH;
  const ctx = canvas.getContext('2d');
  try {
    await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = () => rej(new Error('metadata')); setTimeout(res, 4000); });
    await seekTo(video, t);
    ctx.drawImage(video, g.x, g.y, g.w, g.h, 0, 0, outW, outH);
    return canvas;
  } finally { video.removeAttribute('src'); video.load(); }
}

/* Waveform + silence map straight from the picked file (Wave A).
   Decodes the file's audio with WebAudio — no FFmpeg, no upload — and
   returns per-bucket peaks plus the silent spans, or null when the
   browser cannot decode the audio (no audio track, unsupported codec).
   The caller hides the strip on null: no fake waveform, ever. */
export async function decodeFileWaveform(file, buckets = 240) {
  try {
    const pcmInfo = await decodePcm(await file.arrayBuffer());
    if (!pcmInfo.pcm || !pcmInfo.pcm.length) return null;
    const windows = loudnessWindows(pcmInfo.pcm, pcmInfo.sampleRate, 0.05);
    return {
      peaks: waveformPeaks(pcmInfo.pcm, buckets),
      silences: silentRegions(windows, -45, 0.35),
      duration: pcmInfo.duration
    };
  } catch (e) { return null; }
}

/* Full analysis for one uploaded file.
   The file is written into the FFmpeg FS as srcName and LEFT there —
   export reuses it (the caller deletes it when a new file arrives).
   onStep(frac, label) reports progress. */
export async function analyseVideo({ file, url, duration, srcName }, onStep) {
  const result = { duration, windows: [], silences: [], motion: [], scenes: [], hasAudio: false, complete: false };
  const step = (f, l) => { if (onStep) onStep(f, l); };

  step(0.05, 'Reading audio…');
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    await ffw.writeFile(srcName, data);
    const wav = 'studio-an.wav';
    try {
      await ffw.exec(extractAudioArgs(srcName, wav));
      const wavData = await ffw.readFile(wav);
      const pcmInfo = await decodePcm(wavData.buffer);
      result.hasAudio = true;
      result.windows = loudnessWindows(pcmInfo.pcm, pcmInfo.sampleRate, 0.05);
      result.silences = silentRegions(result.windows, -45, 0.35);
    } catch (e) {
      result.hasAudio = false; // no audio stream (or unreadable): motion-only scoring
    } finally { ffw.deleteFile(wav); }
  } catch (e) {
    if (e.message === 'cancelled') throw e;
    // analysis is best-effort: scoring falls back to motion-only
  }

  step(0.45, 'Watching the picture…');
  try {
    result.motion = await sampleMotion(url, duration, f => step(0.45 + 0.5 * f, 'Watching the picture…'));
    result.scenes = sceneChanges(result.motion);
  } catch (e) { if (e.message === 'cancelled') throw e; result.motion = []; }
  result.complete = true;
  step(1, 'Analysis complete.');
  return result;
}
