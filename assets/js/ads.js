/* ClipMint — ad loader (fleet pattern).
   Layout: LEFT and RIGHT sticky side rails only (160x600) — no bottom slot.
   Rails render only on wide screens (>=1200px, see styles.css) and only
   when a slot below actually has code.
   STATUS: Adsterra registration for ClipMint is still pending (owner-Chrome
   step). Both rail slots are EMPTY until the real invoke keys land — paste
   the 160x600 codes into the two slots and the rails activate on their own.
   Empty slots remove themselves, so visitors never see a placeholder box. */
window.ADS_CONFIG = {
  slots: {
    "rail-left": "",
    "rail-right": ""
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
