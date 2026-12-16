'use strict';

/* ============================================================
   Gym Tracker – alle Daten bleiben lokal auf dem Gerät
   (localStorage). Kein Server, keine Cloud.
   ============================================================ */

const STORAGE_KEY = 'gymtracker.v1';

const DEFAULT_EXERCISES = [
  'Bankdrücken',
  'Kniebeuge',
  'Kreuzheben',
  'Schulterdrücken',
  'Rudern',
  'Latzug',
];

/* ---------- Hilfsfunktionen ---------- */

const $ = (sel) => document.querySelector(sel);

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

function parseNum(v) {
  if (typeof v === 'number') return v;
  return parseFloat(String(v).replace(',', '.'));
}

const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const fmtKg = (n) => nf1.format(n);

function fmtDate(iso, opts = { day: '2-digit', month: '2-digit', year: 'numeric' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', opts);
}
function fmtDateShort(iso) {
  return fmtDate(iso, { day: '2-digit', month: '2-digit' });
}
function fmtWeekday(iso) {
  return fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Geschätztes 1-Wiederholungs-Maximum (Epley-Formel) */
function e1rm(kg, reps) {
  if (reps <= 1) return kg;
  return kg * (1 + reps / 30);
}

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

/* ---------- Datenhaltung ---------- */

function emptyState() {
  return {
    version: 1,
    exercises: DEFAULT_EXERCISES.map((name) => ({ id: uid(), name })),
    sets: [],       // { id, date, exerciseId, kg, reps, ts }
    bodyweight: [], // { id, date, kg }
  };
}

function validState(s) {
  return s && typeof s === 'object'
    && Array.isArray(s.exercises)
    && Array.isArray(s.sets)
    && Array.isArray(s.bodyweight);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (validState(s)) return s;
    }
  } catch (e) {
    console.error('Laden fehlgeschlagen', e);
  }
  return emptyState();
}

let state = loadState();

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    toast('Speichern fehlgeschlagen!');
    console.error(e);
  }
}

const exerciseById = (id) => state.exercises.find((e) => e.id === id);

function setsFor(exerciseId) {
  return state.sets
    .filter((s) => s.exerciseId === exerciseId)
    .sort((a, b) => (a.date === b.date ? a.ts - b.ts : a.date.localeCompare(b.date)));
}

/** Gruppiert Sätze einer Übung nach Datum → [{date, sets, max, e1rm, volume}] */
function sessionsFor(exerciseId) {
  const map = new Map();
  for (const s of setsFor(exerciseId)) {
    if (!map.has(s.date)) map.set(s.date, []);
    map.get(s.date).push(s);
  }
  return [...map.entries()].map(([date, sets]) => ({
    date,
    sets,
    max: Math.max(...sets.map((s) => s.kg)),
    e1rm: Math.max(...sets.map((s) => e1rm(s.kg, s.reps))),
    volume: sets.reduce((sum, s) => sum + s.kg * s.reps, 0),
  }));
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
  window.scrollTo(0, 0);
}

document.querySelectorAll('.tabbar button').forEach((b) => {
  b.addEventListener('click', () => showView(b.dataset.view));
});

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

  // „schöne“ Y-Achsen-Schritte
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

  // X-Achse: erstes und letztes Datum (+ Mitte bei genug Punkten)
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
    const half = 60;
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

const trainDate = $('#train-date');
const trainEx = $('#train-exercise');
const trainKg = $('#train-kg');
const trainReps = $('#train-reps');

trainDate.value = todayISO();
let lastExerciseId = localStorage.getItem(STORAGE_KEY + '.lastExercise');

function fillExerciseSelect(sel, selectedId) {
  sel.innerHTML = state.exercises
    .map((e) => `<option value="${e.id}">${escapeHtml(e.name)}</option>`)
    .join('');
  if (selectedId && exerciseById(selectedId)) sel.value = selectedId;
}

function prefillFromLast() {
  const sets = setsFor(trainEx.value);
  const last = sets[sets.length - 1];
  if (last) {
    trainKg.value = String(last.kg).replace(".", ",");
    trainReps.value = last.reps;
  } else {
    trainKg.value = '';
    trainReps.value = '';
  }
}

function renderTrainHint() {
  const id = trainEx.value;
  const sessions = sessionsFor(id).filter((s) => s.date !== trainDate.value);
  const hint = $('#train-hint');
  if (!id) { hint.textContent = ''; return; }
  const all = sessionsFor(id);
  if (all.length === 0) {
    hint.innerHTML = 'Noch keine Sätze für diese Übung.';
    return;
  }
  const best = Math.max(...all.map((s) => s.max));
  let text = `Bestleistung: <b>${fmtKg(best)} kg</b>`;
  const prev = sessions.filter((s) => s.date < trainDate.value).pop();
  if (prev) {
    const setsTxt = prev.sets.map((s) => `${fmtKg(s.kg)}×${s.reps}`).join(', ');
    text += `<br>Letztes Mal (${fmtDateShort(prev.date)}): ${setsTxt}`;
  }
  hint.innerHTML = text;
}

function renderTrainDay() {
  const date = trainDate.value;
  $('#train-day-title').textContent = date === todayISO() ? 'Heute' : fmtWeekday(date);
  const daySets = state.sets.filter((s) => s.date === date).sort((a, b) => a.ts - b.ts);
  const box = $('#train-day');
  if (daySets.length === 0) {
    box.innerHTML = '<div class="empty">Noch keine Sätze an diesem Tag.</div>';
    return;
  }

  // Bestleistungen (bis einschließlich dieses Tages) je Übung für das PR-Badge
  const order = [];
  const groups = new Map();
  for (const s of daySets) {
    if (!groups.has(s.exerciseId)) { groups.set(s.exerciseId, []); order.push(s.exerciseId); }
    groups.get(s.exerciseId).push(s);
  }

  box.innerHTML = order.map((exId) => {
    const ex = exerciseById(exId);
    const sets = groups.get(exId);
    const before = state.sets.filter((s) => s.exerciseId === exId && s.date < date);
    const prevBest = before.length ? Math.max(...before.map((s) => s.kg)) : 0;
    const dayMax = Math.max(...sets.map((s) => s.kg));
    let prMarked = false;
    const vol = sets.reduce((a, s) => a + s.kg * s.reps, 0);
    const rows = sets.map((s, i) => {
      let badge = '';
      if (!prMarked && before.length && s.kg === dayMax && dayMax > prevBest) {
        badge = '<span class="badge">PR</span>';
        prMarked = true;
      }
      return `<li class="item">
        <span class="num">${i + 1}</span>
        <span class="main">${fmtKg(s.kg)} kg × ${s.reps}${badge}</span>
        <button class="icon-btn del" data-del-set="${s.id}" aria-label="Satz löschen">✕</button>
      </li>`;
    }).join('');
    return `<div class="group">
      <div class="group-head">${escapeHtml(ex ? ex.name : 'Gelöschte Übung')}
        <small>${sets.length} ${sets.length === 1 ? 'Satz' : 'Sätze'} · ${nf0.format(vol)} kg</small></div>
      <ul class="list">${rows}</ul>
    </div>`;
  }).join('');
}

function renderTraining() {
  fillExerciseSelect(trainEx, trainEx.value || lastExerciseId);
  renderTrainHint();
  renderTrainDay();
}

trainEx.addEventListener('change', () => {
  lastExerciseId = trainEx.value;
  localStorage.setItem(STORAGE_KEY + '.lastExercise', lastExerciseId);
  prefillFromLast();
  renderTrainHint();
});
trainDate.addEventListener('change', () => {
  if (!trainDate.value) trainDate.value = todayISO();
  renderTraining();
});

$('#train-add').addEventListener('click', () => {
  const kg = parseNum(trainKg.value);
  const reps = parseInt(trainReps.value, 10);
  if (!trainEx.value) { toast('Bitte zuerst eine Übung anlegen'); return; }
  if (!(kg >= 0) || isNaN(kg)) { toast('Bitte Gewicht eingeben'); trainKg.focus(); return; }
  if (!(reps >= 1)) { toast('Bitte Wiederholungen eingeben'); trainReps.focus(); return; }

  const before = state.sets.filter((s) => s.exerciseId === trainEx.value && s.date <= trainDate.value);
  const prevBest = before.length ? Math.max(...before.map((s) => s.kg)) : null;

  state.sets.push({ id: uid(), date: trainDate.value, exerciseId: trainEx.value, kg, reps, ts: Date.now() });
  save();
  lastExerciseId = trainEx.value;
  localStorage.setItem(STORAGE_KEY + '.lastExercise', lastExerciseId);
  renderTraining();
  if (prevBest !== null && kg > prevBest) toast('Neue Bestleistung! 💪');
  else toast('Satz gespeichert');
});

$('#train-day').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-del-set]');
  if (!btn) return;
  if (!confirm('Diesen Satz löschen?')) return;
  state.sets = state.sets.filter((s) => s.id !== btn.dataset.delSet);
  save();
  renderTraining();
});

/* ---------- Körpergewicht ---------- */

const bodyDate = $('#body-date');
const bodyKg = $('#body-kg');
bodyDate.value = todayISO();

function sortedBody() {
  return [...state.bodyweight].sort((a, b) => a.date.localeCompare(b.date));
}

function renderBody() {
  const entries = sortedBody();

  // Kennzahlen
  const stats = $('#body-stats');
  if (entries.length) {
    const cur = entries[entries.length - 1];
    const first = entries[0];
    const diff = cur.kg - first.kg;
    // Veränderung seit ca. 30 Tagen
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30);
    const cutoffIso = new Date(cutoff.getTime() - cutoff.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const ref = entries.filter((e) => e.date <= cutoffIso).pop() || first;
    const diff30 = cur.kg - ref.kg;
    const sign = (d) => (d > 0 ? '+' : d < 0 ? '−' : '±') + fmtKg(Math.abs(d));
    stats.innerHTML = `
      <div class="stat"><div class="label">Aktuell</div><div class="value">${fmtKg(cur.kg)} <small>kg</small></div></div>
      <div class="stat"><div class="label">30 Tage</div><div class="value">${sign(diff30)} <small>kg</small></div></div>
      <div class="stat"><div class="label">Gesamt</div><div class="value">${sign(diff)} <small>kg</small></div></div>`;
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

$('#body-add').addEventListener('click', () => {
  const kg = parseNum(bodyKg.value);
  if (!(kg > 0)) { toast('Bitte Gewicht eingeben'); bodyKg.focus(); return; }
  const date = bodyDate.value || todayISO();
  const existing = state.bodyweight.find((e) => e.date === date);
  if (existing) existing.kg = kg;
  else state.bodyweight.push({ id: uid(), date, kg });
  save();
  bodyKg.value = '';
  bodyKg.blur();
  renderBody();
  toast(existing ? 'Eintrag aktualisiert' : 'Gewicht gespeichert');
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
let progMetric = 'max';

const METRIC_LABEL = { max: 'Max. Gewicht', e1rm: 'Gesch. 1RM', volume: 'Volumen' };

function renderProgress() {
  fillExerciseSelect(progEx, progEx.value || lastExerciseId);
  const sessions = sessionsFor(progEx.value);

  const stats = $('#prog-stats');
  if (sessions.length) {
    const bestMax = Math.max(...sessions.map((s) => s.max));
    const bestE1 = Math.max(...sessions.map((s) => s.e1rm));
    stats.innerHTML = `
      <div class="stat"><div class="label">Bestes Gewicht</div><div class="value">${fmtKg(bestMax)} <small>kg</small></div></div>
      <div class="stat"><div class="label">Gesch. 1RM</div><div class="value">${fmtKg(bestE1)} <small>kg</small></div></div>
      <div class="stat"><div class="label">Einheiten</div><div class="value">${sessions.length}</div></div>`;
  } else {
    stats.innerHTML = '';
  }

  renderChart($('#prog-chart'), sessions.map((s) => ({ date: s.date, value: s[progMetric] })), {
    emptyText: 'Noch keine Sätze für diese Übung.',
  });

  const hist = $('#prog-history');
  if (!sessions.length) { hist.innerHTML = ''; return; }
  hist.innerHTML = `<div class="group"><ul class="list">${sessions.slice().reverse().map((s) => `
    <li class="item">
      <span class="main">${fmtDate(s.date)}
        <div class="sub">${s.sets.map((x) => `${fmtKg(x.kg)}×${x.reps}`).join(', ')}</div>
      </span>
      <span>${fmtKg(s[progMetric])} kg</span>
    </li>`).join('')}</ul></div>`;
}

progEx.addEventListener('change', () => {
  lastExerciseId = progEx.value;
  renderProgress();
});
$('#prog-metric').addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  progMetric = b.dataset.metric;
  document.querySelectorAll('#prog-metric button').forEach((x) => x.classList.toggle('active', x === b));
  renderProgress();
});

/* ---------- Einstellungen ---------- */

function renderSettings() {
  const counts = new Map();
  state.sets.forEach((s) => counts.set(s.exerciseId, (counts.get(s.exerciseId) || 0) + 1));
  $('#ex-list').innerHTML = state.exercises.map((e) => `
    <li class="item">
      <span class="main">${escapeHtml(e.name)}<div class="sub">${counts.get(e.id) || 0} Sätze</div></span>
      <button class="icon-btn" data-rename="${e.id}">Umbenennen</button>
      <button class="icon-btn del" data-del-ex="${e.id}" aria-label="Übung löschen">✕</button>
    </li>`).join('') || '<li class="empty">Keine Übungen</li>';

  const n = state.sets.length, b = state.bodyweight.length;
  $('#storage-hint').textContent = `Gespeichert: ${n} Sätze, ${b} Gewichtseinträge.`;
}

$('#ex-add').addEventListener('click', () => {
  const input = $('#ex-new');
  const name = input.value.trim();
  if (!name) { input.focus(); return; }
  if (state.exercises.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
    toast('Diese Übung gibt es schon');
    return;
  }
  const ex = { id: uid(), name };
  state.exercises.push(ex);
  save();
  input.value = '';
  renderSettings();
  toast(`„${name}“ hinzugefügt`);
});
$('#ex-new').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') $('#ex-add').click(); });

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
    const msg = n
      ? `„${ex.name}“ und alle ${n} Sätze dazu löschen?`
      : `„${ex.name}“ löschen?`;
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
  // Auf dem iPhone: Teilen-Menü (z. B. „In Dateien sichern“)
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
    state = data;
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
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(render, 150);
});

renderTraining();
prefillFromLast();

// Daten vor automatischem Löschen durch den Browser schützen
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}

// Offline-Unterstützung
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  });
}
