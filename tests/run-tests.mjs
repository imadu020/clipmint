/* ClipMint Studio unit tests — pure logic in assets/js/studio/core.js and
   ffargs.js. Run: npm test */
import assert from 'node:assert';
import * as C from '../assets/js/studio/core.js';
import * as F from '../assets/js/studio/ffargs.js';

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('FAIL  ' + name + ' — ' + e.message); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

/* --- Silence detection: synthetic PCM, loud 0-2s, silent 2-5s, loud 5-8s --- */
test('silence: finds the 2s–5s silent region', () => {
  const sr = 8000, n = sr * 8, x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr, loud = t < 2 || t >= 5;
    x[i] = loud ? 0.5 * Math.sin(2 * Math.PI * 220 * t) : 0.00001 * Math.sin(2 * Math.PI * 220 * t);
  }
  const regs = C.silentRegions(C.loudnessWindows(x, sr, 0.05), -45, 0.35);
  assert.equal(regs.length, 1);
  assert.ok(near(regs[0].start, 2, 0.15) && near(regs[0].end, 5, 0.15), JSON.stringify(regs));
});

/* --- Scene changes from motion samples --- */
test('scenes: a hard cut spike is detected, steady motion is not', () => {
  const motion = [];
  for (let i = 0; i < 40; i++) motion.push({ t: i * 0.5, v: i === 20 ? 68 : 4 + (i % 3) });
  const scenes = C.sceneChanges(motion);
  assert.deepEqual(scenes, [10]);
  const flat = Array.from({ length: 20 }, (_, i) => ({ t: i * 0.5, v: 6 }));
  assert.deepEqual(C.sceneChanges(flat), []);
});

/* --- Moment scoring on a synthetic 150s analysis ---
   Loud + moving 20–130s, quiet + still elsewhere. */
function synthAnalysis() {
  const windows = [], silences = [], motion = [];
  for (let t = 0; t < 150; t += 0.05) windows.push({ t, db: t >= 20 && t < 130 ? -18 : -70 });
  silences.push({ start: 0, end: 20 }, { start: 130, end: 150 });
  for (let t = 0; t < 150; t += 1) motion.push({ t: t + 0.5, v: t >= 20 && t < 130 ? 20 : 1 });
  return { duration: 150, windows, silences, motion, scenes: [20, 55, 90, 130], hasAudio: true };
}
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

test('moments: top pick sits in the loud/moving region', () => {
  const picks = C.pickMoments(synthAnalysis(), 3);
  assert.ok(picks.length >= 1);
  assert.ok(overlap(picks[0].start, picks[0].end, 20, 130) >= 30, JSON.stringify(picks[0]));
  assert.ok(picks[0].score > 0.45, 'score ' + picks[0].score);
});

test('moments: three non-overlapping picks, 30–60s each, ranked', () => {
  const picks = C.pickMoments(synthAnalysis(), 3);
  assert.equal(picks.length, 3, JSON.stringify(picks));
  for (const p of picks) {
    const len = p.end - p.start;
    assert.ok(len >= 30 && len <= 60, 'len ' + len);
    assert.ok(overlap(p.start, p.end, 20, 130) >= 20, 'pick mostly in good region: ' + JSON.stringify(p));
  }
  for (let i = 0; i < picks.length; i++) for (let j = i + 1; j < picks.length; j++) {
    assert.ok(picks[i].end <= picks[j].start || picks[j].end <= picks[i].start, 'overlap between picks');
  }
  assert.ok(picks[0].score >= picks[1].score && picks[1].score >= picks[2].score, 'rank order');
  assert.deepEqual(picks.map(p => p.rank), [1, 2, 3]);
});

test('moments: quiet windows score far below loud ones', () => {
  const a = synthAnalysis();
  const loud = C.scoreWindow(a, 40, 85);
  const quiet = C.scoreWindow(a, 132, 150);
  assert.ok(loud > quiet + 0.3, loud + ' vs ' + quiet);
});

test('moments: short video yields the whole video as one moment', () => {
  const a = synthAnalysis();
  a.duration = 22;
  const picks = C.pickMoments(a, 3);
  assert.equal(picks.length, 1);
  assert.equal(picks[0].start, 0);
  assert.equal(picks[0].end, 22);
});

test('moments: no-audio analysis still ranks by motion', () => {
  const a = synthAnalysis();
  a.hasAudio = false; a.windows = []; a.silences = [];
  const picks = C.pickMoments(a, 3);
  assert.ok(picks.length >= 1 && overlap(picks[0].start, picks[0].end, 20, 130) >= 30, JSON.stringify(picks[0]));
});

/* --- Script timing --- */
test('captions: words timed contiguously across the range, chunks ≤5 words', () => {
  const text = 'This is the moment everything changed for our little channel today';
  const caps = C.buildCaptions(text, 10, 20);
  const words = text.split(' ');
  assert.equal(caps.events.length, words.length);
  assert.equal(caps.events[0].start, 10);
  assert.equal(caps.events[caps.events.length - 1].end, 20);
  for (let i = 1; i < caps.events.length; i++) assert.ok(near(caps.events[i].start, caps.events[i - 1].end, 0.002), 'contiguous at ' + i);
  for (const ch of caps.chunks) assert.ok(ch.words.length <= 5, 'chunk size');
  assert.equal(caps.chunks.map(c => c.text).join(' '), text);
  for (const ev of caps.events) assert.ok(caps.chunks[ev.chunk], 'event chunk ref');
});

test('captions: phrases merge with correct chunk offsets', () => {
  const caps = C.buildCaptionsFromPhrases([
    { text: 'Hello world this is one', start: 0, end: 2 },
    { text: 'Second phrase starts here now', start: 3, end: 5 }
  ]);
  assert.equal(caps.events.length, 10);
  for (const ev of caps.events) assert.ok(caps.chunks[ev.chunk], 'chunk ref valid');
  assert.ok(caps.events[5].start >= 3, 'second phrase timed in its own window');
});

test('captions: ASS is 720×1280, one dialogue per word, violet highlight, offset applied', () => {
  const caps = C.buildCaptions('One two three four', 60, 64);
  const ass = C.captionsToAss({ ...caps, offset: 60 });
  assert.ok(ass.includes('PlayResX: 720') && ass.includes('PlayResY: 1280'));
  const dlg = ass.split('\n').filter(l => l.startsWith('Dialogue:'));
  assert.equal(dlg.length, 4);
  assert.ok(dlg[0].includes('0:00:00.00'), dlg[0]);
  assert.ok(ass.includes('&H00ED3A7C'), 'violet present');
});

/* --- Crop geometry --- */
test('crop: landscape centre crop is 9:16 and centred', () => {
  const g = C.cropGeometry(1920, 1080, 0.5, 0.5, 1);
  assert.ok(Math.abs(g.w / g.h - 9 / 16) < 0.01, g.w + 'x' + g.h);
  assert.ok(g.h <= 1080 && g.w <= 1920);
  assert.ok(near(g.x + g.w / 2, 960, 4), 'centred x: ' + g.x);
  assert.equal(g.w % 2, 0); assert.equal(g.h % 2, 0);
});

test('crop: portrait source taller than 9:16 keeps full width; pan moves vertically', () => {
  const g = C.cropGeometry(720, 1280, 0.5, 0, 1);
  assert.equal(g.w, 720); assert.equal(g.y, 0);
  const g2 = C.cropGeometry(720, 1280, 0.5, 1, 1);
  assert.equal(g2.y + g2.h, 1280);
});

test('crop: pan extremes and zoom stay inside the frame', () => {
  const g = C.cropGeometry(1920, 1080, 1, 1, 2);
  assert.ok(g.x + g.w <= 1920 && g.y + g.h <= 1080, JSON.stringify(g));
  assert.ok(g.w < 700, 'zoomed crop is smaller: ' + g.w);
  const g0 = C.cropGeometry(1920, 1080, 0, 0, 1);
  assert.equal(g0.x, 0); assert.equal(g0.y, 0);
});

/* --- Hook --- */
test('hook: empty title → empty hook; long titles trimmed with ellipsis', () => {
  assert.equal(C.hookFromTitle(''), '');
  assert.equal(C.hookFromTitle('   '), '');
  const h = C.hookFromTitle('This Is A Very Long Video Title That Keeps Going And Going Forever');
  assert.ok(h.split(' ').length <= 8 && h.endsWith('…'), h);
  assert.equal(C.hookFromTitle('Short title'), 'Short title');
});

/* --- Export args --- */
test('args: ASS path — seek, crop, subtitles, hook overlay, audio map', () => {
  const args = F.shortArgs({
    srcName: 'src.mp4', outName: 'short.mp4', start: 30, dur: 45,
    crop: { w: 608, h: 1076, x: 656, y: 2 }, hasAudio: true,
    assName: 'caps.ass', hookPng: 'hook.png', captionPngs: []
  });
  const s = args.join(' ');
  assert.ok(args[0] === '-ss' && args[1] === '30');
  assert.ok(s.includes('crop=608:1076:656:2,scale=720:1280'), s);
  assert.ok(s.includes('subtitles=caps.ass'));
  assert.ok(s.includes("overlay=0:0:enable='between(t,0,2)'"));
  assert.ok(s.includes('-map [aout]') || args.includes('[aout]'));
  assert.ok(args[args.length - 1] === 'short.mp4');
});

test('args: PNG caption path chains overlays with clip-relative times', () => {
  const args = F.shortArgs({
    srcName: 'src.mp4', outName: 'short.mp4', start: 10, dur: 30,
    crop: { w: 720, h: 1280, x: 0, y: 0 }, hasAudio: true, assName: null, hookPng: null,
    captionPngs: [{ name: 'cap0.png', start: 0, end: 1.2 }, { name: 'cap1.png', start: 1.2, end: 2.4 }]
  });
  const s = args.join(' ');
  assert.ok(s.includes("between(t,0,1.2)") && s.includes("between(t,1.2,2.4)"), s);
  assert.ok(!s.includes('subtitles='));
});

test('args: silent source gets a generated silent track', () => {
  const args = F.shortArgs({
    srcName: 'src.webm', outName: 'short.mp4', start: 0, dur: 30,
    crop: { w: 720, h: 1280, x: 0, y: 0 }, hasAudio: false, assName: null, hookPng: null, captionPngs: []
  });
  const s = args.join(' ');
  assert.ok(s.includes('anullsrc=r=48000:cl=stereo'), s);
  assert.ok(args.includes('1:a'), 'maps the lavfi input: ' + s);
});

test('args: extractAudioArgs shape', () => {
  const a = F.extractAudioArgs('src.mp4', 'an.wav');
  assert.deepEqual(a.slice(0, 3), ['-i', 'src.mp4', '-vn']);
  assert.ok(a.includes('16000') && a[a.length - 1] === 'an.wav');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
