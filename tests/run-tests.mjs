/* ClipMint Studio unit tests — pure logic in assets/js/studio/core.js and
   ffargs.js. Run: npm test */
import assert from 'node:assert';
import * as C from '../assets/js/studio/core.js';
import * as F from '../assets/js/studio/ffargs.js';
import * as P from '../assets/js/studio/projects.js';
import * as B from '../assets/js/studio/beyond.js';
import * as G from '../assets/guides.js';

let pass = 0, fail = 0;
const pending = [];
function test(name, fn) {
  let r;
  try { r = fn(); }
  catch (e) { fail++; console.log('FAIL  ' + name + ' — ' + e.message); return; }
  if (r && typeof r.then === 'function') {
    pending.push(r.then(
      () => { pass++; console.log('  ok  ' + name); },
      e => { fail++; console.log('FAIL  ' + name + ' — ' + e.message); }));
  } else { pass++; console.log('  ok  ' + name); }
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

/* --- Score components (Phase 2): exposed for the UI reason chips --- */
test('moments: score components are exposed and consistent with the window score', () => {
  const a = synthAnalysis();
  const parts = C.scoreComponents(a, 40, 85);
  assert.equal(parts.score, C.scoreWindow(a, 40, 85));
  for (const k of ['loudness', 'peak', 'motion', 'hook', 'scenes', 'silence']) {
    assert.ok(parts[k] >= 0 && parts[k] <= 1, k + ' in 0..1: ' + parts[k]);
  }
  assert.ok(parts.loudness > 0.8 && parts.silence === 0, 'loud window: ' + JSON.stringify(parts));
  const quiet = C.scoreComponents(a, 132, 150);
  assert.ok(quiet.silence > 0.9, 'quiet window reports its silence: ' + JSON.stringify(quiet));
  const picks = C.pickMoments(a, 3);
  assert.ok(picks[0].parts && picks[0].parts.score === picks[0].score, 'picks carry their components');
});

/* --- Silent-edge trim (Phase 2): straddlers trimmed or dropped --- */
test('trim: silent head/tail are cut; a gutted window is rejected, not offered as-is', () => {
  const a = { silences: [{ start: 0, end: 20 }, { start: 75, end: 120 }] };
  assert.deepEqual(C.trimSilentEdges(a, 0, 60), { start: 20, end: 60, trimmed: true, ok: true });
  assert.deepEqual(C.trimSilentEdges(a, 30, 90), { start: 30, end: 75, trimmed: true, ok: true });
  assert.equal(C.trimSilentEdges(a, 60, 90).ok, false, '60–90 with a dead 75–90 tail trims to 15s → rejected');
  assert.equal(C.trimSilentEdges(a, 0, 45).ok, false, '0–45 with a silent 0–20 head trims to 25s → rejected');
  assert.deepEqual(C.trimSilentEdges(a, 30, 60), { start: 30, end: 60, trimmed: false, ok: true });
  assert.deepEqual(C.trimSilentEdges({}, 5, 40), { start: 5, end: 40, trimmed: false, ok: true });
  assert.deepEqual(C.trimSilentEdges(a, 20.2, 50), { start: 20.2, end: 50, trimmed: false, ok: true }, 'sub-0.5s nibble ignored');
});

test('moments: no pick carries a silent head or tail (half-silent straddler fixed)', () => {
  // Loud + moving 0–75s, dead air 75–120s.
  const windows = [], silences = [{ start: 75, end: 120 }], motion = [];
  for (let t = 0; t < 120; t += 0.05) windows.push({ t, db: t < 75 ? -18 : -70 });
  for (let t = 0; t < 120; t += 1) motion.push({ t: t + 0.5, v: t < 75 ? 20 : 1 });
  const a = { duration: 120, windows, silences, motion, scenes: [10, 40], hasAudio: true };
  const picks = C.pickMoments(a, 3);
  assert.ok(picks.length >= 1, JSON.stringify(picks));
  for (const p of picks) {
    assert.ok(p.end <= 75.01, 'pick ends in dead air: ' + JSON.stringify(p));
    assert.ok(C.silenceFraction(silences, p.start, p.end) <= 0.02, 'pick carries silence: ' + JSON.stringify(p));
    const len = p.end - p.start;
    assert.ok(len >= 30 && len <= 60, 'pick still honours the 30–60s promise: ' + len);
  }
});

test('moments: weak picks after #1 are filtered by the raised quality floor', () => {
  // Only the first 30s are loud/moving; the rest is dead air. Exactly one
  // honest moment exists — the old 0.15 floor let weak straddlers through.
  const windows = [], silences = [{ start: 30, end: 90 }], motion = [];
  for (let t = 0; t < 90; t += 0.05) windows.push({ t, db: t < 30 ? -18 : -70 });
  for (let t = 0; t < 90; t += 1) motion.push({ t: t + 0.5, v: t < 30 ? 20 : 1 });
  const a = { duration: 90, windows, silences, motion, scenes: [5], hasAudio: true };
  const picks = C.pickMoments(a, 3);
  assert.equal(picks.length, 1, JSON.stringify(picks));
  assert.ok(picks[0].end <= 30.01, JSON.stringify(picks[0]));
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
test('args: seek, crop, hook overlay, audio map — and NO libass subtitles filter, ever', () => {
  // Regression guard for the Phase-1 release-blocker: the wasm core has
  // no fonts, so a `subtitles=` filter renders nothing. Caption burn-in
  // is PNG overlays only; shortArgs must never emit a subtitles filter.
  const args = F.shortArgs({
    srcName: 'src.mp4', outName: 'short.mp4', start: 30, dur: 45,
    crop: { w: 608, h: 1076, x: 656, y: 2 }, hasAudio: true,
    hookPng: 'hook.png', captionPngs: [{ name: 'cap0.png', start: 0, end: 1.2 }]
  });
  const s = args.join(' ');
  assert.ok(args[0] === '-ss' && args[1] === '30');
  assert.ok(s.includes('crop=608:1076:656:2,scale=720:1280'), s);
  assert.ok(!s.includes('subtitles'), 'libass path must never be used: ' + s);
  assert.ok(s.includes("overlay=0:0:enable='between(t,0,2)'"));
  assert.ok(s.includes("between(t,0,1.2)"), 'caption PNG overlaid with its window: ' + s);
  assert.ok(s.includes('-map [aout]') || args.includes('[aout]'));
  assert.ok(args[args.length - 1] === 'short.mp4');
});

test('args: PNG caption path chains overlays with clip-relative times', () => {
  const args = F.shortArgs({
    srcName: 'src.mp4', outName: 'short.mp4', start: 10, dur: 30,
    crop: { w: 720, h: 1280, x: 0, y: 0 }, hasAudio: true, hookPng: null,
    captionPngs: [{ name: 'cap0.png', start: 0, end: 1.2 }, { name: 'cap1.png', start: 1.2, end: 2.4 }]
  });
  const s = args.join(' ');
  assert.ok(s.includes("between(t,0,1.2)") && s.includes("between(t,1.2,2.4)"), s);
  assert.ok(!s.includes('subtitles='));
});

test('args: silent source gets a generated silent track', () => {
  const args = F.shortArgs({
    srcName: 'src.webm', outName: 'short.mp4', start: 0, dur: 30,
    crop: { w: 720, h: 1280, x: 0, y: 0 }, hasAudio: false, hookPng: null, captionPngs: []
  });
  const s = args.join(' ');
  assert.ok(s.includes('anullsrc=r=48000:cl=stereo'), s);
  assert.ok(args.includes('1:a'), 'maps the lavfi input: ' + s);
});

test('args: export size defaults to 720×1280 and honours the 1080×1920 quality option', () => {
  const base = {
    srcName: 'src.mp4', outName: 'short.mp4', start: 0, dur: 30,
    crop: { w: 720, h: 1280, x: 0, y: 0 }, hasAudio: true, hookPng: null, captionPngs: []
  };
  assert.ok(F.shortArgs(base).join(' ').includes('scale=720:1280'));
  const hd = F.shortArgs({ ...base, outW: 1080, outH: 1920 }).join(' ');
  assert.ok(hd.includes('scale=1080:1920'), hd);
});

test('args: extractAudioArgs shape', () => {
  const a = F.extractAudioArgs('src.mp4', 'an.wav');
  assert.deepEqual(a.slice(0, 3), ['-i', 'src.mp4', '-vn']);
  assert.ok(a.includes('16000') && a[a.length - 1] === 'an.wav');
});

/* --- Saved projects (Wave 2): round-trip, validation, file matching --- */
const NOW = 1730000000000;
function sampleState() {
  return {
    fileName: 'podcast-ep12.mp4', fileSize: 123456789, fileType: 'video/mp4',
    duration: 600,
    candidates: [
      { start: 40, end: 85, score: 0.82, rank: 1 },
      { start: 200, end: 245, score: 0.71, rank: 2 },
      { start: 400, end: 430, score: 0.55, rank: 3 }
    ],
    selectedRank: 2, start: 200, end: 245,
    panX: 0.3, panY: 0.7, zoom: 1.5,
    title: 'My Podcast Episode 12', hook: 'The Moment Everything Changed', hookTouched: true,
    capMode: 'script', scriptText: 'hello world this is the moment',
    captions: C.buildCaptions('hello world this is the moment', 200, 245)
  };
}
function memStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('projects: save → load round-trips the full project state', () => {
  const st = memStorage();
  assert.equal(P.saveProject(st, sampleState(), NOW), true);
  const back = P.loadProject(st, NOW);
  assert.equal(back.fileName, 'podcast-ep12.mp4');
  assert.equal(back.fileSize, 123456789);
  assert.equal(back.savedAt, NOW);
  assert.equal(back.candidates.length, 3);
  assert.equal(back.selectedRank, 2);
  assert.equal(back.start, 200); assert.equal(back.end, 245);
  assert.equal(back.panX, 0.3); assert.equal(back.panY, 0.7); assert.equal(back.zoom, 1.5);
  assert.equal(back.title, 'My Podcast Episode 12');
  assert.equal(back.hook, 'The Moment Everything Changed');
  assert.equal(back.hookTouched, true);
  assert.equal(back.capMode, 'script');
  assert.equal(back.scriptText, 'hello world this is the moment');
  assert.equal(back.captions.chunks.map(c => c.text).join(' '), 'hello world this is the moment');
  assert.equal(back.captions.events.length, 6);
});

test('projects: corrupt / foreign storage data parses to null, never throws', () => {
  assert.equal(P.parseProject('not json{'), null);
  assert.equal(P.parseProject(''), null);
  assert.equal(P.parseProject(null), null);
  assert.equal(P.parseProject('{"hello":1}'), null);            // no file identity
  assert.equal(P.parseProject('{"fileName":"x.mp4"}'), null);   // no size
  const st = memStorage();
  st.setItem(P.PROJECT_KEY, '###broken###');
  assert.equal(P.loadProject(st), null);
  assert.equal(P.loadProject(null), null);
});

test('projects: out-of-range values are clamped, junk candidates dropped', () => {
  const p = P.sanitizeProject({
    fileName: 'a.mp4', fileSize: 10, panX: 5, panY: -2, zoom: 99,
    candidates: [{ start: 5, end: 5, score: 2, rank: 1 }, { start: -1, end: 9, score: 0.5, rank: 2 }, { start: 3, end: 9, score: 0.5, rank: 3 }, 'junk'],
    capMode: 'bogus', captions: { nope: true }
  }, NOW);
  assert.equal(p.panX, 1); assert.equal(p.panY, 0); assert.equal(p.zoom, 2.5);
  assert.equal(p.candidates.length, 1);
  assert.equal(p.candidates[0].start, 3);
  assert.equal(p.capMode, 'script');
  assert.equal(p.captions, null);
});

test('projects: file match needs same name AND size (type when known)', () => {
  const p = P.sanitizeProject(sampleState(), NOW);
  assert.equal(P.fileMatchesProject(p, { name: 'podcast-ep12.mp4', size: 123456789, type: 'video/mp4' }), true);
  assert.equal(P.fileMatchesProject(p, { name: 'podcast-ep12.mp4', size: 999, type: 'video/mp4' }), false);
  assert.equal(P.fileMatchesProject(p, { name: 'other.mp4', size: 123456789, type: 'video/mp4' }), false);
  assert.equal(P.fileMatchesProject(p, { name: 'podcast-ep12.mp4', size: 123456789, type: 'video/webm' }), false);
  assert.equal(P.fileMatchesProject(p, null), false);
  assert.equal(P.fileMatchesProject(null, { name: 'x', size: 1 }), false);
});

test('projects: candidate score components survive save → load (reason chips after resume)', () => {
  const st = memStorage();
  const s = sampleState();
  s.candidates = [{ start: 40, end: 85, score: 0.82, rank: 1, parts: { loudness: 0.9, peak: 0.8, motion: 0.7, hook: 0.6, scenes: 0.5, silence: 0, score: 0.82 } }];
  assert.equal(P.saveProject(st, s, NOW), true);
  const back = P.loadProject(st, NOW);
  assert.deepEqual(back.candidates[0].parts, { loudness: 0.9, peak: 0.8, motion: 0.7, hook: 0.6, scenes: 0.5, silence: 0, score: 0.82 });
  const junk = P.sanitizeProject({ fileName: 'a.mp4', fileSize: 10, candidates: [{ start: 3, end: 9, score: 0.5, rank: 1, parts: { loudness: 'loud' } }] }, NOW);
  assert.equal(junk.candidates[0].parts, undefined, 'malformed components are dropped');
});

test('projects: capMode "none" never resurrects stored captions', () => {
  const s = sampleState(); s.capMode = 'none';
  const p = P.sanitizeProject(s, NOW);
  assert.equal(p.capMode, 'none');
  assert.equal(p.captions, null);
});

test('projects: clearProject removes the saved project', () => {
  const st = memStorage();
  P.saveProject(st, sampleState(), NOW);
  assert.ok(P.loadProject(st, NOW));
  P.clearProject(st);
  assert.equal(P.loadProject(st, NOW), null);
});

/* --- Export history (Wave 2): real entries only, capped, newest first --- */
test('history: recordExport prepends, caps at the limit, survives reload', () => {
  const st = memStorage();
  let list = [];
  for (let i = 0; i < P.HISTORY_LIMIT + 5; i++) {
    list = P.recordExport(st, { at: NOW + i * 1000, fileName: 'v' + i + '.mp4', start: 10, end: 40, sizeBytes: 2000000 + i, hook: 'H' + i, hasCaptions: i % 2 === 0 });
  }
  assert.equal(list.length, P.HISTORY_LIMIT);
  assert.equal(list[0].fileName, 'v' + (P.HISTORY_LIMIT + 4) + '.mp4');
  assert.equal(list[0].durationSec, 30);
  assert.equal(list[0].hasCaptions, true);
  const back = P.loadHistory(st);
  assert.equal(back.length, P.HISTORY_LIMIT);
  assert.equal(back[0].at, list[0].at);
});

test('history: junk entries are dropped; empty storage gives []', () => {
  assert.deepEqual(P.loadHistory(memStorage()), []);
  assert.deepEqual(P.parseHistory('nope'), []);
  assert.deepEqual(P.parseHistory('[{"at":-5},{"fileName":"x"}]'), []);
  const ok = P.addExportEntry([], { at: NOW, fileName: 'a.mp4', start: 0, end: 30, sizeBytes: 5 });
  assert.equal(ok.length, 1);
  assert.equal(ok[0].durationSec, 30);
  assert.deepEqual(P.addExportEntry([], { at: -1 }), []);
});

/* --- Wave A: project bundle export → import round-trip --- */
test('bundle: export → import restores identical state (incl. caption style)', () => {
  const s = sampleState(); s.capStyle = 'karaoke';
  const json = P.exportBundle(s, NOW);
  assert.equal(typeof json, 'string');
  const env = JSON.parse(json);
  assert.equal(env.app, 'clipmint'); assert.equal(env.type, 'project'); assert.equal(env.version, 1);
  assert.ok(!('file' in env) && !json.includes('"data:"'), 'no video payload in the bundle');
  const back = P.parseBundle(json, NOW);
  assert.deepEqual(back, P.sanitizeProject(s, NOW));
  assert.equal(back.capStyle, 'karaoke');
  assert.equal(back.captions.events.length, 6);
  /* and the imported project still obeys the strict re-link rule */
  assert.equal(P.fileMatchesProject(back, { name: 'podcast-ep12.mp4', size: 123456789, type: 'video/mp4' }), true);
  assert.equal(P.fileMatchesProject(back, { name: 'podcast-ep12.mp4', size: 42, type: 'video/mp4' }), false);
});

test('bundle: foreign / corrupt files are refused, never half-applied', () => {
  assert.equal(P.parseBundle('not json{', NOW), null);
  assert.equal(P.parseBundle('', NOW), null);
  assert.equal(P.parseBundle('{"app":"other","type":"project","version":1,"project":{}}', NOW), null);
  assert.equal(P.parseBundle('{"app":"clipmint","type":"project","version":99,"project":{}}', NOW), null);
  assert.equal(P.parseBundle(P.serializeProject(sampleState(), NOW), NOW), null); // bare project ≠ bundle
  assert.equal(P.exportBundle({}), null);                                          // no file identity → no bundle
});

/* --- Wave A: silence map on a synthetic audio buffer --- */
test('silence map: peaks + silentRegions find the planted silent span', () => {
  const sr = 8000, n = sr * 8, x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr, loud = t < 2 || t >= 5;
    x[i] = loud ? 0.5 * Math.sin(2 * Math.PI * 220 * t) : 0.00001 * Math.sin(2 * Math.PI * 220 * t);
  }
  const peaks = B.waveformPeaks(x, 80); // 10 buckets per second
  assert.equal(peaks.length, 80);
  assert.ok(peaks[10] > 0.9, 'loud span peaks near 1: ' + peaks[10]);
  assert.ok(peaks[35] < 0.01, 'planted silent span peaks near 0: ' + peaks[35]);
  const regs = C.silentRegions(C.loudnessWindows(x, sr, 0.05), -45, 0.35);
  assert.equal(B.silenceAt(regs, 3.5), regs[0]);
  assert.equal(B.silenceAt(regs, 1), null);
});

test('silence trim: only an edge touching silence is trimmed', () => {
  const regs = [{ start: 0, end: 3 }, { start: 27, end: 30 }, { start: 12, end: 14 }];
  const head = B.silenceTrim(regs, 1.5, 20);          // silence covers the start
  assert.equal(head.changed, true); assert.equal(head.start, 3); assert.equal(head.end, 20);
  const tail = B.silenceTrim(regs, 10, 28.5);         // silence covers the end
  assert.equal(tail.changed, true); assert.equal(tail.end, 27);
  const mid = B.silenceTrim(regs, 10, 20);            // silence only in the middle
  assert.equal(mid.changed, false); assert.equal(mid.start, 10); assert.equal(mid.end, 20);
  const both = B.silenceTrim(regs, 2, 29);            // both edges
  assert.equal(both.start, 3); assert.equal(both.end, 27);
  const tiny = B.silenceTrim([{ start: 0, end: 29.6 }], 1, 30, 1); // would swallow the moment
  assert.ok(tiny.end - tiny.start >= 1, 'min length kept: ' + JSON.stringify(tiny));
});

/* --- Wave A: caption style presets change the rendered parameters --- */
test('presets: each named preset renders different ASS parameters', () => {
  const caps = C.buildCaptions('One two three four five', 60, 65);
  const rendered = B.CAPTION_PRESETS.map(p => C.captionsToAss({ ...caps, offset: 60 }, B.presetAssStyle(p)));
  assert.equal(new Set(rendered).size, B.CAPTION_PRESETS.length, 'every preset renders distinctly');
  for (const p of B.CAPTION_PRESETS) {
    const ass = C.captionsToAss({ ...caps, offset: 60 }, B.presetAssStyle(p));
    assert.ok(ass.includes(`,${p.size},`), p.id + ' size in style line');
    assert.ok(ass.includes(`,0,${p.alignment},30,30,${p.marginV},1`), p.id + ' alignment+marginV in style line');
    const hasViolet = ass.split('\n').filter(l => l.startsWith('Dialogue:')).join('').includes('&H00ED3A7C');
    assert.equal(hasViolet, p.highlight, p.id + ' karaoke highlight ' + (p.highlight ? 'on' : 'off'));
  }
  assert.equal(B.getCaptionPreset('bogus').id, B.DEFAULT_PRESET_ID);
  assert.equal(B.getCaptionPreset('clean-top').name, 'Clean Top');
});

/* --- Wave A: batch queue processes items in order, survives a failure --- */
test('batch: queue renders 2 items strictly in order', async () => {
  const order = [];
  const phases = [];
  const results = await B.runBatch([{ rank: 1 }, { rank: 2 }], async (item) => {
    order.push(item.rank);
    return 'size-' + item.rank;
  }, (i, n, item, phase) => phases.push(phase + ':' + item.rank));
  assert.deepEqual(order, [1, 2]);
  assert.deepEqual(results.map(r => r.ok), [true, true]);
  assert.deepEqual(results.map(r => r.value), ['size-1', 'size-2']);
  assert.deepEqual(phases, ['start:1', 'done:1', 'start:2', 'done:2']);
});

test('batch: a failed item is reported and the queue continues', async () => {
  const results = await B.runBatch([1, 2, 3], async (n) => {
    if (n === 2) throw new Error('boom');
    return n * 10;
  });
  assert.deepEqual(results.map(r => r.ok), [true, false, true]);
  assert.equal(results[1].error, 'boom');
  assert.equal(results[2].value, 30);
});

/* --- Phase-2 stretch: STORE-method ZIP writer for batch export ---
   Verified structurally: local headers, central directory and EOCD
   are walked by hand, entry data must round-trip byte-for-byte, and
   each stored CRC is checked against an independent bitwise CRC32
   written here in the test (not the table code under test). */
test('zip: STORE archive round-trips names, data and CRCs', () => {
  const crcBitwise = (bytes) => {
    let crc = 0xFFFFFFFF;
    for (const b of bytes) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xEDB88320 ^ (crc >>> 1) : crc >>> 1;
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  };
  const u16 = (z, o) => z[o] | (z[o + 1] << 8);
  const u32 = (z, o) => (z[o] | (z[o + 1] << 8) | (z[o + 2] << 16) | (z[o + 3] << 24)) >>> 0;
  const files = [
    { name: 'clipmint-short-1.mp4', data: new TextEncoder().encode('hello world, this is a fake mp4') },
    { name: 'clipmint-short-2.mp4', data: new Uint8Array([0, 1, 2, 3, 250, 251, 252, 253, 254, 255]) }
  ];
  for (const f of files) assert.equal(B.crc32(f.data), crcBitwise(f.data), 'crc32 matches the independent implementation');
  const zip = B.zipStore(files);
  assert.equal(u32(zip, 0), 0x04034b50, 'starts with a local file header');
  let eocd = -1;
  for (let i = zip.length - 22; i >= 0; i--) if (u32(zip, i) === 0x06054b50) { eocd = i; break; }
  assert.ok(eocd > 0, 'end-of-central-directory record present');
  assert.equal(u16(zip, eocd + 10), 2, 'EOCD entry count');
  let p = u32(zip, eocd + 16);
  const seen = [];
  for (let i = 0; i < 2; i++) {
    assert.equal(u32(zip, p), 0x02014b50, 'central directory header ' + i);
    assert.equal(u16(zip, p + 10), 0, 'method 0 = STORE');
    const nameLen = u16(zip, p + 28);
    const name = new TextDecoder().decode(zip.slice(p + 46, p + 46 + nameLen));
    const crc = u32(zip, p + 16), size = u32(zip, p + 20), localOff = u32(zip, p + 42);
    assert.equal(u32(zip, localOff), 0x04034b50, 'local header for ' + name);
    const lNameLen = u16(zip, localOff + 26), lExtra = u16(zip, localOff + 28);
    const data = zip.slice(localOff + 30 + lNameLen + lExtra, localOff + 30 + lNameLen + lExtra + size);
    const src = files.find(f => f.name === name);
    assert.ok(src, 'entry name matches an input: ' + name);
    assert.deepEqual([...data], [...src.data], 'entry data round-trips for ' + name);
    assert.equal(crc, crcBitwise(src.data), 'stored CRC is correct for ' + name);
    seen.push(name);
    p += 46 + nameLen;
  }
  assert.deepEqual(seen.sort(), files.map(f => f.name).sort());
  assert.deepEqual([...B.zipStore([]).slice(0, 4)], [0x50, 0x4b, 0x05, 0x06], 'empty input → bare EOCD');
});

/* --- Guide tools (11 Dec query programme) --- */
test('guides: moment plan is realistic and flags over-asking', () => {
  const p = G.momentPlan(20, 'podcast', 3);
  assert.equal(p.realistic, 5); assert.equal(p.runs, 1); assert.equal(p.overAsking, false);
  assert.ok(p.lo >= 20 && p.hi <= 60);
  assert.equal(G.momentPlan(10, 'tutorial', 9).overAsking, true);
  assert.equal(G.momentPlan(60, 'lecture', 7).runs, 3);
});
test('guides: posting schedule spaces dates by the gap', () => {
  assert.deepEqual(G.postingSchedule(3, '2026-12-14', 2),
    ['2026-12-14', '2026-12-16', '2026-12-18']);
  assert.deepEqual(G.postingSchedule(2, 'not-a-date', 1), []);
});
test('guides: caption chunks respect words-per-chunk', () => {
  assert.deepEqual(G.captionChunks('one two three four five', 2),
    [['one','two'],['three','four'],['five']]);
  assert.deepEqual(G.captionChunks('   ', 3), []);
});

await Promise.all(pending);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
