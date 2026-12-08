/* ClipMint Studio FFmpeg argument builders — pure functions (no DOM, no
   wasm). The browser export feeds these exact arrays to FFmpeg.wasm; the
   Node/headless proofs run the same arrays through system ffmpeg. */
import { clamp } from './core.js';

export const OUT_W = 720, OUT_H = 1280;

/* Extract-audio args for analysis: mono 16 kHz WAV, capped for speed.
   (Same shape as CutMint's extractAudioArgs.) */
export function extractAudioArgs(srcName, outName, capSec = 3600) {
  return ['-i', srcName, '-vn', '-ac', '1', '-ar', '16000', '-t', String(capSec), outName];
}

/* Args to render ONE Short.
   opts: {
     srcName, outName, start, dur,
     crop: {w,h,x,y},                 // from core.cropGeometry
     hasAudio,                        // false → a silent track is generated
     hookPng | null,                  // full-frame PNG shown for the first 2s
     captionPngs: [{name,start,end}]  // caption burn-in: per-word PNG overlays
   }
   There is deliberately NO libass/subtitles option: the pinned
   @ffmpeg/core wasm ships no fonts, so its `subtitles` filter renders
   nothing while reporting success — captions silently vanished from
   exports (Phase-1 review). PNG overlays are drawn by the app itself,
   so they cannot silently no-op.
   Input order is fixed: 0 = source, then hook PNG, then caption PNGs,
   then (only when !hasAudio) a lavfi silent-audio input. */
export function shortArgs(o) {
  const outW = o.outW || OUT_W, outH = o.outH || OUT_H;   // 720×1280 default; 1080×1920 quality option
  const args = ['-ss', String(round3s(o.start)), '-i', o.srcName];
  let hookIdx = -1;
  const capIdx = [];
  if (o.hookPng) { hookIdx = args.filter(a => a === '-i').length; args.push('-i', o.hookPng); }
  for (const p of (o.captionPngs || [])) { capIdx.push(args.filter(a => a === '-i').length); args.push('-i', p.name); }
  let silentIdx = -1;
  if (!o.hasAudio) {
    silentIdx = args.filter(a => a === '-i').length;
    args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
  }
  const c = o.crop;
  const fc = [`[0:v]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${outW}:${outH},setsar=1,fps=30,format=yuv420p[v0]`];
  let v = '[v0]';
  if (hookIdx >= 0) { fc.push(`${v}[${hookIdx}:v]overlay=0:0:enable='between(t,0,2)'[vhook]`); v = '[vhook]'; }
  (o.captionPngs || []).forEach((p, i) => {
    const out = `[vcap${i}]`;
    fc.push(`${v}[${capIdx[i]}:v]overlay=0:0:enable='between(t,${round3s(p.start)},${round3s(p.end)})'${out}`);
    v = out;
  });
  if (o.hasAudio) fc.push('[0:a]aresample=48000,aformat=channel_layouts=stereo[aout]');
  args.push('-filter_complex', fc.join(';'), '-map', v, '-map', o.hasAudio ? '[aout]' : `${silentIdx}:a`);
  args.push('-t', String(round3s(o.dur)),
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
            '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', o.outName);
  return args;
}

function round3s(v) { return Math.round(clamp(v, 0, 1e9) * 1000) / 1000; }
