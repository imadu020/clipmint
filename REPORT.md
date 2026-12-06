# ClipMint — Quick-Earn Website: Research + Build Report (29 Nov 2026)

## Verdict: model (c) — productised service — is the fastest legal route to first money

**Built, verified, NOT published.** Site lives in `~/workspace/quickearn/` (static vanilla, same pattern as the fleet). Brand: **ClipMint** (fresh, not one of the 23 fleet names), hard colour vivid violet **#7C3AED** (its own — not ScholarPath green, not PMD blue, not Dreamland orange).

## Evidence — why the other models are slow

| Model | Honest earning reality |
|---|---|
| (a) Adsterra tool/calculator site | Ads pay per impression/click at low rates; a new pages.dev site with little traffic earns cents. Money only becomes real after large, sustained traffic — months of SEO first. |
| (b) Affiliate content site | Needs ranking content + time; commissions arrive weeks–months after traffic, which arrives months after publishing. Slowest of the three to first rupee. |
| (c) **Service site (built)** | First income needs **1 client, not 10,000 visitors**. Imad already owns the whole production pipeline (Shorts clipping formats proven on GTA 6 Uncovered, captions/subtitles via SubtitleFlow skills, thumbnails, narration). The website is the shop window; outreach (Fiverr/Upwork gigs + direct creator outreach, same playbook as GBOB hunting) brings the first orders. Free tools on the site double as lead magnets, and Adsterra slots are pre-marked as a side stream once traffic comes. |

This does **not** duplicate GBOB: GBOB sells guest-post links to website owners; ClipMint sells video services to creators. Different buyer, different product.

## Competitor prices found (29 Nov 2026, real listings — sources)

**Fiverr (single Shorts / bundles):**
- Basic Short edit from **$8–$10** (1 Short, captions, 1 revision) — e.g. gigs at $10 Basic / $25 Standard / $50 Premium; $8/$20/$40 tiers.
- Bundle packs: **3 Reels $25, 5 Reels $50** (Growth/Viral Pro style packs).
- Short-form with animated captions + thumbnail: up to **$60–$120** per video at the polished end.
- Sources: fiverr.com gigs — hasibdesi, behing19 ($30/$60/$120), mahbub_hassan_2 ($8/$20/$40), ayeshacv ($10/$25/$50), seifeldein10 ($20/$50/$150), rajugiri832 ($10/$25/$45), nuretauhid ($15–$55).

**Upwork Project Catalog (fixed-price products):**
- Shorts/Reels editing products cluster at **$20–$50** (tiers $20/$35/$50; $25/$40/$120; $30/$50/$100).
- Captions/subtitles-only products: **$5–$15** (2–10 minutes of video).
- Sources: upwork.com/services/product listings (captions product $5/$10/$15; Shorts products $25–$120, $20–$50, $30–$100).

**Clipping/content agencies (monthly retainers):**
- Open Loop: **$400/mo (12 clips), $700 (24), $1,200 (45)**.
- Clipwing: **$799.99/mo**. Get On A Pod: **$750/mo**. ShortVids: **from $999/mo** (30–35 shorts). Vidpros: **from $1,000/mo**.
- Full agencies (SOVE7GN etc.): $2,000–$6,000/mo — a different league, not Imad's buyer.
- Published-guide consensus: per-clip agency rate **$20–$80**, starter retainers **$250–$1,500/mo** (clipspeed.ai clipping-agency guide; clipwing.pro agency roundup, prices checked 17 Nov 2026).

## ClipMint pricing (set from that evidence — under agencies, above the Fiverr floor)

| Package | Price | Contents |
|---|---|---|
| **Trial Pack** | **$49 one-time** | 4 Shorts from 1 long video (≤60 min), animated captions, hooks, sound design, title options, 1 revision each, 72h delivery. ≈$12/Short — Fiverr-level entry, but as a judged-on-your-footage trial. |
| **Growth** | **$149/month** | 12 Shorts/mo, + thumbnail/cover each, full upload pack (title/description/tags), SRT files, 2 revisions, 48h priority. ≈$12.4/Short with packaging included — far under the $400 agency floor for a similar clip count. |
| **Daily** | **$299/month** | 30 Shorts/mo (daily posting), + 4 long-video thumbnails, posting calendar, monthly performance review, 2 revisions, 48h priority. ≈$10/Short — undercuts every retainer found while staying profitable for an AI-assisted solo pipeline. |
| Add-ons | from $5–$15/item | Subtitles-only, thumbnails-only, custom quotes (matches Upwork captions/thumbnail rates). |

## What was built (all in ~/workspace/quickearn/)

- `index.html` — hero, 3 services, how-it-works (4 steps), free-tools section, sister-sites footer (CreatorFlow, SubtitleFlow, ToolVerse, Dreamland).
- `packages.html` — the 3 tiers above with full deliverables + "every package includes" (rights, licensed music only).
- `tools.html` — **3 working in-browser lead-magnet tools**: Hook & Title Generator (4 styles × 5 formulas, copy buttons), Shorts Script Timer (word count, wpm slider, seconds + fit verdict + 30s/60s word targets), Caption Line Splitter (configurable max chars, numbered lines, copy-all).
- `samples.html` — 3 clearly-labelled sample slots for Imad's real GTA 6 Uncovered / Infinite Lens work. **No fabricated testimonials, no invented earnings, no fake client names** — the page says so openly.
- `faq.html` — revisions, ownership/rights (client keeps 100%), turnaround, music/Content-ID safety, payment ("confirmed personally before work starts").
- `order.html` — order form that **prepares a copyable order message locally** (nothing is uploaded) + a clearly marked **[ CONTACT / ORDER CHANNEL TO BE ADDED AT LAUNCH ]** placeholder.
- `assets/styles.css`, `assets/tools.js`, `assets/app.js`, `sitemap.xml` (6 URLs, clipmint-580.pages.dev base), `robots.txt`.
- Adsterra: one clearly-labelled "Advertisement" placeholder slot per page, ready for Imad's real Adsterra codes at launch. **No Gumroad anywhere (grep-verified). No invented WhatsApp number, email, or payment link anywhere.**

## Verification (29 Nov 2026, local)

- Local server: **all 6 pages + sitemap + robots + CSS + JS = HTTP 200**.
- Tool logic unit-tested in Node: hook generator returns 5 styled hooks with topic inserted; timer: 150 words @150 wpm = exactly 60s with correct verdict and word targets; splitter breaks a test sentence into ≤20-char lines correctly.
- Responsive: viewport meta on every page, `overflow-x:hidden`, border-box, fluid grids (CSS audit — no real-device render in sandbox, stated honestly).

## Honest earning timeline — NO guarantee

- **First money:** only when the first client orders. That depends on outreach (Fiverr/Upwork gigs live + direct messages to creators), realistically **days to a few weeks** of consistent hunting — not automatic, and not promised.
- **Ads:** the marked Adsterra slots earn meaningfully only after real traffic; treat as pocket money until the free tools rank.
- **What compounds:** every delivered order = samples + a real testimonial (with permission) = easier next orders. The Trial Pack is designed to be that first yes.

## What Imad must give to launch (the only blockers)

1. **Brand OK** — "ClipMint" yes/no (and colour #7C3AED).
2. **Contact/order channel** — WhatsApp number or email to put in the order-page placeholder.
3. **Payment method** he accepts (e.g. Payoneer / bank / marketplace escrow) — his choice, confirmed by him.
4. **2–3 sample video links** (GTA 6 Uncovered Shorts + an Infinite Lens clip) + a thumbnail set, to fill the sample slots.

## Publish steps (when he says go — same pattern as Dreamland)

1. Create empty private GitHub repo `imadu020/clipmint` in his signed-in Chrome.
2. Push this folder (master), verify with ls-remote.
3. Cloudflare Pages: Connect to Git → repo clipmint, project name **clipmint**, production branch master, no build command, output `/`.
4. Live-verify the homepage + tools page, then add ClipMint to ToolVerse and the fleet list; put the same gig copy on Fiverr/Upwork and start creator outreach.

## LAUNCH PREP — 5 Dec 2026 (Imad's order, 16:36 PKT)

Launch decided: go live NOW with a FREE launch tier; interim order inbox = WebMint Facebook Page messages (https://www.facebook.com/webmint.pk/) until Imad gives a WhatsApp/email. Changes made in this folder (launch candidate, committed locally):

- **Free launch tier sitewide:** launch-offer banner on all 6 pages (first Short FREE during the first month after launch — clipping + captions + thumbnail, no card, no commitment); a "Launch — FREE" $0 card placed FIRST on packages.html with the paid Trial/Growth/Daily cards kept visible below it; a matching launch section + "$0 first Short" stat on index.html; free-offer Q&A added to faq.html.
- **Order contact:** every order CTA (header CTA on all pages, all package CTAs, homepage CTAs, footer) now points to the Facebook Page, labelled "Message us to order". The deliberate "[ CONTACT / ORDER CHANNEL TO BE ADDED AT LAUNCH ]" placeholder block on order.html was replaced with the Messenger route; the order form now includes the Launch–FREE package option and its prepared message is pasted into the Page chat. Nav/footer "Order" page links unchanged.
- **Samples:** the three "[ … to be added at launch ]" placeholder blocks were replaced with the honest launch note — "Be one of the first — order during the free launch window and your Short could be featured here, with your permission." The cards still describe only our own channel work (GTA 6 Uncovered, Infinite Lens). No invented samples, testimonials or counts.
- Footer hub link text updated ToolVerse → WebMint (same URL). `.placeholder` CSS rule removed; "placeholder" now appears only as legitimate HTML form placeholder= attributes.
- Verified locally 5 Dec: all pages serve 200, all 3 tools pass functional tests, free-tier copy present on homepage + packages, zero placeholder-content markers. Publish pattern unchanged: repo imadu020/clipmint → Cloudflare Pages clipmint, output /.

## Finishing pass — 6 Dec 2026
- Canonical domain is https://clipmint-580.pages.dev (plain clipmint.pages.dev belongs to an unrelated third-party site). sitemap.xml, robots.txt, canonical + og:url on all 6 pages updated.
- GSC verification meta + Bing msvalidate meta added to the homepage head (console property creation/verification still to be confirmed in the owner's signed-in Chrome).
- IndexNow key: 9176a4d32b259b63abcc32b29cabaf7d (key file at site root).
- Fleet directory ("All our websites", 46 links) added to the homepage; footer link added on all pages. ClipMint also added as an entry to the other 45 properties' directories and as WebMint hub card #46.

## Owner feedback round — 6 Dec 2026 (Imad, after viewing the live site)

1. **Paid packages REMOVED from the site — free trials only.** The pricing research table above stays in this report as a record, but no price appears anywhere on the live pages now. packages.html (URL kept) is now the **Free Trials** page; nav label is "Free Trial". Offers: **1-Day Trial** (send one long video today → 1 finished Short within 24 hours, free) and **1-Week Trial** (the **3 best Shorts per week** — we pick the strongest moments; "we choose the best moments for you" is the selling point, repeated on the trials page, homepage, FAQ and the order-form option label "1-Week Trial — 3 best Shorts per week, free"). FAQ rewritten around the trials (incl. "What happens after my trial?" — paid packages open later, trial users get first access). Order form offers only the two trials.
2. **Ads moved to the sides.** The bottom "Advertisement" placeholder slot was removed from every page. New layout: fixed **left + right 160×600 side rails** (`assets/js/ads.js`, fleet ADS_CONFIG pattern, slots `rail-left`/`rail-right`), rendered only at viewport ≥1200px (content narrows to fit, never overlaps), hidden below that. **Rails activate automatically when ClipMint's Adsterra invoke keys land** (registration still pending in the owner's Chrome) — both slots are empty strings until then, and empty slots remove themselves, so visitors see no placeholder boxes.
3. **Real samples — the working, shown.** Two real Shorts produced from Imad's own long videos with the production pipeline (vertical 720×1280 blurred-fill, hook headline, word-by-word animated captions timed from the actual narration) and embedded on samples.html with native players + their thumbnails:
   - `assets/samples/gta-gator-short.mp4` (30.7s, 7.5 MB) — cut from GTA 6 Uncovered Long 3, "GTA 6: 21 INSANE Secrets Hidden in the Trailers (Frame by Frame)", segment 70.3–101.0s (Secret #3, the alligator). Thumbnail `gta-gator-thumb.jpg`.
   - `assets/samples/false-memory-short.mp4` (41.4s, 3.5 MB) — cut from Infinite Lens Film #6, "Aap Ki Yaad Jhoot Bolti Hai?" (False Memory), segment 61.9–103.2s (photo choice → lineup → "100% certain"). Thumbnail `false-memory-thumb.jpg`.
4. **Free tools are now title-driven.** Hook & Title Generator takes the video title and returns hooks built from it **plus 8 improved alternative titles**; Script Timer takes an optional title and reports a title-length verdict (≤60 chars good / >60 truncation warning / >100 over YouTube's limit) alongside the reading time; Caption Splitter takes an optional title and emits it as the opening **title-card** caption block before the split lines. New logic (`improveTitles`, `titleCheck`, `splitWithTitleCard`, optional title in `timeScript`) is covered by Node tests alongside the original ones — all passing.

## Studio rebuild — the site IS the tool (6 Dec 2026, owner direction 12:02)

The message-us model is gone. ClipMint is now the in-browser Studio itself:

- **Homepage = Studio-first.** The maker sits at the top of index.html (anchor `#make`, one click from the topbar CTA "Make Shorts — Free"). The flow is explicit in the numbered steps: 1 Add your video → 2 Find the best moments → 3 Edit → 4 Captions → 5 Your Short (download). Step 2's copy states the owner's flow: "the strongest three become your candidate Shorts… select one: 1, 2 or 3".
- **Messaging removed.** order.html DELETED; every "Message us to order" CTA and the launch banner removed from all pages; packages.html is now a short redirect/note page ("The maker is free now — no packages, no messages", canonical → studio.html) and is out of the nav and sitemap. The word "trial" no longer appears in the site UI. Exactly ONE Facebook element remains: a "Follow us on Facebook" section near the footer of index.html and studio.html → the WebMint Page (its only job is sending visitors to Facebook).
- **Kept:** the 3 title-driven free tools (tools.html), Samples with the 2 real sample Shorts (samples.html, copy updated from "trial delivers" to Studio output), the fleet directory, side rails. FAQ rewritten as tool Q&As (free? privacy — files never leave the device; how moments are chosen; formats; captions; ownership).
- **Sitemap:** /, studio.html, tools.html, samples.html, faq.html.

### Ad placement map (owner's earning design)
All slots use the fleet `assets/js/ads.js` ADS_CONFIG pattern; empty slots remove themselves — zero visible placeholders.
| Slot | Where | Purpose |
|---|---|---|
| `rail-left` / `rail-right` | Fixed 160×600 side rails, viewport ≥1200px, every page | Standing side-rails rule (no bottom page ads) |
| `processing` | In-flow, Studio step 2 (under the analysis status) | Shown while moments are being found |
| `result-top` | In-flow, Studio step 5, above the result player / export buttons | Download-step monetisation |
| `result-bottom` | In-flow, Studio step 5, under the download button | Download-step monetisation |
Slots never cover or mimic the download button.

**WIRED 6 Dec 2026** — Adsterra registered (website ID 6257361, Approved, adult OFF; record #39 in ~/workspace/sites-growth/ADSTERRA_CODES_2DEC.md). Each unit is invoked at most once per page, filled in priority order: `rail-left` = Native Banner (bauval.org), `processing` = 728×90 (shoukiga.com), `result-top` = 300×250 (shoukiga.com invoke.js). `rail-right` stays EMPTY (only one Native unit exists and a 300×250 would overflow the 160px rail) and `result-bottom` stays EMPTY (no unit remains). Smartlink runs as one labelled "Sponsored" footer link (rel="sponsored noopener") on index.html and studio.html only.

### Proof notes (rebuilt site, 6 Dec 2026)
- Unit tests: 18/18 PASS (moment scoring, caption timing, crop geometry, ffmpeg args).
- Headless end-to-end proof (`tools/studio-proof.mjs`): drives the REAL UI on studio.html — upload → analyse → 3 candidate cards → pick → title/hook → script captions → export — then verifies the MP4 with ffprobe (H.264 + AAC, 720×1280, duration matches the pick), checks the finished Short appears in the on-page result player, proves overlay burn-in by frame-differencing against a caption-free reference render, asserts zero page errors on studio.html AND on the Studio-first homepage.
- Two defects found during proving were in the PROOF HARNESS, not the product: (1) the first test video was assembled from segment files with stream-copy concat, which smeared the AAC timeline across segment boundaries (loud audio bled ~15s into silent gaps — verified with system ffmpeg; the app's analysis had faithfully reported the defective file). The generator now builds the test video in a single pass with the concat filter. (2) The proof counted candidate cards the moment the first appeared while thumbnails were still being grabbed per-card; the app now appends all cards first and fills thumbnails after (better UX too), and the proof waits for the "Found N best moments" status.
- Caption path taken by the pinned wasm core in the proof environment: the filter probe reports `subtitles=true` (libass ASS karaoke burn-in) and `overlay=true`; the PNG-overlay fallback remains for cores without libass.
- Not provable headless (unchanged from v1): Web Speech captions (needs a real microphone + Chrome's recogniser), real-device performance with large files, and live Adsterra ad rendering (codes wired 6 Dec 2026; what the network actually serves can only be seen in a real browser).
