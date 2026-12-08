# ClipMint — Deep Review, 8 Dec 2026 (Masterpiece Programme #4)

Method: real headless-Chromium drive of the local site (Playwright, FFmpeg.wasm CDN
route-shimmed locally — same code, local transport), two ffmpeg-synthesised ground-truth
clips, ffprobe verification of every export, full code read of the studio engine, live-site
byte-comparison (live == local repo), web-grounded competitor research. Repo tests: 33/33 pass.

## Inventory
Pages: index (hero + full Studio embedded + fleet directory), studio (dedicated Studio +
comparison table), tools (Hook & Title Generator, Script Timer, Caption Line Splitter),
samples (2 real Shorts), packages (legacy redirect stub → studio), faq (11 Q&As).
Flow: Step 1 Add video → Step 2 Find moments → Step 3 Edit (trim, 9:16 pan/zoom) →
Step 4 Captions (paste-script / mic speech / none × 4 style presets) → Step 5 Download
(single export, batch export, thumbnail, project bundle export/import, resume, history).
Engine: FFmpeg.wasm 0.12.15 on-device; moment scoring = loudness .30 + motion .25 +
hook terms .20 + peak .15 + scene density .10 − silence penalty (deterministic heuristic,
honestly described in the FAQ; no page claims "AI").

## Stranger walk (desktop + 390px mobile)
- Mobile: PASS — no horizontal scroll, nav wraps, zero page errors.
- Homepage copy says "the maker is right below" but the dropzone sits ~1526px down;
  the header CTA scrolls only ~119px. First-timer has to hunt.
- studio.html puts the "Project file" (bundle) section BEFORE Step 1 — a new user meets
  Export/Import before adding a video.
- Dead clicks: Export MP4 / batch / thumbnail are enabled with no file loaded and
  silently no-op on click (handlers early-return). Only Analyse is correctly disabled.
- Tools page works first try; step labelling and post-upload status lines are clear.

## YOUR OWN RESULT test (release-blocking)
Ground truth — Clip A (120s): quiet blue 0–30, loud moving 440Hz 30–75, quiet 75–90,
loud moving 880Hz 90–120. Clip B (100s): quiet green 0–50, busy testsrc2 + 660Hz 50–100.

| Check | A | B |
|---|---|---|
| Upload metadata truthful | PASS | PASS |
| Moments = own content | PASS (top-2 exactly the loud segments; #3 straddles silence) | PARTIAL (2 found, honestly reported; #2 has 10s dead head) |
| Moment thumbnails = own frames | PASS | PASS |
| Selection updates editor/preview | PASS | PASS |
| 9:16 crop preview = own frames; pan/zoom exact | PASS | PASS |
| Title → hook overlay | PASS | PASS |
| Script captions timed as previewed (ASS verified on system ffmpeg) | PASS | PASS |
| Caption presets ×4 update preview | PASS | PASS |
| Silence map + click-to-trim | PASS (exact 30.0s trim) | PASS |
| Single export: 720×1280, exact duration, own audio band + frames, hook 2s | PASS | PASS |
| Thumbnail export = own cropped frame | PASS | PASS |
| Batch export (both files, own content) | — | PASS |
| Bundle export/import (wrong file refused, right file resumes all) | PASS | — |
| **Captions present in the exported MP4** | **FAIL** | **FAIL** |

### 🔴 Release-blocking defect: captions vanish in export
Preview, Step-4 copy ("burned into the exported Short exactly as the preview shows it")
and export history ("· captions") all claim burned-in captions. Exported frames at 7
timestamps show the hook but **zero captions** (pixel-diff vs caption-free render ≈ noise).
Root cause: `studio.js` chooses the libass path whenever `ffwrap.js:probeFilters` reports
the `subtitles` filter exists — but the pinned @ffmpeg/core 0.12.10 wasm build ships no
fonts, so libass renders nothing, and the working per-word PNG-overlay fallback is never
used. The ASS itself is valid (system ffmpeg renders it perfectly, correct word
highlighted at the correct second). Fix direction: default to / verify the PNG path and
add a caption-zone frame-diff proof at a hook-free timestamp (the 6 Dec proof diffed at
t=1s, where the hook PNG alone made frames differ — why this slipped through).

### Other Phase-1 defects
- Moment quality floor (≥0.15) too permissive; boundary windows keep silent heads/tails.
- Copy overclaims: "finds the 3 best moments" is absolute but code returns 1–2 when
  that's what's strong (tests assert the 1-moment case); "word-by-word captions" reads
  as auto-transcription (default mode times a pasted script by character length);
  FAQ "Close the tab and everything is gone" conflicts with localStorage persistence
  and with speech mode routing audio to Google's service (disclosed elsewhere on-page).
- Samples provenance: presented as Studio output; REPORT.md records they came from the
  earlier production pipeline. Durations check out; no fake testimonials/counts anywhere.

## SEO audit
- S1 HIGH: every canonical, og:url and sitemap URL uses the `.html` form, which
  Cloudflare 308-redirects to the clean form — canonicals point at redirecting URLs.
  All internal links use `.html` too (extra hop per click). Domain itself is correct
  everywhere (clipmint-580; zero occurrences of the stranger's clipmint.pages.dev).
- S2/S3: og:image + all Twitter tags missing on tools/samples/packages/faq; no JSON-LD
  on those 4 pages; faq.html has no FAQPage schema despite 11 clean Q&As. Existing
  JSON-LD (index/studio) is valid but byte-identical on both.
- S4: packages.html canonical (→studio.html) contradicts its og:url (→packages.html).
- S5: heading skips (samples/faq h1→h3), homepage closing band duplicates the H1 text.
- S6: meta descriptions unique but 165–269 chars (truncation) on all pages.

## Ads audit (settled map: Native left rail · 728×90 processing · 300×250 result · labelled Smartlink footer · never bottom)
- A2: inert `result-bottom` slot markup + config key still present under the download
  link on index+studio (empty today, self-removes — but one config string from a
  bottom placement; the rule says never).
- A3 HIGH: no slot reserves space — filled in-flow slots grow from 0 (CLS), and
  `.ad-slot.filled`/`.ad-label` styling exists only inside the ≥1200px media query.
- A4: result-top 300×250 renders below the result player, directly above the Export
  button — not at the top of the result as the placement map states.
- A5: processing unit is a bare script with no size config in-repo; `.ad-slot` has no
  max-width/overflow containment, so an oversized creative is uncontained on mobile.
- A6/A7 PASS: in-flow slots are static (cannot cover preview/controls); rails are
  fixed only ≥1200px with content narrowed to avoid overlap; one central ADS_CONFIG,
  keys consistent, each unit ≤1×/page.
- Note: the Smartlink opening once per session on a genuine export/download click is
  the owner's settled fleet pattern (labelled "Sponsored" footer link; download never
  blocked/delayed) — kept as designed.

## Mobile audit (code-level)
- PASS: viewport meta, border-box, overflow-x guard, 16px input font rule (no iOS
  zoom), rails hidden <1200px, fluid grids.
- M3: sub-44px touch targets — footer link rows (~26px), nav links (2px horizontal
  padding), .copybtn/.cta.small (~42px), radio rows (~26px), unstyled range thumbs.
- M4: comparison table not wrapped in an overflow-x container (squeezes at 360px).
- M5: `.samplemeta{min-width:260px}` overflows a 320px viewport (clipped, not reflowed).

## Competitor comparison (web-grounded, 8 Dec 2026)
OpusClip / Vizard / Kapwing / VEED / Submagic all: paid-first, account required, video
uploaded to their cloud, watermark on free exports, free tiers are credit samplers.
ClipMint's edges — free forever, no account, no upload (no server exists), no watermark,
portable .json project file — are matched by NO paid rival. The one true like-for-like
rival is ClipTool (free, in-browser): ahead on transcript-based scoring, face-tracked
crop and ZIP batch export.
Ranked gaps that matter for ClipMint's audience:
1. Detection is deaf to speech (heuristics vs transcript scoring everywhere else).
2. No per-moment score rationale (rivals show virality scores as triage).
3. No face/speaker tracking in the crop (static/smart crop can lose a moving talker).
4. Caption animation poverty (one style family vs karaoke/emoji libraries).
5. One-at-a-time export (batch exists but downloads file-by-file; rivals ZIP).
6. 720p ceiling (rivals' paid tiers 1080p–4K; acceptable for Shorts, first spec seen).
7. No silence/filler trim of the selected moment (silence map partially covers this).
Feasible in-browser ideas: explainable score reasons from existing signal components;
ASS animated caption styles on the (fixed) burn path; batch ZIP; 1080×1920 quality
option; safe-zone preview overlay; Whisper-tiny transcript scoring and MediaPipe face
tracking are proven in-browser by ClipTool but are a larger engine programme — deferred
honestly, not faked.

## Phase 2 fix list (from this review)
Captions-in-export fix (blocking) · moment floor/boundary trim · dead-button feedback ·
score reasons on moment cards · SEO S1–S6 · claims copy honesty · ads A2–A5 (CLS
reserves, remove bottom slot, result-top position, creative containment) · mobile
M3–M5 · interface/motion layer (hero shows the working Studio; one motion system,
reduced-motion honoured) · batch ZIP + 1080p option if they land without risk.

## Phase 2 outcome (shipped 8 Dec 2026)
- 🔴 Captions-in-export FIXED: libass branch removed; burn-in always uses the per-word
  PNG-overlay path. New proof (caption band at hook-free t=10s): old code 0.432 (FAIL) →
  fixed 24.843 (PASS, ~57×). Regression test asserts `subtitles` never appears in export args.
- Moment quality: silent-edge trimming (sub-30s-after-trim windows rejected), floor for
  later picks 0.15 → 0.30; score-reason chips on candidate cards from real components.
- Dead clicks now give visible "Add a video first" feedback (export/batch/thumbnail/analyse/play).
- Extras landed: 1080×1920 export quality option (720×1280 stays default) and batch
  export as a single clipmint-shorts.zip (STORE zip, no dependency).
- SEO S1–S6 fixed: clean-URL canonicals/sitemap/internal links, og:image + Twitter on
  all pages, FAQPage schema on faq, page-specific schema on tools/samples, headings,
  ≤160-char descriptions, honest copy (up-to-3 moments, script-caption qualifier,
  privacy/localStorage truth, samples provenance).
- Ads: result-bottom slot + config deleted; result-top moved above the result player;
  CLS reserves on in-flow slots (label styled at all widths); creative containment.
  Settled formats and invoke keys unchanged.
- Mobile: ≥44px touch targets (footer/nav/buttons/radio rows, 28px range thumbs),
  comparison table scroll wrapper, .samplemeta 320px overflow fixed.
- Interface/motion: "the moment lights up" — assets/motion.css + motion.js (1.4KB +
  1.5KB), IntersectionObserver reveals, one easing family, transform/opacity only,
  reduced-motion double-gated, no-JS = everything visible; zero reveals inside the
  interactive Studio steps.
- Tests: 40/40 pass (was 33). Headless end-to-end proof: all functional checks pass
  including caption burn-in; the only failing checks are sandbox-network artefacts
  (external CDN unreachable from the sandbox Chromium) that fail identically on the
  old code.
- Deferred honestly: transcript-based (Whisper) moment scoring and face-tracked crop
  (proven possible in-browser by ClipTool; a larger engine programme); speech-caption
  mode remains mic + browser service, disclosed in place, unverifiable headless.
