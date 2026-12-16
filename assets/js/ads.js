/* ClipMint — ad loader (fleet pattern, fixed 16 Dec 2026).
   Settled placement map kept: rail-left = Native banner in the left
   side rail (wide screens only — now viewport-gated so it never loads
   invisibly on phones), processing = 728x90 in-flow at the analysis
   step, result-top = 300x250 in-flow at the result step. rail-right
   has no unit (only one Native exists) and is removed by the loader.
   Never any bottom placement, no popunder, no social bar. */
window.ADS_CONFIG = {
  slots: {
    "rail-left": "<script async fetchpriority=\"high\" data-cfasync=\"false\" src=\"https://bauval.org/21/0c7f6a40a9730313b6e701022502593c\"></script><div id=\"container-0c7f6a40a9730313b6e701022502593c\"></div>",
    "processing": "<script async src=\"https://shoukiga.com/2/64cae814d011373ad78ae053771ad763\"></script><div id=\"container-64cae814d011373ad78ae053771ad763\"></div>",
    "result-top": "<script async src=\"https://shoukiga.com/2/9442371886d0c2e59efd3050aa71cc9b/invoke.js\"></script><div id=\"container-9442371886d0c2e59efd3050aa71cc9b\"></div>"
  }
};

/* Loader (16 Dec 2026 fix, fleet pattern from image-tools):
   - Slots load ONE AT A TIME. Banner units share the global `atOptions`;
     injecting them together let a later unit's config overwrite an earlier
     one before its script ran, so at most one banner could show.
   - The "Advertisement" label appears only when an ad actually fills
     (CSS hides .ad-label until the slot gains .filled).
   - A slot whose ad never fills removes itself after 20s (the old 4.5s
     window deleted slow-filling ads on mobile connections).
   - A slot hidden at this viewport (728px leader on phones, side rail
     below its breakpoint) is not loaded at all — no invisible impressions.
   - One Native container per page: a duplicate container id is skipped. */
(function () {
  var cfg = window.ADS_CONFIG;
  if (!cfg || !cfg.slots) return;
  function run() {
    var queue = Array.prototype.slice.call(
      document.querySelectorAll(".ad-slot[data-slot], .ad-slot[data-ad-slot]"));
    var seenContainers = {};
    function slotName(el) {
      return el.getAttribute("data-slot") || el.getAttribute("data-ad-slot");
    }
    function filled(el) {
      var ok = false;
      el.querySelectorAll("iframe").forEach(function (f) {
        if (f.offsetHeight > 0) ok = true;
      });
      if (ok) return true;
      el.querySelectorAll("[id^='container-']").forEach(function (c) {
        if (c.childElementCount > 0 && c.offsetHeight > 0) ok = true;
      });
      if (ok) return true;
      return el.querySelectorAll("*").length > (el._adBaseline || 0) + 2;
    }
    function watch(el) {
      var tries = 0;
      var t = setInterval(function () {
        tries++;
        if (filled(el)) {
          el.classList.add("filled");
          clearInterval(t);
        } else if (tries >= 40) { /* 20s */
          clearInterval(t);
          el.remove();
        }
      }, 500);
    }
    function loadNext() {
      var el = queue.shift();
      if (!el) return;
      var code = cfg.slots[slotName(el)];
      if (!code) {
        var rail = el.closest ? el.closest(".ad-rail") : null;
        if (rail) rail.remove(); else el.remove();
        loadNext();
        return;
      }
      if (getComputedStyle(el).display === "none" || el.getClientRects().length === 0) {
        loadNext();
        return;
      }
      var cid = code.match(/container-([0-9a-f]{32})/);
      if (cid && seenContainers[cid[1]]) { el.remove(); loadNext(); return; }
      if (cid) seenContainers[cid[1]] = true;
      var label = document.createElement("div");
      label.className = "ad-label";
      label.textContent = "Advertisement";
      var body = document.createElement("div");
      body.className = "ad-body";
      body.innerHTML = code;
      el.appendChild(label);
      el.appendChild(body);
      el._adBaseline = el.querySelectorAll("*").length;
      watch(el);
      var scripts = Array.prototype.slice.call(body.querySelectorAll("script"));
      (function runScript() {
        var old = scripts.shift();
        if (!old) { loadNext(); return; }
        var s = document.createElement("script");
        for (var i = 0; i < old.attributes.length; i++) {
          s.setAttribute(old.attributes[i].name, old.attributes[i].value);
        }
        if (old.textContent) s.textContent = old.textContent;
        var advanced = false;
        function advance() { if (!advanced) { advanced = true; runScript(); } }
        if (s.src) {
          s.onload = advance;
          s.onerror = advance;
          setTimeout(advance, 4000);
        }
        old.replaceWith(s);
        if (!s.src) advance();
      })();
    }
    loadNext();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else { run(); }
})();
