'use strict';

/* ============================================================
   Haptik
   - Android/Chrome: navigator.vibrate
   - iPhone (iOS 18+): Safari kennt keine Vibrations-API. Ein
     versteckter iOS-Schalter (<input type="checkbox" switch>)
     löst beim Umschalten aber das System-Feedback aus.
   ============================================================ */

const Haptics = (() => {
  let label = null;
  let last = 0;

  function init() {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.id = 'haptic-switch';
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    label = document.createElement('label');
    label.htmlFor = 'haptic-switch';
    label.className = 'haptic-proxy';
    label.setAttribute('aria-hidden', 'true');
    label.appendChild(input);
    document.body.appendChild(label);
  }

  function tap() {
    const now = performance.now();
    if (now - last < 25) return; // nicht öfter als ~40× pro Sekunde
    last = now;
    if (navigator.vibrate) { navigator.vibrate(6); return; }
    if (!label) init();
    label.click();
  }

  const isProxy = (el) => !!(el && el.closest && el.closest('.haptic-proxy'));

  // Feedback bei jedem Tippen auf etwas Bedienbares
  document.addEventListener('click', (e) => {
    if (isProxy(e.target)) return;
    if (e.target.closest('button, .chip, label, a, [data-tap]')) tap();
  }, true);
  document.addEventListener('change', (e) => {
    if (!isProxy(e.target) && e.target.matches('select')) tap();
  }, true);

  return { tap };
})();
