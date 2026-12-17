'use strict';

/* ============================================================
   Gym Tracker – alle Daten bleiben lokal auf dem Gerät
   (localStorage). Kein Server, keine Cloud.
   ============================================================ */

const STORAGE_KEY = 'gymtracker.v1';
const DATA_VERSION = 4;

const GROUPS = ['Legs', 'Torso', 'Arms'];

/** Alte Gruppen → neue Gruppen (für bestehende Daten) */
const OLD_GROUP_MAP = { Beine: 'Legs', Brust: 'Torso', 'Rücken': 'Torso', Bauch: 'Torso', Arme: 'Arms' };

/** Standard-Übungen je Muskelgruppe mit passender Skizze */
const DEFAULT_EXERCISES = [
  { name: 'Bulgarian split squats', group: 'Legs', sketch: 'bulgarian' },
  { name: 'Calf raises', group: 'Legs', sketch: 'wadenheben' },
  { name: 'Squats', group: 'Legs', sketch: 'squatmachine' },
  { name: 'Step ups', group: 'Legs', sketch: 'stepup' },
  { name: 'Death jumps', group: 'Legs', sketch: 'depthjump' },
  { name: 'Pogo jumps', group: 'Legs', sketch: 'pogo' },
  { name: 'Split jumps', group: 'Legs', sketch: 'splitjump' },
  { name: 'Benchpress', group: 'Torso', sketch: 'bankdruecken' },
  { name: 'Incline bench', group: 'Torso', sketch: 'inclinedb' },
  { name: 'Butterfly', group: 'Torso', sketch: 'butterfly' },
  { name: 'Lat-pull-down', group: 'Torso', sketch: 'latzug' },
  { name: 'Enges Rudern', group: 'Torso', sketch: 'seatedrow' },
  { name: 'Ab-crunches', group: 'Torso', sketch: 'abmachine' },
  { name: 'Ab-crunches', group: 'Torso', sketch: 'abcable' },
  { name: 'Biceps curls', group: 'Arms', sketch: 'inclinecurl' },
  { name: 'Biceps curls', group: 'Arms', sketch: 'preacher' },
  { name: 'Triceps push-down', group: 'Arms', sketch: 'trizepsdruecken' },
  { name: 'Triceps overhead', group: 'Arms', sketch: 'overheadtriceps' },
  { name: 'Shoulder machine', group: 'Arms', sketch: 'shouldermachine' },
  { name: 'Seitliches Schulter heben', group: 'Arms', sketch: 'lateralraise' },
  { name: 'Underarm curls', group: 'Arms', sketch: 'forearmcable' },
  { name: 'Underarm reverse', group: 'Arms', sketch: 'reversecurl' },
];

/** Übungen der ersten Version (werden entfernt, wenn noch keine Sätze existieren) */
const OLD_DEFAULT_SKETCHES = {
  'Kniebeuge': 'kniebeuge', 'Beinpresse': 'beinpresse', 'Ausfallschritte': 'ausfallschritte',
  'Beinstrecker': 'beinstrecker', 'Wadenheben': 'wadenheben', 'Bankdrücken': 'bankdruecken',
  'Schrägbankdrücken': 'schraegbankdruecken', 'Butterfly': 'butterfly', 'Dips': 'dips',
  'Schulterdrücken': 'schulterdruecken', 'Kreuzheben': 'kreuzheben', 'Rudern': 'rudern',
  'Latzug': 'latzug', 'Klimmzüge': 'klimmzuege', 'Crunches': 'crunches', 'Beinheben': 'beinheben',
  'Russian Twist': 'russiantwist', 'Bizepscurls': 'bizepscurls', 'Hammercurls': 'hammercurls',
  'Trizepsdrücken': 'trizepsdruecken', 'French Press': 'frenchpress',
};

const KG_STEP = 0.5;      // Genauigkeit des Reglers in kg
const KG_MAX = 300;
const TARGET_REPS = 10;   // Diagramm: Gewicht für mindestens 10 Wdh.

/* ---------- Hilfsfunktionen ---------- */

const $ = (sel) => document.querySelector(sel);

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isoOf(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
const todayISO = () => isoOf(new Date());

const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const nf1f = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const fmtKg = (n) => nf1.format(n);

function fmtDate(iso, opts = { day: '2-digit', month: '2-digit', year: 'numeric' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', opts);
}
const fmtDateShort = (iso) => fmtDate(iso, { day: '2-digit', month: '2-digit' });
const fmtWeekday = (iso) => fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const roundTo = (v, step) => Math.round(v / step) * step;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

// Tipp-Feedback kommt zentral aus haptics.js

/* ---------- Datenhaltung ---------- */

function emptyState() {
  return {
    version: DATA_VERSION,
    exercises: DEFAULT_EXERCISES.map((e) => ({ id: uid(), ...e })),
    sets: [],       // { id, date, exerciseId, kg, reps, ts }
    bodyweight: [], // { id, date, kg }
    sessions: {},   // { 'YYYY-MM-DD': ['Brust', 'Arme'] }
  };
}

function validState(s) {
  return s && typeof s === 'object'
    && Array.isArray(s.exercises)
    && Array.isArray(s.sets)
    && Array.isArray(s.bodyweight);
}

/** Ältere Daten auf das aktuelle Format bringen */
function migrate(s) {
  if (!s.sessions || typeof s.sessions !== 'object') s.sessions = {};
  const version = s.version || 1;
  const used = new Set(s.sets.map((x) => x.exerciseId));

  if (version < 3) {
    // Alte Standard-Übungen ohne Sätze entfernen, die übrigen behalten
    s.exercises = s.exercises.filter((e) => !(e.name in OLD_DEFAULT_SKETCHES) || used.has(e.id) || DEFAULT_EXERCISES.some((d) => d.name === e.name));
    for (const ex of s.exercises) {
      if (OLD_GROUP_MAP[ex.group]) ex.group = OLD_GROUP_MAP[ex.group];
      if (!ex.group && OLD_DEFAULT_SKETCHES[ex.name]) {
        const sk = OLD_DEFAULT_SKETCHES[ex.name];
        const legs = ['kniebeuge', 'beinpresse', 'ausfallschritte', 'beinstrecker', 'wadenheben'];
        const arms = ['bizepscurls', 'hammercurls', 'trizepsdruecken', 'frenchpress'];
        ex.group = legs.includes(sk) ? 'Legs' : arms.includes(sk) ? 'Arms' : 'Torso';
      }
    }
    for (const [date, groups] of Object.entries(s.sessions)) {
      s.sessions[date] = [...new Set(groups.map((g) => OLD_GROUP_MAP[g] || g))].filter((g) => GROUPS.includes(g));
    }
    // Behaltene alte Übungen mit gleicher Zeichnung bekommen den neuen Namen
    for (const ex of s.exercises) {
      const def = DEFAULT_EXERCISES.find((d) => d.sketch === ex.sketch);
      if (def && ex.name in OLD_DEFAULT_SKETCHES) { ex.name = def.name; ex.group = def.group; }
    }
    // Gleich benannte Übungen (z. B. zweimal Ab-Crunches) unterscheiden sich über die Skizze
    const have = new Set(s.exercises.map((e) => e.sketch));
    for (const d of DEFAULT_EXERCISES) {
      if (!have.has(d.sketch)) s.exercises.push({ id: uid(), ...d });
    }
  }

  if (version < 4) {
    // Namen und Gruppen 1:1 wie in Adams Liste
    for (const ex of s.exercises) {
      const def = DEFAULT_EXERCISES.find((d) => d.sketch === ex.sketch);
      if (def) { ex.name = def.name; ex.group = def.group; }
    }
    const have = new Set(s.exercises.map((e) => e.sketch));
    for (const d of DEFAULT_EXERCISES) {
      if (!have.has(d.sketch)) s.exercises.push({ id: uid(), ...d });
    }
    // Reihenfolge wie in der Liste, eigene Übungen danach
    const rank = (e) => { const i = DEFAULT_EXERCISES.findIndex((d) => d.sketch === e.sketch); return i < 0 ? 999 : i; };
    s.exercises.sort((x, y) => rank(x) - rank(y));
  }

  const byName = new Map(DEFAULT_EXERCISES.map((d) => [d.name.toLowerCase(), d]));
  for (const ex of s.exercises) {
    const def = ex.sketch ? null : byName.get(ex.name.toLowerCase());
    if (!ex.group && def) ex.group = def.group;
    if (!ex.sketch) ex.sketch = (def && def.sketch) || OLD_DEFAULT_SKETCHES[ex.name] || 'generic';
  }
  s.version = DATA_VERSION;
  return s;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (validState(s)) return migrate(s);
    }
  } catch (e) {
    console.error('Laden fehlgeschlagen', e);
  }
  return emptyState();
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    toast('Speichern fehlgeschlagen!');
    console.error(e);
  }
}

let state = loadState();
save();

const exerciseById = (id) => state.exercises.find((e) => e.id === id);

function setsFor(exerciseId) {
  return state.sets
    .filter((s) => s.exerciseId === exerciseId)
    .sort((a, b) => (a.date === b.date ? a.ts - b.ts : a.date.localeCompare(b.date)));
}

/** Gruppiert Sätze einer Übung nach Datum → [{date, sets, max, max10}] */
function sessionsFor(exerciseId) {
  const map = new Map();
  for (const s of setsFor(exerciseId)) {
    if (!map.has(s.date)) map.set(s.date, []);
    map.get(s.date).push(s);
  }
  return [...map.entries()].map(([date, sets]) => {
    const ten = sets.filter((s) => s.reps >= TARGET_REPS);
    return {
      date,
      sets,
      max: Math.max(...sets.map((s) => s.kg)),
      max10: ten.length ? Math.max(...ten.map((s) => s.kg)) : null,
    };
  });
}

/* ---------- Navigation ---------- */

const VIEW_TITLES = {
  training: 'Training',
  body: 'Körpergewicht',
  progress: 'Fortschritt',
  settings: 'Einstellungen',
};
let currentView = 'training';

function showView(name) {
  currentView = name;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $('#view-title').textContent = VIEW_TITLES[name];
  render();
  const v = $('#view-' + name);
  v.classList.remove('enter');
  void v.offsetWidth;
  v.classList.add('enter');
  moveTabIndicator();
  window.scrollTo(0, 0);
}

document.querySelectorAll('.tabbar button').forEach((b) => {
  b.addEventListener('click', () => { if (b.dataset.view !== currentView) showView(b.dataset.view); });
});

/** Gläserne Markierung hinter dem aktiven Tab verschieben */
function moveTabIndicator() {
  const btn = document.querySelector('.tabbar button.active');
  const ind = $('#tab-indicator');
  if (!btn || !ind) return;
  ind.style.width = btn.offsetWidth + 'px';
  ind.style.transform = `translateX(${btn.offsetLeft}px)`;
}
window.addEventListener('load', moveTabIndicator);

/* ---------- Diagramm (eigenes SVG, keine externen Bibliotheken) ---------- */

function renderChart(container, points, { unit = 'kg', emptyText = 'Noch keine Daten' } = {}) {
  container.innerHTML = '';
  if (points.length === 0) {
    container.innerHTML = `<div class="empty">${emptyText}</div>`;
    return;
  }

  const W = container.clientWidth || 340;
  const H = container.clientHeight || 220;
  const pad = { l: 40, r: 14, t: 30, b: 24 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;

  const toTime = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  };
  const xs = points.map((p) => toTime(p.date));
  const ys = points.map((p) => p.value);
  let xMin = Math.min(...xs), xMax = Math.max(...xs);
  if (xMin === xMax) { xMin -= 86400000 * 3; xMax += 86400000 * 3; }
  let yMin = Math.min(...ys), yMax = Math.max(...ys);
  const span = yMax - yMin || Math.max(yMax * 0.1, 1);
  yMin = Math.max(0, yMin - span * 0.15);
  yMax = yMax + span * 0.15;

  const rawStep = (yMax - yMin) / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rawStep) || rawStep;
  yMin = Math.floor(yMin / step) * step;
  yMax = Math.ceil(yMax / step) * step;

  const sx = (t) => pad.l + ((t - xMin) / (xMax - xMin)) * iw;
  const sy = (v) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * ih;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  let html = `<defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4f8cff" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#4f8cff" stop-opacity="0"/>
    </linearGradient></defs>`;

  for (let v = yMin; v <= yMax + step / 2; v += step) {
    const y = sy(v);
    html += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}"/>`;
    html += `<text class="axis-label" x="${pad.l - 6}" y="${y + 4}" text-anchor="end">${nf0.format(v)}</text>`;
  }

  const xLabels = [points[0]];
  if (points.length > 2) xLabels.push(points[Math.floor((points.length - 1) / 2)]);
  if (points.length > 1) xLabels.push(points[points.length - 1]);
  xLabels.forEach((p, i) => {
    const anchor = xLabels.length === 1 ? 'middle' : i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle';
    html += `<text class="axis-label" x="${sx(toTime(p.date))}" y="${H - 4}" text-anchor="${anchor}">${fmtDateShort(p.date)}</text>`;
  });

  const coords = points.map((p) => [sx(toTime(p.date)), sy(p.value)]);
  const path = coords.map((c, i) => (i ? 'L' : 'M') + c[0].toFixed(1) + ',' + c[1].toFixed(1)).join(' ');
  if (coords.length > 1) {
    const base = pad.t + ih;
    html += `<path class="area" d="${path} L${coords[coords.length - 1][0].toFixed(1)},${base} L${coords[0][0].toFixed(1)},${base} Z"/>`;
    html += `<path class="line" d="${path}"/>`;
  }
  if (coords.length <= 40) {
    coords.forEach((c) => { html += `<circle class="dot" cx="${c[0]}" cy="${c[1]}" r="3.5"/>`; });
  }
  html += `<line class="focus-line" id="fl" y1="${pad.t}" y2="${pad.t + ih}" visibility="hidden"/>`;
  html += `<circle class="focus-dot" id="fd" r="5" visibility="hidden"/>`;
  svg.innerHTML = html;
  container.appendChild(svg);

  const tip = document.createElement('div');
  tip.className = 'tip';
  container.appendChild(tip);

  const fl = svg.querySelector('#fl');
  const fd = svg.querySelector('#fd');

  function focus(i) {
    const [x, y] = coords[i];
    const p = points[i];
    fl.setAttribute('x1', x); fl.setAttribute('x2', x); fl.setAttribute('visibility', 'visible');
    fd.setAttribute('cx', x); fd.setAttribute('cy', y); fd.setAttribute('visibility', 'visible');
    const pxX = (x / W) * container.clientWidth;
    const half = 70;
    tip.style.left = Math.min(Math.max(pxX, half), container.clientWidth - half) + 'px';
    tip.innerHTML = `<b>${fmtKg(p.value)} ${unit}</b> <small>${fmtDate(p.date)}</small>`;
  }
  focus(points.length - 1);

  function onPointer(ev) {
    const rect = svg.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * W;
    let best = 0, bestD = Infinity;
    coords.forEach((c, i) => {
      const d = Math.abs(c[0] - x);
      if (d < bestD) { bestD = d; best = i; }
    });
    focus(best);
  }
  svg.addEventListener('pointerdown', onPointer);
  svg.addEventListener('pointermove', (ev) => { if (ev.buttons || ev.pointerType === 'mouse') onPointer(ev); });
}

/* ---------- Training ---------- */

const exBox = $('#train-exercises');
let pickerOpen = false;
let openExerciseId = null;
const draft = {}; // exerciseId → { kg, reps } (aktuelle Reglerwerte)

const sessionDate = () => todayISO();
const todaysGroups = () => state.sessions[sessionDate()] || null;

function draftFor(exId) {
  if (!draft[exId]) {
    const sets = setsFor(exId);
    const last = sets[sets.length - 1];
    draft[exId] = last ? { kg: last.kg, reps: last.reps } : { kg: 0, reps: TARGET_REPS };
  }
  return draft[exId];
}

function renderPicker() {
  const current = (todaysGroups() || [])[0];
  $('#pick-groups').innerHTML = GROUPS.map((g, i) => {
    const n = state.exercises.filter((e) => e.group === g).length;
    return `<button class="chip ${g === current ? 'active' : ''}" data-group="${g}" style="--i:${i}">
      <span>${g}<small>${n} Übungen</small></span><span class="chip-arrow">›</span></button>`;
  }).join('');
}

function lastSessionText(exId) {
  const prev = sessionsFor(exId).filter((s) => s.date < sessionDate()).pop();
  if (!prev) return 'Noch nicht trainiert';
  return `Zuletzt ${fmtDateShort(prev.date)}: ${prev.sets.map((s) => `${fmtKg(s.kg)}×${s.reps}`).join(', ')}`;
}

function renderExerciseCard(ex) {
  const today = sessionDate();
  const todaySets = setsFor(ex.id).filter((s) => s.date === today);
  const open = openExerciseId === ex.id;
  const doneBadge = todaySets.length
    ? `<span class="done-badge">${todaySets.length} ${todaySets.length === 1 ? 'Satz' : 'Sätze'}</span>`
    : '';

  let body = '';
  if (open) {
    const d = draftFor(ex.id);
    const before = state.sets.filter((s) => s.exerciseId === ex.id && s.date < today && s.reps >= TARGET_REPS);
    const best10 = before.length ? Math.max(...before.map((s) => s.kg)) : null;
    body = `
      <div class="ex-body">
        <div class="weight-row">
          <button class="step-btn" data-kg-step="-${KG_STEP}" aria-label="0,5 kg weniger">−</button>
          <div class="weight-display"><span data-kg-value>${nf1f.format(d.kg)}</span> <small>kg</small></div>
          <button class="step-btn" data-kg-step="${KG_STEP}" aria-label="0,5 kg mehr">+</button>
        </div>
        <canvas class="wheel" data-kg-wheel aria-label="Gewicht – zum Einstellen hin und her ziehen"></canvas>
        <div class="reps-row">
          <span class="reps-label">Wiederholungen</span>
          <div class="stepper">
            <button class="step-btn" data-reps-step="-1" aria-label="weniger">−</button>
            <span class="reps-value" data-reps-value>${d.reps}</span>
            <button class="step-btn" data-reps-step="1" aria-label="mehr">+</button>
          </div>
        </div>
        <button class="btn primary" data-save-set="${ex.id}">Satz speichern</button>
        <p class="hint">${best10 !== null ? `Bestes Gewicht für ${TARGET_REPS} Wdh.: <b>${fmtKg(best10)} kg</b><br>` : ''}${escapeHtml(lastSessionText(ex.id))}</p>
        ${todaySets.length ? `<ul class="list today-sets">${todaySets.map((s, i) => `
          <li class="item">
            <span class="num">${i + 1}</span>
            <span class="main">${fmtKg(s.kg)} kg × ${s.reps}</span>
            <button class="icon-btn del" data-del-set="${s.id}" aria-label="Satz löschen">✕</button>
          </li>`).join('')}</ul>` : ''}
      </div>`;
  }

  const subText = todaySets.length
    ? 'Heute: ' + todaySets.map((s) => `${fmtKg(s.kg)}×${s.reps}`).join(', ')
    : lastSessionText(ex.id);

  return `<div class="ex-card ${open ? 'open' : ''}" data-ex="${ex.id}">
    <button class="ex-head" data-toggle-ex="${ex.id}">
      ${Sketch.svg(ex.sketch)}
      <span class="ex-title">${escapeHtml(ex.name)}
        <span class="sub">${escapeHtml(subText)}</span>
      </span>
      ${doneBadge}
      <span class="chevron">›</span>
    </button>
    ${body}
  </div>`;
}

function renderTraining() {
  const groups = todaysGroups();
  const picking = !groups || pickerOpen;
  $('#train-pick').style.display = picking ? '' : 'none';
  $('#train-session').style.display = picking ? 'none' : '';
  if (picking) { renderPicker(); return; }

  $('#session-groups').textContent = groups.join(' · ');
  $('#session-date').textContent = fmtWeekday(sessionDate());

  $('#train-exercises').innerHTML = groups.map((g) => {
    const exs = state.exercises.filter((e) => e.group === g);
    return `<h2 class="section-title">${g}</h2>` +
      (exs.length ? exs.map(renderExerciseCard).join('')
        : '<div class="empty">Keine Übungen in dieser Gruppe. Lege welche unter „Mehr“ an.</div>');
  }).join('');
  mountKgWheel();
}

let kgWheel = null;
function mountKgWheel() {
  kgWheel = null;
  const canvas = exBox.querySelector('[data-kg-wheel]');
  if (!canvas) return;
  const card = canvas.closest('.ex-card');
  const d = draftFor(card.dataset.ex);
  kgWheel = new Wheel(canvas, {
    min: 0, max: KG_MAX, step: KG_STEP, value: d.kg,
    midEvery: 5, labelEvery: 10,          // Striche: 0,5 / 2,5 / 5 kg
    format: (v) => nf0.format(v),
    onChange: (v) => {
      d.kg = v;
      card.querySelector('[data-kg-value]').textContent = nf1f.format(v);
    },
  });
}

$('#pick-groups').addEventListener('click', (ev) => {
  const chip = ev.target.closest('[data-group]');
  if (!chip) return;
  document.querySelectorAll('#pick-groups .chip').forEach((c) => c.classList.toggle('active', c === chip));
  state.sessions[sessionDate()] = [chip.dataset.group];
  save();
  pickerOpen = false;
  openExerciseId = null;
  // kurz die Auswahl zeigen, dann zu den Übungen wechseln
  setTimeout(() => {
    renderTraining();
    const box = $('#train-session');
    box.classList.remove('enter');
    void box.offsetWidth;
    box.classList.add('enter');
    window.scrollTo(0, 0);
  }, 140);
});

$('#session-change').addEventListener('click', () => {
  pickerOpen = true;
  renderTraining();
  const box = $('#train-pick');
  box.classList.remove('enter');
  void box.offsetWidth;
  box.classList.add('enter');
});

exBox.addEventListener('click', (ev) => {
  const card = ev.target.closest('.ex-card');
  if (!card) return;
  const exId = card.dataset.ex;

  if (ev.target.closest('[data-toggle-ex]')) {
    openExerciseId = openExerciseId === exId ? null : exId;
    renderTraining();
    if (openExerciseId) {
      exBox.querySelector(`[data-ex="${exId}"]`).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }

  const kgStep = ev.target.closest('[data-kg-step]');
  if (kgStep) {
    const d = draftFor(exId);
    const v = clamp(roundTo(d.kg + Number(kgStep.dataset.kgStep), KG_STEP), 0, KG_MAX);
    if (kgWheel) kgWheel.setValue(v);
    return;
  }

  const repStep = ev.target.closest('[data-reps-step]');
  if (repStep) {
    const d = draftFor(exId);
    d.reps = clamp(d.reps + Number(repStep.dataset.repsStep), 1, 100);
    card.querySelector('[data-reps-value]').textContent = d.reps;
    return;
  }

  if (ev.target.closest('[data-save-set]')) {
    const d = draftFor(exId);
    const before = state.sets.filter((s) => s.exerciseId === exId && s.reps >= TARGET_REPS);
    const prevBest10 = before.length ? Math.max(...before.map((s) => s.kg)) : null;
    state.sets.push({ id: uid(), date: sessionDate(), exerciseId: exId, kg: d.kg, reps: d.reps, ts: Date.now() });
    save();
    renderTraining();
    if (prevBest10 !== null && d.reps >= TARGET_REPS && d.kg > prevBest10) toast('Neue Bestleistung! 💪');
    else toast('Satz gespeichert');
    return;
  }

  const del = ev.target.closest('[data-del-set]');
  if (del) {
    if (!confirm('Diesen Satz löschen?')) return;
    state.sets = state.sets.filter((s) => s.id !== del.dataset.delSet);
    save();
    renderTraining();
  }
});


/* ---------- Körpergewicht ---------- */

let bodyKg = null;
let bodyWheel = null;

function sortedBody() {
  return [...state.bodyweight].sort((a, b) => a.date.localeCompare(b.date));
}

function setBodyKg(v, fromWheel = false) {
  bodyKg = Math.round(clamp(v, 30, 250) * 10) / 10;
  $('#body-value').textContent = nf1f.format(bodyKg);
  if (!fromWheel && bodyWheel) bodyWheel.setValue(bodyKg);
}

function renderBody() {
  const entries = sortedBody();
  if (bodyKg === null) {
    const last = entries.find((e) => e.date === todayISO()) || entries[entries.length - 1];
    setBodyKg(last ? last.kg : 75);
  }
  if (!bodyWheel) {
    bodyWheel = new Wheel($('#body-wheel'), {
      min: 30, max: 250, step: 0.1, value: bodyKg,
      midEvery: 5, labelEvery: 10,          // Striche: 0,1 / 0,5 / 1 kg
      format: (v) => nf0.format(v),
      onChange: (v) => setBodyKg(v, true),
    });
  } else {
    bodyWheel.resize();
    bodyWheel.draw();
  }

  const stats = $('#body-stats');
  if (entries.length) {
    const cur = entries[entries.length - 1];
    const first = entries[0];
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30);
    const ref = entries.filter((e) => e.date <= isoOf(cutoff)).pop() || first;
    const sign = (d) => {
      const r = Math.round(d * 10) / 10;
      return (r > 0 ? '+' : r < 0 ? '−' : '±') + fmtKg(Math.abs(r));
    };
    stats.innerHTML = `
      <div class="stat"><div class="label">Aktuell</div><div class="value">${fmtKg(cur.kg)} <small>kg</small></div></div>
      <div class="stat"><div class="label">30 Tage</div><div class="value">${sign(cur.kg - ref.kg)} <small>kg</small></div></div>
      <div class="stat"><div class="label">Gesamt</div><div class="value">${sign(cur.kg - first.kg)} <small>kg</small></div></div>`;
  } else {
    stats.innerHTML = '';
  }

  renderChart($('#body-chart'), entries.map((e) => ({ date: e.date, value: e.kg })), {
    emptyText: 'Trage dein erstes Körpergewicht ein.',
  });

  const list = $('#body-list');
  if (!entries.length) { list.innerHTML = ''; return; }
  list.innerHTML = `<div class="group"><ul class="list">${entries.slice().reverse().map((e, i, arr) => {
    const prev = arr[i + 1];
    const d = prev ? Math.round((e.kg - prev.kg) * 10) / 10 : null;
    const dTxt = d === null || d === 0 ? '' : `<span class="sub"> ${d > 0 ? '+' : '−'}${fmtKg(Math.abs(d))}</span>`;
    return `<li class="item">
      <span class="main">${fmtDate(e.date)}</span>
      <span>${fmtKg(e.kg)} kg${dTxt}</span>
      <button class="icon-btn del" data-del-body="${e.id}" aria-label="Eintrag löschen">✕</button>
    </li>`;
  }).join('')}</ul></div>`;
}

document.querySelectorAll('[data-body-step]').forEach((b) => {
  b.addEventListener('click', () => { setBodyKg(bodyKg + Number(b.dataset.bodyStep)); });
});

$('#body-add').addEventListener('click', () => {
  const date = todayISO();
  const existing = state.bodyweight.find((e) => e.date === date);
  if (existing) existing.kg = bodyKg;
  else state.bodyweight.push({ id: uid(), date, kg: bodyKg });
  save();
  renderBody();
  toast(existing ? 'Heutiger Eintrag aktualisiert' : 'Gewicht gespeichert');
});

$('#body-list').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-del-body]');
  if (!btn) return;
  if (!confirm('Diesen Eintrag löschen?')) return;
  state.bodyweight = state.bodyweight.filter((e) => e.id !== btn.dataset.delBody);
  save();
  renderBody();
});

/* ---------- Fortschritt ---------- */

const progEx = $('#prog-exercise');
let progExerciseId = null;

function exercisesByGroup() {
  return GROUPS.map((g) => [g, state.exercises.filter((e) => e.group === g)])
    .concat([['Ohne Gruppe', state.exercises.filter((e) => !GROUPS.includes(e.group))]])
    .filter(([, exs]) => exs.length);
}

function renderProgress() {
  if (!progExerciseId || !exerciseById(progExerciseId)) {
    const last = [...state.sets].sort((a, b) => b.ts - a.ts)[0];
    progExerciseId = last ? last.exerciseId : (state.exercises[0] && state.exercises[0].id);
  }
  progEx.innerHTML = exercisesByGroup().map(([g, exs]) =>
    `<optgroup label="${g}">${exs.map((e) => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join('')}</optgroup>`
  ).join('');
  if (progExerciseId) progEx.value = progExerciseId;

  const sessions = sessionsFor(progEx.value);
  const ten = sessions.filter((s) => s.max10 !== null);

  const stats = $('#prog-stats');
  if (ten.length) {
    const best = Math.max(...ten.map((s) => s.max10));
    const diff = ten[ten.length - 1].max10 - ten[0].max10;
    stats.innerHTML = `
      <div class="stat"><div class="label">Bestwert</div><div class="value">${fmtKg(best)} <small>kg</small></div></div>
      <div class="stat"><div class="label">Steigerung</div><div class="value">${diff >= 0 ? '+' : '−'}${fmtKg(Math.abs(diff))} <small>kg</small></div></div>
      <div class="stat"><div class="label">Trainings</div><div class="value">${sessions.length}</div></div>`;
  } else {
    stats.innerHTML = '';
  }

  renderChart($('#prog-chart'), ten.map((s) => ({ date: s.date, value: s.max10 })), {
    emptyText: sessions.length
      ? `Noch kein Satz mit ${TARGET_REPS} oder mehr Wiederholungen.`
      : 'Noch keine Sätze für diese Übung.',
  });

  const hist = $('#prog-history');
  if (!sessions.length) { hist.innerHTML = ''; return; }
  hist.innerHTML = `<div class="group"><ul class="list">${sessions.slice().reverse().map((s) => `
    <li class="item">
      <span class="main">${fmtDate(s.date)}
        <div class="sub">${s.sets.map((x) => `${fmtKg(x.kg)}×${x.reps}`).join(', ')}</div>
      </span>
      <span>${s.max10 !== null ? fmtKg(s.max10) + ' kg' : '–'}</span>
    </li>`).join('')}</ul></div>`;
}

progEx.addEventListener('change', () => {
  progExerciseId = progEx.value;
  renderProgress();
});

/* ---------- Einstellungen ---------- */

function groupOptions(selected) {
  return (selected && GROUPS.includes(selected) ? '' : '<option value="">Gruppe wählen…</option>') +
    GROUPS.map((g) => `<option value="${g}" ${g === selected ? 'selected' : ''}>${g}</option>`).join('');
}

function renderSettings() {
  $('#ex-new-group').innerHTML = groupOptions($('#ex-new-group').value || GROUPS[0]);
  const counts = new Map();
  state.sets.forEach((s) => counts.set(s.exerciseId, (counts.get(s.exerciseId) || 0) + 1));

  $('#ex-list').innerHTML = exercisesByGroup().map(([g, exs]) => `
    <div class="group">
      <div class="group-head">${g}</div>
      <ul class="list">${exs.map((e) => `
        <li class="item">
          ${Sketch.svg(e.sketch)}
          <span class="main">${escapeHtml(e.name)}<div class="sub">${counts.get(e.id) || 0} Sätze</div></span>
          <select class="mini-select" data-group-of="${e.id}" aria-label="Muskelgruppe">${groupOptions(e.group)}</select>
          <button class="icon-btn" data-rename="${e.id}" aria-label="Umbenennen">✎</button>
          <button class="icon-btn del" data-del-ex="${e.id}" aria-label="Übung löschen">✕</button>
        </li>`).join('')}
      </ul>
    </div>`).join('');

  const m = navigator.userAgent.match(/OS (\d+)[_.](\d+)/);
  $('#haptic-info').textContent = m
    ? `Deine iOS-Version: ${m[1]}.${m[2]}${Number(m[1]) < 18 ? ' – Haptik in Web-Apps geht erst ab iOS 18.' : ''}`
    : '';
  $('#storage-hint').textContent = `Gespeichert: ${state.sets.length} Sätze, ${state.bodyweight.length} Gewichtseinträge.`;
}

$('#ex-add').addEventListener('click', () => {
  const input = $('#ex-new');
  const name = input.value.trim();
  const group = $('#ex-new-group').value;
  if (!name) { input.focus(); return; }
  if (!group) { toast('Bitte Muskelgruppe wählen'); return; }
  if (state.exercises.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
    toast('Diese Übung gibt es schon');
    return;
  }
  state.exercises.push({ id: uid(), name, group, sketch: 'generic' });
  save();
  input.value = '';
  input.blur();
  renderSettings();
  toast(`„${name}“ zu ${group} hinzugefügt`);
});
$('#ex-new').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') $('#ex-add').click(); });

$('#ex-list').addEventListener('change', (ev) => {
  const sel = ev.target.closest('[data-group-of]');
  if (!sel || !sel.value) return;
  exerciseById(sel.dataset.groupOf).group = sel.value;
  save();
  renderSettings();
});

$('#ex-list').addEventListener('click', (ev) => {
  const ren = ev.target.closest('[data-rename]');
  const del = ev.target.closest('[data-del-ex]');
  if (ren) {
    const ex = exerciseById(ren.dataset.rename);
    const name = prompt('Neuer Name:', ex.name);
    if (name && name.trim()) { ex.name = name.trim(); save(); renderSettings(); }
  } else if (del) {
    const ex = exerciseById(del.dataset.delEx);
    const n = state.sets.filter((s) => s.exerciseId === ex.id).length;
    const msg = n ? `„${ex.name}“ und alle ${n} Sätze dazu löschen?` : `„${ex.name}“ löschen?`;
    if (!confirm(msg)) return;
    state.exercises = state.exercises.filter((e) => e.id !== ex.id);
    state.sets = state.sets.filter((s) => s.exerciseId !== ex.id);
    save();
    renderSettings();
  }
});

$('#data-export').addEventListener('click', async () => {
  const json = JSON.stringify(state, null, 2);
  const name = `gym-tracker-backup-${todayISO()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Gym Tracker Backup' });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#data-import').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!validState(data)) throw new Error('Ungültiges Format');
    const msg = `Backup mit ${data.sets.length} Sätzen und ${data.bodyweight.length} Gewichtseinträgen laden? Die aktuellen Daten werden ersetzt.`;
    if (!confirm(msg)) return;
    state = migrate(data);
    save();
    render();
    toast('Backup importiert');
  } catch (e) {
    toast('Datei konnte nicht gelesen werden');
  }
});

$('#data-clear').addEventListener('click', () => {
  if (!confirm('Wirklich ALLE Daten löschen? Das kann nicht rückgängig gemacht werden.')) return;
  state = emptyState();
  save();
  render();
  toast('Alle Daten gelöscht');
});

/* ---------- Render ---------- */

function render() {
  if (currentView === 'training') renderTraining();
  else if (currentView === 'body') renderBody();
  else if (currentView === 'progress') renderProgress();
  else renderSettings();
}

let resizeTimer;
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return; // Tastatur/Adressleiste ignorieren
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (currentView === 'body' || currentView === 'progress') render();
    if (kgWheel) { kgWheel.resize(); kgWheel.draw(); }
    moveTabIndicator();
  }, 150);
});

// Beim Zurückkehren in die App (z. B. am nächsten Tag) neu zeichnen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && currentView === 'training') renderTraining();
});

renderTraining();

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  });
}
