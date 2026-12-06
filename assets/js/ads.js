/* ClipMint — ad loader (fleet pattern).
   Placement map (owner's earning design, recorded in REPORT.md):
   - LEFT and RIGHT sticky side rails (160x600), wide screens only
     (>=1200px, see styles.css) — the standing side-rails rule, no bottom
     page ads.
   - "processing": one in-flow slot under the Studio's analysis step.
   - "result-top" / "result-bottom": two in-flow slots around the Studio's
     result + download area (above the result player area / under the
     download button) — never covering or mimicking the download button.
   STATUS: Adsterra registration for ClipMint is still pending (owner-Chrome
   step). Every slot is EMPTY until the real invoke keys land — paste the
   codes into the slots below and they activate on their own. Empty slots
   remove themselves, so visitors never see a placeholder box. */
window.ADS_CONFIG = {
  slots: {
    "rail-left": "",
    "rail-right": "",
    "processing": "",
    "result-top": "",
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
