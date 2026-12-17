'use strict';

/* ============================================================
   Haptik
   - Android/Chrome: navigator.vibrate
   - iPhone: Safari hat keine Vibrations-API. Nur ein echter
     Fingertipp auf einen iOS-Schalter (<input switch>) gibt
     Feedback. Deshalb legt sich beim Berühren eines Buttons ein
     unsichtbarer Schalter genau unter den Finger. Der Tipp landet
     auf dem Schalter (= Haptik) und wird dann an den Button
     weitergereicht.
   ============================================================ */

const Haptics = (() => {
  const isIOS = !navigator.vibrate &&
    (/iP(hone|ad|od)/.test(navigator.userAgent) ||
     (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const TAP_SEL = 'button, .chip, a, [data-tap]';
  const SKIP_SEL = 'input, select, textarea, canvas, .file-btn';
  let last = 0;

  // Programmatischer Schalter (Fallback, z. B. für die Walze)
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

  /* ---------- iPhone: Schalter unter dem Finger ---------- */
  let pad = null, padTarget = null, hideTimer = null, forwarding = false;

  function ensurePad() {
    if (pad) return;
    pad = document.createElement('label');
    pad.className = 'haptic-pad';
    pad.setAttribute('aria-hidden', 'true');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    pad.appendChild(input);
    document.body.appendChild(pad);
    pad.addEventListener('click', (e) => {
      if (e.target !== pad) return;       // Folge-Klick auf das Input ignorieren
      const t = padTarget;
      hidePad();
      if (t && document.contains(t)) {
        forwarding = true;
        t.click();                         // eigentliche Aktion ausführen
        forwarding = false;
      }
    });
  }

  function hidePad() {
    clearTimeout(hideTimer);
    if (pad) pad.style.display = 'none';
    padTarget = null;
  }

  if (isIOS) {
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || (pad && e.target.closest('.haptic-pad'))) return;
      const t = e.target.closest(TAP_SEL);
      if (!t || e.target.closest(SKIP_SEL) || t.disabled) return;
      ensurePad();
      padTarget = t;
      pad.style.left = (e.clientX - 30) + 'px';
      pad.style.top = (e.clientY - 30) + 'px';
      pad.style.display = 'block';
    }, true);
    const later = () => { clearTimeout(hideTimer); hideTimer = setTimeout(hidePad, 600); };
    document.addEventListener('pointerup', later, true);
    document.addEventListener('pointercancel', hidePad, true);
    window.addEventListener('scroll', hidePad, { passive: true });
  }

  /* ---------- Übrige Geräte: Feedback bei jedem Tippen ---------- */
  document.addEventListener('click', (e) => {
    if (isIOS || forwarding) return;
    if (e.target.closest('.haptic-proxy, .haptic-pad')) return;
    if (e.target.closest(TAP_SEL)) tap();
  }, true);

  return { tap, isIOS };
})();
