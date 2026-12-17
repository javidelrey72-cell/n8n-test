import { db } from './db.js';
import { BUILTIN, MUSCLES, EQUIPMENT } from './exercises.js';
import { convertHevy, guessMuscle } from './hevy-import.js';
import { search, byId, stems, stem, words, MIN_SCORE } from './coach.js';
import { isNative, keepAwake, vibrate as nativeVibrate, syncRestNotification, shareJSON, statusBar } from './native.js';

const APP_VERSION = '1.10.0';
const NO_MUSCLE = 'Sin grupo muscular';
const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300];

// ---------- Estado ----------
const S = {
  exercises: [],
  routines: [],
  workouts: [],
  settings: { defaultRest: 90, sound: true, vibrate: true, keepAwake: true, theme: 'dark', lastBackup: null },
  active: null,
  tab: 'train',
  stack: [],
  ui: { rirOpen: null, routineMenu: null, libQ: '', libMuscle: '', libEquip: '', exMode: 'lib', histMode: 'list', calMonth: null, calYear: null, calDay: null, weekOff: 0, chat: [] },
  persisted: null,
};
let exMap = new Map();
const reindex = () => { exMap = new Map(S.exercises.map((e) => [e.id, e])); };
const exName = (id) => exMap.get(id)?.name ?? 'Ejercicio eliminado';

// ---------- Utilidades ----------
const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = (o) => JSON.parse(JSON.stringify(o));
const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function parseNum(v) {
  if (v == null) return null;
  const s = String(v).trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
const fmtKg = (n) => (n == null ? '–' : Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 }));
const numVal = (n) => (n == null ? '' : String(n).replace('.', ','));
const RIR_VALUES = [0, 1, 2, 3, 4, 5];
const rirLabel = (v) => (v == null ? '' : v >= 5 ? '5+' : String(v));
const rirTxt = (s) => (s.rir == null ? '' : ` · RIR ${rirLabel(s.rir)}`);
const fmtInt = (n) => Math.round(n).toLocaleString('es-ES');
// Series fraccionales (las indirectas cuentan 0,5): 7,5
const fmtSets = (n) => (Number.isInteger(n) ? String(n) : n.toLocaleString('es-ES', { maximumFractionDigits: 1 }));
const setsWord = (n) => (n === 1 ? 'serie' : 'series');
function fmtClock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
function fmtDuration(ms) {
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}
const fmtRest = (s) => (s === 0 ? 'Sin descanso' : s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`);
const fmtDate = (t) => new Date(t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShortDate = (t) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const fmtTime = (t) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// 1RM estimado con la fórmula de Epley (1985): peso × (1 + reps / 30).
// Solo se calcula con 10 repeticiones o menos, donde las estimaciones son más fiables (Reynolds et al., 2006).
function e1rm(w, r) {
  if (!(w > 0) || !(r >= 1) || r > 10) return null;
  return r === 1 ? w : w * (1 + r / 30);
}
const validDone = (s) => s.done && s.r > 0;

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2200);
  setTimeout(() => t.remove(), 2600);
}

// ---------- Persistencia ----------
const sortWorkouts = () => S.workouts.sort((a, b) => b.start - a.start);
const sortRoutines = () => S.routines.sort((a, b) => a.order - b.order);
const saveSettings = () => db.put('meta', S.settings, 'settings');
let activeTimer = null;
// Guarda como mucho cada 300 ms (no se retrasa indefinidamente mientras se escribe).
function saveActive() {
  if (!activeTimer) activeTimer = setTimeout(saveActiveNow, 300);
}
function saveActiveNow() {
  clearTimeout(activeTimer);
  activeTimer = null;
  return S.active ? db.put('meta', S.active, 'active') : db.del('meta', 'active');
}
window.addEventListener('pagehide', () => { if (S.active) saveActiveNow(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && S.active) saveActiveNow();
  if (document.visibilityState === 'visible') checkRestOnReturn();
  syncWakeLock();
});

async function load() {
  const [exercises, routines, workouts, settings, active] = await Promise.all([
    db.getAll('exercises'), db.getAll('routines'), db.getAll('workouts'), db.get('meta', 'settings'), db.get('meta', 'active'),
  ]);
  // Sincroniza la biblioteca incluida (nombres, fotos, nuevos ejercicios) sin perder el descanso elegido.
  const stored = new Map(exercises.map((e) => [e.id, e]));
  const changed = [];
  for (const b of BUILTIN) {
    const cur = stored.get(b.id);
    if (!cur) { const n = { ...b }; stored.set(b.id, n); changed.push(n); continue; }
    if (cur.custom) continue;
    if (['name', 'muscle', 'equipment', 'type', 'img'].some((k) => cur[k] !== b[k]) || JSON.stringify(cur.sec) !== JSON.stringify(b.sec)) {
      Object.assign(cur, { name: b.name, muscle: b.muscle, equipment: b.equipment, type: b.type, img: b.img, sec: b.sec });
      changed.push(cur);
    }
  }
  // «Cuerpo completo» ya no existe: cada ejercicio propio pasa a su músculo principal (o queda sin asignar).
  for (const e of stored.values()) {
    if (e.custom && !MUSCLES.includes(e.muscle) && e.muscle !== '') { e.muscle = guessMuscle(e.name); changed.push(e); }
  }
  if (changed.length) await db.putMany('exercises', changed);
  S.exercises = [...stored.values()];
  S.routines = routines;
  S.workouts = workouts;
  if (settings) Object.assign(S.settings, settings);
  S.active = active || null;
  reindex();
  sortWorkouts();
  sortRoutines();
  applyTheme();
}

async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) { S.persisted = 'unsupported'; return; }
    S.persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch { S.persisted = 'unsupported'; }
}

function applyTheme() {
  const t = S.settings.theme;
  const dark = t === 'dark' || (t === 'system' && !matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0F0F10' : '#F4F4F3');
  statusBar(dark ? 'dark' : 'light');
}

// ---------- Cálculos ----------
// Series hechas de un ejercicio en cada entreno (de más reciente a más antiguo).
function exHistory(exId, ref) {
  const out = [];
  for (const w of S.workouts) {
    if (ref && (w.id === ref.id || w.start >= ref.start)) continue;
    const sets = [];
    for (const e of w.exercises) if (e.exerciseId === exId) sets.push(...e.sets.filter(validDone));
    if (sets.length) out.push({ w, sets });
  }
  return out;
}
function computeRecords(hist) {
  const r = { maxW: null, maxWR: 0, e1: null, e1Set: null, bestSet: null, bestSetVol: 0, sessVol: 0, maxReps: 0 };
  for (const { sets } of hist) {
    let sv = 0;
    for (const s of sets) {
      const w = s.w || 0;
      sv += w * s.r;
      if (r.maxW === null || w > r.maxW || (w === r.maxW && s.r > r.maxWR)) { r.maxW = w; r.maxWR = s.r; }
      const e = e1rm(w, s.r);
      if (e != null && (r.e1 == null || e > r.e1)) { r.e1 = e; r.e1Set = s; }
      if (w * s.r > r.bestSetVol) { r.bestSetVol = w * s.r; r.bestSet = s; }
      if (s.r > r.maxReps) r.maxReps = s.r;
    }
    if (sv > r.sessVol) r.sessVol = sv;
  }
  return r;
}
const workoutVolume = (w) => w.exercises.reduce((a, e) => a + e.sets.filter(validDone).reduce((b, s) => b + (s.w || 0) * s.r, 0), 0);
const workoutSets = (w) => w.exercises.reduce((a, e) => a + e.sets.filter(validDone).length, 0);

// Récords batidos en un entreno, comparando solo con entrenos anteriores del mismo ejercicio.
function workoutPRs(w) {
  const prs = [];
  const seen = new Set();
  for (const e of w.exercises) {
    if (seen.has(e.exerciseId)) continue;
    seen.add(e.exerciseId);
    const prevHist = exHistory(e.exerciseId, w);
    if (!prevHist.length) continue;
    const sets = w.exercises.filter((x) => x.exerciseId === e.exerciseId).flatMap((x) => x.sets.filter(validDone));
    if (!sets.length) continue;
    const prev = computeRecords(prevHist);
    const cur = computeRecords([{ w, sets }]);
    const name = exName(e.exerciseId);
    if (cur.maxW > 0 && cur.maxW > (prev.maxW ?? 0)) prs.push({ name, label: 'Peso máximo', value: `${fmtKg(cur.maxW)} kg` });
    if (cur.e1 != null && cur.e1 > (prev.e1 ?? 0)) prs.push({ name, label: '1RM estimado', value: `${fmtKg(Math.round(cur.e1 * 10) / 10)} kg` });
    if (cur.bestSetVol > 0 && cur.bestSetVol > prev.bestSetVol) prs.push({ name, label: 'Mejor serie', value: `${fmtKg(cur.bestSet.w)} kg × ${cur.bestSet.r}` });
    if (exMap.get(e.exerciseId)?.equipment === 'Peso corporal' && cur.maxReps > prev.maxReps) prs.push({ name, label: 'Más repeticiones', value: `${cur.maxReps} reps` });
  }
  return prs;
}

const restFor = (exId) => exMap.get(exId)?.rest ?? S.settings.defaultRest;

// ---------- Navegación ----------
const top = () => S.stack[S.stack.length - 1];
function push(screen) { S.ui.routineMenu = null; S.ui.rirOpen = null; S.stack.push(screen); render(true); }
function pop() { S.stack.pop(); render(true); }
function curW() {
  const t = top();
  return t?.type === 'workout' && t.mode === 'edit' ? t.draft : S.active;
}
const isEditW = () => top()?.type === 'workout' && top().mode === 'edit';
// Toques (marcar serie, RIR, añadir…): se guardan al instante. Escritura en campos: como mucho cada 300 ms.
const touchW = () => { if (!isEditW()) saveActiveNow(); };
const typeW = () => { if (!isEditW()) saveActive(); };

// ---------- Iconos ----------
const I = {
  train: '<svg viewBox="0 0 24 24"><path d="M2 9v6M5 6v12M19 6v12M22 9v6M5 12h14"/></svg>',
  history: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  ex: '<svg viewBox="0 0 24 24"><path d="M4 19V10M10 19V5M16 19v-7M22 19H2"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  coach: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/></svg>',
};
function thumb(exId, cls = 'thumb') {
  const e = exMap.get(exId);
  if (e?.img) return `<span class="${cls}"><img src="${e.img}" alt="" loading="lazy" decoding="async"></span>`;
  return `<span class="${cls} ph" aria-hidden="true">${esc((e?.muscle || '?').slice(0, 3).toUpperCase())}</span>`;
}
const icon = (n, cls = 'ic') => `<span class="${cls}" aria-hidden="true">${I[n]}</span>`;

// ---------- Render principal ----------
let lastKey = null;
function render(navigated = false) {
  const scroller = app.querySelector('.scroll');
  const keep = scroller && !navigated ? scroller.scrollTop : 0;
  const t = top();
  let html;
  if (t) html = SCREENS[t.type](t);
  else html = TABS[S.tab]() + tabBar();
  const showMini = S.active && !(t && t.type === 'workout' && t.mode !== 'edit');
  if (showMini) html += miniBar();
  app.innerHTML = html;
  app.classList.toggle('has-tabs', !t);
  app.classList.toggle('has-mini', !!showMini);
  const key = t ? t.type : S.tab;
  const sc = app.querySelector('.scroll');
  if (sc && !navigated && key === lastKey) sc.scrollTop = keep;
  lastKey = key;
  const heat = app.querySelector('[data-heat="now"]');
  if (heat) { const t = heat.querySelector('.hc.today'); heat.scrollLeft = t ? t.parentElement.offsetLeft - heat.clientWidth + 60 : heat.scrollWidth; }
  updateClocks();
  syncWakeLock();
  syncRestNotification(S.active?.rest?.end, { sound: S.settings.sound });
}

// ---------- Pantalla encendida durante el entreno ----------
// Screen Wake Lock API: evita que el iPhone bloquee la pantalla mientras hay un entreno en curso,
// para ver la duración y el descanso en tiempo real. Si el sistema no lo permite, no pasa nada.
let wakeLock = null, wakePending = false;
async function syncWakeLock() {
  const want = !!(S.settings.keepAwake && S.active && document.visibilityState === 'visible');
  if (isNative) { keepAwake(!!(S.settings.keepAwake && S.active)); return; }
  if (!('wakeLock' in navigator) || wakePending) return;
  wakePending = true;
  try {
    if (want && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      const w = wakeLock; wakeLock = null; await w.release();
    }
  } catch { wakeLock = null; }
  wakePending = false;
}

function bar(title, left = '', right = '', sub = '') {
  return `<header class="bar"><div class="bar-l">${left}</div><div class="bar-t"><h1>${title}</h1>${sub ? `<small>${sub}</small>` : ''}</div><div class="bar-r">${right}</div></header>`;
}
const backBtn = (label = 'Atrás') => `<button class="btn-txt" data-a="back">${icon('back')}${label}</button>`;

function tabBar() {
  const tabs = [['train', 'Entrenar'], ['history', 'Historial'], ['ex', 'Ejercicios'], ['coach', 'Asistente'], ['settings', 'Ajustes']];
  return `<nav class="tabbar">${tabs.map(([k, l]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-a="tab" data-k="${k}">${icon(k)}<span>${l}</span></button>`).join('')}</nav>`;
}
function miniBar() {
  return `<button class="minibar" data-a="openWorkout"><span class="dot"></span><span class="mb-name">${esc(S.active.name)}</span><span class="mb-rest" data-clock="restmini"></span><span class="mb-time" data-clock="elapsed"></span></button>`;
}

// ---------- Pestaña: Entrenar ----------
function routineSummary(r) {
  const names = r.exercises.map((e) => exName(e.exerciseId));
  if (!names.length) return 'Sin ejercicios';
  return esc(names.slice(0, 4).join(' · ') + (names.length > 4 ? ` · +${names.length - 4}` : ''));
}
// La app se mudó de /n8n-test/ a /forja/. En la dirección antigua se avisa de cómo pasar los datos.
const NEW_URL = 'https://javidelrey72-cell.github.io/forja/';
const isOldHome = () => location.hostname === 'javidelrey72-cell.github.io' && location.pathname.startsWith('/n8n-test');
function movedNotice() {
  if (!isOldHome()) return '';
  return `<div class="card notice">
    <b>Forja tiene nueva dirección</b>
    <p class="muted small">Esta dirección dejará de actualizarse. Para seguir con tus datos:</p>
    <ol class="small">
      <li>Toca «Exportar copia» y guárdala en Archivos.</li>
      <li>Abre la nueva dirección en Safari y añádela a la pantalla de inicio.</li>
      <li>En la nueva app, ve a Ajustes → «Importar copia de seguridad».</li>
    </ol>
    <div class="row2"><button class="btn" data-a="export">Exportar copia</button><a class="btn primary" href="${NEW_URL}" target="_blank" rel="noopener">Abrir nueva</a></div>
    <p class="muted small sel-all">${NEW_URL}</p>
  </div>`;
}
function tabTrain() {
  const act = S.active
    ? `<button class="card active-card" data-a="openWorkout"><div><b>Entreno en curso</b><div class="muted">${esc(S.active.name)}</div></div><span class="pill" data-clock="elapsed"></span></button>`
    : `<button class="btn primary big block" data-a="startEmpty">${icon('plus')}Empezar entreno vacío</button>`;
  const routines = S.routines.map((r, i) => {
    const open = S.ui.routineMenu === r.id;
    return `<div class="card routine">
      <div class="routine-head">
        <button class="routine-info" data-a="editRoutine" data-id="${r.id}"><b>${esc(r.name)}</b><span class="muted small">${r.exercises.length} ejercicios · ${r.exercises.reduce((a, e) => a + e.sets.length, 0)} series</span><span class="muted small">${routineSummary(r)}</span></button>
        <button class="icon-btn" data-a="routineMenu" data-id="${r.id}" aria-label="Más opciones">${icon('more')}</button>
      </div>
      ${open ? `<div class="routine-menu">
        <button class="btn" data-a="editRoutine" data-id="${r.id}">Editar</button>
        <button class="btn" data-a="dupRoutine" data-id="${r.id}">Duplicar</button>
        <button class="btn" data-a="moveRoutine" data-id="${r.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${icon('up')}</button>
        <button class="btn" data-a="moveRoutine" data-id="${r.id}" data-d="1" ${i === S.routines.length - 1 ? 'disabled' : ''} aria-label="Bajar">${icon('down')}</button>
        <button class="btn danger" data-a="delRoutine" data-id="${r.id}">Borrar</button>
      </div>` : ''}
      <button class="btn primary block" data-a="startRoutine" data-id="${r.id}">Empezar ${esc(r.name)}</button>
    </div>`;
  }).join('');
  return `${bar('Entrenar')}<main class="scroll pad">
    ${movedNotice()}
    ${act}
    <div class="section-head"><h2>Rutinas <span class="muted">(${S.routines.length})</span></h2><button class="btn small-btn" data-a="newRoutine">${icon('plus')}Nueva</button></div>
    ${routines || `<div class="empty">Aún no tienes rutinas. Crea la primera (Push, Pull, Pierna…): no hay límite.</div>`}
  </main>`;
}

// ---------- Editor de rutina ----------
function screenRoutine(sc) {
  const r = sc.draft;
  const inf = ssInfo(r.exercises);
  const exs = r.exercises.map((e, ei) => `<div class="card ex-card${ssCls(inf[ei])}">${ssTag(inf[ei])}
    <div class="ex-head">${thumb(e.exerciseId)}<b class="ex-title">${esc(exName(e.exerciseId))}</b>
      <div class="ex-tools">
        <button class="icon-btn" data-a="rMoveEx" data-ei="${ei}" data-d="-1" ${ei === 0 ? 'disabled' : ''} aria-label="Subir">${icon('up')}</button>
        <button class="icon-btn" data-a="rMoveEx" data-ei="${ei}" data-d="1" ${ei === r.exercises.length - 1 ? 'disabled' : ''} aria-label="Bajar">${icon('down')}</button>
        <button class="icon-btn danger" data-a="rDelEx" data-ei="${ei}" aria-label="Quitar ejercicio">${icon('x')}</button>
      </div></div>
    <div class="set-grid r-grid head"><span>Nº</span><span>kg</span><span>Reps</span><span>RIR</span><span></span></div>
    ${e.sets.map((s, si) => `<div class="set-grid r-grid">
      <span class="set-n">${si + 1}</span>
      <input class="num" inputmode="decimal" placeholder="kg" value="${numVal(s.w)}" data-in="rSetW" data-ei="${ei}" data-si="${si}">
      <input class="num" inputmode="numeric" pattern="[0-9]*" placeholder="reps" value="${s.r ?? ''}" data-in="rSetR" data-ei="${ei}" data-si="${si}">
      <select class="select rir-sel" data-ch="rSetRir" data-ei="${ei}" data-si="${si}" aria-label="RIR objetivo"><option value="">–</option>${RIR_VALUES.map((v) => `<option value="${v}" ${s.rir === v ? 'selected' : ''}>${rirLabel(v)}</option>`).join('')}</select>
      <button class="icon-btn" data-a="rDelSet" data-ei="${ei}" data-si="${si}" aria-label="Quitar serie">${icon('x')}</button>
    </div>`).join('')}
    <button class="btn block ghost" data-a="rAddSet" data-ei="${ei}">${icon('plus')}Añadir serie</button>
  </div>${ssJoin(r.exercises, ei, 'r')}`).join('');
  return `${bar(sc.isNew ? 'Nueva rutina' : 'Editar rutina', `<button class="btn-txt" data-a="back">Cancelar</button>`, `<button class="btn-txt strong" data-a="saveRoutine">Guardar</button>`)}
  <main class="scroll pad">
    <label class="field"><span>Nombre</span><input type="text" value="${esc(r.name)}" placeholder="Ej.: Push, Pierna…" data-in="rName" maxlength="60" autocomplete="off"></label>
    <label class="field"><span>Notas</span><textarea rows="2" data-in="rNotes" placeholder="Opcional">${esc(r.notes || '')}</textarea></label>
    ${exs || '<div class="empty">Añade ejercicios a esta rutina.</div>'}
    <button class="btn primary block big" data-a="openPicker" data-target="routine">${icon('plus')}Añadir ejercicios</button>
  </main>`;
}

// ---------- Selector de ejercicios ----------
function filterExercises(q, muscle, equip) {
  const nq = norm(q || '');
  return S.exercises
    .filter((e) => (!muscle || e.muscle === muscle) && (!equip || e.equipment === equip) && (!nq || norm(e.name).includes(nq)))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
function chipsMuscle(cur, action) {
  return `<div class="chips">${['', ...MUSCLES].map((m) => `<button class="chip ${cur === m ? 'on' : ''}" data-a="${action}" data-v="${esc(m)}">${m || 'Todos'}</button>`).join('')}</div>`;
}
function equipSelect(cur, ch) {
  return `<select class="select" data-ch="${ch}"><option value="">Todo el material</option>${EQUIPMENT.map((q) => `<option ${cur === q ? 'selected' : ''}>${q}</option>`).join('')}</select>`;
}
function pickerList(sc) {
  const list = filterExercises(sc.q, sc.muscle, sc.equip);
  if (!list.length) return '<div class="empty">No hay ejercicios con ese filtro.</div>';
  return list.map((e) => {
    const n = sc.sel.indexOf(e.id);
    return `<button class="ex-row ${n >= 0 ? 'sel' : ''}" data-a="pickToggle" data-id="${e.id}">${thumb(e.id)}<span class="ex-txt"><b>${esc(e.name)}</b><small class="muted">${esc(e.muscle || NO_MUSCLE)} · ${esc(e.equipment)}${e.custom ? ' · Propio' : ''}</small></span><span class="pick-mark">${n >= 0 ? n + 1 : ''}</span></button>`;
  }).join('');
}
function screenPicker(sc) {
  return `${bar('Añadir ejercicios', `<button class="btn-txt" data-a="back">Cancelar</button>`, `<button class="btn-txt" data-a="newExercise">Crear</button>`)}
  <div class="filters">
    <input type="search" class="search" placeholder="Buscar ejercicio" value="${esc(sc.q)}" data-in="pickQ" autocomplete="off">
    ${chipsMuscle(sc.muscle, 'pickMuscle')}
    ${equipSelect(sc.equip, 'pickEquip')}
  </div>
  <main class="scroll list" id="exlist">${pickerList(sc)}</main>
  <div class="footer-cta"><button class="btn primary block big" data-a="pickAdd" ${sc.sel.length ? '' : 'disabled'}>Añadir ${sc.sel.length ? `(${sc.sel.length})` : ''}</button></div>`;
}

// ---------- Crear / editar ejercicio propio ----------
function screenExForm(sc) {
  const d = sc.draft;
  const opt = (arr, cur) => arr.map((v) => `<option ${v === cur ? 'selected' : ''}>${v}</option>`).join('');
  return `${bar(sc.isNew ? 'Nuevo ejercicio' : 'Editar ejercicio', `<button class="btn-txt" data-a="back">Cancelar</button>`, `<button class="btn-txt strong" data-a="saveExercise">Guardar</button>`)}
  <main class="scroll pad">
    <label class="field"><span>Nombre</span><input type="text" value="${esc(d.name)}" data-in="exfName" maxlength="60" autocomplete="off" placeholder="Ej.: Remo Kroc"></label>
    <label class="field"><span>Grupo muscular principal</span><select class="select" data-ch="exfMuscle">${MUSCLES.includes(d.muscle) ? '' : '<option value="" selected disabled>Elige un grupo</option>'}${opt(MUSCLES, d.muscle)}</select></label>
    <div class="field"><span>Músculos secundarios (opcional)</span><div class="chips wrap">${MUSCLES.filter((m) => m !== d.muscle).map((m) => `<button class="chip ${(d.sec || []).includes(m) ? 'on' : ''}" data-a="exfSec" data-v="${esc(m)}">${m}</button>`).join('')}</div><small class="muted">Cuentan como media serie en el resumen semanal.</small></div>
    <label class="field"><span>Material</span><select class="select" data-ch="exfEquip">${opt(EQUIPMENT, d.equipment)}</select></label>
    ${!sc.isNew ? `<button class="btn danger block" data-a="delExercise">Borrar ejercicio</button>` : ''}
  </main>`;
}

// ---------- Entreno (en curso o edición) ----------
function restSelect(exId, attrs) {
  const cur = restFor(exId);
  const opts = REST_OPTIONS.includes(cur) ? REST_OPTIONS : [...REST_OPTIONS, cur].sort((a, b) => a - b);
  return `<select class="select mini" data-ch="exRest" ${attrs}>${opts.map((s) => `<option value="${s}" ${s === cur ? 'selected' : ''}>Descanso: ${fmtRest(s)}</option>`).join('')}</select>`;
}
function screenWorkout(sc) {
  const edit = sc.mode === 'edit';
  const w = edit ? sc.draft : S.active;
  if (!w) { S.stack = []; return TABS[S.tab]() + tabBar(); }
  const prevCache = new Map();
  const prevOf = (exId) => {
    if (!prevCache.has(exId)) prevCache.set(exId, exHistory(exId, edit ? w : null)[0]?.sets || []);
    return prevCache.get(exId);
  };
  const inf = ssInfo(w.exercises);
  const exs = w.exercises.map((e, ei) => {
    const prev = prevOf(e.exerciseId);
    const ssi = inf[ei];
    const restUI = edit ? '' : ssi && !ssi.last
      ? `<p class="muted small ss-note">Sin descanso: al marcar una serie, sigue con ${esc(exName(w.exercises[ei + 1].exerciseId))}.</p>`
      : `${restSelect(e.exerciseId, `data-id="${e.exerciseId}"`)}${ssi ? '<p class="muted small ss-note">Descanso al terminar cada ronda de la superserie.</p>' : ''}`;
    const rows = e.sets.map((s, si) => {
      const p = prev[si];
      const phW = s.tw ?? p?.w ?? '';
      const phR = s.tr ?? p?.r ?? '';
      const open = S.ui.rirOpen === `${ei}-${si}`;
      const rirBtn = `<button class="rir ${s.rir != null ? 'set' : ''} ${open ? 'open' : ''}" data-a="rirToggle" data-ei="${ei}" data-si="${si}" aria-label="RIR de la serie ${si + 1}">${s.rir != null ? rirLabel(s.rir) : s.trir != null ? `<span class="ph">${rirLabel(s.trir)}</span>` : '<span class="ph">–</span>'}</button>`;
      const picker = open ? `<div class="rir-pick"><span class="muted small">Repeticiones en reserva</span><div class="rir-opts">${RIR_VALUES.map((v) => `<button class="chip ${s.rir === v ? 'on' : ''}" data-a="rirSet" data-ei="${ei}" data-si="${si}" data-v="${v}">${rirLabel(v)}</button>`).join('')}<button class="chip" data-a="rirSet" data-ei="${ei}" data-si="${si}" data-v="">Quitar</button></div>${s.trir != null ? `<span class="muted small">Objetivo de la rutina: RIR ${rirLabel(s.trir)}</span>` : ''}</div>` : '';
      return `<div class="set-grid w-grid ${s.done ? 'done' : ''}">
        <button class="set-n" data-a="setMenu" data-ei="${ei}" data-si="${si}" aria-label="Serie ${si + 1}">${si + 1}</button>
        <button class="prev" data-a="usePrev" data-ei="${ei}" data-si="${si}" ${p ? '' : 'disabled'}>${p ? `<span>${fmtKg(p.w || 0)}×${p.r}</span>${p.rir != null ? `<small>RIR ${rirLabel(p.rir)}</small>` : ''}` : '—'}</button>
        <input class="num" inputmode="decimal" placeholder="${phW === '' ? 'kg' : fmtKg(phW)}" value="${numVal(s.w)}" data-in="setW" data-ei="${ei}" data-si="${si}" aria-label="Peso">
        <input class="num" inputmode="numeric" pattern="[0-9]*" placeholder="${phR === '' ? 'reps' : phR}" value="${s.r ?? ''}" data-in="setR" data-ei="${ei}" data-si="${si}" aria-label="Repeticiones">
        ${rirBtn}
        <button class="check ${s.done ? 'on' : ''}" data-a="toggleDone" data-ei="${ei}" data-si="${si}" aria-label="Marcar serie">${icon('check')}</button>
      </div>${picker}`;
    }).join('');
    return `<div class="card ex-card${ssCls(ssi)}">${ssTag(ssi)}
      <div class="ex-head"><button class="ex-name" data-a="openExDetail" data-id="${e.exerciseId}">${thumb(e.exerciseId)}<span>${esc(exName(e.exerciseId))}</span></button>
        <div class="ex-tools">
          <button class="icon-btn" data-a="wMoveEx" data-ei="${ei}" data-d="-1" ${ei === 0 ? 'disabled' : ''} aria-label="Subir">${icon('up')}</button>
          <button class="icon-btn" data-a="wMoveEx" data-ei="${ei}" data-d="1" ${ei === w.exercises.length - 1 ? 'disabled' : ''} aria-label="Bajar">${icon('down')}</button>
          <button class="icon-btn danger" data-a="wDelEx" data-ei="${ei}" aria-label="Quitar ejercicio">${icon('x')}</button>
        </div></div>
      <textarea class="notes" rows="1" placeholder="Notas del ejercicio" data-in="exNotes" data-ei="${ei}">${esc(e.notes || '')}</textarea>
      ${restUI}
      <div class="set-grid w-grid head"><span>Nº</span><span><span class="lbl-full">Anterior</span><span class="lbl-short">Ant.</span></span><span>kg</span><span>Reps</span><span>RIR</span><span>✓</span></div>
      ${rows}
      <div class="row2"><button class="btn ghost" data-a="addSet" data-ei="${ei}">${icon('plus')}Serie</button><button class="btn ghost" data-a="delLastSet" data-ei="${ei}" ${e.sets.length ? '' : 'disabled'}>Quitar serie</button></div>
    </div>${ssJoin(w.exercises, ei, 'w')}`;
  }).join('');
  const startStr = (() => { const d = new Date(w.start); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); })();
  const editFields = edit ? `<div class="row2">
      <label class="field"><span>Fecha y hora</span><input type="datetime-local" value="${startStr}" data-in="wStart"></label>
      <label class="field"><span>Duración (min)</span><input class="num" inputmode="numeric" pattern="[0-9]*" value="${Math.round((w.end - w.start) / 60000)}" data-in="wDur"></label></div>` : '';
  const head = edit
    ? bar('Editar entreno', `<button class="btn-txt" data-a="back">Cancelar</button>`, `<button class="btn-txt strong" data-a="saveEditWorkout">Guardar</button>`)
    : bar(`<span class="clock" data-clock="elapsed">0:00</span>`, `<button class="icon-btn" data-a="minimize" aria-label="Minimizar">${icon('down')}</button>`, `<button class="btn primary small-btn" data-a="finishWorkout">Terminar</button>`, `Duración · <span data-clock="stats"></span>`);
  const rest = !edit && S.active.rest ? restBar() : '';
  return `${head}<main class="scroll pad ${rest ? 'with-rest' : ''}">
    <label class="field"><span>Nombre del entreno</span><input type="text" value="${esc(w.name)}" data-in="wName" maxlength="60" autocomplete="off"></label>
    ${editFields}
    ${exs || '<div class="empty">Añade el primer ejercicio para empezar.</div>'}
    <button class="btn primary block big" data-a="openPicker" data-target="workout">${icon('plus')}Añadir ejercicios</button>
    ${edit ? '' : `<button class="btn danger block" data-a="discardWorkout">Descartar entreno</button>`}
  </main>${rest}`;
}
function restBar() {
  return `<div class="restbar" id="restbar"><div class="rest-prog"><i data-clock="restprog"></i></div>
    <div class="rest-row"><button class="btn" data-a="restAdj" data-d="-15">−15</button><div class="rest-time"><small>Descanso</small><b data-clock="rest"></b></div><button class="btn" data-a="restAdj" data-d="15">+15</button><button class="btn primary" data-a="restSkip">Saltar</button></div></div>`;
}

// ---------- Resumen ----------
function screenSummary(sc) {
  const w = S.workouts.find((x) => x.id === sc.id);
  if (!w) return screenMissing();
  const prs = workoutPRs(w);
  return `${bar('Resumen del entreno', '', `<button class="btn-txt strong" data-a="closeSummary">Listo</button>`)}
  <main class="scroll pad">
    <div class="hero"><div class="hero-title">${esc(w.name)}</div><div class="muted">${cap(fmtDate(w.start))}</div></div>
    <div class="stats">
      <div class="stat"><small>Duración</small><b>${fmtDuration(w.end - w.start)}</b></div>
      <div class="stat"><small>Volumen</small><b>${fmtInt(workoutVolume(w))} kg</b></div>
      <div class="stat"><small>Series</small><b>${workoutSets(w)}</b></div>
      <div class="stat"><small>Récords</small><b>${prs.length}</b></div>
    </div>
    ${prs.length ? `<h2>Récords</h2><div class="card">${prs.map((p) => `<div class="pr-row"><span><b>${esc(p.name)}</b><small class="muted">${p.label}</small></span><span class="pr-val">${p.value}</span></div>`).join('')}</div>` : `<p class="muted small">Los récords se calculan comparando con tus entrenos anteriores de cada ejercicio.</p>`}
    <h2>Ejercicios</h2>${workoutDetailList(w)}
    <button class="btn primary block big" data-a="closeSummary">Listo</button>
  </main>`;
}
function workoutDetailList(w) {
  const inf = ssInfo(w.exercises);
  return w.exercises.map((e, ei) => {
    const sets = e.sets.filter(validDone);
    return `<div class="card${ssCls(inf[ei])}">${ssTag(inf[ei])}<button class="ex-name" data-a="openExDetail" data-id="${e.exerciseId}">${thumb(e.exerciseId)}<span>${esc(exName(e.exerciseId))}</span></button>
      ${e.notes ? `<p class="note">${esc(e.notes)}</p>` : ''}
      ${sets.length ? sets.map((s, i) => `<div class="kv"><span class="muted">Serie ${i + 1}</span><span>${fmtKg(s.w || 0)} kg × ${s.r}${rirTxt(s)}</span></div>`).join('') : '<div class="muted small">Sin series completadas</div>'}
    </div>`;
  }).join('');
}

// ---------- Pestaña: Historial ----------
// ---------- Pestaña: Historial (lista y calendario) ----------
const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const keyDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m, d); };
function startOfWeek(t) {
  const d = new Date(t);
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // la semana empieza el lunes
  return x;
}
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function workoutsByDay() {
  const map = new Map();
  for (const w of S.workouts) {
    const k = dayKey(w.start);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(w);
  }
  return map;
}
function sumUp(ws) {
  return { n: ws.length, vol: ws.reduce((a, w) => a + workoutVolume(w), 0), ms: ws.reduce((a, w) => a + (w.end - w.start), 0) };
}
function histCard(w) {
  const names = [...new Set(w.exercises.map((e) => exName(e.exerciseId)))];
  return `<button class="card hist" data-a="openWorkoutDetail" data-id="${w.id}">
    <div class="hist-top"><b>${esc(w.name)}</b><span class="muted small">${cap(fmtDate(w.start))}</span></div>
    <div class="hist-stats"><span>${icon('history', 'ic-inline')}${fmtDuration(w.end - w.start)}</span><span>${fmtInt(workoutVolume(w))} kg</span><span>${workoutSets(w)} series</span></div>
    <div class="muted small">${esc(names.slice(0, 5).join(' · '))}${names.length > 5 ? ` · +${names.length - 5}` : ''}</div>
  </button>`;
}
function weekStrip(map) {
  const mon = startOfWeek(Date.now());
  const today = dayKey(Date.now());
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const ws = days.flatMap((d) => map.get(dayKey(d)) || []);
  const t = sumUp(ws);
  const prev = sumUp(Array.from({ length: 7 }, (_, i) => map.get(dayKey(addDays(mon, i - 7))) || []).flat());
  return `<div class="card week">
    <div class="week-head"><button class="btn-txt week-link" data-a="histMode" data-v="week">Esta semana ${icon('back', 'ic flipped')}</button><span class="muted small">${t.n} ${t.n === 1 ? 'entreno' : 'entrenos'} · ${fmtInt(t.vol)} kg</span></div>
    <div class="week-days">${days.map((d, i) => {
      const k = dayKey(d), n = (map.get(k) || []).length;
      return `<button class="wday ${n ? 'on' : ''} ${k === today ? 'today' : ''}" data-a="calPick" data-k="${k}"><small>${DAY_LETTERS[i]}</small><b>${d.getDate()}</b></button>`;
    }).join('')}</div>
    <div class="muted small">Semana pasada: ${prev.n} ${prev.n === 1 ? 'entreno' : 'entrenos'} · ${fmtInt(prev.vol)} kg</div>
  </div>`;
}
function monthView(map) {
  const now = new Date();
  const { y, m } = S.ui.calMonth || { y: now.getFullYear(), m: now.getMonth() };
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7;
  const nDays = new Date(y, m + 1, 0).getDate();
  const today = dayKey(Date.now());
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<span class="cday blank"></span>';
  const monthWs = [];
  for (let d = 1; d <= nDays; d++) {
    const k = `${y}-${m}-${d}`, ws = map.get(k) || [];
    monthWs.push(...ws);
    cells += `<button class="cday ${ws.length ? 'on' : ''} ${k === today ? 'today' : ''} ${k === S.ui.calDay ? 'sel' : ''}" data-a="calPick" data-k="${k}">${d}${ws.length > 1 ? `<i>${ws.length}</i>` : ''}</button>`;
  }
  const t = sumUp(monthWs);
  const title = cap(first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
  let below;
  if (S.ui.calDay && keyDate(S.ui.calDay).getMonth() === m && keyDate(S.ui.calDay).getFullYear() === y) {
    const ws = map.get(S.ui.calDay) || [];
    below = `<h2>${cap(fmtDate(keyDate(S.ui.calDay)))}</h2>${ws.length ? ws.map(histCard).join('') : '<div class="empty">Ese día no entrenaste.</div>'}`;
  } else {
    below = '<p class="muted small center">Toca un día para ver sus entrenos.</p>';
  }
  return `<div class="card cal">
    <div class="cal-nav"><button class="icon-btn" data-a="calNav" data-d="-1" aria-label="Mes anterior">${icon('back')}</button><b>${title}</b><button class="icon-btn flip" data-a="calNav" data-d="1" aria-label="Mes siguiente">${icon('back')}</button></div>
    <div class="cal-grid">${DAY_LETTERS.map((l) => `<span class="cal-dow">${l}</span>`).join('')}${cells}</div>
    <div class="cal-sum"><span><b>${t.n}</b> ${t.n === 1 ? 'entreno' : 'entrenos'}</span><span><b>${fmtDuration(t.ms)}</b></span><span><b>${fmtInt(t.vol)}</b> kg</span></div>
  </div>${below}`;
}
function yearView(map) {
  const y = S.ui.calYear ?? new Date().getFullYear();
  const start = startOfWeek(new Date(y, 0, 1));
  const end = new Date(y, 11, 31);
  const today = dayKey(Date.now());
  let cols = '', labels = '', c = 0, yearWs = [];
  const activeWeeks = new Set();
  for (let wk = start; wk <= end; wk = addDays(wk, 7), c++) {
    let col = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(wk, i), k = dayKey(d);
      if (d.getFullYear() !== y) { col += '<span class="hc out"></span>'; continue; }
      const ws = map.get(k) || [];
      if (ws.length) { yearWs.push(...ws); activeWeeks.add(c); }
      if (d.getDate() === 1) labels += `<span style="grid-column:${c + 1} / span 4">${MONTHS_SHORT[d.getMonth()]}</span>`;
      col += `<button class="hc ${ws.length > 1 ? 'l2' : ws.length ? 'l1' : ''} ${k === today ? 'today' : ''}" data-a="calPick" data-k="${k}" aria-label="${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}: ${ws.length} entrenos"></button>`;
    }
    cols += `<div class="hcol">${col}</div>`;
  }
  const t = sumUp(yearWs);
  return `<div class="card year">
    <div class="cal-nav"><button class="icon-btn" data-a="yearNav" data-d="-1" aria-label="Año anterior">${icon('back')}</button><b>Año ${y}</b><button class="icon-btn flip" data-a="yearNav" data-d="1" aria-label="Año siguiente">${icon('back')}</button></div>
    <div class="heat-scroll" data-heat="${y === new Date().getFullYear() ? 'now' : 'start'}">
      <div class="heat-labels" style="grid-template-columns:repeat(${c}, 12px)">${labels}</div>
      <div class="heat">${cols}</div>
    </div>
    <div class="heat-legend muted small"><span>Sin entreno</span><span class="hc"></span><span class="hc l1"></span><span class="hc l2"></span><span>2 o más</span></div>
    <div class="cal-sum"><span><b>${t.n}</b> ${t.n === 1 ? 'entreno' : 'entrenos'}</span><span><b>${activeWeeks.size}</b> ${activeWeeks.size === 1 ? 'semana activa' : 'semanas activas'}</span><span><b>${fmtInt(t.vol)}</b> kg</span></div>
  </div>`;
}
function tabHistory() {
  const map = workoutsByDay();
  const mode = S.ui.histMode;
  const cal = mode === 'cal';
  const seg = `<div class="seg">${[['week', 'Semana'], ['list', 'Lista'], ['cal', 'Calendario']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-a="histMode" data-v="${v}">${l}</button>`).join('')}</div>`;
  let body;
  if (mode === 'week') {
    body = weekView();
  } else if (cal) {
    body = monthView(map) + '<h2>Tu año</h2>' + yearView(map);
  } else if (!S.workouts.length) {
    body = '<div class="empty">Cuando termines tu primer entreno aparecerá aquí.</div>';
  } else {
    let html = '', month = '';
    for (const w of S.workouts) {
      const m = new Date(w.start).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
      if (m !== month) { month = m; html += `<h2 class="month">${cap(m)}</h2>`; }
      html += histCard(w);
    }
    body = html;
  }
  return `${bar('Historial', '', '', `${S.workouts.length} entrenos`)}<main class="scroll pad">${weekStrip(map)}${seg}${body}</main>`;
}
// ---------- Resumen semanal ----------
// Cuenta series completadas por grupo muscular principal de cada ejercicio, de lunes a domingo.
function weekData(off) {
  const from = addDays(startOfWeek(Date.now()), off * 7), to = addDays(from, 7);
  const ws = S.workouts.filter((w) => w.start >= from.getTime() && w.start < to.getTime());
  const muscles = new Map(), exs = new Map();
  let sets = 0;
  for (const w of ws) {
    for (const e of w.exercises) {
      const done = e.sets.filter(validDone);
      if (!done.length) continue;
      sets += done.length;
      // Método fraccional (Pelland et al., 2025): 1 por serie al músculo principal y 0,5 a cada secundario.
      const x0 = exMap.get(e.exerciseId);
      const m = x0?.muscle || NO_MUSCLE;
      muscles.set(m, (muscles.get(m) || 0) + done.length);
      for (const sm of x0?.sec || []) if (sm !== m) muscles.set(sm, (muscles.get(sm) || 0) + done.length * 0.5);
      const x = exs.get(e.exerciseId) || { n: 0, best: null };
      x.n += done.length;
      for (const st of done) if (!x.best || (st.w || 0) > (x.best.w || 0) || ((st.w || 0) === (x.best.w || 0) && st.r > x.best.r)) x.best = st;
      exs.set(e.exerciseId, x);
    }
  }
  return { from, to, ws, sets, muscles, exs, ...sumUp(ws) };
}
const VOLUME_REF = 10; // Schoenfeld, Ogborn y Krieger (2017): 10 o más series semanales por músculo.
const fmtRange = (a, b) => `${a.getDate()}${a.getMonth() !== b.getMonth() ? ` ${MONTHS_SHORT[a.getMonth()]}` : ''} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}`;
function weekView() {
  const off = S.ui.weekOff;
  const d = weekData(off), p = weekData(off - 1);
  const title = off === 0 ? 'Esta semana' : off === -1 ? 'Semana pasada' : `Hace ${-off} semanas`;
  const cmp = (cur, prev, f) => `<small class="muted">Semana anterior: ${f(prev)}</small>`;
  const rows = [...d.muscles.entries()].sort((a, b) => b[1] - a[1]);
  const scale = Math.max(VOLUME_REF + 2, ...rows.map((r) => r[1]));
  const missing = MUSCLES.filter((m) => !d.muscles.has(m));
  const exRows = [...d.exs.entries()].sort((a, b) => b[1].n - a[1].n);
  return `<div class="card week-sum">
      <div class="cal-nav"><button class="icon-btn" data-a="weekNav" data-d="-1" aria-label="Semana anterior">${icon('back')}</button><div class="center"><b>${title}</b><small class="muted block-sm">${fmtRange(d.from, addDays(d.to, -1))}</small></div><button class="icon-btn flip" data-a="weekNav" data-d="1" aria-label="Semana siguiente" ${off >= 0 ? 'disabled' : ''}>${icon('back')}</button></div>
    </div>
    <div class="stats">
      <div class="stat"><small>Entrenos</small><b>${d.n}</b>${cmp(d.n, p.n, (v) => v)}</div>
      <div class="stat"><small>Series</small><b>${d.sets}</b>${cmp(d.sets, p.sets, (v) => v)}</div>
      <div class="stat"><small>Tiempo</small><b>${fmtDuration(d.ms)}</b>${cmp(d.ms, p.ms, fmtDuration)}</div>
      <div class="stat"><small>Volumen</small><b>${fmtInt(d.vol)} kg</b>${cmp(d.vol, p.vol, (v) => `${fmtInt(v)} kg`)}</div>
    </div>
    <h2>Series por grupo muscular</h2>
    <div class="card">
      ${rows.length ? rows.map(([m, n]) => `<div class="mrow"><span>${esc(m)}</span><span class="mbar"><i style="width:${(n / scale) * 100}%"></i><u style="left:${(VOLUME_REF / scale) * 100}%"></u></span><b>${fmtSets(n)}</b></div>`).join('') : '<p class="muted small center">No hay series completadas esta semana.</p>'}
      ${rows.length ? `<div class="mlegend muted"><span class="mtick"></span>Referencia: ${VOLUME_REF} series semanales</div>` : ''}
      ${rows.length && missing.length ? `<p class="muted small">Sin series: ${missing.join(', ')}.</p>` : ''}
    </div>
    <p class="muted small">Cada serie completada cuenta 1 para el músculo principal del ejercicio y 0,5 para cada músculo secundario (por ejemplo, una serie de press de banca suma 1 a Pecho y 0,5 a Tríceps y a Hombros). Es el método «fraccional», el que mejor predijo la ganancia de músculo y fuerza en el metaanálisis de Pelland et al. (Sports Med, 2025). Los secundarios de cada ejercicio están en su ficha. La marca de ${VOLUME_REF} series es una referencia, no un objetivo: en el metaanálisis de Schoenfeld, Ogborn y Krieger (J Sports Sci, 2017), hacer 10 o más series semanales por músculo se asoció con más ganancia de masa muscular que hacer menos; los datos procedían sobre todo de personas no entrenadas.</p>
    ${exRows.length ? `<h2>Ejercicios</h2><div class="card">${exRows.map(([id, x]) => `<div class="kv"><span>${esc(exName(id))}</span><span class="muted small">${x.n} ${x.n === 1 ? 'serie' : 'series'} · máx. ${fmtKg(x.best.w || 0)} × ${x.best.r}</span></div>`).join('')}</div>` : ''}
    ${d.ws.length ? `<h2>Entrenos</h2>${d.ws.map(histCard).join('')}` : ''}`;
}

// ---------- Pestaña: Asistente ----------
const COACH_SUGGEST = ['¿Cuántas series he hecho esta semana?', '¿Cuál es mi récord en press de banca?', '¿Cuánta proteína necesito?', '¿Cuánto descanso entre series?', '¿Tengo que llegar al fallo?', '¿Cuándo subo el peso?'];
const DATA_MARK = new Set(['he', 'hice', 'hecho', 'llevo', 'mi', 'mis', 'mio', 'esta', 'este', 'ultima', 'ultimo', 'pasada', 'pasado', 'hoy']);
const MUSCLE_WORDS = { pecho: ['Pecho'], pectoral: ['Pecho'], espalda: ['Espalda'], dorsal: ['Espalda'], hombro: ['Hombros'], deltoide: ['Hombros'], biceps: ['Bíceps'], triceps: ['Tríceps'], antebrazo: ['Antebrazo'], cuadriceps: ['Cuádriceps'], isquio: ['Isquios'], femoral: ['Isquios'], gluteo: ['Glúteos'], gemelo: ['Gemelos'], abdomen: ['Abdomen'], abdominal: ['Abdomen'], pierna: ['Cuádriceps', 'Isquios', 'Glúteos', 'Gemelos'], brazo: ['Bíceps', 'Tríceps', 'Antebrazo'] };
const MUSCLE_STEMS = new Set(Object.keys(MUSCLE_WORDS).flatMap((k) => [stem(k), stem(`${k}s`)]));
function findMuscles(ws) {
  for (const w of ws) for (const [k, v] of Object.entries(MUSCLE_WORDS)) if (w === k || w === `${k}s` || w === `${k}es`) return v;
  return null;
}
// Busca el ejercicio que se nombra en la pregunta; ante empate elige el que más has registrado.
function findExercise(q) {
  const qs = new Set(stems(q));
  const counts = new Map();
  for (const w of S.workouts) for (const e of w.exercises) counts.set(e.exerciseId, (counts.get(e.exerciseId) || 0) + 1);
  let best = null;
  for (const e of S.exercises) {
    const ns = stems(e.name);
    if (!ns.length) continue;
    const hits = ns.filter((x) => qs.has(x));
    // Nombrar solo un músculo («pecho») no basta para identificar un ejercicio.
    if (!hits.length || hits.every((x) => MUSCLE_STEMS.has(x))) continue;
    const hit = hits.length;
    const ratio = hit / ns.length;
    const score = ratio * 10 + hit + Math.min(counts.get(e.id) || 0, 50) / 100;
    if (ratio >= 0.5 && (!best || score > best.score)) best = { e, score, full: ratio === 1 };
  }
  return best?.e || null;
}
const dataSrc = [{ t: 'Calculado con tus entrenos guardados en Forja.' }];
function coachData(q) {
  const ws = words(q);
  const has = (...xs) => xs.some((x) => ws.includes(x));
  const starts = (...xs) => ws.some((w) => xs.some((x) => w.startsWith(x)));
  const mine = ws.some((w) => DATA_MARK.has(w));
  if (!S.workouts.length && mine) return { title: 'Aún no hay datos', tag: 'Tus datos', paras: ['Todavía no has guardado ningún entreno. Cuando termines el primero podré responderte con tus datos.'], src: dataSrc, rel: [] };
  // Semana: series, volumen, entrenos
  if (mine && starts('seman')) {
    const off = has('pasada', 'pasado', 'anterior') ? -1 : 0;
    const d = weekData(off);
    const label = off ? 'la semana pasada' : 'esta semana';
    const ms = findMuscles(ws);
    if (ms) {
      const n = ms.reduce((a, m) => a + (d.muscles.get(m) || 0), 0);
      return { title: `Series de ${ms.length > 1 ? (ms.includes('Bíceps') ? 'brazo' : 'pierna') : ms[0].toLowerCase()} ${label}`, tag: 'Tus datos', paras: [`Has completado ${fmtSets(n)} ${setsWord(n)}${ms.length > 1 ? ` (${ms.map((m) => `${m}: ${fmtSets(d.muscles.get(m) || 0)}`).join(', ')})` : ''}.`, 'Las series de músculos secundarios cuentan como media serie (método fraccional de Pelland et al., 2025).'], src: dataSrc, rel: ['volumen'] };
    }
    const top = [...d.muscles.entries()].sort((a, b) => b[1] - a[1]);
    return { title: `Resumen de ${label}`, tag: 'Tus datos', paras: [`${d.n} ${d.n === 1 ? 'entreno' : 'entrenos'}, ${d.sets} series, ${fmtDuration(d.ms)} y ${fmtInt(d.vol)} kg de volumen.`], bullets: top.map(([m, n]) => `${m}: ${fmtSets(n)} ${setsWord(n)}`), src: dataSrc, rel: ['volumen'], link: 'week' };
  }
  const ex = findExercise(q);
  // Récords de un ejercicio
  if (ex && (starts('record', 'maxim', 'marca', '1rm', 'rm', 'pr') || (mine && !starts('subi', 'subo', 'sube', 'progres', 'aument', 'ultim', 'anterior')))) {
    const hist = exHistory(ex.id);
    if (!hist.length) return { title: ex.name, tag: 'Tus datos', paras: ['Aún no has registrado este ejercicio.'], src: dataSrc, rel: [] };
    const r = computeRecords(hist);
    return { title: `Récords en ${ex.name}`, tag: 'Tus datos', bullets: [`Peso máximo: ${fmtKg(r.maxW)} kg × ${r.maxWR}`, `1RM estimado (Epley): ${r.e1 != null ? `${fmtKg(Math.round(r.e1 * 10) / 10)} kg` : 'sin series de 10 reps o menos'}`, `Mejor serie: ${r.bestSet ? `${fmtKg(r.bestSet.w)} kg × ${r.bestSet.r}` : '–'}`, `Sesiones registradas: ${hist.length}`], src: dataSrc, rel: ['1rm', 'progresion'] };
  }
  // Última sesión / subir peso en un ejercicio
  if (ex && starts('subi', 'subo', 'sube', 'progres', 'aument', 'ultim', 'anterior')) {
    const hist = exHistory(ex.id).slice(0, 2);
    if (!hist.length) return { title: ex.name, tag: 'Tus datos', paras: ['Aún no has registrado este ejercicio.'], src: dataSrc, rel: ['progresion'] };
    const lines = hist.map(({ w, sets }) => `${cap(fmtDate(w.start))}: ${sets.map((x) => `${fmtKg(x.w || 0)}×${x.r}${x.rir != null ? ` (RIR ${rirLabel(x.rir)})` : ''}`).join(' · ')}`);
    const paras = starts('subi', 'subo', 'sube', 'progres', 'aument')
      ? ['Regla del ACSM (2009): sube la carga un 2–10 % cuando puedas hacer 1–2 repeticiones más de las que buscas con el peso actual en dos sesiones seguidas. Compáralo con tus últimas sesiones:']
      : ['Tu última vez:'];
    return { title: ex.name, tag: 'Tus datos', paras, bullets: lines, src: starts('subi', 'subo', 'sube', 'progres', 'aument') ? [...dataSrc, ...byId('progresion').src] : dataSrc, rel: ['progresion'] };
  }
  // Cuántos entrenos
  if (mine && starts('entren') && starts('cuant')) {
    const now = new Date();
    const month = S.workouts.filter((w) => { const d = new Date(w.start); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); }).length;
    return { title: 'Tus entrenos', tag: 'Tus datos', bullets: [`Esta semana: ${weekData(0).n}`, `Este mes: ${month}`, `En total: ${S.workouts.length}`], src: dataSrc, rel: [] };
  }
  return null;
}
function coachAnswer(q) {
  const data = coachData(q);
  if (data) return data;
  const res = search(q);
  if (res.length && res[0].score >= MIN_SCORE) {
    const e = res[0].e;
    return { title: e.title, paras: e.a, src: e.src, note: e.note, rel: [...new Set([...e.rel, ...res.slice(1, 3).filter((r) => r.score >= MIN_SCORE).map((r) => r.e.id)])].filter((id) => id !== e.id).slice(0, 3) };
  }
  return { title: 'No tengo una respuesta verificada', paras: ['Solo respondo con información respaldada por estudios o guías publicadas, o con tus propios datos de Forja. Prueba a preguntarlo de otra forma o elige un tema:'], src: [], rel: ['volumen', 'proteina', 'descanso', 'progresion'], none: true };
}
function askCoach(q) {
  S.ui.chat.push({ q, a: coachAnswer(q) });
  render();
  const sc = app.querySelector('.scroll');
  const last = sc?.querySelectorAll('.msg.me');
  if (last?.length) last[last.length - 1].scrollIntoView({ block: 'start' });
}
function chatAnswerHTML(a) {
  return `<div class="msg bot">
    ${a.tag ? `<span class="data-tag">${a.tag}</span>` : ''}
    <b class="msg-title">${esc(a.title)}</b>
    ${(a.paras || []).map((p) => `<p>${esc(p)}</p>`).join('')}
    ${a.bullets?.length ? `<ul>${a.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
    ${a.link === 'week' ? `<button class="btn small-btn" data-a="openWeek">Ver resumen semanal</button>` : ''}
    ${a.src?.length ? `<div class="msg-src"><small>${a.src.length > 1 ? 'Fuentes' : 'Fuente'}</small>${a.src.map((x) => x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a>` : `<span>${esc(x.t)}</span>`).join('')}</div>` : a.note ? `<div class="msg-src"><small>${esc(a.note)}</small></div>` : ''}
    ${a.rel?.length ? `<div class="chips wrap">${a.rel.map((id) => byId(id)).filter(Boolean).map((e) => `<button class="chip q" data-a="chatAsk" data-q="${esc(e.q[0])}">${esc(e.title)}</button>`).join('')}</div>` : ''}
  </div>`;
}
function tabCoach() {
  const msgs = S.ui.chat;
  const intro = `<div class="card intro">
      <p><b>Pregúntame sobre entrenamiento, nutrición deportiva o descanso, o sobre tus propios datos.</b></p>
      <p class="muted small">Funciono sin conexión. Respondo solo con información de estudios y guías publicadas, siempre con su fuente, y si no tengo una respuesta verificada te lo digo. No sustituyo a un médico ni a un entrenador.</p>
    </div>
    <h2>Prueba a preguntar</h2>
    <div class="chips wrap">${COACH_SUGGEST.map((q) => `<button class="chip q" data-a="chatAsk" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
  return `${bar('Asistente', '', msgs.length ? '<button class="btn-txt" data-a="chatClear">Borrar</button>' : '', 'Sin conexión · con fuentes')}
  <main class="scroll pad chat">${msgs.length ? msgs.map((m) => `<div class="msg me">${esc(m.q)}</div>${chatAnswerHTML(m.a)}`).join('') : intro}</main>
  <form class="composer" data-form="chat" autocomplete="off"><input type="text" name="q" placeholder="Escribe tu pregunta" enterkeyhint="send" maxlength="200" aria-label="Pregunta"><button class="btn primary" type="submit" aria-label="Enviar">${icon('send')}</button></form>`;
}

function screenWorkoutDetail(sc) {
  const w = S.workouts.find((x) => x.id === sc.id);
  if (!w) return screenMissing();
  const prs = workoutPRs(w);
  return `${bar(esc(w.name), backBtn(), `<button class="btn-txt strong" data-a="editWorkout" data-id="${w.id}">Editar</button>`)}
  <main class="scroll pad">
    <div class="hero"><div class="muted">${cap(fmtDate(w.start))} · ${fmtTime(w.start)}</div></div>
    <div class="stats">
      <div class="stat"><small>Duración</small><b>${fmtDuration(w.end - w.start)}</b></div>
      <div class="stat"><small>Volumen</small><b>${fmtInt(workoutVolume(w))} kg</b></div>
      <div class="stat"><small>Series</small><b>${workoutSets(w)}</b></div>
      <div class="stat"><small>Récords</small><b>${prs.length}</b></div>
    </div>
    ${prs.length ? `<div class="card">${prs.map((p) => `<div class="pr-row"><span><b>${esc(p.name)}</b><small class="muted">${p.label}</small></span><span class="pr-val">${p.value}</span></div>`).join('')}</div>` : ''}
    ${workoutDetailList(w)}
    <button class="btn block" data-a="saveAsRoutine" data-id="${w.id}">Guardar como rutina</button>
    <button class="btn danger block" data-a="delWorkout" data-id="${w.id}">Borrar entreno</button>
  </main>`;
}
function screenMissing() {
  return `${bar('No encontrado', backBtn())}<main class="scroll pad"><div class="empty">Este elemento ya no existe.</div></main>`;
}

// ---------- Pestaña: Ejercicios / Progreso ----------
function libList() {
  const { libQ, libMuscle, libEquip } = S.ui;
  const list = filterExercises(libQ, libMuscle, libEquip);
  const counts = new Map();
  for (const w of S.workouts) for (const id of new Set(w.exercises.map((e) => e.exerciseId))) counts.set(id, (counts.get(id) || 0) + 1);
  if (!list.length) return '<div class="empty">No hay ejercicios con ese filtro.</div>';
  return list.map((e) => `<button class="ex-row" data-a="openExDetail" data-id="${e.id}">${thumb(e.id)}<span class="ex-txt"><b>${esc(e.name)}</b><small class="muted">${esc(e.muscle || NO_MUSCLE)} · ${esc(e.equipment)}${e.custom ? ' · Propio' : ''}</small></span><span class="muted small">${counts.get(e.id) ? `${counts.get(e.id)} ${counts.get(e.id) === 1 ? 'vez' : 'veces'}` : ''}</span></button>`).join('');
}
function recordsList() {
  const rows = [];
  for (const e of S.exercises) {
    const hist = exHistory(e.id);
    if (!hist.length) continue;
    rows.push({ e, r: computeRecords(hist), last: hist[0].w.start });
  }
  if (!rows.length) return '<div class="empty">Aún no hay récords. Aparecerán cuando registres entrenos.</div>';
  rows.sort((a, b) => b.last - a.last);
  return rows.map(({ e, r }) => `<button class="card rec" data-a="openExDetail" data-id="${e.id}">
    <div class="rec-head">${thumb(e.id)}<b>${esc(e.name)}</b></div>
    <div class="rec-grid">
      <span><small class="muted">Peso máx.</small>${fmtKg(r.maxW)} kg × ${r.maxWR}</span>
      <span><small class="muted">1RM est.</small>${r.e1 != null ? `${fmtKg(Math.round(r.e1 * 10) / 10)} kg` : '–'}</span>
      <span><small class="muted">Mejor serie</small>${r.bestSet ? `${fmtKg(r.bestSet.w)} × ${r.bestSet.r}` : `${r.maxReps} reps`}</span>
    </div></button>`).join('');
}
function tabEx() {
  const lib = S.ui.exMode === 'lib';
  return `${bar('Ejercicios', '', `<button class="btn-txt" data-a="newExercise">Crear</button>`)}
  <div class="filters">
    <div class="seg"><button class="${lib ? 'on' : ''}" data-a="exMode" data-v="lib">Biblioteca</button><button class="${!lib ? 'on' : ''}" data-a="exMode" data-v="rec">Récords personales</button></div>
    ${lib ? `<input type="search" class="search" placeholder="Buscar ejercicio" value="${esc(S.ui.libQ)}" data-in="libQ" autocomplete="off">${chipsMuscle(S.ui.libMuscle, 'libMuscle')}${equipSelect(S.ui.libEquip, 'libEquip')}` : ''}
  </div>
  <main class="scroll ${lib ? 'list' : 'pad'}" id="exlist">${lib ? libList() : recordsList()}</main>`;
}

function chartSVG(points, unit) {
  if (points.length < 2) return `<div class="chart-empty muted">${points.length ? 'Necesitas al menos 2 entrenos con este ejercicio para ver la gráfica.' : 'Sin datos todavía.'}</div>`;
  const W = 340, H = 190, L = 44, R = 10, T = 12, B = 26;
  const vals = points.map((p) => p.v);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const padv = (max - min) * 0.1;
  min = Math.max(0, min - padv); max += padv;
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  const x = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const grid = [0, 0.5, 1].map((f) => { const v = min + f * (max - min); return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmtKg(Math.round(v))}</text>`; }).join('');
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${path} L${x(t1).toFixed(1)},${H - B} L${x(t0).toFixed(1)},${H - B} Z`;
  const dots = points.map((p) => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3.5"/>`).join('');
  const last = points[points.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de progreso">${grid}
    <path d="${area}" class="area"/><path d="${path}" class="line"/>${dots}
    <text x="${L}" y="${H - 6}">${fmtShortDate(t0)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${fmtShortDate(t1)}</text></svg>
    <div class="chart-last muted small">Último: <b>${fmtKg(Math.round(last.v * 10) / 10)} ${unit}</b></div>`;
}
function screenExDetail(sc) {
  const e = exMap.get(sc.id);
  if (!e) return screenMissing();
  const hist = exHistory(e.id);
  const r = computeRecords(hist);
  const metric = sc.metric || 'maxW';
  const asc = [...hist].reverse();
  const points = asc.map(({ w, sets }) => {
    let v = 0;
    if (metric === 'maxW') v = Math.max(...sets.map((s) => s.w || 0));
    else if (metric === 'e1') v = Math.max(0, ...sets.map((s) => e1rm(s.w || 0, s.r) ?? 0));
    else v = sets.reduce((a, s) => a + (s.w || 0) * s.r, 0);
    return { t: w.start, v };
  }).filter((p) => p.v > 0);
  const metrics = [['maxW', 'Peso máx.'], ['e1', '1RM est.'], ['vol', 'Volumen']];
  return `${bar(esc(e.name), backBtn(), e.custom ? `<button class="btn-txt" data-a="editExercise" data-id="${e.id}">Editar</button>` : '', `${esc(e.muscle || NO_MUSCLE)} · ${esc(e.equipment)}`)}
  <main class="scroll pad">
    ${e.img ? `<figure class="ex-figure"><img src="${e.img}" alt="Posición inicial y final de ${esc(e.name)}"><figcaption class="muted">Posición inicial y final · Ilustración: Everkinetic, CC BY-SA 4.0</figcaption></figure>` : ''}
    <div class="card muscles-card"><div class="kv"><span class="muted">Principal</span><span>${esc(e.muscle || NO_MUSCLE)}</span></div><div class="kv"><span class="muted">Secundarios</span><span>${e.sec?.length ? esc(e.sec.join(', ')) : 'Ninguno'}</span></div><p class="muted small">En el resumen semanal, cada serie suma 1 al principal y 0,5 a cada secundario.</p></div>
    <div class="seg">${metrics.map(([k, l]) => `<button class="${metric === k ? 'on' : ''}" data-a="metric" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="card chart-card">${chartSVG(points, 'kg')}</div>
    ${metric === 'e1' ? '<p class="muted small">1RM estimado con la fórmula de Epley, solo con series de 10 repeticiones o menos.</p>' : ''}
    <h2>Récords personales</h2>
    ${hist.length ? `<div class="stats">
      <div class="stat"><small>Peso máximo</small><b>${fmtKg(r.maxW)} kg</b><small class="muted">× ${r.maxWR} reps</small></div>
      <div class="stat"><small>1RM estimado</small><b>${r.e1 != null ? `${fmtKg(Math.round(r.e1 * 10) / 10)} kg` : '–'}</b>${r.e1Set ? `<small class="muted">${fmtKg(r.e1Set.w)} × ${r.e1Set.r}</small>` : ''}</div>
      <div class="stat"><small>Mejor serie</small><b>${r.bestSet ? `${fmtKg(r.bestSet.w)} × ${r.bestSet.r}` : '–'}</b><small class="muted">${fmtInt(r.bestSetVol)} kg</small></div>
      <div class="stat"><small>Máx. volumen/sesión</small><b>${fmtInt(r.sessVol)} kg</b></div>
      <div class="stat"><small>Máx. repeticiones</small><b>${r.maxReps}</b></div>
      <div class="stat"><small>Sesiones</small><b>${hist.length}</b></div>
    </div>` : '<div class="empty">Aún no has registrado este ejercicio.</div>'}
    <label class="field"><span>Descanso entre series</span>${restSelect(e.id, `data-id="${e.id}"`)}</label>
    ${hist.length ? `<h2>Historial</h2>${hist.slice(0, 30).map(({ w, sets }) => `<button class="card hist" data-a="openWorkoutDetail" data-id="${w.id}"><div class="hist-top"><b>${cap(fmtDate(w.start))}</b><span class="muted small">${esc(w.name)}</span></div><div class="muted small">${sets.map((s) => `${fmtKg(s.w || 0)}×${s.r}${s.rir != null ? ` (RIR ${rirLabel(s.rir)})` : ''}`).join(' · ')}</div></button>`).join('')}` : ''}
  </main>`;
}

// ---------- Pestaña: Ajustes ----------
function tabSettings() {
  const st = S.settings;
  const persist = S.persisted === true ? '<span class="status ok">Activado</span> El sistema no borrará tus datos por falta de espacio.' : S.persisted === false ? `<span class="status warn">Pendiente</span> No concedido todavía.${isNative ? '' : ' En iPhone suele concederse al instalar la app en la pantalla de inicio.'} Haz copias de seguridad.` : '<span class="status info">Desconocido</span> Este navegador no permite consultarlo. Haz copias de seguridad.';
  const lastB = st.lastBackup ? `Última copia: ${fmtDate(st.lastBackup)}` : 'Aún no has hecho ninguna copia.';
  return `${bar('Ajustes')}<main class="scroll pad">
    <h2>Descanso</h2>
    <div class="card">
      <label class="field"><span>Descanso por defecto</span><select class="select" data-ch="defRest">${REST_OPTIONS.map((s) => `<option value="${s}" ${s === st.defaultRest ? 'selected' : ''}>${fmtRest(s)}</option>`).join('')}</select></label>
      <p class="muted small">Puedes cambiarlo en cada ejercicio. El valor inicial de 90 s está dentro del rango de 1–2 min que el ACSM (2009) recomienda para cargas de 6–12 repeticiones; para cargas muy pesadas (1–6 reps) recomienda 3–5 min.</p>
      <label class="toggle"><span>Sonido al terminar el descanso</span><input type="checkbox" data-ch="sound" ${st.sound ? 'checked' : ''}></label>
      <label class="toggle"><span>Vibración</span><input type="checkbox" data-ch="vibrate" ${st.vibrate ? 'checked' : ''}></label>
      <p class="muted small">${isNative ? 'Al terminar el descanso te llega una notificación aunque la app esté en segundo plano o el iPhone bloqueado. Si la app está abierta, avisa en pantalla con sonido y vibración. La primera vez iOS te pedirá permiso para las notificaciones.' : 'Safari en iPhone no permite que las apps web vibren; allí se usa sonido y un aviso en pantalla. El sonido solo suena si la app está abierta y el móvil no está en silencio.'}</p>
      <button class="btn block" data-a="testSound">Probar aviso</button>
    </div>
    <h2>Durante el entreno</h2>
    <div class="card">
      <label class="toggle"><span>Mantener la pantalla encendida</span><input type="checkbox" data-ch="keepAwake" ${st.keepAwake ? 'checked' : ''}></label>
      <p class="muted small">Mientras haya un entreno en curso, el iPhone no se bloquea solo y ves la duración y el descanso en tiempo real. Gasta algo más de batería.${isNative ? '' : ' Si tu versión de iOS no lo permite, la pantalla se apagará como siempre.'}</p>
    </div>
    <h2>Apariencia</h2>
    <div class="card"><div class="seg">${[['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([k, l]) => `<button class="${st.theme === k ? 'on' : ''}" data-a="theme" data-v="${k}">${l}</button>`).join('')}</div></div>
    <h2>Tus datos</h2>
    <div class="card">
      <p class="small">Todo se guarda solo en este iPhone. No hay cuenta ni servidor.</p>
      <p class="small muted">Almacenamiento persistente: ${persist}</p>
      <button class="btn primary block" data-a="export">Exportar copia de seguridad</button>
      <p class="muted small">${lastB}</p>
      <label class="btn block file-btn">Importar copia de seguridad<input type="file" accept="application/json,.json" data-ch="import" hidden></label>
      <p class="muted small">Importar reemplaza todos los datos actuales por los del archivo.</p>
      <label class="btn block file-btn">Importar entrenos de Hevy (CSV)<input type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" data-ch="importHevy" hidden></label>
      <p class="muted small">En Hevy: Perfil → Ajustes → Export &amp; Import Data → Export Data → Entrenos. Guarda el archivo en Archivos y elígelo aquí. Se añaden a tu historial con su fecha y hora; no se borra nada y, si lo importas dos veces, no se duplican.</p>
      <button class="btn danger block" data-a="wipe">Borrar todos los datos</button>
    </div>
    <h2>Acerca de</h2>
    <div class="card small">
      <p><b>Forja</b> · versión ${APP_VERSION}</p>
      <p class="muted">1RM estimado: fórmula de Epley (1985), 1RM = peso × (1 + reps/30). Se calcula solo con series de 10 repeticiones o menos, porque las estimaciones son más precisas con pocas repeticiones (Reynolds et al., J Strength Cond Res, 2006).</p>
      <p class="muted">Ilustraciones de ejercicios: proyecto Everkinetic (everkinetic.com), creado por Greg Priday, con licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener">CC BY-SA 4.0</a>. Se han recortado, unido y reducido; las imágenes adaptadas se comparten con la misma licencia.</p>
      <p class="muted">RIR (repeticiones en reserva): al importar de Hevy, el RPE se convierte con la escala de RPE basada en RIR, donde RPE 10 = RIR 0 y RPE 9 = RIR 1 (Zourdos et al., J Strength Cond Res, 2016; Helms et al., Strength Cond J, 2016).</p>
      <p class="muted">Descanso: ACSM Position Stand, “Progression Models in Resistance Training for Healthy Adults”, Med Sci Sports Exerc, 2009.</p>
    </div>
  </main>`;
}

const TABS = { train: tabTrain, history: tabHistory, ex: tabEx, coach: tabCoach, settings: tabSettings };
const SCREENS = { routine: screenRoutine, picker: screenPicker, exForm: screenExForm, workout: screenWorkout, summary: screenSummary, workoutDetail: screenWorkoutDetail, exDetail: screenExDetail };

// ---------- Sonido y temporizador ----------
let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
    if (audioCtx && audioCtx.state !== 'running') audioCtx.resume();
  } catch { /* sin audio */ }
}
function beep() {
  if (!audioCtx) return;
  try {
    if (audioCtx.state !== 'running') audioCtx.resume();
    const t = audioCtx.currentTime;
    [0, 0.25, 0.5].forEach((d, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = i === 2 ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.5, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2);
      o.connect(g).connect(audioCtx.destination);
      o.start(t + d);
      o.stop(t + d + 0.22);
    });
  } catch { /* sin audio */ }
}
function alertRestDone() {
  if (S.settings.sound) beep();
  if (S.settings.vibrate) { if (isNative) nativeVibrate(); else if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
  toast('Descanso terminado');
}
function startRest(sec) {
  if (!S.active || !(sec > 0)) return;
  S.active.rest = { end: Date.now() + sec * 1000, total: sec };
  saveActive();
}
function checkRestOnReturn() {
  if (S.active?.rest && Date.now() - S.active.rest.end > 3000) {
    S.active.rest = null;
    saveActive();
    render();
  }
}
function updateClocks() {
  const now = Date.now();
  const a = S.active;
  if (a?.rest && now >= a.rest.end) {
    a.rest = null;
    saveActive();
    alertRestDone();
    render();
    return;
  }
  for (const el of app.querySelectorAll('[data-clock]')) {
    const k = el.dataset.clock;
    if (!a) continue;
    if (k === 'elapsed') el.textContent = fmtClock(now - a.start);
    else if (k === 'rest') el.textContent = a.rest ? fmtClock(a.rest.end - now + 999) : '';
    else if (k === 'restmini') el.textContent = a.rest ? `Descanso ${fmtClock(a.rest.end - now + 999)}` : '';
    else if (k === 'restprog') el.style.width = a.rest ? `${Math.max(0, Math.min(100, ((a.rest.end - now) / (a.rest.total * 1000)) * 100))}%` : '0%';
    else if (k === 'stats') el.textContent = `${fmtInt(workoutVolume(a))} kg · ${workoutSets(a)} series`;
  }
}
setInterval(updateClocks, 250);

// ---------- Acciones ----------
const num = (el, k) => Number(el.dataset[k]);
function newWorkoutExercise(exId, ref) {
  const prev = exHistory(exId, ref)[0]?.sets || [];
  const n = Math.max(1, prev.length);
  return { exerciseId: exId, notes: '', sets: Array.from({ length: n }, () => ({ w: null, r: null, done: false })) };
}
function startWorkout(routine) {
  if (S.active) {
    if (!confirm('Ya tienes un entreno en curso. ¿Descartarlo y empezar uno nuevo?')) return;
  }
  S.active = {
    id: uid(),
    name: routine?.name ?? 'Entreno libre',
    routineId: routine?.id ?? null,
    start: Date.now(),
    rest: null,
    exercises: routine
      ? normalizeSS(routine.exercises.filter((e) => exMap.has(e.exerciseId)).map((e) => ({
        exerciseId: e.exerciseId,
        ...ssKeep(e),
        notes: '',
        sets: (e.sets.length ? e.sets : [{ w: null, r: null }]).map((t) => ({ w: null, r: null, rir: null, done: false, tw: t.w ?? null, tr: t.r ?? null, trir: t.rir ?? null })),
      })))
      : [],
  };
  saveActiveNow();
  S.ui.routineMenu = null;
  S.stack = [{ type: 'workout' }];
  render(true);
}
function cleanSet(s) { return { w: s.w ?? null, r: s.r ?? null, rir: s.rir ?? null, done: !!s.done }; }

// ---------- Superseries ----------
// Ejercicios seguidos con el mismo `ss` forman una superserie: se hace una serie de cada uno, uno tras otro,
// y el descanso empieza al terminar la serie del último. `ss` es solo un identificador del grupo.
function normalizeSS(list) {
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    const id = list[i].ss;
    if (!id || list[i - 1]?.ss === id) continue;
    if (seen.has(id)) { const nid = uid(); for (let j = i; j < list.length && list[j].ss === id; j++) list[j].ss = nid; }
    seen.add(list[i].ss);
  }
  for (let i = 0; i < list.length; i++) {
    const id = list[i].ss;
    if (id && list[i - 1]?.ss !== id && list[i + 1]?.ss !== id) delete list[i].ss;
  }
  return list;
}
function ssInfo(list) {
  let n = 0;
  return list.map((e, i) => {
    if (!e.ss) return null;
    const first = list[i - 1]?.ss !== e.ss;
    if (first) n++;
    return { letter: n <= 26 ? String.fromCharCode(64 + n) : String(n), first, last: list[i + 1]?.ss !== e.ss };
  });
}
function ssLinkAt(list, i) {
  const a = list[i], b = list[i + 1];
  if (!a || !b) return;
  const id = a.ss || b.ss || uid();
  if (b.ss && b.ss !== id) { const old = b.ss; for (let j = i + 1; j < list.length && list[j].ss === old; j++) list[j].ss = id; }
  a.ss = id; b.ss = id;
  normalizeSS(list);
}
function ssUnlinkAt(list, i) {
  const id = list[i]?.ss;
  if (!id || list[i + 1]?.ss !== id) return;
  const nid = uid();
  for (let j = i + 1; j < list.length && list[j].ss === id; j++) list[j].ss = nid;
  normalizeSS(list);
}
const ssKeep = (e) => (e.ss ? { ss: e.ss } : {});
// Botón entre dos tarjetas para unirlas en superserie o separarlas.
function ssJoin(list, i, t) {
  if (i >= list.length - 1) return '';
  const on = !!list[i].ss && list[i].ss === list[i + 1].ss;
  return `<div class="ss-join ${on ? 'on' : ''}"><button class="ss-btn" data-a="${on ? 'ssUnlink' : 'ssLink'}" data-t="${t}" data-ei="${i}">${icon('link')}<span>${on ? 'Superserie · Separar' : 'Unir en superserie'}</span></button></div>`;
}
const ssCls = (inf) => (inf ? ` ss${inf.first ? ' ss-first' : ''}${inf.last ? ' ss-last' : ''}` : '');
const ssTag = (inf) => (inf ? `<div class="ss-tag">Superserie ${inf.letter}</div>` : '');

const actions = {
  back: () => pop(),
  tab: (el) => { S.tab = el.dataset.k; S.stack = []; render(true); },
  // Rutinas
  newRoutine: () => push({ type: 'routine', isNew: true, draft: { id: uid(), name: '', notes: '', exercises: [], order: Math.max(0, ...S.routines.map((r) => r.order + 1)) } }),
  editRoutine: (el) => { const r = S.routines.find((x) => x.id === el.dataset.id); S.ui.routineMenu = null; push({ type: 'routine', isNew: false, draft: clone(r) }); },
  routineMenu: (el) => { S.ui.routineMenu = S.ui.routineMenu === el.dataset.id ? null : el.dataset.id; render(); },
  dupRoutine: async (el) => {
    const r = S.routines.find((x) => x.id === el.dataset.id);
    const i = S.routines.indexOf(r);
    const copy = { ...clone(r), id: uid(), name: `${r.name} (copia)` };
    S.routines.splice(i + 1, 0, copy);
    S.routines.forEach((x, k) => { x.order = k; });
    await db.putMany('routines', S.routines);
    S.ui.routineMenu = null;
    toast('Rutina duplicada');
    render();
  },
  moveRoutine: async (el) => {
    const i = S.routines.findIndex((x) => x.id === el.dataset.id);
    const j = i + num(el, 'd');
    if (j < 0 || j >= S.routines.length) return;
    [S.routines[i], S.routines[j]] = [S.routines[j], S.routines[i]];
    S.routines.forEach((x, k) => { x.order = k; });
    await db.putMany('routines', S.routines);
    render();
  },
  delRoutine: async (el) => {
    const r = S.routines.find((x) => x.id === el.dataset.id);
    if (!confirm(`¿Borrar la rutina «${r.name}»? Tu historial no se borra.`)) return;
    S.routines = S.routines.filter((x) => x.id !== r.id);
    await db.del('routines', r.id);
    S.ui.routineMenu = null;
    render();
  },
  startRoutine: (el) => startWorkout(S.routines.find((x) => x.id === el.dataset.id)),
  startEmpty: () => startWorkout(null),
  rAddSet: (el) => { const e = top().draft.exercises[num(el, 'ei')]; const last = e.sets[e.sets.length - 1]; e.sets.push(last ? { ...last } : { w: null, r: null }); render(); },
  rDelSet: (el) => { top().draft.exercises[num(el, 'ei')].sets.splice(num(el, 'si'), 1); render(); },
  rDelEx: (el) => { const a = top().draft.exercises; a.splice(num(el, 'ei'), 1); normalizeSS(a); render(); },
  rMoveEx: (el) => { const a = top().draft.exercises, i = num(el, 'ei'), j = i + num(el, 'd'); [a[i], a[j]] = [a[j], a[i]]; normalizeSS(a); render(); },
  ssLink: (el) => { const w = el.dataset.t === 'w'; ssLinkAt(w ? curW().exercises : top().draft.exercises, num(el, 'ei')); if (w) touchW(); render(); },
  ssUnlink: (el) => { const w = el.dataset.t === 'w'; ssUnlinkAt(w ? curW().exercises : top().draft.exercises, num(el, 'ei')); if (w) touchW(); render(); },
  saveRoutine: async () => {
    const sc = top(), r = sc.draft;
    r.name = r.name.trim();
    if (!r.name) { toast('Ponle un nombre a la rutina'); app.querySelector('[data-in="rName"]')?.focus(); return; }
    normalizeSS(r.exercises);
    await db.put('routines', r);
    const i = S.routines.findIndex((x) => x.id === r.id);
    if (i >= 0) S.routines[i] = r; else S.routines.push(r);
    sortRoutines();
    toast('Rutina guardada');
    pop();
  },
  // Selector
  openPicker: (el) => push({ type: 'picker', target: el.dataset.target, q: '', muscle: '', equip: '', sel: [] }),
  pickToggle: (el) => {
    const sc = top(), id = el.dataset.id, i = sc.sel.indexOf(id);
    if (i >= 0) sc.sel.splice(i, 1); else sc.sel.push(id);
    refreshPicker();
  },
  pickMuscle: (el) => { top().muscle = el.dataset.v; render(); },
  pickAdd: () => {
    const sc = top();
    const below = S.stack[S.stack.length - 2];
    if (sc.target === 'routine') {
      for (const id of sc.sel) {
        const last = exHistory(id)[0]?.sets;
        const sets = last?.length ? last.map((s) => ({ w: s.w ?? null, r: s.r, rir: null })) : [{ w: null, r: null }, { w: null, r: null }, { w: null, r: null }];
        below.draft.exercises.push({ exerciseId: id, sets });
      }
    } else {
      const w = below.mode === 'edit' ? below.draft : S.active;
      for (const id of sc.sel) w.exercises.push(newWorkoutExercise(id, below.mode === 'edit' ? w : null));
      if (below.mode !== 'edit') saveActive();
    }
    pop();
  },
  newExercise: () => push({ type: 'exForm', isNew: true, draft: { id: `c-${uid()}`, name: '', muscle: top()?.muscle || S.ui.libMuscle || MUSCLES[0], sec: [], equipment: 'Otro', type: 'aislamiento', rest: null, custom: true } }),
  exfSec: (el) => { const d = top().draft, v = el.dataset.v; d.sec = (d.sec || []).includes(v) ? d.sec.filter((m) => m !== v) : [...(d.sec || []), v]; render(); },
  editExercise: (el) => push({ type: 'exForm', isNew: false, draft: clone(exMap.get(el.dataset.id)) }),
  saveExercise: async () => {
    const d = top().draft;
    d.name = d.name.trim();
    if (!d.name) { toast('Ponle un nombre al ejercicio'); return; }
    if (!MUSCLES.includes(d.muscle)) { toast('Elige el grupo muscular principal'); return; }
    d.sec = MUSCLES.filter((m) => m !== d.muscle && (d.sec || []).includes(m));
    if (S.exercises.some((e) => e.id !== d.id && norm(e.name) === norm(d.name))) { toast('Ya existe un ejercicio con ese nombre'); return; }
    await db.put('exercises', d);
    const i = S.exercises.findIndex((e) => e.id === d.id);
    if (i >= 0) S.exercises[i] = d; else S.exercises.push(d);
    reindex();
    S.stack.pop();
    const t = top();
    if (t?.type === 'picker' && !t.sel.includes(d.id)) t.sel.push(d.id);
    toast('Ejercicio guardado');
    render(true);
  },
  delExercise: async () => {
    const d = top().draft;
    const used = S.workouts.filter((w) => w.exercises.some((e) => e.exerciseId === d.id)).length;
    if (used) { alert(`Este ejercicio aparece en ${used} entreno(s) de tu historial, así que no se puede borrar.`); return; }
    if (S.active?.exercises.some((e) => e.exerciseId === d.id)) { alert('Este ejercicio está en el entreno en curso.'); return; }
    if (!confirm(`¿Borrar «${d.name}»? También se quitará de tus rutinas.`)) return;
    await db.del('exercises', d.id);
    S.exercises = S.exercises.filter((e) => e.id !== d.id);
    for (const r of S.routines) {
      const n = r.exercises.length;
      r.exercises = r.exercises.filter((e) => e.exerciseId !== d.id);
      if (r.exercises.length !== n) await db.put('routines', r);
    }
    reindex();
    S.stack = S.stack.filter((s) => !(s.type === 'exDetail' && s.id === d.id));
    S.stack.pop();
    render(true);
  },
  // Entreno
  openWorkout: () => { S.stack = S.stack.filter((s) => !(s.type === 'workout' && s.mode !== 'edit')); push({ type: 'workout' }); },
  minimize: () => pop(),
  toggleDone: (el) => {
    const w = curW(), s = w.exercises[num(el, 'ei')].sets[num(el, 'si')];
    const e = w.exercises[num(el, 'ei')];
    if (!s.done) {
      const row = el.closest('.set-grid');
      const inW = row.querySelector('[data-in="setW"]'), inR = row.querySelector('[data-in="setR"]');
      const phW = parseNum(inW.placeholder), phR = parseNum(inR.placeholder);
      if (s.w == null && phW != null) s.w = phW;
      if (s.r == null && phR != null) s.r = phR;
      if (!(s.r > 0)) { toast('Escribe las repeticiones'); inR.focus(); return; }
      if (s.w == null) s.w = 0;
      s.done = true;
      if (!isEditW()) {
        unlockAudio();
        const ei = num(el, 'ei'), ssi = ssInfo(w.exercises)[ei];
        if (ssi && !ssi.last) { S.active.rest = null; saveActive(); toast(`Ahora: ${exName(w.exercises[ei + 1].exerciseId)}`); }
        else startRest(restFor(e.exerciseId));
      }
    } else {
      s.done = false;
    }
    touchW();
    render();
  },
  rirToggle: (el) => {
    const k = `${el.dataset.ei}-${el.dataset.si}`;
    S.ui.rirOpen = S.ui.rirOpen === k ? null : k;
    render();
  },
  rirSet: (el) => {
    const s = curW().exercises[num(el, 'ei')].sets[num(el, 'si')];
    s.rir = el.dataset.v === '' ? null : Number(el.dataset.v);
    S.ui.rirOpen = null;
    touchW();
    render();
  },
  usePrev: (el) => {
    const w = curW(), e = w.exercises[num(el, 'ei')];
    const p = exHistory(e.exerciseId, isEditW() ? w : null)[0]?.sets[num(el, 'si')];
    if (!p) return;
    const s = e.sets[num(el, 'si')];
    s.w = p.w ?? 0;
    s.r = p.r;
    touchW();
    render();
  },
  setMenu: (el) => {
    const w = curW(), e = w.exercises[num(el, 'ei')], si = num(el, 'si');
    if (confirm(`¿Eliminar la serie ${si + 1} de ${exName(e.exerciseId)}?`)) { e.sets.splice(si, 1); S.ui.rirOpen = null; touchW(); render(); }
  },
  addSet: (el) => {
    const e = curW().exercises[num(el, 'ei')];
    const last = e.sets[e.sets.length - 1];
    e.sets.push({ w: null, r: null, rir: null, done: false, tw: last ? (last.w ?? last.tw ?? null) : null, tr: last ? (last.r ?? last.tr ?? null) : null, trir: last ? (last.trir ?? null) : null });
    touchW();
    render();
  },
  delLastSet: (el) => { S.ui.rirOpen = null;
    const e = curW().exercises[num(el, 'ei')];
    if (!e.sets.length) return;
    const last = e.sets[e.sets.length - 1];
    if (last.done && !confirm('La última serie está marcada como hecha. ¿Quitarla?')) return;
    e.sets.pop();
    touchW();
    render();
  },
  wDelEx: (el) => { S.ui.rirOpen = null;
    const w = curW(), ei = num(el, 'ei');
    if (!confirm(`¿Quitar ${exName(w.exercises[ei].exerciseId)} de este entreno?`)) return;
    w.exercises.splice(ei, 1);
    normalizeSS(w.exercises);
    touchW();
    render();
  },
  wMoveEx: (el) => { S.ui.rirOpen = null; const a = curW().exercises, i = num(el, 'ei'), j = i + num(el, 'd'); [a[i], a[j]] = [a[j], a[i]]; normalizeSS(a); touchW(); render(); },
  restAdj: (el) => {
    const r = S.active?.rest;
    if (!r) return;
    r.end += num(el, 'd') * 1000;
    r.total = Math.max(r.total + num(el, 'd'), 1);
    if (r.end <= Date.now()) S.active.rest = null;
    saveActive();
    render();
  },
  restSkip: () => { if (S.active) { S.active.rest = null; saveActive(); render(); } },
  discardWorkout: async () => {
    if (!confirm('¿Descartar este entreno? Se perderá todo lo registrado en él.')) return;
    S.active = null;
    await saveActiveNow();
    S.stack = [];
    render(true);
  },
  finishWorkout: async () => {
    const a = S.active;
    const pending = a.exercises.reduce((n, e) => n + e.sets.filter((s) => !validDone(s)).length, 0);
    const done = workoutSets(a);
    if (!done) {
      if (confirm('No has marcado ninguna serie como hecha. ¿Descartar el entreno?')) actions.discardWorkout2();
      return;
    }
    if (pending && !confirm(`Tienes ${pending} serie(s) sin marcar. Se descartarán. ¿Terminar el entreno?`)) return;
    if (!pending && !confirm('¿Terminar el entreno?')) return;
    const w = {
      id: a.id,
      name: (a.name || '').trim() || 'Entreno',
      routineId: a.routineId,
      start: a.start,
      end: Date.now(),
      exercises: normalizeSS(a.exercises.map((e) => ({ exerciseId: e.exerciseId, ...ssKeep(e), notes: (e.notes || '').trim(), sets: e.sets.filter(validDone).map(cleanSet) })).filter((e) => e.sets.length)),
    };
    await db.put('workouts', w);
    S.workouts.push(w);
    sortWorkouts();
    S.active = null;
    await saveActiveNow();
    S.stack = [{ type: 'summary', id: w.id }];
    render(true);
  },
  discardWorkout2: async () => { S.active = null; await saveActiveNow(); S.stack = []; render(true); },
  closeSummary: () => { S.stack = []; S.tab = 'history'; render(true); },
  // Historial
  histMode: (el) => { S.ui.histMode = el.dataset.v; if (el.dataset.v === 'week') S.ui.weekOff = 0; render(); },
  weekNav: (el) => { S.ui.weekOff = Math.min(0, S.ui.weekOff + num(el, 'd')); render(); },
  // Asistente
  chatAsk: (el) => askCoach(el.dataset.q),
  chatClear: () => { S.ui.chat = []; render(true); },
  openWeek: () => { S.tab = 'history'; S.stack = []; S.ui.histMode = 'week'; S.ui.weekOff = 0; render(true); },
  calPick: (el) => {
    const k = el.dataset.k, d = keyDate(k);
    S.ui.histMode = 'cal';
    S.ui.calDay = S.ui.calDay === k ? null : k;
    S.ui.calMonth = { y: d.getFullYear(), m: d.getMonth() };
    render();
  },
  calNav: (el) => {
    const now = new Date();
    const cur = S.ui.calMonth || { y: now.getFullYear(), m: now.getMonth() };
    const d = new Date(cur.y, cur.m + num(el, 'd'), 1);
    S.ui.calMonth = { y: d.getFullYear(), m: d.getMonth() };
    S.ui.calDay = null;
    render();
  },
  yearNav: (el) => { S.ui.calYear = (S.ui.calYear ?? new Date().getFullYear()) + num(el, 'd'); render(); },
  openWorkoutDetail: (el) => push({ type: 'workoutDetail', id: el.dataset.id }),
  editWorkout: (el) => {
    const w = S.workouts.find((x) => x.id === el.dataset.id);
    push({ type: 'workout', mode: 'edit', draft: clone(w) });
  },
  saveEditWorkout: async () => {
    const d = top().draft;
    const w = {
      ...d,
      name: (d.name || '').trim() || 'Entreno',
      exercises: normalizeSS(d.exercises.map((e) => ({ exerciseId: e.exerciseId, ...ssKeep(e), notes: (e.notes || '').trim(), sets: e.sets.map(cleanSet) }))),
    };
    await db.put('workouts', w);
    const i = S.workouts.findIndex((x) => x.id === w.id);
    S.workouts[i] = w;
    sortWorkouts();
    toast('Entreno actualizado');
    pop();
  },
  delWorkout: async (el) => {
    if (!confirm('¿Borrar este entreno del historial? No se puede deshacer.')) return;
    await db.del('workouts', el.dataset.id);
    S.workouts = S.workouts.filter((x) => x.id !== el.dataset.id);
    pop();
  },
  saveAsRoutine: async (el) => {
    const w = S.workouts.find((x) => x.id === el.dataset.id);
    const r = {
      id: uid(),
      name: w.name,
      notes: '',
      order: Math.max(0, ...S.routines.map((x) => x.order + 1)),
      exercises: normalizeSS(w.exercises.map((e) => ({ exerciseId: e.exerciseId, ...ssKeep(e), sets: e.sets.filter(validDone).map((s) => ({ w: s.w ?? null, r: s.r, rir: s.rir ?? null })) }))),
    };
    await db.put('routines', r);
    S.routines.push(r);
    sortRoutines();
    toast(`Rutina «${r.name}» creada`);
  },
  // Ejercicios
  exMode: (el) => { S.ui.exMode = el.dataset.v; render(); },
  libMuscle: (el) => { S.ui.libMuscle = el.dataset.v; render(); },
  openExDetail: (el) => push({ type: 'exDetail', id: el.dataset.id, metric: 'maxW' }),
  metric: (el) => { top().metric = el.dataset.v; render(); },
  // Ajustes
  theme: (el) => { S.settings.theme = el.dataset.v; saveSettings(); applyTheme(); render(); },
  testSound: () => { unlockAudio(); setTimeout(alertRestDone, 50); },
  export: () => exportData(),
  wipe: async () => {
    if (!confirm('¿Borrar TODOS tus datos (rutinas, historial, ejercicios propios)?')) return;
    if (!confirm('Última confirmación: esto no se puede deshacer. ¿Seguro?')) return;
    await db.replaceAll({ exercises: BUILTIN, routines: [], workouts: [], settings: null });
    S.active = null;
    S.settings = { defaultRest: 90, sound: true, vibrate: true, theme: 'dark', lastBackup: null };
    await load();
    S.stack = [];
    toast('Datos borrados');
    render(true);
  },
};

const inputs = {
  rName: (el) => { top().draft.name = el.value; },
  rNotes: (el) => { top().draft.notes = el.value; },
  rSetW: (el) => { top().draft.exercises[num(el, 'ei')].sets[num(el, 'si')].w = parseNum(el.value); },
  rSetR: (el) => { const v = parseNum(el.value); top().draft.exercises[num(el, 'ei')].sets[num(el, 'si')].r = v == null ? null : Math.round(v); },
  pickQ: (el) => { top().q = el.value; refreshPicker(); },
  libQ: (el) => { S.ui.libQ = el.value; const l = document.getElementById('exlist'); if (l) l.innerHTML = libList(); },
  exfName: (el) => { top().draft.name = el.value; },
  wName: (el) => { curW().name = el.value; typeW(); const t = top(); if (t?.mode !== 'edit') { /* el nombre se refleja en la mini barra al minimizar */ } },
  wStart: (el) => { const d = top().draft, dur = d.end - d.start, t = new Date(el.value).getTime(); if (Number.isFinite(t)) { d.start = t; d.end = t + dur; } },
  wDur: (el) => { const d = top().draft, m = parseNum(el.value); if (m != null) d.end = d.start + Math.round(m) * 60000; },
  exNotes: (el) => { curW().exercises[num(el, 'ei')].notes = el.value; typeW(); },
  setW: (el) => { const s = curW().exercises[num(el, 'ei')].sets[num(el, 'si')]; s.w = parseNum(el.value); typeW(); },
  setR: (el) => { const s = curW().exercises[num(el, 'ei')].sets[num(el, 'si')]; const v = parseNum(el.value); s.r = v == null ? null : Math.round(v); typeW(); },
};

const changes = {
  pickEquip: (el) => { top().equip = el.value; refreshPicker(); },
  libEquip: (el) => { S.ui.libEquip = el.value; render(); },
  rSetRir: (el) => { top().draft.exercises[num(el, 'ei')].sets[num(el, 'si')].rir = el.value === '' ? null : Number(el.value); },
  exfMuscle: (el) => { const d = top().draft; d.muscle = el.value; d.sec = (d.sec || []).filter((m) => m !== d.muscle); render(); },
  exfEquip: (el) => { top().draft.equipment = el.value; },
  exRest: async (el) => {
    const ex = exMap.get(el.dataset.id);
    if (!ex) return;
    ex.rest = Number(el.value);
    await db.put('exercises', ex);
    toast(`Descanso de ${ex.name}: ${fmtRest(ex.rest)}`);
    render();
  },
  defRest: (el) => { S.settings.defaultRest = Number(el.value); saveSettings(); },
  sound: (el) => { S.settings.sound = el.checked; saveSettings(); },
  vibrate: (el) => { S.settings.vibrate = el.checked; saveSettings(); },
  keepAwake: (el) => { S.settings.keepAwake = el.checked; saveSettings(); syncWakeLock(); },
  import: (el) => importData(el),
  importHevy: (el) => importHevy(el),
};

function refreshPicker() {
  const sc = top();
  const l = document.getElementById('exlist');
  if (l) l.innerHTML = pickerList(sc);
  const b = app.querySelector('[data-a="pickAdd"]');
  if (b) { b.disabled = !sc.sel.length; b.textContent = `Añadir ${sc.sel.length ? `(${sc.sel.length})` : ''}`; }
}

app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.a];
  if (fn) { ev.preventDefault(); fn(el, ev); }
});
app.addEventListener('input', (ev) => {
  const el = ev.target.closest('[data-in]');
  if (el && inputs[el.dataset.in]) inputs[el.dataset.in](el);
});
app.addEventListener('submit', (ev) => {
  const f = ev.target.closest('form[data-form="chat"]');
  if (!f) return;
  ev.preventDefault();
  const inp = f.querySelector('input');
  const q = inp.value.trim();
  if (q) askCoach(q);
});
app.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-ch]');
  if (el && changes[el.dataset.ch]) changes[el.dataset.ch](el);
});
// Seleccionar el contenido al tocar un campo numérico para sobrescribirlo rápido.
app.addEventListener('focusin', (ev) => { if (ev.target.matches('input.num')) setTimeout(() => ev.target.select?.(), 0); });
// Enter en un campo de peso pasa a repeticiones.
app.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || !ev.target.matches('input.num')) return;
  const row = ev.target.closest('.set-grid');
  const inputsInRow = row ? [...row.querySelectorAll('input.num')] : [];
  const i = inputsInRow.indexOf(ev.target);
  if (i >= 0 && i < inputsInRow.length - 1) { ev.preventDefault(); inputsInRow[i + 1].focus(); } else ev.target.blur();
});

// ---------- Copias de seguridad ----------
async function exportData() {
  const data = {
    app: 'forja',
    format: 1,
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    exercises: S.exercises,
    routines: S.routines,
    workouts: S.workouts,
    settings: { ...S.settings, lastBackup: Date.now() },
    active: S.active,
  };
  const json = JSON.stringify(data, null, 1);
  const d = new Date();
  const name = `forja-copia-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const blob = new Blob([json], { type: 'application/json' });
  let ok = false;
  if (isNative) {
    try {
      const r = await shareJSON(name, json, 'Copia de seguridad de Forja');
      if (r === 'cancel') return;
      ok = true;
    } catch (e) {
      alert(`No se pudo exportar la copia.\n${e?.message || e}`);
      return;
    }
  }
  if (!ok) {
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Copia de seguridad de Forja' });
        ok = true;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  if (!ok) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  S.settings.lastBackup = Date.now();
  await saveSettings();
  toast('Copia exportada');
  render();
}
async function importData(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data?.app !== 'forja' || !Array.isArray(data.workouts) || !Array.isArray(data.routines) || !Array.isArray(data.exercises)) throw new Error('formato');
    const ok = confirm(`Copia del ${data.exportedAt ? fmtDate(data.exportedAt) : '?'}: ${data.routines.length} rutinas, ${data.workouts.length} entrenos.\n\nSe reemplazarán TODOS los datos actuales. ¿Continuar?`);
    if (!ok) return;
    await db.replaceAll({ exercises: data.exercises, routines: data.routines, workouts: data.workouts, settings: data.settings || null });
    if (data.active) await db.put('meta', data.active, 'active'); else await db.del('meta', 'active');
    S.settings = { defaultRest: 90, sound: true, vibrate: true, theme: 'dark', lastBackup: null };
    await load();
    S.stack = [];
    toast('Copia importada');
    render(true);
  } catch {
    alert('No se pudo importar: el archivo no es una copia válida de Forja.');
  }
}

async function importHevy(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  let res;
  try {
    res = convertHevy(await file.text(), S.exercises, new Set(S.workouts.map((w) => w.id)));
  } catch (e) {
    alert(`No se pudo leer el archivo: ${e.message || e}`);
    return;
  }
  const { workouts, duplicates, newExercises, stats } = res;
  if (!workouts.length) {
    alert(duplicates ? `Los ${duplicates} entrenos de este archivo ya estaban importados.` : 'No se encontraron entrenos con series de peso y repeticiones en el archivo.');
    return;
  }
  const first = Math.min(...workouts.map((w) => w.start)), last = Math.max(...workouts.map((w) => w.start));
  const lines = [
    `${workouts.length} entrenos, del ${fmtShortDate(first)} ${new Date(first).getFullYear()} al ${fmtShortDate(last)} ${new Date(last).getFullYear()}.`,
    `${stats.matchedNames.size} ejercicios reconocidos.`,
  ];
  if (newExercises.length) lines.push(`${newExercises.length} ejercicios sin equivalente: se crearán como ejercicios propios con su nombre de Hevy.`);
  if (duplicates) lines.push(`${duplicates} entrenos ya estaban importados y se saltarán.`);
  if (stats.skippedNoReps) lines.push(`${stats.skippedNoReps} series sin repeticiones (cardio o por tiempo) no se importan.`);
  if (!confirm(`Importar desde Hevy\n\n${lines.join('\n')}\n\n¿Añadirlos a tu historial?`)) return;
  const fresh = new Set(workouts.map((w) => w.id));
  const warm = workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.filter((x) => x.warmup).length, 0), 0);
  const keepWarm = warm ? confirm(`Hay ${warm} series de calentamiento.\n\nAceptar: importarlas también.\nCancelar: dejarlas fuera (no cuentan para volumen ni récords).`) : true;
  for (const w of workouts) {
    for (const e of w.exercises) e.sets = e.sets.filter((x) => keepWarm || !x.warmup).map((x) => ({ w: x.w, r: x.r, rir: x.rir ?? null, done: true }));
    w.exercises = w.exercises.filter((e) => e.sets.length);
  }
  const toSave = workouts.filter((w) => w.exercises.length && fresh.has(w.id));
  if (newExercises.length) await db.putMany('exercises', newExercises);
  await db.putMany('workouts', toSave);
  S.exercises.push(...newExercises);
  reindex();
  S.workouts.push(...toSave);
  sortWorkouts();
  S.tab = 'history';
  S.ui.histMode = 'cal';
  S.stack = [];
  render(true);
  alert(`Importados ${toSave.length} entrenos de Hevy.${newExercises.length ? `\n\nEjercicios nuevos creados: ${newExercises.map((e) => e.name).join(', ')}.\nPuedes cambiarles el nombre en Ejercicios → (ejercicio) → Editar.` : ''}`);
}

// ---------- Service worker y actualizaciones ----------
function registerSW() {
  // En la app de iPhone los archivos van dentro de la app: no hace falta service worker.
  if (isNative || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (sw) => {
      const b = document.createElement('button');
      b.className = 'update-banner';
      b.textContent = 'Nueva versión disponible · Toca para actualizar';
      b.onclick = async () => { if (S.active) await saveActiveNow(); sw.postMessage('skipWaiting'); };
      document.body.appendChild(b);
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) offer(sw); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // Solo recarga cuando se acepta una actualización (no la primera vez que se instala).
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
}

// Descarga en segundo plano las fotos que falten para que también se vean sin conexión.
const IMG_CACHE = 'forja-img-1';
async function warmImages() {
  if (isNative || !('caches' in window) || !navigator.onLine) return;
  try {
    const cache = await caches.open(IMG_CACHE);
    for (const e of S.exercises) {
      if (!e.img || (await cache.match(e.img))) continue;
      const r = await fetch(e.img);
      if (r.ok) await cache.put(e.img, r);
      await new Promise((ok) => setTimeout(ok, 20));
    }
  } catch { /* se reintentará la próxima vez */ }
}

// ---------- Arranque ----------
(async function init() {
  try {
    await load();
  } catch (e) {
    app.innerHTML = `<main class="scroll pad"><div class="empty">No se pudo abrir la base de datos del navegador. Si estás en modo privado, ábrela en una pestaña normal.<br><small>${esc(e?.message || e)}</small></div></main>`;
    return;
  }
  if (S.active) S.stack = [{ type: 'workout' }];
  render(true);
  requestPersistence().then(() => { if (!top() && S.tab === 'settings') render(); });
  registerSW();
  setTimeout(warmImages, 4000);
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', applyTheme);
})();
