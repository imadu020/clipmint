/* ClipMint Studio — saved projects + export history (Wave 2).
   Pure logic, no DOM: imported by the browser app and by the Node unit
   tests. Persistence is localStorage ONLY, and it stores project
   SETTINGS — never the video file. Browsers cannot reliably hand a
   File back across sessions, and ClipMint's promise is that the video
   never leaves the device; so a saved project remembers the file's
   name/size/type, and on return the visitor re-selects the same file
   and the saved settings are applied to it. A file only counts as
   "the same" when name AND size (and type, when known) all match.

   Storage goes through a minimal {getItem,setItem,removeItem} interface
   so tests can use an in-memory fake and the app can pass localStorage.
   Every read is defensive: corrupt or foreign data parses to null/[]. */

export const PROJECT_KEY = 'clipmint.project.v1';
export const HISTORY_KEY = 'clipmint.exports.v1';
export const PROJECT_VERSION = 1;
export const HISTORY_LIMIT = 20;

const MAX_TEXT = 2000;          // title / hook / file name caps
const MAX_SCRIPT = 20000;       // pasted script cap
const MAX_CANDIDATES = 10;
const MAX_CAP_EVENTS = 2400;    // matches the export PNG-path ceiling ×10
const MAX_CAP_CHUNKS = 600;

const num = (v, fallback = 0) => (typeof v === 'number' && isFinite(v) ? v : fallback);
const str = (v, cap = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, cap) : '');
const clampN = (v, a, b, fallback) => Math.min(b, Math.max(a, num(v, fallback)));

/* Score components (core.scoreComponents) ride along with a candidate
   so a resumed project can still show the honest reason chips for each
   moment. Anything malformed is dropped, never trusted. */
function sanitizeParts(p) {
  if (!p || typeof p !== 'object') return null;
  const out = {};
  for (const k of ['loudness', 'peak', 'motion', 'hook', 'scenes', 'silence', 'score']) {
    const v = num(p[k], NaN);
    if (!isFinite(v)) return null;
    out[k] = clampN(v, 0, 1, 0);
  }
  return out;
}

function sanitizeCandidate(c) {
  if (!c || typeof c !== 'object') return null;
  const start = num(c.start, -1), end = num(c.end, -1);
  if (start < 0 || end <= start) return null;
  const out = {
    start: Math.round(start * 1000) / 1000,
    end: Math.round(end * 1000) / 1000,
    score: clampN(c.score, 0, 1, 0),
    rank: Math.max(1, Math.round(num(c.rank, 1)))
  };
  const parts = sanitizeParts(c.parts);
  if (parts) out.parts = parts;
  return out;
}

/* Captions are kept in the exact {chunks, events} shape core.js builds,
   so a restored project can export without re-timing. Anything that
   does not look like that shape is dropped, never trusted. */
function sanitizeCaptions(caps) {
  if (!caps || typeof caps !== 'object' || !Array.isArray(caps.chunks) || !Array.isArray(caps.events)) return null;
  if (!caps.chunks.length || !caps.events.length) return null;
  if (caps.chunks.length > MAX_CAP_CHUNKS || caps.events.length > MAX_CAP_EVENTS) return null;
  const chunks = [];
  for (const ch of caps.chunks) {
    if (!ch || !Array.isArray(ch.words) || !ch.words.length) return null;
    const words = [];
    for (const w of ch.words) {
      if (!w || typeof w.w !== 'string') return null;
      words.push({ w: w.w.slice(0, 200), start: num(w.start), end: num(w.end) });
    }
    chunks.push({ start: num(ch.start), end: num(ch.end), text: str(ch.text, 500), words });
  }
  const events = [];
  for (const ev of caps.events) {
    if (!ev || typeof ev !== 'object') return null;
    const chunk = Math.round(num(ev.chunk, -1));
    if (chunk < 0 || chunk >= chunks.length) return null;
    events.push({ start: num(ev.start), end: num(ev.end), chunk, wordIndex: Math.max(0, Math.round(num(ev.wordIndex))) });
  }
  return { chunks, events };
}

/* Normalise any raw object into a valid saved project, or null when it
   carries nothing worth resuming (no file identity). `now` is injected
   for testability. */
export function sanitizeProject(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const fileName = str(raw.fileName);
  const fileSize = num(raw.fileSize, -1);
  if (!fileName || fileSize < 0) return null;
  const candidates = (Array.isArray(raw.candidates) ? raw.candidates : [])
    .map(sanitizeCandidate).filter(Boolean).slice(0, MAX_CANDIDATES)
    .sort((a, b) => a.rank - b.rank);
  const capMode = ['script', 'speech', 'none'].includes(raw.capMode) ? raw.capMode : 'script';
  return {
    version: PROJECT_VERSION,
    savedAt: num(raw.savedAt, now) || now,
    fileName,
    fileSize: Math.round(fileSize),
    fileType: str(raw.fileType, 100),
    duration: Math.max(0, num(raw.duration)),
    candidates,
    selectedRank: Math.max(0, Math.round(num(raw.selectedRank))),
    start: Math.max(0, num(raw.start)),
    end: Math.max(0, num(raw.end)),
    panX: clampN(raw.panX, 0, 1, 0.5),
    panY: clampN(raw.panY, 0, 1, 0.5),
    zoom: clampN(raw.zoom, 1, 2.5, 1),
    title: str(raw.title),
    hook: str(raw.hook),
    hookTouched: raw.hookTouched === true,
    capMode,
    capStyle: str(raw.capStyle, 40),
    scriptText: str(raw.scriptText, MAX_SCRIPT),
    captions: capMode === 'none' ? null : sanitizeCaptions(raw.captions)
  };
}

export function serializeProject(state, now = Date.now()) {
  const p = sanitizeProject({ ...state, savedAt: now }, now);
  return p ? JSON.stringify(p) : null;
}

export function parseProject(json, now = Date.now()) {
  if (typeof json !== 'string' || !json) return null;
  try { return sanitizeProject(JSON.parse(json), now); } catch (e) { return null; }
}

/* Does a freshly picked file match the saved project? Name + size must
   both match; type must match too when both sides know it. This is what
   stops saved timings/crop being applied to the WRONG video. */
export function fileMatchesProject(project, file) {
  if (!project || !file) return false;
  if (project.fileName !== file.name) return false;
  if (project.fileSize !== file.size) return false;
  if (project.fileType && file.type && project.fileType !== file.type) return false;
  return true;
}

export function saveProject(storage, state, now = Date.now()) {
  const json = serializeProject(state, now);
  if (!json || !storage) return false;
  try { storage.setItem(PROJECT_KEY, json); return true; } catch (e) { return false; }
}

export function loadProject(storage, now = Date.now()) {
  if (!storage) return null;
  try { return parseProject(storage.getItem(PROJECT_KEY), now); } catch (e) { return null; }
}

export function clearProject(storage) {
  if (!storage) return;
  try { storage.removeItem(PROJECT_KEY); } catch (e) { /* storage gone — nothing to clear */ }
}

/* ---------- Project bundle export / import (Wave A) ----------
   A bundle is the full studio state — moments, selection, sliders,
   crop, captions, hook, caption style — as ONE downloadable .json
   file, so a project can move to another device or be shared. The
   VIDEO IS NEVER IN THE BUNDLE (it never leaves the device it is on);
   on import the visitor re-picks the video and the strict
   fileMatchesProject rule applies exactly as for a saved project.
   The envelope is labelled so a random JSON file is refused honestly
   instead of being half-applied. */
export const BUNDLE_APP = 'clipmint';
export const BUNDLE_TYPE = 'project';
export const BUNDLE_VERSION = 1;

export function exportBundle(state, now = Date.now()) {
  const project = sanitizeProject(state, now);
  if (!project) return null;
  return JSON.stringify({
    app: BUNDLE_APP, type: BUNDLE_TYPE, version: BUNDLE_VERSION,
    exportedAt: now, project
  }, null, 2);
}

export function parseBundle(json, now = Date.now()) {
  if (typeof json !== 'string' || !json) return null;
  let raw;
  try { raw = JSON.parse(json); } catch (e) { return null; }
  if (!raw || typeof raw !== 'object') return null;
  if (raw.app !== BUNDLE_APP || raw.type !== BUNDLE_TYPE) return null;
  if (raw.version !== BUNDLE_VERSION) return null;
  return sanitizeProject(raw.project, now);
}

/* ---------- Export history ----------
   Entries are created ONLY from real completed exports in this browser
   (the app calls recordExport after a render actually finishes). */
export function sanitizeHistoryEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const at = num(e.at, -1);
  if (at <= 0) return null;
  const start = Math.max(0, num(e.start)), end = Math.max(0, num(e.end));
  return {
    at,
    fileName: str(e.fileName) || 'video',
    start, end,
    durationSec: Math.round((end - start) * 10) / 10,
    sizeBytes: Math.max(0, Math.round(num(e.sizeBytes))),
    hook: str(e.hook, 300),
    hasCaptions: e.hasCaptions === true,
    res: str(e.res, 20)   // export frame size, e.g. '720×1280' / '1080×1920' ('' on old entries)
  };
}

export function sanitizeHistory(list) {
  if (!Array.isArray(list)) return [];
  return list.map(sanitizeHistoryEntry).filter(Boolean)
    .sort((a, b) => b.at - a.at).slice(0, HISTORY_LIMIT);
}

export function parseHistory(json) {
  if (typeof json !== 'string' || !json) return [];
  try { return sanitizeHistory(JSON.parse(json)); } catch (e) { return []; }
}

/* Prepend a real export; returns the new (capped, newest-first) list. */
export function addExportEntry(list, entry) {
  const e = sanitizeHistoryEntry(entry);
  if (!e) return sanitizeHistory(list);
  return sanitizeHistory([e, ...(Array.isArray(list) ? list : [])]);
}

export function loadHistory(storage) {
  if (!storage) return [];
  try { return parseHistory(storage.getItem(HISTORY_KEY)); } catch (e) { return []; }
}

export function recordExport(storage, entry) {
  const next = addExportEntry(loadHistory(storage), entry);
  if (storage) { try { storage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch (e) { /* full/blocked — history is best-effort */ } }
  return next;
}

export function clearHistory(storage) {
  if (!storage) return;
  try { storage.removeItem(HISTORY_KEY); } catch (e) { /* nothing to clear */ }
}
