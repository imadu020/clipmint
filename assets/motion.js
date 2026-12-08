/* ClipMint — motion layer. Adds `motion` to <html> (without it,
   motion.css hides nothing, so no-JS / JS-fail = fully visible),
   then reveals [data-reveal] elements as they enter the viewport.
   IntersectionObserver only — no scroll listeners, no libraries.
   Deferred and independent: it never touches the Studio tool. */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('motion');

  var els = Array.prototype.slice.call(
    document.querySelectorAll('[data-reveal]')
  );
  if (!els.length) return;

  /* Stagger siblings within a group: each [data-reveal] gets a
     transition-delay from its index among revealed siblings
     sharing the same parent, capped so groups never feel slow. */
  var seen = new Map();
  els.forEach(function (el) {
    var i = seen.get(el.parentNode) || 0;
    seen.set(el.parentNode, i + 1);
    el.style.transitionDelay = Math.min(i * 70, 350) + 'ms';
  });

  var reduced =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduced || !('IntersectionObserver' in window)) {
    els.forEach(function (el) { el.classList.add('in'); });
    return;
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

  els.forEach(function (el) { io.observe(el); });
})();
