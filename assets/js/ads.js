/* ClipMint — ad loader (fleet pattern).
   Placement map (owner's earning design, recorded in REPORT.md):
   - LEFT and RIGHT sticky side rails (160x600), wide screens only
     (>=1200px, see styles.css) — the standing side-rails rule, no bottom
     page ads.
   - "processing": one in-flow slot under the Studio's analysis step.
   - "result-top" / "result-bottom": two in-flow slots around the Studio's
     result + download area (above the result player area / under the
     download button) — never covering or mimicking the download button.
   STATUS: Adsterra registered 6 Dec 2026 (website ID 6257361, Approved,
   adult OFF). Codes wired below — each unit is invoked at most once per
   page, in this priority: rail-left = Native (adapts to the rail),
   processing = 728x90, result-top = 300x250. rail-right stays EMPTY
   (only one Native unit exists; a 300x250 would overflow the 160px
   rail) and result-bottom stays EMPTY (no unit remains). Empty slots
   remove themselves, so visitors never see a placeholder box. */
window.ADS_CONFIG = {
  slots: {
    "rail-left": '<script async fetchpriority="high" data-cfasync="false" src="https://bauval.org/21/0c7f6a40a9730313b6e701022502593c"></script><div id="container-0c7f6a40a9730313b6e701022502593c"></div>',
    "rail-right": "",
    "processing": '<script async src="https://shoukiga.com/2/64cae814d011373ad78ae053771ad763"></script><div id="container-64cae814d011373ad78ae053771ad763"></div>',
    "result-top": '<script async src="https://shoukiga.com/2/9442371886d0c2e59efd3050aa71cc9b/invoke.js"></script><div id="container-9442371886d0c2e59efd3050aa71cc9b"></div>',
    "result-bottom": ""
  }
};
(function () {
  var cfg = window.ADS_CONFIG || { slots: {} };
  function fill(slot) {
    var code = cfg.slots[slot.getAttribute("data-slot")];
    if (!code) return false;
    var label = document.createElement("div");
    label.className = "ad-label";
    label.textContent = "Advertisement";
    slot.appendChild(label);
    var box = document.createElement("div");
    box.innerHTML = code;
    slot.appendChild(box);
    /* Adsterra codes are script tags — re-run them so they execute */
    box.querySelectorAll("script").forEach(function (old) {
      var s = document.createElement("script");
      for (var i = 0; i < old.attributes.length; i++) {
        s.setAttribute(old.attributes[i].name, old.attributes[i].value);
      }
      s.textContent = old.textContent;
      old.replaceWith(s);
    });
    slot.classList.add("filled");
    return true;
  }
  function run() {
    document.querySelectorAll(".ad-slot[data-slot]").forEach(function (slot) {
      if (!fill(slot)) {
        /* No code yet: remove the empty slot so no blank box ever shows */
        setTimeout(function () { slot.remove(); }, 4500);
      }
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else { run(); }
})();
