'use strict';

/* ============================================================
   Haptik
   - Android/Chrome: navigator.vibrate
   - iPhone (iOS 18+): Safari kennt keine Vibrations-API. Ein
     versteckter iOS-Schalter (<input type="checkbox" switch>)
     löst beim Umschalten aber das System-Feedback aus.
   ============================================================ */

const Haptics = (() => {
  let last = 0;

  // Wie die Bibliothek „ios-haptics“: pro Feedback ein frischer, unsichtbarer
  // iOS-Schalter, der sofort umgeschaltet und wieder entfernt wird.
  function iosTick() {
    const label = document.createElement('label');
    label.className = 'haptic-proxy';
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    document.head.removeChild(label);
  }

  function tap() {
    const now = performance.now();
    if (now - last < 25) return;
    last = now;
    if (navigator.vibrate) { navigator.vibrate(6); return; }
    try { iosTick(); } catch (e) { /* ignorieren */ }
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
