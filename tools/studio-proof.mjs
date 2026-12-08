/* ClipMint Studio headless end-to-end proof — serves the repo, boots
   studio.html in Chromium, feeds it a generated test video with two known
   loud, moving sections (15–50s and 65–105s of 120s), and drives the REAL
   UI: analyse → candidate moments → pick one → title + script captions →
   export. The downloaded MP4 is then verified with ffprobe, the on-page
   result player must be showing it, and a frame is compared against a
   caption-free reference render (built with the app's own shortArgs
   through system ffmpeg) to prove overlays burned in. A second,
   stricter check frame-diffs the CAPTION ZONE at a hook-free timestamp
   (t=10s): the hook PNG is gone by then, so any localised difference
   there can only be burned-in captions — this is the regression proof
   for the Phase-1 defect where the libass path rendered nothing and
   captions silently vanished from exports. Finally the
   homepage (which embeds the same Studio) must load with zero errors.

   The sandbox's Chromium cannot reach the public CDN (proxy auth), so the
   exact pinned jsDelivr files are served from local npm tarballs — the
   app still requests its normal CDN URLs; only the transport is shimmed.
   Needs playwright-core (repo-external) and a local Chromium build.
   Run: node tools/studio-proof.mjs */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as C from '../assets/js/studio/core.js';
import * as F from '../assets/js/studio/ffargs.js';

let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch (e) {
  const req = createRequire('/home/hatch/workspace/partymint-test-deps/package.json');
  ({ chromium } = req('playwright-core'));
}

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const W = '/tmp/clipmint-studio-proof';
fs.rmSync(W, { recursive: true, force: true });
fs.mkdirSync(W, { recursive: true });
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { console.log((ok ? '  ok  ' : 'FAIL  ') + name + (extra ? ' — ' + extra : '')); ok ? pass++ : fail++; };
const run = (bin, args) => execFileSync(bin, args, { cwd: W, stdio: ['ignore', 'pipe', 'pipe'] });
const ff = (args) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

/* ---------- 1. Generate the test video ----------
   Two loud/moving regions (15–50s, 65–105s) inside static+silent filler.
   Built in ONE ffmpeg pass (concat FILTER, re-encoded): segment files +
   stream-copy concat smear the AAC timeline across segment boundaries,
   which corrupts exactly the ground truth this proof measures. */
const tone = "aevalsrc='0.5*sin(2*PI*330*t)*(0.6+0.4*sin(2*PI*2*t))':s=48000";
ff(['-f', 'lavfi', '-i', 'color=c=0x101018:size=640x360:rate=30:duration=15',
    '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=35',
    '-f', 'lavfi', '-i', 'color=c=0x101018:size=640x360:rate=30:duration=15',
    '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=40',
    '-f', 'lavfi', '-i', 'color=c=0x101018:size=640x360:rate=30:duration=15',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-f', 'lavfi', '-i', tone,
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-f', 'lavfi', '-i', tone,
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex',
    '[0:v][1:v][2:v][3:v][4:v]concat=n=5:v=1:a=0[v];' +
    '[5:a]atrim=0:15[a0];[6:a]atrim=0:35[a1];[7:a]atrim=0:15[a2];[8:a]atrim=0:40[a3];[9:a]atrim=0:15[a4];' +
    '[a0][a1][a2][a3][a4]concat=n=5:v=0:a=1[a]',
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-t', '120', 'test.mp4']);
check('test video generated (120s, loud/moving 15–50s + 65–105s)', fs.statSync(path.join(W, 'test.mp4')).size > 100000);

/* ---------- 2. Serve the repo + shim the CDN ---------- */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.xml': 'application/xml', '.png': 'image/png' };
const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) { res.writeHead(404); res.end('nf'); }
});
await new Promise(r => server.listen(8983, r));

const exe = process.env.CHROME || path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage();
const FFCDN = '/tmp/ffcdn/pkg';
const PKG_MAP = { 'ffmpeg@0.12.15': 'ffmpeg-ffmpeg-0.12.15', 'util@0.12.2': 'ffmpeg-util-0.12.2', 'core@0.12.10': 'ffmpeg-core-0.12.10' };
await page.route('https://cdn.jsdelivr.net/npm/@ffmpeg/**', async route => {
  try {
    const u = new URL(route.request().url());
    const rest = decodeURIComponent(u.pathname).replace('/npm/@ffmpeg/', '');
    const slash = rest.indexOf('/');
    const dir = PKG_MAP[rest.slice(0, slash)];
    if (!dir) throw new Error('unmapped ' + rest);
    const file = path.join(FFCDN, dir, rest.slice(slash + 1));
    const data = await readFile(file);
    await route.fulfill({ status: 200, contentType: file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', body: data });
  } catch (e) { await route.abort(); }
});
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

/* ---------- 3. Drive the real UI ---------- */
await page.goto('http://127.0.0.1:8983/studio.html', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
check('boot: studio.html loads with zero page errors', errors.length === 0, errors.join(' | '));

await page.setInputFiles('#fileInput', path.join(W, 'test.mp4'));
await page.waitForFunction(() => !document.getElementById('editorSection').hidden, null, { timeout: 30000 });
check('upload: editor appears with video metadata', true);

console.log('  … analysing (engine load + audio + motion sampling)');
await page.click('#analyseBtn');
await page.waitForFunction(() => /Found \d+ best moment/.test(document.getElementById('analyseStatus').textContent), null, { timeout: 420000 });
const cards = await page.$$eval('#candidates .cand', els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim()));
check('analysis: candidate moments proposed', cards.length >= 2, cards.length + ' cards');
const parseRange = (txt) => {
  const m = txt.match(/(\d+):(\d+\.\d+) → (\d+):(\d+\.\d+) · (\d+)s/);
  return m ? { start: (+m[1]) * 60 + (+m[2]), end: (+m[3]) * 60 + (+m[4]), len: +m[5] } : null;
};
const ranges = cards.map(parseRange);
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
check('analysis: #1 moment is a loud/moving section', ranges[0] && Math.max(overlap(ranges[0].start, ranges[0].end, 15, 50), overlap(ranges[0].start, ranges[0].end, 65, 105)) >= 25, JSON.stringify(ranges[0]));

/* Which caption path will the export take? (informational + asserted sane) */
const filt = await page.evaluate(async () => {
  const w = await import('/assets/js/studio/ffwrap.js');
  return w.probeFilters();
});
console.log('  … engine filters: subtitles=' + filt.subtitles + ' overlay=' + filt.overlay);
check('engine: filter probe answered', typeof filt.subtitles === 'boolean' && filt.overlay === true);

/* Pick the SHORTEST candidate for export (keeps the wasm encode fast). */
let pickIdx = 0, pickLen = Infinity;
ranges.forEach((r, i) => { if (r && r.len < pickLen) { pickLen = r.len; pickIdx = i; } });
const pick = ranges[pickIdx];
await page.click(`#candidates .cand:nth-child(${pickIdx + 1}) button`);
await page.fill('#titleInput', 'The Loudest Moment Wins Every Time');
await page.waitForFunction(() => document.getElementById('hookInput').value.length > 3);
check('editor: hook auto-generated from the title', true);
await page.fill('#scriptText', 'This is the loudest and best moment of the whole video right here');
await page.click('#scriptBtn');
const capLines = await page.$$eval('#capList .capline', els => els.length);
check('captions: script timed into caption lines', capLines >= 2, capLines + ' lines');

console.log('  … exporting a ' + pick.len + 's Short via FFmpeg.wasm (this can take a few minutes)');
const dlPromise = page.waitForEvent('download', { timeout: 900000 });
await page.click('#exportBtn');
const download = await dlPromise;
const outPath = path.join(W, 'short.mp4');
await download.saveAs(outPath);
const doneText = await page.textContent('#exportStatus');
check('export: finished and download produced', /Done/.test(doneText), doneText.trim().slice(0, 110));
const resultShown = await page.evaluate(() => { const v = document.getElementById('resultVideo'); return v && !v.hidden && !!v.src; });
check('export: finished Short is playing in the on-page result player', !!resultShown);

/* ---------- 4. Verify the MP4 ---------- */
const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', outPath]).toString());
const v = probe.streams.find(s => s.codec_type === 'video');
const a = probe.streams.find(s => s.codec_type === 'audio');
const outDur = parseFloat(probe.format.duration);
check('output: H.264 + AAC', v && v.codec_name === 'h264' && a && a.codec_name === 'aac');
check('output: 720×1280 vertical', v.width === 720 && v.height === 1280, v.width + 'x' + v.height);
check('output: duration matches the picked moment (±1.5s)', Math.abs(outDur - pick.len) <= 1.5, outDur.toFixed(2) + 's vs ' + pick.len + 's');

/* Caption/hook burn-in proof: same segment rendered WITHOUT overlays via
   the app's own args builder + system ffmpeg must differ at t=1s. */
const g = C.cropGeometry(640, 360, 0.5, 0.5, 1);
ff(F.shortArgs({ srcName: path.join(W, 'test.mp4'), outName: 'ref.mp4', start: pick.start, dur: pick.len, crop: g, hasAudio: true, assName: null, hookPng: null, captionPngs: [] }));
run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '1', '-i', outPath, '-frames:v', '1', 'f_short.png']);
run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '1', '-i', 'ref.mp4', '-frames:v', '1', 'f_ref.png']);
const differ = !fs.readFileSync(path.join(W, 'f_short.png')).equals(fs.readFileSync(path.join(W, 'f_ref.png')));
check('output: hook/captions visibly burned in at t=1s (frame differs from clean render)', differ);

/* Caption-zone proof at a HOOK-FREE timestamp (regression check for the
   Phase-1 release-blocker). At t=10s the hook overlay (first 2s only)
   is gone, but the script captions are timed contiguously across the
   whole moment, so the bottom caption band of the export MUST differ
   from the caption-free reference of the same moment. A control band
   higher up (no hook, no captions at t=10s) must stay near-identical,
   which proves the caption-band difference is the captions themselves
   and not encoder noise between the wasm and system encodes. On the
   old code (libass path chosen, no fonts in the wasm core → nothing
   rendered) the caption band matched the control band and this failed. */
check('caption proof: picked moment is long enough for a hook-free caption timestamp (t=10s)', pick.len >= 12, pick.len + 's');
const zonePixels = (file, y, h) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', '10', '-i', file, '-frames:v', '1', '-vf', `crop=720:${h}:0:${y},format=gray`, '-f', 'rawvideo', '-']);
const meanAbsDiff = (a, b) => {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
  return n ? s / n : 0;
};
/* Bold Bottom preset: block sits with its bottom edge 170px above the
   frame bottom and is ≤ ~150px tall → band y 940..1160 covers it. */
const capBand = meanAbsDiff(zonePixels(outPath, 940, 220), zonePixels('ref.mp4', 940, 220));
const ctlBand = meanAbsDiff(zonePixels(outPath, 300, 200), zonePixels('ref.mp4', 300, 200));
console.log(`  … caption-zone mean|Δ| at t=10s: ${capBand.toFixed(3)} (control band ${ctlBand.toFixed(3)})`);
check('output: CAPTIONS burned in — caption zone differs from caption-free render at hook-free t=10s',
  capBand > 3 && capBand > 4 * Math.max(ctlBand, 0.25),
  `caption band ${capBand.toFixed(3)} vs control band ${ctlBand.toFixed(3)}`);

check('zero page errors across the whole run', errors.length === 0, errors.join(' | '));

/* ---------- 4b. Wave 2: saved project + export history ----------
   The export above was a REAL export, so localStorage must now hold a
   project (auto-saved while working) and one history entry. Reloading
   must offer "Resume your last project"; re-selecting the same file
   must restore moments/selection/sliders/crop/hook/script/captions,
   and re-selecting a DIFFERENT file must be refused honestly. */
const savedProj = await page.evaluate(() => JSON.parse(localStorage.getItem('clipmint.project.v1') || 'null'));
check('save: project auto-saved while working', !!savedProj && savedProj.fileName === 'test.mp4', savedProj && savedProj.fileName);
check('save: candidates + selection + hook + script + captions persisted',
  !!savedProj && savedProj.candidates.length >= 2 && savedProj.selectedRank >= 1 &&
  savedProj.hook.length > 3 && savedProj.scriptText.includes('loudest') &&
  !!savedProj.captions && savedProj.captions.events.length >= 6,
  savedProj && ('rank ' + savedProj.selectedRank + ', caps ' + (savedProj.captions ? savedProj.captions.events.length : 0)));
const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('clipmint.exports.v1') || '[]'));
check('history: the real export was recorded (file, range, size)', hist.length === 1 && hist[0].fileName === 'test.mp4' && hist[0].sizeBytes > 100000 && Math.abs(hist[0].durationSec - pick.len) <= 1.5, JSON.stringify(hist[0] || null).slice(0, 140));
const histShown = await page.evaluate(() => !document.getElementById('historySection').hidden && document.querySelectorAll('#historyList .capline').length === 1);
check('history: shown on the page, newest first', histShown);

await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const resumeOffered = await page.evaluate(() => !document.getElementById('resumeSection').hidden && document.getElementById('resumeText').textContent.includes('test.mp4'));
check('resume: return visit offers "Resume your last project" for the saved file', resumeOffered);
const histKept = await page.evaluate(() => !document.getElementById('historySection').hidden);
check('history: still there after reload', histKept);

/* Mismatch first: picking a different file for resume is refused. */
ff(['-f', 'lavfi', '-i', 'color=c=0x202020:size=320x240:rate=10:duration=2', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', 'other.mp4']);
const fcPromise1 = page.waitForEvent('filechooser');
await page.click('#resumeBtn');
(await fcPromise1).setFiles(path.join(W, 'other.mp4'));
await page.waitForTimeout(400);
const mismatchMsg = await page.evaluate(() => document.getElementById('status').textContent);
check('resume: a different file is refused with an honest explanation', /not the saved video/.test(mismatchMsg), mismatchMsg.slice(0, 90));

/* Now the real resume: same file → everything comes back. */
const fcPromise2 = page.waitForEvent('filechooser');
await page.click('#resumeBtn');
(await fcPromise2).setFiles(path.join(W, 'test.mp4'));
await page.waitForFunction(() => /Project resumed/.test(document.getElementById('status').textContent), null, { timeout: 30000 });
const restored = await page.evaluate(() => ({
  title: document.getElementById('titleInput').value,
  hook: document.getElementById('hookInput').value,
  script: document.getElementById('scriptText').value,
  start: +document.getElementById('startRange').value,
  end: +document.getElementById('endRange').value,
  panX: +document.getElementById('panX').value,
  cards: document.querySelectorAll('#candidates .cand').length,
  sel: document.querySelectorAll('#candidates .cand.sel').length,
  capLines: document.querySelectorAll('#capList .capline').length
}));
check('resume: title + hook + script restored', restored.title === 'The Loudest Moment Wins Every Time' && restored.hook.length > 3 && restored.script.includes('loudest'), JSON.stringify(restored).slice(0, 160));
check('resume: moment range restored (±0.2s)', Math.abs(restored.start - pick.start) <= 0.2 && Math.abs(restored.end - pick.end) <= 0.2, restored.start + '→' + restored.end + ' vs ' + pick.start + '→' + pick.end);
check('resume: candidates + selection + caption lines restored', restored.cards >= 2 && restored.sel === 1 && restored.capLines >= 2, JSON.stringify(restored).slice(0, 160));
check('zero page errors after save/resume run', errors.length === 0, errors.join(' | '));

/* ---------- 5. Homepage (Studio-first) loads clean ---------- */
const home = await browser.newPage();
const homeErrors = [];
home.on('pageerror', e => homeErrors.push('pageerror: ' + e.message));
home.on('console', m => { if (m.type() === 'error') homeErrors.push('console: ' + m.text()); });
await home.route('https://cdn.jsdelivr.net/npm/@ffmpeg/**', async route => {
  try {
    const u = new URL(route.request().url());
    const rest = decodeURIComponent(u.pathname).replace('/npm/@ffmpeg/', '');
    const slash = rest.indexOf('/');
    const dir = PKG_MAP[rest.slice(0, slash)];
    const data = await readFile(path.join(FFCDN, dir, rest.slice(slash + 1)));
    await route.fulfill({ status: 200, contentType: rest.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', body: data });
  } catch (e) { await route.abort(); }
});
await home.goto('http://127.0.0.1:8983/index.html', { waitUntil: 'networkidle' });
await home.waitForTimeout(600);
const homeOk = await home.evaluate(() => !!document.getElementById('drop') && !!document.getElementById('make'));
check('homepage: Studio-first page loads with the maker + zero page errors', homeOk && homeErrors.length === 0, homeErrors.join(' | '));

await browser.close();
server.close();
console.log(`\nSTUDIO PROOF: ${pass} passed, ${fail} failed — output at ${W}/short.mp4`);
process.exit(fail ? 1 : 0);
