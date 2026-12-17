'use strict';

/* Haptik: nur wo der Browser eine Vibrations-API hat (Android).
   Auf dem iPhone bewusst aus, weil Safari dafür keine zuverlässige Schnittstelle bietet. */
const Haptics = (() => {
  let last = 0;
  function tap() {
    if (!navigator.vibrate) return;
    const now = performance.now();
    if (now - last < 25) return;
    last = now;
    navigator.vibrate(6);
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('button, .chip, a, [data-tap]')) tap();
  }, true);
  return { tap };
})();
