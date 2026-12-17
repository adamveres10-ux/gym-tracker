'use strict';

/* ============================================================
   Wheel – ein Schieberegler, der wie eine Walze aussieht:
   Die Skala biegt sich zu den Rändern hin weg, als würde sie
   um das Handy herumlaufen. Ziehen mit dem Finger, mit Schwung
   und Einrasten auf die Schrittweite.
   ============================================================ */

class Wheel {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{min:number,max:number,step:number,value:number,
   *          midEvery:number,labelEvery:number,
   *          format?:(v:number)=>string,onChange?:(v:number)=>void}} opts
   */
  constructor(canvas, opts) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.min = opts.min;
    this.max = opts.max;
    this.step = opts.step;
    this.midEvery = opts.midEvery;      // in Schritten
    this.labelEvery = opts.labelEvery;  // in Schritten
    this.format = opts.format || ((v) => String(v));
    this.onChange = opts.onChange || (() => {});
    this.pos = this.clamp(opts.value);  // aktuelle (kontinuierliche) Position in kg
    this.lastEmitted = this.snap(this.pos);
    this.vel = 0;
    this.anim = null;
    this.dragging = false;

    this.colors = {
      tick: '#eef1f4',
      label: '#eef1f4',
      accent: '#4f8cff',
      bg: '#1c2029',
    };

    this.resize();
    this.bind();
    this.draw();
  }

  clamp(v) { return Math.min(this.max, Math.max(this.min, v)); }
  snap(v) { return Math.round(this.clamp(v) / this.step) * this.step; }
  get value() { return +this.snap(this.pos).toFixed(3); }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.c.getBoundingClientRect();
    this.W = r.width || 300;
    this.H = r.height || 84;
    this.c.width = Math.round(this.W * dpr);
    this.c.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Walzenradius und Winkel pro Schritt (Abstand in der Mitte ≈ 11 px)
    this.R = this.W * 0.6;
    this.k = 11 / this.R;
  }

  /** px horizontal in der Mitte → kg */
  pxToValue(dx) {
    return (dx / (this.R * this.k)) * this.step;
  }

  setValue(v, animate = true) {
    const target = this.snap(v);
    if (!animate) {
      this.stop();
      this.pos = target;
      this.emit();
      this.draw();
      return;
    }
    this.animateTo(target);
  }

  emit() {
    const v = this.value;
    if (v !== this.lastEmitted) {
      this.lastEmitted = v;
      if (typeof Haptics !== 'undefined') Haptics.tap();
      this.onChange(v);
    }
  }

  stop() {
    if (this.anim) cancelAnimationFrame(this.anim);
    this.anim = null;
  }

  animateTo(target) {
    this.stop();
    const start = this.pos;
    const t0 = performance.now();
    const dur = 220;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      this.pos = start + (target - start) * e;
      this.emit();
      this.draw();
      if (p < 1) this.anim = requestAnimationFrame(tick);
      else { this.pos = target; this.anim = null; this.emit(); this.draw(); }
    };
    this.anim = requestAnimationFrame(tick);
  }

  momentum() {
    this.stop();
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(40, now - last);
      last = now;
      this.pos += this.vel * dt;
      // Gummiband an den Enden
      if (this.pos < this.min || this.pos > this.max) this.vel *= 0.6;
      this.vel *= Math.pow(0.994, dt);
      this.emit();
      this.draw();
      if (Math.abs(this.vel) > this.step * 0.002) {
        this.anim = requestAnimationFrame(tick);
      } else {
        this.anim = null;
        this.animateTo(this.snap(this.pos));
      }
    };
    this.anim = requestAnimationFrame(tick);
  }

  bind() {
    let lastX = 0, lastT = 0, samples = [];
    this.c.style.touchAction = 'none';

    this.c.addEventListener('pointerdown', (e) => {
      this.stop();
      this.dragging = true;
      this.c.setPointerCapture(e.pointerId);
      lastX = e.clientX;
      lastT = performance.now();
      samples = [];
      this.vel = 0;
    });

    this.c.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastX;
      let dv = -this.pxToValue(dx);
      // Widerstand außerhalb des Bereichs
      if (this.pos < this.min || this.pos > this.max) dv *= 0.35;
      this.pos += dv;
      samples.push({ t: now, dv });
      while (samples.length && now - samples[0].t > 90) samples.shift();
      lastX = e.clientX;
      lastT = now;
      this.emit();
      this.draw();
    });

    const end = () => {
      if (!this.dragging) return;
      this.dragging = false;
      const now = performance.now();
      const recent = samples.filter((s) => now - s.t < 90);
      const sum = recent.reduce((a, s) => a + s.dv, 0);
      const span = recent.length ? Math.max(16, now - recent[0].t) : 1;
      this.vel = now - lastT > 60 ? 0 : sum / span; // kg pro ms
      if (Math.abs(this.vel) > this.step * 0.004 && this.pos >= this.min && this.pos <= this.max) {
        this.momentum();
      } else {
        this.animateTo(this.snap(this.pos));
      }
    };
    this.c.addEventListener('pointerup', end);
    this.c.addEventListener('pointercancel', end);
  }

  draw() {
    const { ctx, W, H, R, k, step } = this;
    ctx.clearRect(0, 0, W, H);

    // Walzen-Hintergrund: Mitte hell, Ränder dunkel
    const bg = ctx.createLinearGradient(0, 0, W, 0);
    bg.addColorStop(0, 'rgba(255,255,255,0)');
    bg.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    bg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, 0, W, H, 12); else ctx.rect(0, 0, W, H);
    ctx.fill();

    const cx = W / 2;
    const top = 10;
    const span = Math.ceil((Math.PI / 2) / k) + 1;
    const centerIdx = Math.round(this.pos / step);

    for (let i = centerIdx - span; i <= centerIdx + span; i++) {
      const v = i * step;
      if (v < this.min - 1e-9 || v > this.max + 1e-9) continue;
      const theta = ((v - this.pos) / step) * k;
      if (Math.abs(theta) >= Math.PI / 2) continue;
      const x = cx + R * Math.sin(theta);
      const c = Math.cos(theta);

      const isLabel = i % this.labelEvery === 0;
      const isMid = !isLabel && i % this.midEvery === 0;
      const len = (isLabel ? 30 : isMid ? 21 : 13) * (0.55 + 0.45 * c);

      ctx.globalAlpha = Math.pow(c, 1.6) * (isLabel ? 1 : isMid ? 0.8 : 0.55);
      ctx.strokeStyle = this.colors.tick;
      ctx.lineWidth = (isLabel ? 2.2 : 1.4) * (0.4 + 0.6 * c);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + len);
      ctx.stroke();

      if (isLabel) {
        ctx.save();
        ctx.translate(x, H - 14);
        ctx.scale(Math.max(0.15, c), 1); // perspektivische Stauchung
        ctx.fillStyle = this.colors.label;
        ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.format(v), 0, 0);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    // Schattierung an den Rändern verstärkt die Rundung
    const shade = ctx.createLinearGradient(0, 0, W, 0);
    shade.addColorStop(0, this.colors.bg);
    shade.addColorStop(0.14, 'rgba(28,32,41,0)');
    shade.addColorStop(0.86, 'rgba(28,32,41,0)');
    shade.addColorStop(1, this.colors.bg);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    // Zeiger in der Mitte
    ctx.fillStyle = this.colors.accent;
    ctx.beginPath();
    ctx.moveTo(cx - 7, 0);
    ctx.lineTo(cx + 7, 0);
    ctx.lineTo(cx, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = this.colors.accent;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.lineTo(cx, top + 38);
    ctx.stroke();
  }
}
