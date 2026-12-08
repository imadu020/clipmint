/* ClipMint Studio controller — upload → analyse → pick a moment → crop →
   captions → export, 100% in the browser. The uploaded file is only ever
   read locally (object URL + the on-device FFmpeg.wasm FS); nothing is
   uploaded anywhere — ClipMint has no server. */
import { clamp, round3, fmtTime, fmtClock, escapeHtml, pickMoments, buildCaptions, buildCaptionsFromPhrases, cropGeometry, hookFromTitle } from './core.js';
import { shortArgs } from './ffargs.js';
import * as ffw from './ffwrap.js';
import { analyseVideo, grabFrame, decodeFileWaveform } from './analysis.js';
import * as P from './projects.js';
import * as B from './beyond.js';

const $ = (id) => document.getElementById(id);
const els = {};
['drop', 'fileInput', 'fileInfo', 'analyseBtn', 'analyseBar', 'analyseStatus', 'candSection', 'candidates',
 'editorSection', 'stage', 'preview', 'capOverlay', 'hookOverlay', 'playBtn', 'startRange', 'endRange',
 'startRead', 'endRead', 'durRead', 'panX', 'panY', 'zoom', 'titleInput', 'hookInput',
 'scriptText', 'scriptBtn', 'speechBtn', 'speechNote', 'capList', 'capStatus',
 'exportBtn', 'exportBar', 'exportStatus', 'dlLink', 'thumbBtn', 'status', 'resultVideo',
 'resumeSection', 'resumeText', 'resumeBtn', 'discardBtn', 'historySection', 'historyList', 'historyClearBtn',
 'bundleExportBtn', 'bundleImportBtn', 'bundleInput', 'bundleStatus',
 'waveSection', 'waveCanvas', 'waveStatus', 'capStyle', 'batchBtn', 'batchStatus']
  .forEach(id => { els[id] = $(id); });

const S = {
  file: null, url: null, srcName: 'src.mp4', srcWritten: false,
  meta: { duration: 0, vw: 0, vh: 0 },
  analysis: null, candidates: [],
  start: 0, end: 0, panX: 0.5, panY: 0.5, zoom: 1, selectedRank: 0,
  captions: null, capMode: 'script', capStyle: B.DEFAULT_PRESET_ID,
  wave: null,
  speech: null, exporting: false,
  outSize: '720'   // export quality: '720' → 720×1280, '1080' → 1080×1920
};

/* Export frame size for the chosen quality. Overlays (hook + caption
   PNGs) are drawn at this exact size, so the preview promise — what
   you see is what exports — holds at both qualities. */
function outDims() { return S.outSize === '1080' ? { w: 1080, h: 1920 } : { w: 720, h: 1280 }; }

function status(msg) { if (els.status) els.status.textContent = msg; }
function setBar(bar, frac) { if (bar) bar.style.width = Math.round(clamp(frac, 0, 1) * 100) + '%'; }
function crop() { return cropGeometry(S.meta.vw || 16, S.meta.vh || 9, S.panX, S.panY, S.zoom); }

/* ---------------- Saved projects + export history (Wave 2) ----------------
   Project SETTINGS auto-save to this browser's localStorage as the
   visitor works (projects.js). The video file itself is NEVER stored —
   it never leaves the device, and a browser cannot reliably hand a File
   back across sessions. On return we offer "Resume your last project":
   the visitor re-selects the same file (matched by name + size + type)
   and every saved setting — moments, selection, sliders, crop, captions,
   hook — is applied to it. */
const store = (() => { try { return window.localStorage; } catch (e) { return null; } })();
let savedProject = P.loadProject(store);
let pendingRestore = null;   // saved project waiting for its file to be re-selected
let saveTimer = null;

function snapshotProject() {
  if (!S.file) return null;
  const sel = document.querySelector('.cand.sel h3');
  const m = sel && sel.textContent.match(/#(\d+)/);
  return {
    fileName: S.file.name, fileSize: S.file.size, fileType: S.file.type || '',
    duration: S.meta.duration || 0,
    candidates: S.candidates, selectedRank: m ? +m[1] : (S.selectedRank || 0),
    start: S.start, end: S.end, panX: S.panX, panY: S.panY, zoom: S.zoom,
    title: els.titleInput.value, hook: els.hookInput.value,
    hookTouched: els.hookInput.dataset.touched === '1',
    capMode: S.capMode, capStyle: S.capStyle, scriptText: els.scriptText.value,
    captions: S.capMode === 'none' ? null : S.captions
  };
}
function saveNow() {
  const snap = snapshotProject();
  if (!snap) return;
  if (P.saveProject(store, snap)) savedProject = P.loadProject(store);
}
function scheduleSave() {
  if (!S.file) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 350);
}

function fmtWhen(ts) {
  try { return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); }
  catch (e) { return new Date(ts).toISOString(); }
}

function renderHistory() {
  const list = P.loadHistory(store);
  if (!els.historySection) return;
  els.historySection.hidden = list.length === 0;
  els.historyList.innerHTML = list.map(e =>
    `<div class="capline"><span>${escapeHtml(fmtWhen(e.at))}</span><span>${escapeHtml(e.fileName)} — ${fmtTime(e.start)} → ${fmtTime(e.end)} · ${e.durationSec}s · ${(e.sizeBytes / 1048576).toFixed(1)} MB · ${escapeHtml(e.res || '720×1280')} MP4${e.hasCaptions ? ' · captions' : ''}${e.hook ? ` · “${escapeHtml(e.hook)}”` : ''}</span></div>`).join('');
}

function renderResume() {
  if (!els.resumeSection) return;
  savedProject = P.loadProject(store);
  if (!savedProject) { els.resumeSection.hidden = true; return; }
  const p = savedProject;
  const bits = [`<strong>${escapeHtml(p.fileName)}</strong> (${(p.fileSize / 1048576).toFixed(1)} MB)`];
  bits.push(`saved ${escapeHtml(fmtWhen(p.savedAt))}`);
  if (p.candidates.length) bits.push(`${p.candidates.length} best moment${p.candidates.length > 1 ? 's' : ''} found`);
  if (p.end > p.start) bits.push(`clip ${fmtTime(p.start)} → ${fmtTime(p.end)}`);
  if (p.hook) bits.push(`hook “${escapeHtml(p.hook)}”`);
  els.resumeText.innerHTML = bits.join(' · ') +
    '<br>Your video never leaves your device, so the file itself is not stored here — re-select the same video and ClipMint puts back your moments, crop, captions and hook title, free as always.';
  els.resumeSection.hidden = false;
}

if (els.resumeBtn) els.resumeBtn.addEventListener('click', () => {
  if (!savedProject) return;
  pendingRestore = savedProject;
  status('Re-select the same video file to resume — your saved moments, crop, captions and hook will be put back.');
  els.fileInput.click();
});
if (els.discardBtn) els.discardBtn.addEventListener('click', () => {
  P.clearProject(store);
  savedProject = null; pendingRestore = null;
  renderResume();
  status('Saved project discarded. Nothing was ever uploaded — it only ever lived in this browser.');
});
if (els.historyClearBtn) els.historyClearBtn.addEventListener('click', () => {
  P.clearHistory(store);
  renderHistory();
});

/* Apply a saved project to the freshly re-selected file. Called from
   onFile once metadata is in, only after fileMatchesProject passed. */
async function applyProject(p) {
  S.candidates = p.candidates.map(c => ({ ...c }));
  S.selectedRank = p.selectedRank || 0;
  S.start = p.start > 0 ? p.start : S.start;
  S.end = p.end > S.start ? Math.min(p.end, S.meta.duration || p.end) : S.end;
  S.panX = p.panX; S.panY = p.panY; S.zoom = p.zoom;
  els.panX.value = p.panX; els.panY.value = p.panY; els.zoom.value = p.zoom;
  els.titleInput.value = p.title;
  els.hookInput.value = p.hook;
  if (p.hookTouched) els.hookInput.dataset.touched = '1'; else delete els.hookInput.dataset.touched;
  els.scriptText.value = p.scriptText;
  S.capMode = p.capMode;
  document.querySelectorAll('input[name="capmode"]').forEach(r => { r.checked = r.value === p.capMode; });
  $('scriptBox').hidden = p.capMode !== 'script';
  $('speechBox').hidden = p.capMode !== 'speech';
  S.captions = p.capMode === 'none' ? null : p.captions;
  S.capStyle = B.getCaptionPreset(p.capStyle).id;
  if (els.capStyle) els.capStyle.value = S.capStyle;
  applyCapPreset();
  if (S.candidates.length) {
    await renderCandidates();
    if (S.selectedRank) {
      const card = els.candidates.children[S.selectedRank - 1];
      if (card) card.classList.add('sel');
    }
  }
  renderCapList();
  syncEditor(true);
  applyCropPreview();
  status('Project resumed — your moments, crop, captions and hook are back. The video itself never left this device.');
}

/* ---------------- Upload ---------------- */
function onFile(file) {
  if (!file) return;
  if (!/^video\//.test(file.type) && !/\.(mp4|webm|mov|mkv|m4v)$/i.test(file.name)) {
    status('That does not look like a video file. Please pick an MP4, WebM/WebM or MOV video.');
    return;
  }
  /* Resume gate: a saved project only ever applies to ITS file (name +
     size + type). A resume pick that does not match is refused with an
     explanation — saved timings/crop must never land on the wrong video.
     A plain pick of the same file auto-resumes; a plain pick of a
     different file starts a new project and replaces the saved one. */
  let restore = null;
  if (pendingRestore) {
    if (P.fileMatchesProject(pendingRestore, file)) { restore = pendingRestore; }
    else {
      status(`That is not the saved video — the saved project belongs to ${pendingRestore.fileName} (${(pendingRestore.fileSize / 1048576).toFixed(1)} MB). Re-select that file to resume, or discard the saved project to start fresh.`);
      return;
    }
    pendingRestore = null;
  } else if (savedProject) {
    if (P.fileMatchesProject(savedProject, file)) restore = savedProject;
    else { P.clearProject(store); savedProject = null; renderResume(); }
  }
  if (S.url) URL.revokeObjectURL(S.url);
  if (S.srcWritten) { ffw.deleteFile(S.srcName); S.srcWritten = false; }
  S.file = file;
  S.url = URL.createObjectURL(file);
  const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
  S.srcName = 'src.' + (ext && ext.length <= 4 ? ext : 'mp4');
  S.analysis = null; S.candidates = []; S.captions = null; S.selectedRank = 0;
  S.wave = null;
  if (els.waveSection) els.waveSection.hidden = true;
  if (els.bundleExportBtn) els.bundleExportBtn.disabled = false;
  els.capList.innerHTML = ''; els.candidates.innerHTML = '';
  els.candSection.hidden = true;
  const mb = (file.size / 1048576).toFixed(1);
  els.fileInfo.textContent = `${file.name} — ${mb} MB` + (file.size > 500 * 1048576
    ? ' — over 500 MB: the in-browser engine may run out of memory on this device. A shorter or smaller file works best.' : '');
  const v = els.preview;
  v.src = S.url;
  v.onloadedmetadata = () => {
    S.meta = { duration: v.duration || 0, vw: v.videoWidth || 16, vh: v.videoHeight || 9 };
    S.start = 0; S.end = Math.min(S.meta.duration, 60);
    syncEditor(false);
    els.editorSection.hidden = false;
    els.analyseBtn.disabled = false;
    status(`Video loaded: ${fmtClock(S.meta.duration)} long, ${S.meta.vw}×${S.meta.vh}. Now find your best moments — or trim manually below.`);
    applyCropPreview();
    if (restore) { applyProject(restore).then(() => saveNow()); }
    else saveNow();
    /* Silence map (Wave A): decode the file's audio on-device and draw
       the waveform with silent spans shaded. If the browser cannot
       decode it (no audio track / codec), the strip simply never
       appears — no fake waveform. */
    decodeFileWaveform(file).then(w => {
      if (S.file !== file || !w) return;
      S.wave = w;
      if (els.waveSection) els.waveSection.hidden = false;
      drawWave();
    });
  };
  v.onerror = () => status('This browser could not read that video. Try an MP4 (H.264) file.');
}

els.fileInput.addEventListener('change', e => { onFile(e.target.files[0]); e.target.value = ''; });
['dragover', 'dragenter'].forEach(ev => els.drop.addEventListener(ev, e => { e.preventDefault(); els.drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => els.drop.addEventListener(ev, e => { e.preventDefault(); els.drop.classList.remove('over'); }));
els.drop.addEventListener('drop', e => onFile(e.dataTransfer.files && e.dataTransfer.files[0]));
els.drop.addEventListener('click', () => els.fileInput.click());
els.drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); } });

/* ---------------- Analysis → candidate moments ---------------- */
els.analyseBtn.addEventListener('click', async () => {
  if (!S.file) { status('Add a video first — Step 1 above'); return; }
  if (S.exporting) return;
  els.analyseBtn.disabled = true;
  try {
    els.analyseStatus.textContent = 'Loading the video engine (one-time download, ~32 MB)…';
    await ffw.loadEngine();
    const a = await analyseVideo(
      { file: S.file, url: S.url, duration: S.meta.duration, srcName: S.srcName },
      (f, l) => { setBar(els.analyseBar, f); els.analyseStatus.textContent = l; }
    );
    S.srcWritten = true;
    S.analysis = a;
    S.candidates = pickMoments(a, 3);
    await renderCandidates();
    setBar(els.analyseBar, 1);
    els.analyseStatus.textContent = S.candidates.length
      ? `Found ${S.candidates.length} best moment${S.candidates.length > 1 ? 's' : ''} — pick one, then fine-tune it below.`
      : 'No moments found — trim manually with the sliders below.';
    status('Analysis done. Your video never left this device.');
    saveNow();
  } catch (e) {
    els.analyseStatus.textContent = 'Analysis failed: ' + e.message + ' You can still trim manually below.';
  } finally { els.analyseBtn.disabled = false; }
});

/* Short, honest reasons for a moment's score, derived from the real
   score components pickMoments computed (core.scoreComponents) — what
   the moment actually contains, never a "virality" claim. Candidates
   restored from a saved project keep their components too
   (projects.sanitizeCandidate), so the chips survive a resume. */
function reasonChips(c) {
  const p = c.parts;
  if (!p) return '';
  const chips = [];
  if (p.loudness >= 0.7) chips.push('Loud and clear');
  if (p.motion >= 0.6) chips.push('Lots of movement');
  if (p.hook >= 0.65) chips.push('Strong opening seconds');
  if (p.scenes >= 0.6) chips.push('Lots of scene changes');
  if (p.silence <= 0.02 && p.loudness >= 0.4) chips.push('No dead air');
  return chips.slice(0, 3).join(' · ');
}

async function renderCandidates() {
  els.candidates.innerHTML = '';
  els.candSection.hidden = S.candidates.length === 0;
  const g = cropGeometry(S.meta.vw || 16, S.meta.vh || 9, 0.5, 0.5, 1);
  const cards = [];
  for (const c of S.candidates) {
    const card = document.createElement('div');
    card.className = 'card cand';
    const chips = reasonChips(c);
    card.innerHTML = `<div class="thumbwrap"><canvas width="216" height="384"></canvas></div>
      <h3>Best moment #${c.rank}</h3>
      <p>${fmtTime(c.start)} → ${fmtTime(c.end)} · ${Math.round(c.end - c.start)}s</p>
      <div class="scorebar"><div style="width:${Math.round(c.score * 100)}%"></div></div>
      <p class="fine">Moment score ${Math.round(c.score * 100)}/100</p>
      ${chips ? `<p class="fine">${escapeHtml(chips)}</p>` : ''}
      <button class="cta small" type="button">Use this moment</button>`;
    card.querySelector('button').addEventListener('click', () => {
      S.start = c.start; S.end = c.end; S.selectedRank = c.rank;
      document.querySelectorAll('.cand').forEach(x => x.classList.remove('sel'));
      card.classList.add('sel');
      syncEditor(true);
      saveNow();
      status(`Moment #${c.rank} loaded in the editor — fine-tune, add captions, export.`);
    });
    els.candidates.appendChild(card);
    cards.push([card, c]);
  }
  /* Thumbnails fill in AFTER every card is on screen — the choices must
     never wait on frame grabs. */
  for (const [card, c] of cards) {
    try {
      const cv = await grabFrame(S.url, Math.min(c.start + 1.5, c.end - 0.1), g, 216, 384);
      card.querySelector('canvas').getContext('2d').drawImage(cv, 0, 0);
    } catch (e) { /* thumbnail is decorative; the card still works */ }
  }
}

/* ---------------- Editor ---------------- */
function syncEditor(seek) {
  const d = S.meta.duration || 0;
  for (const r of [els.startRange, els.endRange]) { r.max = d.toFixed(1); r.step = 0.1; }
  els.startRange.value = S.start; els.endRange.value = S.end;
  els.startRead.textContent = fmtTime(S.start);
  els.endRead.textContent = fmtTime(S.end);
  els.durRead.textContent = `${(S.end - S.start).toFixed(1)}s` + (S.end - S.start > 60 ? ' — over 60s: fine for Reels/TikTok; YouTube Shorts allows up to 3 minutes now, classic Shorts were 60s.' : '');
  if (seek) { els.preview.currentTime = S.start; }
  refreshOverlays();
  drawWave();
  scheduleSave();
  if (S.captions) els.capStatus.textContent = 'Range changed — re-time your captions so they match the new start/end.';
}
els.startRange.addEventListener('input', e => { S.start = Math.min(+e.target.value, S.end - 1); syncEditor(false); });
els.endRange.addEventListener('input', e => { S.end = Math.max(+e.target.value, S.start + 1); syncEditor(false); });
els.startRange.addEventListener('change', () => { els.preview.currentTime = S.start; });
els.endRange.addEventListener('change', () => { els.preview.currentTime = Math.max(S.start, S.end - 2); });

function applyCropPreview() {
  const g = crop(), v = els.preview;
  if (!S.meta.vw) return;
  v.style.width = (S.meta.vw / g.w * 100) + '%';
  v.style.height = (S.meta.vh / g.h * 100) + '%';
  v.style.left = (-(g.x / g.w) * 100) + '%';
  v.style.top = (-(g.y / g.h) * 100) + '%';
}
els.panX.addEventListener('input', e => { S.panX = +e.target.value; applyCropPreview(); scheduleSave(); });
els.panY.addEventListener('input', e => { S.panY = +e.target.value; applyCropPreview(); scheduleSave(); });
els.zoom.addEventListener('input', e => { S.zoom = +e.target.value; applyCropPreview(); scheduleSave(); });

els.titleInput.addEventListener('input', e => {
  if (!els.hookInput.dataset.touched) els.hookInput.value = hookFromTitle(e.target.value);
  refreshOverlays();
  scheduleSave();
});
els.hookInput.addEventListener('input', e => { els.hookInput.dataset.touched = '1'; refreshOverlays(); scheduleSave(); });
els.scriptText.addEventListener('input', () => scheduleSave());

els.playBtn.addEventListener('click', () => {
  if (!S.file) { status('Add a video first — Step 1 above'); return; }
  const v = els.preview;
  if (v.paused) {
    if (v.currentTime < S.start || v.currentTime >= S.end - 0.05) v.currentTime = S.start;
    v.play();
    els.playBtn.textContent = '❚❚ Pause';
  } else { v.pause(); els.playBtn.textContent = '▶ Play moment'; }
});
els.preview.addEventListener('pause', () => { els.playBtn.textContent = '▶ Play moment'; });
els.preview.addEventListener('timeupdate', () => {
  const v = els.preview;
  if (!v.paused && v.currentTime >= S.end) { v.pause(); v.currentTime = S.start; }
  refreshOverlays();
});

/* Caption + hook overlays, driven by the preview clock. */
function refreshOverlays() {
  const v = els.preview;
  const rel = v.currentTime - S.start;
  const hook = els.hookInput.value.trim();
  els.hookOverlay.textContent = hook;
  els.hookOverlay.style.display = hook && rel >= -0.05 && rel < 2 && S.meta.duration ? 'block' : 'none';
  let html = '';
  if (S.captions) {
    const t = v.currentTime;
    const ev = S.captions.events.find(e => t >= e.start && t < e.end);
    if (ev) {
      const chunk = S.captions.chunks[ev.chunk];
      const hl = B.getCaptionPreset(S.capStyle).highlight;
      html = chunk.words.map((w, i) => hl && i === ev.wordIndex ? `<span class="on">${escapeHtml(w.w)}</span>` : escapeHtml(w.w)).join(' ');
    }
  }
  els.capOverlay.innerHTML = html;
  els.capOverlay.style.display = html ? 'block' : 'none';
}

/* ---------------- Captions ---------------- */
document.querySelectorAll('input[name="capmode"]').forEach(r => r.addEventListener('change', () => {
  S.capMode = r.value;
  $('scriptBox').hidden = S.capMode !== 'script';
  $('speechBox').hidden = S.capMode !== 'speech';
  if (S.capMode === 'none') { S.captions = null; renderCapList(); refreshOverlays(); }
  scheduleSave();
}));

els.scriptBtn.addEventListener('click', () => {
  const text = els.scriptText.value.trim();
  if (!text) { els.capStatus.textContent = 'Paste the words spoken in this moment first.'; return; }
  S.captions = buildCaptions(text, S.start, S.end);
  els.capStatus.textContent = `${S.captions.chunks.length} caption lines timed across your moment. Play the preview to check them.`;
  renderCapList(); refreshOverlays();
  saveNow();
});

function renderCapList() {
  if (!S.captions || !S.captions.chunks.length) { els.capList.innerHTML = ''; return; }
  els.capList.innerHTML = S.captions.chunks.map(c =>
    `<div class="capline"><span>${fmtTime(c.start - S.start)} – ${fmtTime(c.end - S.start)}</span><span>${escapeHtml(c.text)}</span></div>`).join('');
}

/* Speech captions — honest mechanics (same as CutMint): the browser's
   recogniser listens through the microphone while the moment plays out
   loud. It cannot read the file directly. Chrome's recogniser is a Google
   service; ClipMint itself receives and stores nothing. */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SR) {
  els.speechBtn.disabled = true;
  els.speechNote.textContent = 'Speech recognition is not available in this browser — Chrome on desktop supports it. You can still paste your script instead.';
}
els.speechBtn.addEventListener('click', () => {
  if (S.speech) { S.speech.stop(); return; }
  if (!SR) return;
  const rec = new SR();
  rec.continuous = true; rec.interimResults = false; rec.lang = 'en-US';
  const v = els.preview;
  const phrases = [];
  let running = true, t0 = null, lastEnd = S.start;
  const session = { stop };
  S.speech = session;
  els.speechBtn.textContent = '■ Stop listening';
  v.muted = false; v.currentTime = S.start; v.play();
  t0 = performance.now();
  const poll = setInterval(() => {
    if (!running) { clearInterval(poll); return; }
    if (v.currentTime >= S.end - 0.05 || v.paused) stop();
  }, 250);
  rec.onresult = (ev) => {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (!r.isFinal) continue;
      const text = r[0].transcript.trim();
      if (!text) continue;
      const now = clamp(S.start + (performance.now() - t0) / 1000, S.start, S.end);
      const words = text.split(/\s+/).length;
      const est = clamp(words / 2.6, 0.8, Math.max(0.8, now - lastEnd));
      phrases.push({ text, start: round3(Math.max(lastEnd, now - est)), end: round3(now) });
      lastEnd = now;
    }
  };
  rec.onend = () => { if (running) { try { rec.start(); } catch (e) {} } };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed') { els.capStatus.textContent = 'Microphone permission was blocked — speech captions need mic access because the browser listens while the moment plays.'; stop(); }
  };
  function stop() {
    if (!running) return;
    running = false;
    clearInterval(poll);
    try { rec.stop(); } catch (e) {}
    v.pause();
    S.speech = null;
    els.speechBtn.textContent = '🎙 Start speech captions';
    if (phrases.length) {
      S.captions = buildCaptionsFromPhrases(phrases);
      els.capStatus.textContent = `${S.captions.chunks.length} caption lines from speech. Timings are estimates — check them in the preview.`;
      renderCapList(); refreshOverlays();
      saveNow();
    } else {
      els.capStatus.textContent = 'No speech was recognised. Check the volume is up and the mic is allowed — or paste the script instead.';
    }
  }
  try { rec.start(); } catch (e) { els.capStatus.textContent = 'Could not start speech recognition: ' + e.message; S.speech = null; }
});

/* ---------------- Wave A: silence map, project bundle, caption styles ----------------
   Silence map: peaks + silent spans decoded from the visitor's own
   file by WebAudio (analysis.decodeFileWaveform). Clicking a shaded
   span trims the selected moment's edge to the silence boundary —
   only an edge; a span in the middle changes nothing and we say so. */
function drawWave() {
  if (!S.wave || !els.waveCanvas) return;
  const cv = els.waveCanvas, ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const dur = S.wave.duration || S.meta.duration || 1;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(233,236,255,0.15)';
  for (const r of S.wave.silences) {
    const x = r.start / dur * W, w = Math.max(2, (r.end - r.start) / dur * W);
    ctx.fillRect(x, 0, w, H);
  }
  ctx.fillStyle = '#7C3AED';
  const peaks = S.wave.peaks, bw = W / peaks.length;
  peaks.forEach((p, i) => {
    const h = Math.max(1, p * (H - 8));
    ctx.fillRect(i * bw + 0.5, (H - h) / 2, Math.max(1, bw - 1), h);
  });
  if (S.end > S.start && S.meta.duration) {
    ctx.strokeStyle = '#A78BFA'; ctx.lineWidth = 2;
    const x = S.start / dur * W, w = (S.end - S.start) / dur * W;
    ctx.strokeRect(x, 1, w, H - 2);
  }
}

if (els.waveCanvas) els.waveCanvas.addEventListener('click', e => {
  if (!S.wave) return;
  const rect = els.waveCanvas.getBoundingClientRect();
  const dur = S.wave.duration || S.meta.duration || 0;
  if (!dur || !rect.width) return;
  const t = (e.clientX - rect.left) / rect.width * dur;
  const span = B.silenceAt(S.wave.silences, t);
  if (!span) {
    els.waveStatus.textContent = 'That spot is not silent — click a shaded span that touches the start or end of your selected moment to trim the dead air off that edge.';
    return;
  }
  const tr = B.silenceTrim(S.wave.silences, S.start, S.end);
  if (!tr.changed) {
    els.waveStatus.textContent = `That silence (${fmtTime(span.start)} → ${fmtTime(span.end)}) does not touch the start or end of your selected moment (${fmtTime(S.start)} → ${fmtTime(S.end)}), so there is no edge to trim to it. Only silence at an edge can be trimmed.`;
    return;
  }
  S.start = tr.start; S.end = tr.end;
  syncEditor(true);
  saveNow();
  els.waveStatus.textContent = `Trimmed to the silence boundary — your moment is now ${fmtTime(S.start)} → ${fmtTime(S.end)}.`;
  status('Moment trimmed using the silence map.');
});

/* Project bundle: export downloads the full studio state as one .json
   file; import reads it back and then follows the SAME re-link rule as
   a saved project — the visitor re-picks the video and it must match
   name + size + type (fileMatchesProject), or it is refused honestly. */
if (els.bundleExportBtn) els.bundleExportBtn.addEventListener('click', () => {
  const snap = snapshotProject();
  const json = snap && P.exportBundle(snap);
  if (!json) { els.bundleStatus.textContent = 'Add a video first — a project file holds the settings for one video.'; return; }
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'clipmint-project.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  els.bundleStatus.textContent = 'Project file downloaded — moments, selection, crop, captions, hook and caption style. The video is not in it (it never leaves this device); whoever opens it re-selects the same video.';
});
if (els.bundleImportBtn) els.bundleImportBtn.addEventListener('click', () => els.bundleInput.click());
if (els.bundleInput) els.bundleInput.addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const project = P.parseBundle(await f.text().catch(() => ''));
  if (!project) {
    els.bundleStatus.textContent = 'That is not a ClipMint project file — nothing was imported. Export a project from ClipMint Studio to get the right file.';
    return;
  }
  P.saveProject(store, project);
  savedProject = P.loadProject(store);
  pendingRestore = project;
  renderResume();
  els.bundleStatus.textContent = `Project imported for ${project.fileName} — now re-select that exact video and your moments, crop, captions and hook will be put back.`;
  status('Project file imported. Re-select the same video to finish.');
  els.fileInput.click();
});

/* Caption style presets: one choice drives the preview overlay and
   the PNG-overlay burn-in alike, and is saved with the project. */
function applyCapPreset() {
  if (!els.capOverlay) return;
  const p = B.getCaptionPreset(S.capStyle);
  els.capOverlay.classList.toggle('pos-top', p.previewPos === 'top');
  els.capOverlay.classList.toggle('pos-centre', p.previewPos === 'centre');
  els.capOverlay.style.fontSize = Math.round(19 * p.previewScale) + 'px';
}
if (els.capStyle) els.capStyle.addEventListener('change', e => {
  S.capStyle = B.getCaptionPreset(e.target.value).id;
  applyCapPreset();
  refreshOverlays();
  scheduleSave();
});
applyCapPreset();

/* ---------------- Export ---------------- */
function wrapWords(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

async function canvasPng(draw, W, H) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  draw(c.getContext('2d'), W, H);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

/* Hook title PNG: big bold text near the top, shown for the first 2s.
   Drawn at the export frame size (k scales the 720-wide design). */
function hookPng(hook, W = 720, H = 1280) {
  const k = W / 720;
  return canvasPng((ctx, w2, h2) => {
    ctx.font = `800 ${Math.round(62 * k)}px Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = wrapWords(ctx, hook.toUpperCase(), w2 * 0.88).slice(0, 3);
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 14 * k; ctx.shadowOffsetY = 4 * k;
    ctx.fillStyle = '#FFFFFF';
    lines.forEach((l, i) => ctx.fillText(l, w2 / 2, (120 + i * 74) * k));
  }, W, H);
}

/* Caption PNG (the ONLY caption burn-in path — see renderShort for why
   libass is never trusted in the wasm engine): full frame, the chunk
   drawn in the chosen preset's size and position, with the active word
   in violet when the preset highlights — same look as the preview
   overlay. */
function captionPng(chunk, activeIdx, preset, W = 720, H = 1280) {
  const p = preset || B.getCaptionPreset(S.capStyle);
  const k = W / 720;                 // preset sizes/margins are designed at 720 wide
  const marginV = p.marginV * k;
  return canvasPng((ctx, w2, h2) => {
    const fs = Math.round(p.size * k);
    ctx.font = `700 ${fs}px Arial, sans-serif`;
    // Lay words out into ≤2 centred lines, keeping per-word widths.
    const spaceW = ctx.measureText(' ').width;
    const lines = [[]];
    let lineW = 0;
    chunk.words.forEach((w, i) => {
      const ww = ctx.measureText(w.w).width;
      if (lineW > 0 && lineW + spaceW + ww > W * 0.88 && lines.length < 2) { lines.push([]); lineW = 0; }
      lines[lines.length - 1].push({ w: w.w, i, ww });
      lineW += (lineW > 0 ? spaceW : 0) + ww;
    });
    const lh = fs * 1.3, blockH = lines.length * lh + 26 * k;
    const y0 = p.previewPos === 'top' ? marginV
      : p.previewPos === 'centre' ? (H - blockH) / 2
      : H - marginV - blockH;
    const maxW = Math.max(...lines.map(l => l.reduce((a, x) => a + x.ww, 0) + spaceW * (l.length - 1)));
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.beginPath(); ctx.roundRect(W / 2 - maxW / 2 - 22 * k, y0, maxW + 44 * k, blockH, 16 * k); ctx.fill();
    lines.forEach((line, li) => {
      const lw = line.reduce((a, x) => a + x.ww, 0) + spaceW * (line.length - 1);
      let x = W / 2 - lw / 2;
      const y = y0 + 13 * k + lh * (li + 0.5);
      ctx.textBaseline = 'middle';
      for (const part of line) {
        ctx.fillStyle = p.highlight && part.i === activeIdx ? '#A78BFA' : '#FFFFFF';
        ctx.fillText(part.w, x, y);
        x += part.ww + spaceW;
      }
    });
  }, W, H);
}

/* ---------------- Sponsored link on download (once per session) ----------------
   The footer carries one labelled "Sponsored" link (the site's Smartlink).
   A genuine download click — Export MP4, the finished Short's download
   link, or Save thumbnail — also opens that link ONCE per browser session
   in a new tab. The download itself is never blocked, delayed or rerouted:
   this only ever adds a tab, and the once-per-session flag is set only
   when the tab really opened (a blocked popup leaves the chance for the
   next genuine click). */
const smartlinkSession = (() => { try { return window.sessionStorage; } catch (e) { return null; } })();
function openSmartlinkOnce() {
  try {
    if (!smartlinkSession || smartlinkSession.getItem('clipmint.smartlink.v1')) return;
    const link = document.querySelector('footer a[rel~="sponsored"]');
    if (!link || !link.href) return;
    const w = window.open(link.href, '_blank');
    if (w) { w.opener = null; smartlinkSession.setItem('clipmint.smartlink.v1', '1'); }
  } catch (e) { /* an ad call must never disturb a download */ }
}

/* Render ONE Short (720×1280 MP4, or 1080×1920 at the Full HD
   quality setting) for [start, end] with the current
   crop, hook and caption style. Shared by the single export and the
   batch queue. `caps` is the captions object to burn (or null); the
   caller decides which moment the captions belong to. Returns the MP4
   Blob. Temp files are cleaned up; the source stays in the FS. */
async function renderShort({ start, end, caps, onFrac }) {
  const dur = end - start;
  const written = [];
  try {
    await ffw.loadEngine();
    if (!S.srcWritten) {
      await ffw.writeFile(S.srcName, new Uint8Array(await S.file.arrayBuffer()));
      S.srcWritten = true;
    }
    /* Caption burn-in ALWAYS uses the per-word PNG-overlay path below.
       The pinned @ffmpeg/core wasm ships no fonts, so its libass
       `subtitles` filter — though probeFilters reports it exists —
       renders nothing: exports claimed "· captions" while containing
       none (Phase-1 review, release-blocking). The PNG path is drawn
       by this app's own canvas code, so what the preview shows is
       what the export contains. Do not reintroduce an ASS/libass
       branch unless it is gated on a check that proves glyphs
       actually render in the wasm engine. */
    const dims = outDims();
    const captionPngs = [];
    if (caps) {
      const evs = caps.events.slice(0, 240);
      const preset = B.getCaptionPreset(S.capStyle);
      for (let i = 0; i < evs.length; i++) {
        const name = `cap${i}.png`;
        await ffw.writeFile(name, await captionPng(caps.chunks[evs[i].chunk], evs[i].wordIndex, preset, dims.w, dims.h));
        written.push(name);
        captionPngs.push({ name, start: round3(evs[i].start - start), end: round3(evs[i].end - start) });
      }
    }
    let hookName = null;
    const hook = els.hookInput.value.trim();
    if (hook) {
      hookName = 'hook.png';
      await ffw.writeFile(hookName, await hookPng(hook, dims.w, dims.h));
      written.push(hookName);
    }
    if (onFrac) onFrac(0.08);
    ffw.setProgress(({ time }) => { if (onFrac) onFrac(0.08 + 0.9 * clamp(time / 1e6 / Math.max(1, dur), 0, 1)); });
    const baseArgs = {
      srcName: S.srcName, outName: 'short.mp4', start, dur,
      crop: crop(), hookPng: hookName, captionPngs,
      outW: dims.w, outH: dims.h
    };
    try {
      await ffw.exec(shortArgs({ ...baseArgs, hasAudio: S.analysis ? S.analysis.hasAudio : true }));
    } catch (e) {
      // Without an analysis run we guessed the file has audio; a silent
      // source makes that fail — retry once with a generated silent track.
      if (S.analysis) throw e;
      await ffw.exec(shortArgs({ ...baseArgs, hasAudio: false }));
    }
    ffw.setProgress(null);
    written.push('short.mp4');
    const data = await ffw.readFile('short.mp4');
    if (onFrac) onFrac(1);
    return new Blob([data.buffer], { type: 'video/mp4' });
  } finally {
    ffw.setProgress(null);
    for (const f of written) ffw.deleteFile(f);
  }
}

els.exportBtn.addEventListener('click', async () => {
  if (!S.file) {
    status('Add a video first — Step 1 above');
    els.exportStatus.textContent = 'Add a video first — Step 1 above';
    return;
  }
  if (S.exporting) return;
  S.exporting = true;
  openSmartlinkOnce();
  els.exportBtn.disabled = true;
  if (els.batchBtn) els.batchBtn.disabled = true;
  els.dlLink.hidden = true;
  const setP = (f, l) => { setBar(els.exportBar, f); if (l) els.exportStatus.textContent = l; };
  try {
    setP(0.02, 'Loading the video engine (one-time download, ~32 MB)…');
    const blob = await renderShort({
      start: S.start, end: S.end,
      caps: S.captions && S.captions.events.length ? S.captions : null,
      onFrac: f => setP(0.05 + 0.95 * f, f >= 1 ? '' : 'Rendering your Short…')
    });
    const url = URL.createObjectURL(blob);
    if (els.resultVideo) { els.resultVideo.src = url; els.resultVideo.hidden = false; }
    els.dlLink.href = url;
    els.dlLink.download = 'clipmint-short.mp4';
    els.dlLink.hidden = false;
    els.dlLink.click();
    const dims = outDims();
    setP(1, `Done — your Short (${(blob.size / 1048576).toFixed(1)} MB, ${dims.w}×${dims.h}) is downloading. It was made entirely on this device.`);
    /* Export history: recorded ONLY here, after a real render finished
       on this device — never pre-filled, never from a server. */
    P.recordExport(store, {
      at: Date.now(), fileName: S.file.name, start: S.start, end: S.end,
      sizeBytes: blob.size, hook: els.hookInput.value.trim(),
      hasCaptions: !!(S.captions && S.captions.events.length),
      res: `${dims.w}×${dims.h}`
    });
    renderHistory();
  } catch (e) {
    setP(0, 'Export failed: ' + e.message);
  } finally {
    S.exporting = false;
    els.exportBtn.disabled = false;
    if (els.batchBtn) els.batchBtn.disabled = false;
  }
});

/* Batch export (Wave A, ZIP since Phase 2): render every found moment
   one after another in a queue, then download them together as ONE
   .zip file (a single moment downloads as the plain MP4). Crop, hook
   and caption style apply to all; the timed captions are burned ONLY
   into the moment they were timed for — putting them on another
   moment would put the wrong words on screen, so the others export
   without them and the status line says exactly that. */
if (els.batchBtn) els.batchBtn.addEventListener('click', async () => {
  if (!S.file) {
    status('Add a video first — Step 1 above');
    if (els.batchStatus) els.batchStatus.textContent = 'Add a video first — Step 1 above';
    return;
  }
  if (S.exporting) return;
  const items = S.candidates.length
    ? S.candidates.map(c => ({ ...c }))
    : [{ start: S.start, end: S.end, rank: 0 }];
  S.exporting = true;
  openSmartlinkOnce();
  els.exportBtn.disabled = true;
  els.batchBtn.disabled = true;
  const total = items.length;
  const setB = t => { if (els.batchStatus) els.batchStatus.textContent = t; };
  try {
    setB(`Batch export: rendering ${total} moment${total > 1 ? 's' : ''} one after another${total > 1 ? ' — they download together as one ZIP file when all are ready' : ''}. Keep this tab open.`);
    const results = await B.runBatch(items, async (item, i) => {
      const capsHere = S.captions && S.captions.events.length &&
        Math.abs(item.start - S.start) < 0.01 && Math.abs(item.end - S.end) < 0.01 ? S.captions : null;
      const blob = await renderShort({
        start: item.start, end: item.end, caps: capsHere,
        onFrac: f => setBar(els.exportBar, (i + f) / total)
      });
      const dims = outDims();
      P.recordExport(store, {
        at: Date.now(), fileName: S.file.name, start: item.start, end: item.end,
        sizeBytes: blob.size, hook: els.hookInput.value.trim(), hasCaptions: !!capsHere,
        res: `${dims.w}×${dims.h}`
      });
      return { name: `clipmint-short-${item.rank || i + 1}.mp4`, blob };
    }, (i, n, item, phase) => {
      if (phase === 'start') setB(`Batch: rendering moment ${item.rank || i + 1} of ${n} — ${fmtTime(item.start)} → ${fmtTime(item.end)}…`);
      if (phase === 'error') setB(`Batch: moment ${item.rank || i + 1} failed — continuing with the next one.`);
    });
    renderHistory();
    const made = results.filter(r => r.ok).map(r => r.value);
    const ok = made.length;
    if (ok === 1) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(made[0].blob);
      a.download = made[0].name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } else if (ok > 1) {
      setB(`Batch: packing ${ok} Shorts into one ZIP file…`);
      const zipFiles = [];
      for (const m of made) zipFiles.push({ name: m.name, data: new Uint8Array(await m.blob.arrayBuffer()) });
      const zipBlob = new Blob([B.zipStore(zipFiles)], { type: 'application/zip' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zipBlob);
      a.download = 'clipmint-shorts.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    setBar(els.exportBar, 1);
    setB(`Batch done: ${ok} of ${total} Short${total > 1 ? 's' : ''} downloaded${ok > 1 ? ' in one ZIP file' : ''}.` +
      (ok < total ? ' The failed ones can be exported one by one above.' : '') +
      (S.captions && S.captions.events.length && total > 1
        ? ' Your timed captions were burned only into the moment they were timed for; crop, hook and caption style applied to all.'
        : ''));
  } finally {
    S.exporting = false;
    els.exportBtn.disabled = false;
    els.batchBtn.disabled = false;
  }
});

/* A manual re-click of the finished Short's download link is also a
   genuine download click (covers the case where the export-time tab was
   popup-blocked). The session gate still caps it at once per session. */
els.dlLink.addEventListener('click', openSmartlinkOnce);

els.thumbBtn.addEventListener('click', async () => {
  if (!S.url) { status('Add a video first — Step 1 above'); return; }
  try {
    const canvas = await grabFrame(S.url, els.preview.currentTime || S.start, crop(), 720, 1280);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'clipmint-thumbnail.jpg';
    a.click();
    openSmartlinkOnce();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    status('Thumbnail saved — the exact frame and crop from your preview.');
  } catch (e) { status('Thumbnail failed: ' + e.message); }
});

/* Export quality control (Phase-2 stretch): rendered by JS into the
   existing export controls, just before the Export MP4 button — a
   plain <select> switching renderShort between 720×1280 (standard)
   and 1080×1920 (full HD). Session-only; 720 remains the default. */
if (els.exportBtn && els.exportBtn.parentNode) {
  const lab = document.createElement('label');
  lab.className = 'fine';
  lab.appendChild(document.createTextNode('Export quality '));
  const sel = document.createElement('select');
  sel.id = 'qualitySel';
  sel.setAttribute('aria-label', 'Export quality');
  for (const [v, t] of [['720', '720 × 1280 — Standard'], ['1080', '1080 × 1920 — Full HD']]) {
    const opt = document.createElement('option');
    opt.value = v; opt.textContent = t;
    sel.appendChild(opt);
  }
  sel.value = S.outSize;
  sel.addEventListener('change', () => {
    S.outSize = sel.value === '1080' ? '1080' : '720';
    const d = outDims();
    status(`Export quality set to ${d.w}×${d.h}.`);
  });
  lab.appendChild(sel);
  els.exportBtn.parentNode.insertBefore(lab, els.exportBtn);
}

/* On load: offer to resume the saved project (if any) and show the
   export history recorded on this device. */
renderResume();
renderHistory();
