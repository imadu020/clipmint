# ClipMint — SEO / Query Programme, 11 Dec 2026

Live ONLY: https://clipmint-580.pages.dev (plain clipmint.pages.dev is a stranger's — never linked; verified zero occurrences in repo).
Halal verdict: PASS — video-editing utility, no gambling/alcohol/astrology/dating/adult/riba content. Rights guidance added (own footage / permission / transformative commentary only).

## Query research (evidence, 11 Dec 2026 web search)
No Search Console query data available to this lane (websites-account login parked fleet-wide), so queries are evidenced from live SERP/competitor pages, not invented volumes. No volume numbers are claimed anywhere.

| Query cluster | Evidence | ClipMint page now targeting it |
|---|---|---|
| long video to shorts / turn long video into shorts free | vidIQ, Descript, OpusClip guides all target this phrasing; workflow = add video → AI moments → reframe → captions → publish. 20–45s cited as repurposed-clip sweet spot (vidIQ). | `/long-video-to-shorts` (new) + `/studio` retitled |
| ai clip maker free / ai video clipper no watermark | Free tiers are credit samplers: OpusClip free 60 credits/mo, watermark, exports expire 3 days; Vizard free 60 credits, 720p watermark; Kapwing free 10 credits, watermark 720p (Dec 2026 round-ups of vendor pricing pages). New in-browser rivals (Animdock Auto Short Creator, Offcut, PocketWebTools) now also claim no-upload Whisper transcription. | `/long-video-to-shorts` honest comparison table — ClipMint does NOT claim AI/transcription; wins on free/no-credits/no-watermark/no-upload |
| auto captions shorts / word-by-word captions free | SmoothClip, Klaket, AutoSubtitles target word-by-word karaoke captions; free exports commonly watermarked/720p-capped or account-gated. | `/captions-for-shorts` (new) — script-timed vs speech honestly compared; live style preview in safe zones |
| repurpose youtube video into shorts | Descript/vidIQ guides: selection problem first, self-contained moments, vertical 9:16, link Short back to long video, space posts. | `/repurpose-youtube-video` (new) — rights-safe own-file workflow + schedule planner |
| free shorts maker / make shorts in browser | Existing homepage/studio intent. | `/` retitled query-led; `/studio` H1 de-duplicated |

### Top how-to queries for the video-promotion lane (one tutorial video each, plain-query titles)
1. How to turn a long video into Shorts for free (no watermark)
2. How to make YouTube Shorts from a long video in your browser
3. How to add word-by-word captions to a Short for free
4. How to repurpose a YouTube video into Shorts
5. How to find the best moments in a long video automatically
6. How to turn a podcast into Shorts
7. How long should a YouTube Short be (and how to trim silent parts)
8. How to make a Short without uploading your video anywhere
Format per owner order: real file with a problem → open ClipMint → step by step → download → reopen result on screen → subscribe/share. Burned captions, no dead air.

## Competitors + gaps
- Cloud: OpusClip / Vizard / Kapwing / VEED / Submagic — transcript scoring, face-tracked crop, auto-posting; paid-first, account + cloud upload, watermarked/credit-capped free tiers.
- In-browser (new since 8 Dec review): Animdock, Offcut, PocketWebTools — Whisper transcription + face tracking on-device, but heavy model downloads (~80MB–1.4GB claimed) and WebGPU requirements on some.
- ClipMint gaps (deferred honestly, not faked): transcript-based moment scoring, face/speaker-tracked crop, YouTube-URL import (deliberately absent for rights), auto-posting/scheduling, SRT export of caption timings.
- ClipMint edges kept exact: free with no credits, no watermark, no account, no upload/no server, portable .json project file, batch ZIP, 720p + 1080p export, score-reason chips.

## On-page audit + fixes shipped
- Titles: index 73→67 chars, tools 78→69, studio retitled to the long-video query; all titles/descriptions unique, descriptions ≤160 chars.
- Duplicate H1 index vs studio fixed; studio SoftwareApplication schema name de-duplicated ("ClipMint Studio").
- Canonical/OG/Twitter: suffixed domain everywhere, clean URLs, og:image 1200×630 on all pages (verified programmatically).
- Schema: HowTo on long-video + repurpose guides, Article on captions, CollectionPage on guides hub; FAQPage/WebSite/SoftwareApplication already valid; all JSON-LD parses.
- Internal linking: Guides added to nav + footer on every indexable page; guides cross-link each other, tools anchors, samples, studio. Zero broken internal links (checked).
- Sitemap exact: 9 URLs (5 existing + 4 new); packages redirect stub excluded + now `noindex`; robots.txt correct with suffixed sitemap URL.
- Alt text: all images have alt (logo decorative alt=""); sample videos preload="none" with posters (speed).
- Mobile: headless Chromium 1280px + 390px — no horizontal scroll on all new pages + tools, touch targets ≥44px, inputs 16px (existing rule), zero page errors.
- Ads: settled formats untouched. New pages carry rails only (left/right); no bottom slot anywhere; processing + result-top slots unchanged on index/studio.
- Honesty fixes: FAQ + Step 5 copy now state the 1080×1920 option (was 720-only, stale since 8 Dec); hero stat updated; no page claims AI, transcription, virality or view outcomes.

## Built
- `/guides` hub; `/long-video-to-shorts` with moment planner (realistic count, runs needed, spacing, over-asking warning);
  `/captions-for-shorts` with live caption-style preview inside Shorts safe zones; `/repurpose-youtube-video` with posting-schedule planner.
- `assets/guides.js` pure functions + 3 new unit tests (43/43 pass).
- Guide tools driven in headless Chromium at desktop + 390px: planner warning, caption preview, schedule — ALL PASS.

## Own-result verification
- `tools/studio-proof.mjs`: real generated 120s video → analyse → moments → script captions → export → ffprobe + caption-zone frame-diff at hook-free t=10s. RESULT 11 Dec: 25 passed, 4 failed — all 4 are sandbox-network artefacts (ERR_TUNNEL_CONNECTION_FAILED loading external fonts/ads in headless Chromium, same documented class as 8 Dec); every functional check passed: moments 15–45s from loud/moving ground truth, export 720×1280 H.264+AAC 30.00s matching picked moment, caption-zone mean|Δ| 24.838 vs control 0.042 at hook-free t=10s (captions burned in), download == result player, save/resume/history honest-refusal all pass.
- Guide tools: own input in → own plan/preview/schedule out (above).

## Deferred
- Transcript (Whisper) scoring + face-tracked crop: larger engine programme, proven possible in-browser by rivals; not faked.
- SRT/VTT export of script-caption timings; safe-zone overlay inside Studio preview (guide preview ships now).
- Search Console query pull: parked until websites-account login available; re-run this programme against real queries then.
