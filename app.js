/* GymPress — app de registro de entrenamiento (uso personal, offline-first)
   Dataset: hasaneyldrm/exercises-dataset — media © Gym visual (https://gymvisual.com/) */
'use strict';

/* versión del CÓDIGO (tiene que coincidir con VERSION en sw.js): se muestra en
   el menú ⋮ → Acerca de. Sirve para saber qué versión está corriendo un
   dispositivo de verdad, sin adivinar */
const APP_VERSION = 'gympress-v19';

/* ============================== utilidades ============================== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* fecha local (Argentina es UTC−3: con toISOString(), un entreno a las 22:00
   quedaba fechado ¡al día siguiente!) */
const localISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayISO = () => localISO(new Date());
/* lunes de ESTA semana: "esta semana" es la semana calendario (lunes a domingo),
   igual que la racha 🔥 — antes eran "los últimos 7 días" y no coincidían */
const mondayISO = () => {
  const d = new Date(todayISO() + 'T12:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localISO(d);
};
const fmtDate = iso => {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cap = s => (s || '').charAt(0).toUpperCase() + (s || '').slice(1);
/* normaliza para buscar: minúsculas y sin tildes ("jalón" → "jalon") */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/* lo que se tipea en un campo numérico: número válido o cadena vacía, NUNCA NaN
   (tipear "," o una letra suelta guardaba NaN en el estado) */
const numInput = (v, entero = false) => {
  if (v === '' || v == null) return '';
  const n = entero ? parseInt(v, 10) : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : '';
};
/* espera a que dejes de tipear antes de ejecutar (evita trabajo por cada tecla) */
function debounce(fn, ms = 120) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ============================== estado ============================== */
const STORE_KEY = 'gympress.v1';
const defaultState = () => ({
  routines: [],      // {id, name, items:[{exId, sets, reps}]}
  logs: [],          // {id, date, entries:[{exId, sets:[{w,r,done}]}], routineName}
  active: null,      // {startedAt, routineName, entries:[{exId, sets:[{w,r,done}]}]}
  settings: { barWeight: 20, restSec: 90 },
});
/* ---------- saneado del estado ----------
   TODO lo que entra (localStorage o un respaldo importado) se reconstruye campo por
   campo con el tipo correcto. Un archivo manipulado no puede meter HTML en los pesos,
   ni estructuras raras que rompan la app, ni tocar el prototipo del objeto. */
function sanitizeState(raw) {
  const st = defaultState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return st;

  const txt = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
  const num = v => {
    if (v === '' || v === null || v === undefined) return '';
    const n = parseFloat(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : '';
  };
  const lista = v => (Array.isArray(v) ? v : []);
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

  const sets = v => lista(v).slice(0, 60).map(x => {
    const o = obj(x);
    const set = { w: num(o.w), r: num(o.r) };
    if (o.done === true) set.done = true;
    return set;
  });
  const entries = v => lista(v).slice(0, 200).map(x => {
    const o = obj(x);
    return { exId: txt(o.exId, 24), sets: sets(o.sets), mode: o.mode === 'side' ? 'side' : 'total' };
  }).filter(en => en.exId);

  st.routines = lista(raw.routines).slice(0, 200).map(x => {
    const o = obj(x);
    return {
      id: txt(o.id, 24) || uid(),
      name: txt(o.name, 80),
      items: lista(o.items).slice(0, 200).map(it => ({ exId: txt(obj(it).exId, 24) })).filter(it => it.exId),
    };
  });

  st.logs = lista(raw.logs).slice(0, 5000).map(x => {
    const o = obj(x);
    return {
      id: txt(o.id, 24) || uid(),
      date: /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : todayISO(),
      routineName: txt(o.routineName, 80) || null,
      entries: entries(o.entries),
    };
  });

  const a = obj(raw.active);
  if (a.entries) {
    const t = Date.parse(a.startedAt);
    st.active = {
      startedAt: Number.isFinite(t) ? new Date(t).toISOString() : new Date().toISOString(),
      routineName: txt(a.routineName, 80) || null,
      routineId: txt(a.routineId, 24) || null,
      entries: entries(a.entries),
    };
  }

  const cfg = obj(raw.settings);
  const bw = num(cfg.barWeight);   /* num() acepta coma decimal, igual que el resto de la app */
  const rs = num(cfg.restSec);
  st.settings = {
    barWeight: Number.isFinite(bw) && bw > 0 && bw <= 500 ? bw : 20,
    restSec: Number.isFinite(rs) && rs >= 0 && rs <= 3600 ? Math.round(rs) : 90,
  };
  return st;
}

let state = load();
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return sanitizeState(JSON.parse(raw));
  } catch (e) { console.warn('estado corrupto, se reinicia', e); }
  return defaultState();
}
/* guardar es "caro" (serializa todo el estado): se difiere unos ms para no
   hacerlo en cada tecla, y se fuerza al salir/ocultar la app para no perder nada */
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 250);
}
function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSave();
});
window.addEventListener('pagehide', flushSave);

/* ============================== datos ============================== */
const CDN_BASE = 'https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@main/';
const RAW_BASE = 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/';
let EX = [];                 // lista de ejercicios
let EXBYID = new Map();
let EXBYPAT = new Map();     // patrón de movimiento -> ejercicios (para los "similares")
const BP_LABEL = {
  'chest': 'Pecho', 'back': 'Espalda', 'shoulders': 'Hombros',
  'upper arms': 'Brazos', 'lower arms': 'Antebrazos',
  'upper legs': 'Piernas', 'lower legs': 'Gemelos',
  'waist': 'Abdomen', 'cardio': 'Cardio', 'neck': 'Cuello',
};
const EQ_LABEL = {
  'body weight': 'Peso corporal', 'dumbbell': 'Mancuernas', 'barbell': 'Barra',
  'cable': 'Polea', 'leverage machine': 'Máquina', 'band': 'Banda',
  'smith machine': 'Smith', 'kettlebell': 'Pesa rusa', 'weighted': 'Con lastre',
  'stability ball': 'Pelota', 'ez barbell': 'Barra Z', 'assisted': 'Asistido',
  'sled machine': 'Prensa/trineo', 'medicine ball': 'Bola medicinal', 'rope': 'Soga',
  'roller': 'Rodillo', 'resistance band': 'Banda elástica', 'bosu ball': 'Bosu',
  'olympic barbell': 'Barra olímpica', 'wheel roller': 'Rueda abdominal',
};
const eqLabel = e => EQ_LABEL[e] || cap(e);
/* músculos en español (targets, grupos y secundarios del dataset) */
const MUSCLE_LABEL = {
  'abductors': 'Abductores', 'abs': 'Abdominales', 'abdominals': 'Abdominales',
  'adductors': 'Aductores', 'ankle stabilizers': 'Estabilizadores del tobillo',
  'ankles': 'Tobillos', 'back': 'Espalda', 'biceps': 'Bíceps', 'brachialis': 'Braquial',
  'calves': 'Gemelos', 'cardiovascular system': 'Sistema cardiovascular',
  'chest': 'Pecho', 'core': 'Core', 'delts': 'Deltoides', 'deltoids': 'Deltoides',
  'feet': 'Pies', 'forearms': 'Antebrazos', 'glutes': 'Glúteos',
  'grip muscles': 'Músculos del agarre', 'groin': 'Ingle',
  'hamstrings': 'Isquiotibiales', 'hands': 'Manos', 'hip flexors': 'Flexores de cadera',
  'inner thighs': 'Muslo interno', 'lats': 'Dorsales', 'latissimus dorsi': 'Dorsal ancho',
  'levator scapulae': 'Elevador de la escápula', 'lower abs': 'Abdominales inferiores',
  'lower back': 'Zona lumbar', 'obliques': 'Oblicuos', 'pectorals': 'Pectorales',
  'quads': 'Cuádriceps', 'quadriceps': 'Cuádriceps', 'rear deltoids': 'Deltoides posterior',
  'rhomboids': 'Romboides', 'rotator cuff': 'Manguito rotador', 'serratus anterior': 'Serrato anterior',
  'shins': 'Tibiales', 'shoulders': 'Hombros', 'soleus': 'Sóleo', 'spine': 'Columna',
  'sternocleidomastoid': 'Esternocleidomastoideo', 'traps': 'Trapecios', 'trapezius': 'Trapecio',
  'triceps': 'Tríceps', 'upper back': 'Espalda alta', 'upper chest': 'Pecho superior',
  'wrist extensors': 'Extensores de muñeca', 'wrist flexors': 'Flexores de muñeca', 'wrists': 'Muñecas',
};
const tLabel = m => MUSCLE_LABEL[m] || cap(m);
const exName = e => cap(e.name_es || e.name); /* primera letra mayúscula, el resto natural */
const bpLabel = b => BP_LABEL[b] || cap(b);
const bpClass = b => 'bp-' + (b || '').replace(/\s+/g, '-');

/* ---------- patrón de movimiento: qué ROL cumple el ejercicio ----------
   Se deduce del nombre en inglés (mucho más consistente que name_es) más el
   músculo objetivo. Dos ejercicios con el mismo patrón hacen "lo mismo";
   si además cambia el equipamiento, lo hacen "de otra forma". */
function movePattern(e) {
  const n = ' ' + norm(e.name).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const t = e.target || '';
  const bp = e.body_part || '';
  const has = (...ws) => ws.some(w => n.includes(' ' + w + ' ') || n.includes(w + ' ') || n.includes(' ' + w));

  if (has('stretch', 'stretching', 'yoga pose', 'circles')) return 'estiramiento';
  if (bp === 'cardio') return 'cardio';

  /* antebrazo y agarre */
  if (t === 'forearms' || has('wrist curl', 'finger curl', 'wrist')) {
    if (has('pronation', 'supination', 'rotate')) return 'rotacion-antebrazo';
    return 'muneca';
  }

  /* brazos (antes que pierna: los combinados tipo "estocada + curl" mandan por el brazo) */
  if (t === 'triceps') {
    if (has('dip')) return 'fondos';
    if (has('bench press', 'close grip press', 'floor press', 'press', 'push up', 'pushup', 'handstand')) {
      if (has('extension', 'skull', 'french')) return 'extension-triceps';
      return 'press-cerrado';
    }
    return 'extension-triceps';
  }
  if (t === 'biceps') {
    if (has('pull up', 'pullup', 'chin up', 'chinup')) return 'jalon';
    return 'curl-biceps';
  }

  /* pierna y cadera */
  if (has('calf', 'calves')) return 'gemelos';
  if (has('leg extension')) return 'extension-cuadriceps';
  if (has('leg curl', 'hamstring', 'femoral', 'glute ham')) return 'curl-femoral';
  if (has('abduction', 'abductor')) return 'abduccion-cadera';
  if (has('adduction', 'adductor')) return 'aduccion-cadera';
  if (has('lunge', 'split squat', 'step up', 'stepup', 'curtsey')) return 'zancada';
  if (has('squat')) return 'sentadilla';
  if (bp === 'upper legs' && has('leg press', 'press')) return 'sentadilla';
  if (has('hip thrust', 'glute bridge', 'hip lift', 'hip extension', 'bridge', 'hip raise')) {
    return bp === 'waist' ? 'core-puente' : 'puente-cadera';
  }
  if (has('deadlift', 'good morning', 'pull through', 'rack pull', 'snatch', 'clean', 'swing', 'sumo high pull', 'lifting')) return 'bisagra';
  if (has('hyperextension', 'back extension', 'lower back curl', 'sphinx', 'elbow lift')) return 'extension-lumbar';

  /* espalda */
  if (t === 'lats' || t === 'upper back' || t === 'traps' || t === 'spine') {
    if (has('shrug')) return 'encogimiento';
    if (has('pullover')) return 'pullover';
    if (has('pulldown', 'pull up', 'pullup', 'chin up', 'chinup', 'chin', 'muscle up', 'lat pull', 'straight arm', 'pushdown')) {
      return has('row') ? 'remo' : 'jalon';
    }
    return 'remo';
  }

  /* hombro */
  if (t === 'delts' || t === 'deltoids') {
    if (has('shrug')) return 'encogimiento';
    if (has('upright row')) return 'remo-menton';
    if (has('rear delt', 'rear lateral', 'reverse fly', 'rear fly', 'face pull', 'supine reverse', 'rear drive', 'row')) return 'deltoide-posterior';
    if (has('lateral raise', 'side lying one hand raise', 'iron cross', 'y raise', 't raise', 'full can', 'around world')) return 'elevacion-lateral';
    if (has('front raise', 'forward raise', 'front shoulder raise')) return 'elevacion-frontal';
    if (has('rotation', 'rotator', 'external', 'internal')) return 'rotacion-hombro';
    if (has('raise')) return 'elevacion-lateral';
    return 'press-vertical';
  }

  /* pecho */
  if (t === 'pectorals' || t === 'serratus anterior') {
    if (has('fly', 'flye', 'flyes', 'crossover', 'crossovers', 'squeeze', 'svend', 'breeding')) return 'apertura';
    if (has('pullover')) return 'pullover';
    if (has('dip')) return 'fondos';
    if (has('shoulder raise', 'scapula')) return 'serrato';
    return 'press-horizontal';
  }

  /* core */
  if (t === 'abs' || t === 'obliques') {
    if (has('twist', 'russian', 'side bend', 'oblique', 'judo', 'pallof', 'wipers', 'windmill', 'bent press', 'lift', 'side crunch')) return 'rotacion-core';
    if (has('leg raise', 'knee raise', 'leg hip raise', 'hip raise', 'leg pull', 'flutter', 'pike', 'v up', 'jackknife', 'flag', 'front lever', 'back lever', 'l sit', 'v sit', 'bottoms up', 'butt ups')) return 'elevacion-piernas';
    if (has('plank', 'rollout', 'rollerout', 'wheel', 'fallout', 'body saw', 'planche', 'dead bug', 'maltese')) return 'plancha';
    return 'crunch';
  }

  if (t === 'cardiovascular system') return 'cardio';
  return 'otro';
}
/* modificadores: no filtran, sólo desempatan */
function moveAngle(e) {
  const n = norm(e.name);
  if (n.includes('incline')) return 'inclinado';
  if (n.includes('decline')) return 'declinado';
  if (n.includes('overhead') || n.includes('behind head') || n.includes('behind neck')) return 'sobre-cabeza';
  return 'plano';
}
const moveUni = e => /\b(one arm|single arm|one leg|single leg|one hand|alternate|alternating|unilateral)\b/.test(norm(e.name));

/* puntaje: mismo rol obligatorio, después se premia el parecido muscular
   y se premia que el equipamiento sea DISTINTO (ahí está la gracia) */
function similarScore(a, b) {
  if (a._pat !== b._pat) return -1;
  let s = 0;
  if (b.target === a.target) s += 30;
  if (b.body_part === a.body_part) s += 15;
  if (b.muscle_group === a.muscle_group) s += 8;

  let inter = 0;
  b._sec.forEach(m => { if (a._sec.has(m)) inter++; });
  const uni = new Set([...a._sec, ...b._sec]).size || 1;
  s += Math.round(15 * inter / uni);

  if (a._ang === b._ang) s += 10;
  if (a._uni === b._uni) s += 5;
  if (b.equipment !== a.equipment) s += 12;

  /* clones (mismo nombre con una palabra de diferencia) no aportan nada */
  let same = 0;
  b._tok.forEach(w => { if (a._tok.has(w)) same++; });
  if (same / Math.max(a._tok.size, b._tok.size) > 0.8) s -= 40;
  return s;
}

/* hasta `limit` ejercicios que cumplen el mismo rol, variando el equipamiento */
function similarTo(ex, { limit = 4, exclude = null, sameEquip = null } = {}) {
  if (!ex || ex._pat === 'estiramiento' || ex._pat === 'otro') return [];
  const vistos = new Set([norm(exName(ex))]);
  const scored = [];
  for (const e of (EXBYPAT.get(ex._pat) || [])) {
    if (e.id === ex.id) continue;
    if (exclude && exclude(e.id)) continue;
    if (sameEquip === true && e.equipment !== ex.equipment) continue;
    if (sameEquip === false && e.equipment === ex.equipment) continue;
    const clave = norm(exName(e));
    if (vistos.has(clave)) continue;      /* el dataset repite nombres */
    const s = similarScore(ex, e);
    if (s < 0) continue;
    vistos.add(clave);
    scored.push({ e, s });
  }
  scored.sort((x, y) => y.s - x.s);

  const out = [];
  const eqUsados = new Set();
  for (const c of scored) {               /* 1ª pasada: un ejercicio por equipamiento */
    if (out.length >= limit) break;
    if (eqUsados.has(c.e.equipment)) continue;
    eqUsados.add(c.e.equipment);
    out.push(c.e);
  }
  for (const c of scored) {               /* 2ª pasada: completar si faltan */
    if (out.length >= limit) break;
    if (!out.includes(c.e)) out.push(c.e);
  }
  return out;
}

function mediaSrc(path) { return CDN_BASE + path; }
/* imágenes con fallback vía delegación (para HTML generado por string) */
document.addEventListener('error', ev => {
  const img = ev.target;
  if (img.tagName === 'IMG' && img.dataset.path && !img.dataset.retried) {
    img.dataset.retried = '1';
    img.src = RAW_BASE + img.dataset.path; // si el CDN falla, GitHub directo
  }
}, true);
const imgTag = (path, cls = '') =>
  `<img loading="lazy" decoding="async" class="${cls}" src="${esc(mediaSrc(path))}" data-path="${esc(path)}" alt="">`;

async function loadData() {
  const res = await fetch('data/exercises.es.json');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  EX = await res.json();
  /* se precalcula todo lo que la búsqueda necesita, UNA sola vez,
     normalizado sin tildes, así "jalon" encuentra "jalón" */
  for (const e of EX) {
    EXBYID.set(e.id, e);
    e._n = norm(e.name);
    e._nes = norm(e.name_es);
    e._bp = norm(bpLabel(e.body_part));
    e._eq = norm(eqLabel(e.equipment));
    e._t = norm(e.target + ' ' + tLabel(e.target));
    e._mg = norm(e.muscle_group + ' ' + tLabel(e.muscle_group));
    /* para los "similares": patrón de movimiento y datos de comparación */
    e._pat = movePattern(e);
    e._ang = moveAngle(e);
    e._uni = moveUni(e);
    e._sec = new Set(e.secondary_muscles || []);
    e._tok = new Set(norm(e.name).split(/[^a-z0-9]+/).filter(Boolean));
  }
  /* orden alfabético en español, una sola vez; filtrar mantiene el orden */
  const coll = new Intl.Collator('es');
  EX.sort((a, b) => coll.compare(exName(a), exName(b)));
  /* índice por patrón: los similares miran ~100 ejercicios en vez de 1.324 */
  EXBYPAT = new Map();
  for (const e of EX) {
    if (!EXBYPAT.has(e._pat)) EXBYPAT.set(e._pat, []);
    EXBYPAT.get(e._pat).push(e);
  }
}

/* ============================== navegación ============================== */
const VIEWS = ['home', 'train', 'exercises', 'routines', 'progress'];
let currentView = 'home';
function show(view) {
  currentView = view;
  VIEWS.forEach(v => {
    $('#view-' + v).classList.toggle('active', v === view);
  });
  $$('.nav button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  render(view);
  window.scrollTo(0, 0);
}
$$('.nav button').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
function render(view) {
  if (view === 'home') renderHome();
  if (view === 'train') renderTrain();
  if (view === 'exercises') renderExercises();
  if (view === 'routines') renderRoutines();
  if (view === 'progress') renderProgress();
}

/* ============================== vista: inicio ============================== */
/* racha: semanas consecutivas (lunes a domingo) con al menos un entrenamiento.
   Si esta semana todavía no entrenaste, la racha de las semanas anteriores sigue "viva". */
function weekStreak() {
  if (!state.logs.length) return 0;
  const lunesDe = iso => {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return localISO(d);
  };
  const semanas = new Set(state.logs.map(l => lunesDe(l.date)));
  const retroceder = iso => {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() - 7);
    return localISO(d);
  };
  let cursor = lunesDe(todayISO());
  if (!semanas.has(cursor)) cursor = retroceder(cursor); /* esta semana aún sin entrenar: no corta la racha */
  let racha = 0;
  while (semanas.has(cursor)) { racha++; cursor = retroceder(cursor); }
  return racha;
}

function renderHome() {
  const root = $('#view-home');
  const h = new Date().getHours();
  const saludo = h >= 5 && h < 13 ? 'Buen día' : h >= 13 && h < 20 ? 'Buenas tardes' : 'Buenas noches';
  const a = state.active;
  const enCurso = !!(a && a.entries.length);
  const logs = [...state.logs].sort((x, y) => y.date.localeCompare(x.date));
  const last = logs[0] || null;
  const weekCut = mondayISO();
  const weekLogs = logs.filter(l => l.date >= weekCut);
  const weekVol = weekLogs.reduce((s, l) => s + l.entries.reduce((x, en) => x + volume(en.sets), 0), 0);
  const sug = homeSuggestion();
  const rutinas = state.routines.slice(0, 4);

  root.innerHTML = `
    <div class="home-hero">
      <div class="hola">${saludo} 👋</div>
      <h2>${enCurso ? 'Tenés un entrenamiento en curso' : '¿Qué entrenamos hoy?'}</h2>
    </div>

    ${enCurso ? `
    <div class="card accent" id="homeResume" style="cursor:pointer">
      <div class="row">
        <div class="grow">
          <div style="font-weight:700">${a.routineName ? esc(a.routineName) : 'Entrenamiento libre'}</div>
          <div class="muted small">${a.entries.length} ejercicios · empezado ${localISO(new Date(a.startedAt)) === todayISO() ? new Date(a.startedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : 'el ' + fmtDate(localISO(new Date(a.startedAt)))}</div>
        </div>
        <button class="btn primary small">Continuar ›</button>
      </div>
    </div>` : `
    <div class="quickgrid">
      <button class="btn primary" id="homeStart">🏋️ Entrenar</button>
      <button class="btn" id="homeGoEx">🔍 Ejercicios</button>
    </div>`}

    <div class="statgrid" style="margin-top:14px">
      <div class="stat"><div class="v">${weekLogs.length}</div><div class="l">Entrenos<br>esta semana</div></div>
      <div class="stat"><div class="v">${Math.round(weekVol).toLocaleString('es-AR')}</div><div class="l">kg movidos<br>esta semana</div></div>
      <div class="stat"><div class="v">🔥 ${weekStreak()}</div><div class="l">Semanas<br>de racha</div></div>
    </div>

    ${rutinas.length ? `
    <div class="section-title">Tus rutinas</div>
    ${rutinas.map(r => `
      <div class="card home-routine" data-r="${r.id}">
        <div class="row">
          <div class="grow">
            <div style="font-weight:700">${esc(r.name)}</div>
            <div class="muted small">${r.items.length} ejercicios</div>
          </div>
          <button class="btn small primary" data-start="${r.id}">Entrenar</button>
        </div>
      </div>`).join('')}
    ${state.routines.length > 4 ? `<button class="btn block ghost" id="homeMoreR">Ver todas las rutinas (${state.routines.length})</button>` : ''}` : `
    <div class="section-title">Primeros pasos</div>
    <div class="card"><div class="muted small">Todavía no tenés rutinas. Creá una en <b>Rutinas</b> con tus ejercicios de siempre y arrancás cada día con un toque 💪</div>
    <button class="btn block" id="homeCreateR" style="margin-top:10px">＋ Crear mi primera rutina</button></div>`}

    ${suggestionHTML(sug)}

    ${last ? `
    <div class="section-title">Último entrenamiento</div>
    <div class="card histitem" id="homeLast">
      <div class="row">
        <div class="grow">
          <div class="date">${esc(fmtDate(last.date))}${last.routineName ? ` · ${esc(last.routineName)}` : ''}</div>
          <div class="muted small">${last.entries.length} ejercicios · ${Math.round(last.entries.reduce((s, en) => s + volume(en.sets), 0)).toLocaleString('es-AR')} kg de volumen</div>
        </div>
        <span class="muted">›</span>
      </div>
    </div>` : ''}`;

  const on = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('click', fn); };
  on('#homeResume', () => show('train'));
  on('#homeStart', () => show(state.routines.length ? 'routines' : 'train'));
  on('#homeGoEx', () => show('exercises'));
  on('#homeMoreR', () => show('routines'));
  on('#homeCreateR', () => show('routines'));
  on('#homeLast', () => { if (last) { show('progress'); openLog(last.id); } });
  $$('#view-home [data-start]').forEach(b => b.addEventListener('click', ev => {
    ev.stopPropagation(); startRoutine(b.dataset.start);
  }));
  $$('#view-home .home-routine').forEach(c => c.addEventListener('click', () => openRoutine(c.dataset.r)));
  $$('#view-home [data-sug]').forEach(c => c.addEventListener('click', () => {
    /* sólo abre el explorador filtrado: el entrenamiento lo crea addToWorkout si agregás algo */
    exFilters.bp = c.dataset.sug; exFilters.q = ''; exFilters.eq = ''; exFilters.target = '';
    show('exercises');
  }));
}

/* ============================== sheet (modal) ============================== */
const sheet = $('#sheet'), backdrop = $('#backdrop');
let sheetInHistory = false; /* para que "atrás" en el celu cierre el modal en vez de salir de la app */
let sheetOnBack = null;     /* si está seteado, "atrás" vuelve a la vista anterior del modal (ej: del buscador al editor) */
let ignoreNextPop = false;  /* el cierre programático dispara un popstate tardío: hay que ignorarlo para no cerrar un modal recién abierto */
function openSheet(html) {
  sheetOnBack = null; /* cada vista decide después si "atrás" tiene adónde volver */
  sheet.innerHTML = '<div class="handle"></div>' + html;
  backdrop.classList.add('open');
  requestAnimationFrame(() => sheet.classList.add('open'));
  sheet.scrollTop = 0;
  if (!sheetInHistory) {
    history.pushState({ gpSheet: 1 }, '');
    sheetInHistory = true;
  }
}
function closeSheet(fromPop) {
  if (fromPop) {
    sheetInHistory = false;
    sheet.classList.remove('open');
    backdrop.classList.remove('open');
    const volver = sheetOnBack;
    sheetOnBack = null;
    if (volver) volver(); /* reabre la vista anterior (y openSheet vuelve a anotar el historial) */
    return;
  }
  sheetOnBack = null;
  sheet.classList.remove('open');
  backdrop.classList.remove('open');
  if (sheetInHistory) { ignoreNextPop = true; history.back(); }
}
window.addEventListener('popstate', () => {
  if (ignoreNextPop) {
    /* pop provocado por un cierre programático: si mientras tanto se abrió otro modal, se re-anota */
    ignoreNextPop = false;
    sheetInHistory = false;
    if (sheet.classList.contains('open')) {
      history.pushState({ gpSheet: 1 }, '');
      sheetInHistory = true;
    }
    return;
  }
  if (sheetInHistory) closeSheet(true);
});
backdrop.addEventListener('click', () => closeSheet());
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && sheet.classList.contains('open')) closeSheet();
});

/* ============================== historial por ejercicio ============================== */
function sessionsOf(exId) {
  const out = [];
  for (const log of state.logs) {
    const entry = log.entries.find(en => en.exId === exId);
    if (entry) {
      const sets = entry.sets.filter(s => s.r > 0);
      if (sets.length) out.push({ date: log.date, sets });
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}
function lastSession(exId) {
  const s = sessionsOf(exId);
  return s.length ? s[s.length - 1] : null;
}
const maxW = sets => Math.max(0, ...sets.map(s => +s.w || 0));
const volume = sets => sets.reduce((a, s) => a + (+s.w || 0) * (+s.r || 0), 0);

/* ============================== vista: ejercicios ============================== */
const exFilters = { q: '', bp: '', eq: '', target: '' };
let listLimit = 60;

function filteredExercises() {
  const q = norm(exFilters.q.trim());
  /* EX ya viene ordenada alfabéticamente desde loadData: filtrar conserva el orden */
  return EX.filter(e =>
    (!exFilters.bp || e.body_part === exFilters.bp) &&
    (!exFilters.eq || e.equipment === exFilters.eq) &&
    (!exFilters.target || e.target === exFilters.target) &&
    (!q || e._n.includes(q) || e._nes.includes(q) ||
      e._t.includes(q) || e._mg.includes(q) ||
      e._bp.includes(q) || e._eq.includes(q))
  );
}

function renderExercises() {
  const root = $('#view-exercises');
  const bps = [...new Set(EX.map(e => e.body_part))];
  const eqs = [...new Set(EX.map(e => e.equipment))].sort();
  const targets = [...new Set(EX.map(e => e.target))].sort((a, b) => tLabel(a).localeCompare(tLabel(b), 'es'));

  root.innerHTML = `
    <div class="searchbar">
      <input id="exq" type="search" placeholder="Buscar ejercicio (ej: curl, press, squat)…" value="${esc(exFilters.q)}">
    </div>
    <div class="chips" id="bpchips">
      <button class="chip ${!exFilters.bp ? 'on' : ''}" data-bp="">Todo</button>
      ${bps.map(b => `<button class="chip ${exFilters.bp === b ? 'on' : ''}" data-bp="${esc(b)}">${esc(bpLabel(b))}</button>`).join('')}
    </div>
    <div class="row" style="margin-bottom:10px">
      <select class="filter" id="eqsel">
        <option value="">Equipamiento: todos</option>
        ${eqs.map(e => `<option value="${esc(e)}" ${exFilters.eq === e ? 'selected' : ''}>${esc(eqLabel(e))}</option>`).join('')}
      </select>
      <select class="filter" id="targetsel">
        <option value="">Músculo: todos</option>
        ${targets.map(t => `<option value="${esc(t)}" ${exFilters.target === t ? 'selected' : ''}>${esc(tLabel(t))}</option>`).join('')}
      </select>
    </div>
    <div class="muted small" id="excount"></div>
    <div class="exlist" id="exlist" style="margin-top:8px"></div>
    <div id="exmore" style="margin-top:10px"></div>`;

  $('#exq').addEventListener('input', debounce(e => { exFilters.q = e.target.value; listLimit = 60; paintList(); }, 100));
  $('#bpchips').addEventListener('click', e => {
    const b = e.target.closest('[data-bp]');
    if (!b) return;
    exFilters.bp = b.dataset.bp; listLimit = 60;
    /* solo se marca el chip y se repinta la lista: no se reconstruye la vista
       entera (así no perdés el foco de la búsqueda ni parpadea la pantalla) */
    $$('#bpchips .chip').forEach(c => c.classList.toggle('on', c.dataset.bp === exFilters.bp));
    paintList();
  });
  $('#eqsel').addEventListener('change', e => { exFilters.eq = e.target.value; listLimit = 60; paintList(); });
  $('#targetsel').addEventListener('change', e => { exFilters.target = e.target.value; listLimit = 60; paintList(); });

  function paintList() {
    const all = filteredExercises();
    $('#excount').textContent = `${all.length} ejercicios`;
    const slice = all.slice(0, listLimit);
    $('#exlist').innerHTML = slice.map(exCardHTML).join('') ||
      `<div class="empty"><div class="big">🔍</div>No hay ejercicios con esos filtros.</div>`;
    $('#exmore').innerHTML = all.length > listLimit
      ? `<button class="btn block" id="btnMore">Ver más (${all.length - listLimit} restantes)</button>` : '';
    const more = $('#btnMore');
    if (more) more.addEventListener('click', () => { listLimit += 80; paintList(); });
    $$('#exlist .excard').forEach(c =>
      c.addEventListener('click', () => openExercise(c.dataset.id)));
  }
  paintList();
}

function exCardHTML(e) {
  return `
  <div class="excard" data-id="${e.id}">
    ${imgTag(e.image)}
    <div class="grow">
      <div class="name">${esc(exName(e))}</div>
      <div style="margin-top:3px">
        <span class="tag t ${bpClass(e.body_part)}">${esc(bpLabel(e.body_part))}</span>
        <span class="tag">${esc(eqLabel(e.equipment))}</span>
        <span class="tag">${esc(tLabel(e.target))}</span>
      </div>
    </div>
  </div>`;
}

/* ============================== detalle de ejercicio ============================== */
/* alternativas del detalle: mismo rol, ordenadas por parecido real.
   Antes empataban casi todas en puntaje y quedaba el orden ALFABÉTICO. */
function alternatives(ex, limit = 6) {
  return {
    same: similarTo(ex, { limit, sameEquip: true }),
    other: similarTo(ex, { limit, sameEquip: false }),
  };
}

function openExercise(exId, opts = {}) {
  const e = EXBYID.get(exId);
  if (!e) return;
  const last = lastSession(exId);
  const alts = alternatives(e, 6);
  const altHTML = list => list.map(a => `
    <div class="excard" data-alt="${a.id}">
      ${imgTag(a.image)}
      <div class="grow">
        <div class="name">${esc(exName(a))}</div>
        <div class="muted small">${esc(eqLabel(a.equipment))} · ${esc(tLabel(a.target))}</div>
      </div>
      ${opts.swapFor != null ? `<button class="btn small" data-swap="${a.id}">Usar</button>` : ''}
    </div>`).join('');

  openSheet(`
    <h2>${esc(exName(e))}</h2>
    <div>
      <span class="tag t ${bpClass(e.body_part)}">${esc(bpLabel(e.body_part))}</span>
      <span class="tag">${esc(eqLabel(e.equipment))}</span>
      <span class="tag">Principal: ${esc(tLabel(e.target))}</span>
      ${e.secondary_muscles?.length ? `<span class="tag">Secundarios: ${esc(e.secondary_muscles.map(tLabel).join(', '))}</span>` : ''}
    </div>
    ${last ? `<div class="lastinfo">Última vez (${fmtDate(last.date)}): ${last.sets.map(s => `${esc(s.w || 0)}kg×${esc(s.r)}`).join(' · ')}</div>` : ''}
    <div class="gifbox">${imgTag(e.gif)}</div>
    <div class="row" style="gap:8px">
      <button class="btn primary grow" id="dAddWo">＋ Al entrenamiento</button>
      <button class="btn grow" id="dAddRoutine">＋ A rutina</button>
    </div>
    <div class="section-title">Cómo se hace</div>
    <ol class="steps">${(e.steps_es || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    ${alts.same.length ? `<div class="section-title">Alternativas · mismo equipamiento</div><div class="exlist">${altHTML(alts.same)}</div>` : ''}
    ${alts.other.length ? `<div class="section-title">Alternativas · otro equipamiento</div><div class="exlist">${altHTML(alts.other)}</div>` : ''}
    <div class="attr">Media © Gym visual — gymvisual.com</div>
  `);

  $('#dAddWo').addEventListener('click', () => { addToWorkout(exId); closeSheet(); show('train'); });
  $('#dAddRoutine').addEventListener('click', () => pickRoutineFor(exId));
  $$('#sheet [data-swap]').forEach(b => b.addEventListener('click', ev => {
    ev.stopPropagation();
    opts.onSwap && opts.onSwap(b.dataset.swap);
    closeSheet();
  }));
  $$('#sheet [data-alt]').forEach(c => c.addEventListener('click', () => openExercise(c.dataset.alt, opts)));
}

/* ============================== entrenamiento activo ============================== */
function ensureActive(routineName) {
  if (!state.active) {
    state.active = { startedAt: new Date().toISOString(), routineName: routineName || null, entries: [] };
  }
  return state.active;
}
function prefillSets(exId, fallback = 3) {
  const last = lastSession(exId);
  if (last) return last.sets.map(s => ({ w: s.w, r: s.r, done: false }));
  return Array.from({ length: fallback }, () => ({ w: '', r: '', done: false }));
}
function addToWorkout(exId) {
  const a = ensureActive();
  if (a.entries.some(en => en.exId === exId)) { toast('Ya está en el entrenamiento'); return; }
  /* el entrenamiento arranca de verdad con el PRIMER ejercicio: si quedó un
     "entrenamiento vacío" abierto de antes, su hora de inicio vieja no vale
     (si no, el reloj decía que llevabas entrenando desde ayer) */
  if (!a.entries.length) a.startedAt = new Date().toISOString();
  a.entries.push({ exId, sets: prefillSets(exId), mode: 'total' });
  save();
  toast('Agregado al entrenamiento');
}

function renderTrain() {
  const root = $('#view-train');
  const a = state.active;

  if (!a || !a.entries.length) {
    const sug = homeSuggestion();
    root.innerHTML = `
      <div class="empty">
        <div class="big">🏋️</div>
        <h2 style="font-size:22px;margin-bottom:6px">Sin entrenamiento activo</h2>
        <p class="muted">Arrancá desde una rutina o agregá ejercicios sueltos.</p>
      </div>
      <button class="btn primary block" id="btnStartEmpty">Empezar entrenamiento vacío</button>
      <div style="height:8px"></div>
      <button class="btn block" id="btnGoRoutines">Elegir una rutina</button>
      ${suggestionHTML(sug)}
    `;
    $('#btnStartEmpty').addEventListener('click', () => { ensureActive(); save(); show('exercises'); toast('Buscá y agregá ejercicios'); });
    $('#btnGoRoutines').addEventListener('click', () => show('routines'));
    $$('#view-train [data-sug]').forEach(c => c.addEventListener('click', () => {
      exFilters.bp = c.dataset.sug; exFilters.q = ''; exFilters.eq = ''; exFilters.target = '';
      show('exercises');
    }));
    $$('#view-train [data-start]').forEach(b => b.addEventListener('click', () => startRoutine(b.dataset.start)));
    return;
  }

  root.innerHTML = `
    <div class="row" style="margin-top:4px">
      <div class="grow">
        <h2 style="font-size:22px">${a.routineName ? esc(a.routineName) : 'Entrenamiento libre'}</h2>
        <div class="muted small" id="woProg"></div>
      </div>
      <button class="btn small" id="btnAddMore">＋ Ejercicio</button>
    </div>
    <div id="wolist" style="margin-top:12px"></div>
    <button class="btn primary block" id="btnFinish" style="margin-top:6px">Terminar y guardar</button>
    <div style="height:8px"></div>
    <button class="btn danger block" id="btnDiscard">Descartar entrenamiento</button>
  `;
  $('#btnAddMore').addEventListener('click', () => openExercisePicker({
    subtitle: 'Se agregan al entrenamiento en curso',
    onPick: id => {
      if (state.active.entries.some(x => x.exId === id)) { toast('Ya está en el entrenamiento'); return; }
      state.active.entries.push({ exId: id, sets: prefillSets(id), mode: 'total' });
      save(); toast('Agregado · podés seguir sumando');
    },
    onDone: () => renderTrain(),
    has: id => state.active.entries.some(x => x.exId === id),
  }));
  $('#btnFinish').addEventListener('click', finishWorkout);
  $('#btnDiscard').addEventListener('click', () => {
    if (confirm('¿Descartar el entrenamiento sin guardar?')) { state.active = null; cancelRest(); save(); renderTrain(); }
  });

  const list = $('#wolist');
  list.innerHTML = a.entries.map((en, i) => workoutExHTML(en, i)).join('');
  a.entries.forEach((en, i) => bindWorkoutEx(en, i));
  updateTrainProgress();
  /* el reloj del entrenamiento se refresca solo cada 30 s mientras mirás esta vista */
  clearInterval(trainTickTimer);
  trainTickTimer = setInterval(() => { if (currentView === 'train') updateTrainProgress(); }, 30000);
}

let trainTickTimer = null;
function updateTrainProgress() {
  const el = $('#woProg');
  const a = state.active;
  if (!el || !a) return;
  const total = a.entries.length;
  const comp = a.entries.filter(en => en.sets.length && en.sets.every(s => s.done)).length;
  const mins = Math.max(0, Math.round((Date.now() - new Date(a.startedAt).getTime()) / 60000));
  const ini = new Date(a.startedAt);
  const hora = ini.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const cuando = localISO(ini) === todayISO() ? hora : `el ${fmtDate(localISO(ini))}`; /* si es de otro día, que se note */
  el.textContent = `✓ ${comp}/${total} ejercicios · ⏱ ${mins} min · empezó ${cuando}`;
}

function workoutExHTML(en, i) {
  const e = EXBYID.get(en.exId);
  if (!e) return `<div class="card wo-ex" data-i="${i}"><div class="muted small">Ejercicio no disponible en el dataset actual. <button class="btn small" data-rm="${i}">Quitar</button></div></div>`;
  const last = lastSession(en.exId);
  const hechas = en.sets.filter(s => s.done).length;
  const completo = en.sets.length > 0 && hechas === en.sets.length;
  return `
  <div class="card wo-ex ${completo ? 'complete' : ''}" data-i="${i}">
    <div class="head">
      ${imgTag(e.image)}
      <div class="grow">
        <div class="name" data-open="${e.id}">${esc(exName(e))}</div>
        <div class="muted small">${esc(eqLabel(e.equipment))} · ${esc(tLabel(e.target))}</div>
      </div>
      <span class="setchip ${completo ? 'full' : ''}" data-chip="${i}">${completo ? '✓ ' : ''}${hechas}/${en.sets.length}</span>
      <button class="btn small" data-swapbtn="${i}" title="Cambiar por otro">⇄</button>
      <button class="setrow-del del" data-rm="${i}" title="Quitar" aria-label="Quitar ejercicio">✕</button>
    </div>
    ${last ? `<div class="lastinfo">Última vez: ${last.sets.map(s => `${esc(s.w || 0)}×${esc(s.r)}`).join(' · ')} (${fmtDate(last.date)}) — kg totales</div>` : ''}
    ${BARBELLS.includes(e.equipment) ? `
    <div class="row" style="margin-bottom:8px">
      <div class="muted small grow">Cargar peso como:</div>
      <div class="modetoggle">
        <button data-mode="${i}:total" class="${en.mode !== 'side' ? 'on' : ''}">Total</button>
        <button data-mode="${i}:side" class="${en.mode === 'side' ? 'on' : ''}">Por lado</button>
      </div>
    </div>` : ''}
    <div class="sets">
      <div class="labels"><span>Serie</span><span>${en.mode === 'side' ? 'Discos por lado (kg)' : 'Peso (kg)'}</span><span>Reps</span><span></span></div>
      ${en.sets.map((s, si) => setRowHTML(i, si, s)).join('')}
    </div>
    <button class="btn small" data-addset="${i}" style="margin-top:8px">＋ Serie</button>
    <div data-plates="${i}"></div>
  </div>`;
}
function setRowHTML(i, si, s) {
  return `
  <div class="setrow">
    <button class="donebtn ${s.done ? 'done' : ''}" data-donebtn="${i}:${si}" title="Marcar serie hecha" aria-label="Marcar serie hecha">${s.done ? '✓' : si + 1}</button>
    <div class="wcell">
      <button class="stepbtn" data-wdec="${i}:${si}" aria-label="Restar peso">−</button>
      <input inputmode="decimal" placeholder="kg" value="${s.w === '' ? '' : s.w}" data-w="${i}:${si}" class="${s.done ? 'done' : ''}">
      <button class="stepbtn" data-winc="${i}:${si}" aria-label="Sumar peso">＋</button>
    </div>
    <input inputmode="numeric" placeholder="reps" value="${s.r === '' ? '' : s.r}" data-r="${i}:${si}" class="${s.done ? 'done' : ''}">
    <button class="del" data-delset="${i}:${si}" aria-label="Borrar serie">✕</button>
  </div>`;
}

/* redibuja SOLO la tarjeta de un ejercicio (no toda la vista):
   sin parpadeos ni recarga de imágenes al tocar botones */
function repaintCard(i) {
  const a = state.active;
  const card = $(`#wolist .wo-ex[data-i="${i}"]`);
  if (!a || !a.entries[i] || !card) { renderTrain(); return; }
  card.outerHTML = workoutExHTML(a.entries[i], i);
  bindWorkoutEx(a.entries[i], i);
  updateTrainProgress();
}

function bindWorkoutEx(en, i) {
  const card = $(`#wolist .wo-ex[data-i="${i}"]`);
  if (!card) return;
  const rm = $(`[data-rm="${i}"]`, card);
  if (rm) rm.addEventListener('click', () => {
    state.active.entries.splice(i, 1); save(); renderTrain();
  });
  const e = EXBYID.get(en.exId);
  if (!e) return; /* tarjeta de "ejercicio no disponible": solo tiene Quitar */

  $('[data-open]', card).addEventListener('click', () => openExercise(en.exId));
  $(`[data-addset="${i}"]`, card).addEventListener('click', () => {
    const prev = en.sets[en.sets.length - 1];
    en.sets.push({ w: prev ? prev.w : '', r: prev ? prev.r : '', done: false });
    save(); repaintCard(i);
  });
  $(`[data-swapbtn="${i}"]`, card).addEventListener('click', () => {
    openExercise(en.exId, {
      swapFor: i,
      onSwap: newId => {
        en.exId = newId;
        en.sets = prefillSets(newId, en.sets.length || 3);
        save(); renderTrain(); toast('Ejercicio cambiado');
      }
    });
  });
  $$('input[data-w], input[data-r]', card).forEach(inp => {
    inp.addEventListener('input', () => {
      const [ii, si] = (inp.dataset.w || inp.dataset.r).split(':').map(Number);
      const set = state.active.entries[ii].sets[si];
      if (inp.dataset.w != null) set.w = numInput(inp.value);
      else set.r = numInput(inp.value, true);
      save();
      if (inp.dataset.w != null) paintPlates(ii);
    });
    inp.addEventListener('focus', () => paintPlates(i, inp.dataset.w ? Number(inp.dataset.w.split(':')[1]) : null));
  });
  $$('[data-winc], [data-wdec]', card).forEach(b => b.addEventListener('click', () => {
    const [ii, si] = (b.dataset.winc || b.dataset.wdec).split(':').map(Number);
    const entry = state.active.entries[ii];
    const set = entry.sets[si];
    const step = entry.mode === 'side' ? 1.25 : 2.5; /* por lado el paso es la mitad: mismo salto real */
    const cur = +set.w || 0;
    set.w = Math.max(0, Math.round((cur + (b.dataset.winc != null ? step : -step)) * 100) / 100);
    const inp = $(`input[data-w="${ii}:${si}"]`, card);
    if (inp) inp.value = set.w;
    save();
    paintPlates(ii, si);
  }));
  $$('[data-donebtn]', card).forEach(b => b.addEventListener('click', () => {
    const [ii, si] = b.dataset.donebtn.split(':').map(Number);
    const en2 = state.active.entries[ii];
    const set = en2.sets[si];
    set.done = !set.done; save();
    /* actualización en el lugar: checkbox, chip del ejercicio y borde, sin redibujar */
    b.textContent = set.done ? '✓' : String(si + 1);
    b.classList.toggle('done', set.done);
    $$('input', b.closest('.setrow')).forEach(x => x.classList.toggle('done', set.done));
    const hechas = en2.sets.filter(s => s.done).length;
    const completo = en2.sets.length > 0 && hechas === en2.sets.length;
    const chip = $(`[data-chip="${ii}"]`);
    if (chip) {
      chip.textContent = `${completo ? '✓ ' : ''}${hechas}/${en2.sets.length}`;
      chip.classList.toggle('full', completo);
    }
    b.closest('.wo-ex').classList.toggle('complete', completo);
    updateTrainProgress();
    if (set.done) {
      /* si con esta serie terminaste TODO el entrenamiento, no hay más descanso que cronometrar */
      const todoHecho = state.active.entries.every(en => en.sets.length && en.sets.every(s => s.done));
      if (todoHecho) cancelRest(); else startRest();
    }
  }));
  $$('[data-mode]', card).forEach(b => b.addEventListener('click', () => {
    const [ii, mode] = b.dataset.mode.split(':');
    const entry = state.active.entries[Number(ii)];
    if ((entry.mode || 'total') === mode) return;
    const bar = state.settings.barWeight || 20;
    entry.sets.forEach(s => {
      const w = +s.w;
      if (!w) return;
      s.w = mode === 'side'
        ? Math.max(0, Math.round((w - bar) / 2 * 100) / 100)   // total -> por lado
        : Math.round((bar + 2 * w) * 100) / 100;               // por lado -> total
    });
    entry.mode = mode;
    save(); repaintCard(Number(ii));
  }));
  $$('[data-delset]', card).forEach(b => b.addEventListener('click', () => {
    const [ii, si] = b.dataset.delset.split(':').map(Number);
    state.active.entries[ii].sets.splice(si, 1); save(); repaintCard(ii);
  }));
  paintPlates(i);
}

/* ---------- firma visual: carga de placas por lado ---------- */
const BARBELLS = ['barbell', 'ez barbell', 'olympic barbell', 'smith machine', 'trap bar'];
const isBarbell = exId => BARBELLS.includes((EXBYID.get(exId) || {}).equipment);
/* peso total real de una serie según el modo de carga del ejercicio */
function totalOf(entry, set) {
  const w = +set.w || 0;
  if (!w) return 0;
  return entry.mode === 'side' ? (state.settings.barWeight || 20) + 2 * w : w;
}
const PLATES = [
  { kg: 25, color: 'var(--plate25)', h: 44, w: 13 },
  { kg: 20, color: 'var(--plate20)', h: 44, w: 12 },
  { kg: 15, color: 'var(--plate15)', h: 40, w: 11 },
  { kg: 10, color: 'var(--plate10)', h: 36, w: 10 },
  { kg: 5, color: 'var(--plate5)', h: 28, w: 9 },
  { kg: 2.5, color: 'var(--plate2)', h: 22, w: 8 },
  { kg: 1.25, color: '#8d939b', h: 18, w: 7 },
];
const MAX_PLATES_SIDE = 12; /* tope de discos dibujados: evita congelar la app con pesos absurdos */
function platesFor(total, bar) {
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const out = [];
  for (const p of PLATES) {
    while (side >= p.kg - 1e-9) {
      if (out.length >= MAX_PLATES_SIDE) return { plates: out, rest: side, overflow: true };
      out.push(p); side -= p.kg;
    }
  }
  return { plates: out, rest: side, overflow: false };
}
function paintPlates(i, focusSet = null) {
  const en = state.active && state.active.entries[i];
  if (!en) return;
  const e = EXBYID.get(en.exId);
  const box = $(`#wolist [data-plates="${i}"]`);
  if (!box) return;
  if (!BARBELLS.includes(e.equipment)) { box.innerHTML = ''; return; }
  const weights = en.sets.map(s => totalOf(en, s)).filter(w => w > 0);
  const w = focusSet != null && en.sets[focusSet] && totalOf(en, en.sets[focusSet]) > 0
    ? totalOf(en, en.sets[focusSet])
    : (weights.length ? Math.max(...weights) : 0);
  const bar = state.settings.barWeight || 20;
  if (!w || w < bar) { box.innerHTML = ''; return; }
  const res = platesFor(w, bar);
  if (!res) { box.innerHTML = ''; return; }
  if (res.overflow) {
    /* peso demasiado alto para dibujar: solo texto (¿te sobró un cero?) */
    box.innerHTML = `<div class="platehint">Total: ${w} kg — demasiado peso para dibujar los discos 😅 (revisá si no te sobró un cero)
      · <a href="#" data-barw style="color:var(--muted)">barra: ${bar} kg</a></div>`;
  } else {
    box.innerHTML = `
      <div class="platebar" aria-hidden="true">
        <div class="bar left"></div>
        ${res.plates.map(p => `<div class="plate" style="background:${p.color};height:${p.h}px;width:${p.w}px"><span>${p.kg}</span></div>`).join('')}
        <div class="bar right" style="flex-grow:1"></div>
      </div>
      <div class="platehint">Total: ${w} kg = barra de ${bar} + ${res.plates.length ? res.plates.map(p => p.kg).join(' + ') + ' por lado' : 'sin discos'}${res.rest > 0.01 ? ` (sobran ${res.rest.toFixed(2)} kg por lado)` : ''}
        · <a href="#" data-barw style="color:var(--muted)">barra: ${bar} kg</a></div>`;
  }
  /* editar el peso de la barra inline, sin prompt() bloqueante */
  $('[data-barw]', box).addEventListener('click', ev => {
    ev.preventDefault();
    const hint = $('.platehint', box);
    hint.innerHTML = `Peso de la barra (kg):
      <input id="barwInp" inputmode="decimal" value="${bar}"
        style="width:64px;background:var(--surface2);border:1px solid var(--line);color:var(--text);border-radius:8px;padding:5px 6px;text-align:center;font-weight:600">
      <button class="btn small" id="barwOk">Listo</button>`;
    const inp = $('#barwInp', box);
    inp.focus(); inp.select();
    const aplicar = () => {
      state.settings.barWeight = parseFloat((inp.value || '').replace(',', '.')) || 20;
      save(); paintPlates(i, focusSet);
    };
    $('#barwOk', box).addEventListener('click', aplicar);
    inp.addEventListener('keydown', k => { if (k.key === 'Enter') aplicar(); });
  });
}

/* ---------- temporizador de descanso ---------- */
let restEndsAt = null, restTimer = null, audioCtx = null;
const fmtSec = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function beep() {
  /* bip corto con WebAudio; el contexto se crea en el gesto del usuario (✓) */
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    [0, 0.28, 0.56].forEach(t0 => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, audioCtx.currentTime + t0);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t0 + 0.22);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(audioCtx.currentTime + t0); o.stop(audioCtx.currentTime + t0 + 0.25);
    });
  } catch (e) { /* sin audio disponible: no pasa nada */ }
}
function startRest() {
  const sec = state.settings.restSec ?? 90;
  if (!sec) return; /* 0 = temporizador desactivado */
  try { /* "despertar" el audio dentro del gesto del usuario para que el bip final suene */
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) {}
  restEndsAt = Date.now() + sec * 1000;
  const el = $('#resttimer');
  el.hidden = false;
  document.body.classList.add('rest-on');
  el.classList.remove('done');
  clearInterval(restTimer);
  restTimer = setInterval(tickRest, 250); /* se calcula por hora de fin: no se desfasa si el celu duerme */
  tickRest();
}
function tickRest() {
  if (!restEndsAt) return;
  const left = Math.ceil((restEndsAt - Date.now()) / 1000);
  if (left <= 0) { finishRest(); return; }
  $('#rtTime').textContent = fmtSec(left);
}
function finishRest() {
  clearInterval(restTimer); restTimer = null; restEndsAt = null;
  const el = $('#resttimer');
  $('#rtTime').textContent = '¡Dale!';
  el.classList.add('done');
  if (navigator.vibrate) navigator.vibrate([200, 120, 200]);
  beep();
  setTimeout(() => { el.hidden = true; el.classList.remove('done'); document.body.classList.remove('rest-on'); }, 3000);
}
function cancelRest() {
  clearInterval(restTimer); restTimer = null; restEndsAt = null;
  $('#resttimer').hidden = true;
  $('#resttimer').classList.remove('done');
  document.body.classList.remove('rest-on');
}
$('#rtSkip').addEventListener('click', cancelRest);
$('#rtPlus').addEventListener('click', () => {
  if (!restEndsAt) return;
  restEndsAt += 30000;
  tickRest();
});

function finishWorkout() {
  const a = state.active;
  /* el ✓ manda: se guarda lo que marcaste como hecho.
     Si quedaron series con datos sin marcar, se pregunta (así no se guardan
     "series fantasma" precargadas de la última sesión que hoy no hiciste) */
  let hechas = 0, sinMarcar = 0;
  for (const en of a.entries) for (const s of en.sets) {
    if ((+s.r || 0) > 0) (s.done ? hechas++ : sinMarcar++);
  }
  if (!hechas && !sinMarcar) { toast('Cargá al menos una serie con repeticiones'); return; }
  let incluirTodo = true;
  if (!hechas) {
    if (!confirm('No marcaste ninguna serie como hecha (✓).\n¿Guardar igual todas las series cargadas?')) return;
  } else if (sinMarcar) {
    incluirTodo = confirm(`Hay ${sinMarcar} serie${sinMarcar > 1 ? 's' : ''} con datos que NO marcaste como hecha${sinMarcar > 1 ? 's' : ''} (✓).\n\nAceptar: guardar todo\nCancelar: guardar SOLO las marcadas ✓`);
  }
  const entries = a.entries
    .map(en => ({
      exId: en.exId,
      sets: en.sets
        .filter(s => (+s.r || 0) > 0 && (incluirTodo || s.done))
        .map(s => ({ w: totalOf(en, s), r: +s.r || 0 })),
    }))
    .filter(en => en.sets.length);
  if (!entries.length) { toast('No quedó ninguna serie para guardar'); return; }
  /* si el entrenamiento cruzó la medianoche, elegís con qué fecha queda */
  let fecha = todayISO();
  const inicio = a.startedAt ? localISO(new Date(a.startedAt)) : fecha;
  if (inicio !== fecha) {
    if (confirm(`Este entrenamiento lo empezaste el ${fmtDate(inicio)} y ya es ${fmtDate(fecha)}.\n\nAceptar: guardarlo con la fecha en que EMPEZASTE\nCancelar: guardarlo con la fecha de hoy`)) fecha = inicio;
  }
  /* 🏆 records personales: se compara contra tu mejor marca ANTES de guardar.
     Solo cuenta si ya habías hecho el ejercicio antes (la primera vez no es "record") */
  const prs = [];
  for (const en of entries) {
    const nuevoMax = Math.max(0, ...en.sets.map(s => +s.w || 0));
    if (nuevoMax <= 0) continue;
    const previo = bestOf(en.exId);
    if (previo > 0 && nuevoMax > previo) prs.push({ exId: en.exId, previo, nuevo: nuevoMax });
  }
  state.logs.push({ id: uid(), date: fecha, routineName: a.routineName, entries });
  state.active = null;
  cancelRest();
  save();
  show('progress');
  if (prs.length) {
    openSheet(`
      <h2 style="text-align:center">🏆 ¡Record${prs.length > 1 ? 's' : ''} personal${prs.length > 1 ? 'es' : ''}!</h2>
      <div class="muted small" style="text-align:center;margin-bottom:12px">Superaste tu mejor marca en ${prs.length > 1 ? `${prs.length} ejercicios` : 'un ejercicio'} 💪</div>
      ${prs.map(p => {
        const e = EXBYID.get(p.exId);
        return `<div class="card" style="border-color:var(--plate15)">
          <div class="row">
            ${e ? imgTag(e.image) : ''}
            <div class="grow">
              <div style="font-weight:700">${esc(e ? exName(e) : 'Ejercicio')}</div>
              <div class="muted small">Nuevo record: <b style="color:var(--plate15)">${p.nuevo} kg</b> · antes ${p.previo} kg</div>
            </div>
            <span style="font-size:22px">🏆</span>
          </div>
        </div>`;
      }).join('')}
      <button class="btn primary block" id="prOk" style="margin-top:8px">¡Seguimos!</button>`);
    $('#prOk').addEventListener('click', () => closeSheet());
  } else {
    toast('Entrenamiento guardado 💪');
  }
}

/* Sugerencia del inicio. Sale de TUS datos, así que cambia sola a medida que entrenás.
   Orden de prioridad:
     1. la rutina (con ejercicios) que hace más tiempo no hacés,
     2. si están todas al día, las 2 zonas más olvidadas, con los días a la vista.
   Si todavía no entrenaste nunca no sugiere nada: sugerir las 6 zonas es no sugerir nada. */
function homeSuggestion() {
  if (!state.logs.length) return null;
  const hoy = new Date(todayISO() + 'T12:00:00');
  const dias = iso => Math.round((hoy - new Date(iso + 'T12:00:00')) / 864e5);

  /* 1) rutinas: sólo las que tienen ejercicios (una rutina vacía no se puede entrenar) */
  const rutinas = state.routines
    .filter(r => r.items.length)
    .map(r => {
      const fechas = state.logs.filter(l => l.routineName === r.name).map(l => l.date).sort();
      return { r, d: fechas.length ? dias(fechas[fechas.length - 1]) : Infinity };
    })
    .sort((a, b) => b.d - a.d);
  if (rutinas.length && rutinas[0].d >= 3) {
    const { r, d } = rutinas[0];
    return {
      tipo: 'rutina', id: r.id,
      texto: d === Infinity ? `Todavía no estrenaste «${r.name}»` : `Hace ${d} días que no hacés «${r.name}»`,
    };
  }

  /* 2) zonas: la última vez que tocaste cada una */
  const ultima = new Map();
  for (const log of state.logs)
    for (const en of log.entries) {
      const e = EXBYID.get(en.exId);
      if (!e) continue;
      const prev = ultima.get(e.body_part);
      if (!prev || log.date > prev) ultima.set(e.body_part, log.date);
    }
  const main = ['chest', 'back', 'shoulders', 'upper arms', 'upper legs', 'waist'];
  const zonas = main
    .map(b => ({ b, d: ultima.has(b) ? dias(ultima.get(b)) : Infinity }))
    .filter(z => z.d >= 7)
    .sort((a, b) => b.d - a.d)
    .slice(0, 2);
  return zonas.length ? { tipo: 'zonas', zonas } : null;
}

/* HTML de la sugerencia (se usa en inicio y en "sin entrenamiento activo") */
function suggestionHTML(sug) {
  if (!sug) return '';
  if (sug.tipo === 'rutina') return `
    <div class="section-title">Sugerido para hoy</div>
    <div class="card sugcard">
      <div class="row">
        <div class="grow">
          <div style="font-weight:700">${esc(sug.texto)}</div>
          <div class="muted small">Hacela hoy y quedás al día</div>
        </div>
        <button class="btn small primary" data-start="${sug.id}">Entrenar</button>
      </div>
    </div>`;
  return `
    <div class="section-title">Sugerido para hoy</div>
    <div class="muted small" style="margin:-4px 2px 8px">Lo que hace más tiempo no trabajás</div>
    <div class="chips">${sug.zonas.map(z => `
      <button class="chip" data-sug="${esc(z.b)}">${esc(bpLabel(z.b))} · ${z.d === Infinity ? 'sin entrenar' : 'hace ' + z.d + ' días'}</button>`).join('')}</div>`;
}


/* ============================== selector de ejercicios ============================== */
/* `has(id)`   (opcional): si el ejercicio ya está en el destino, para no sugerirlo.
   `targets`    (opcional): { rutinas, sel } para agregar a VARIAS rutinas a la vez.
                `sel` es un Set de ids que el picker modifica y el que llama lee. */
function openExercisePicker({ subtitle, onPick, onDone, has, targets }) {
  const multi = !!(targets && targets.rutinas && targets.rutinas.length > 1);
  openSheet(`
    <h2>Agregar ejercicio</h2>
    ${multi ? `
      <div class="muted small" style="margin-bottom:2px">Se agrega a las rutinas marcadas:</div>
      <div class="chips" id="pkdest">${targets.rutinas.map(r => `
        <button class="chip ${targets.sel.has(r.id) ? 'on' : ''}" data-dest="${esc(r.id)}">${esc(r.name)}</button>`).join('')}</div>`
      : (subtitle ? `<div class="muted small">${esc(subtitle)}</div>` : '')}
    <div class="searchbar" style="position:static;padding:10px 0 8px">
      <input id="pkq" type="search" placeholder="Buscar por nombre, músculo o zona…">
    </div>
    <div id="pksug"></div>
    <div class="exlist" id="pklist"></div>
    <div style="height:12px"></div>
    <button class="btn primary block" id="pkDone">Listo</button>`);

  const cardHTML = (e, attr) => `
    <div class="excard" data-${attr}="${e.id}">
      ${imgTag(e.image)}
      <div class="grow"><div class="name">${esc(exName(e))}</div>
      <div class="muted small">${esc(eqLabel(e.equipment))} · ${esc(tLabel(e.target))}</div></div>
      <span class="muted" style="font-size:20px">＋</span>
    </div>`;

  /* sugeridos: mismo rol que el último que tocaste, hecho de otra forma */
  let ultimo = null;
  const paintSug = exId => {
    ultimo = exId;
    const box = $('#pksug');
    const ex = EXBYID.get(exId);
    const sug = ex ? similarTo(ex, { limit: 4, exclude: has || null }) : [];
    if (!sug.length) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <div class="section-title">Similares a ${esc(exName(ex))}</div>
      <div class="muted small" style="margin:-4px 0 6px">Mismo trabajo, de otra forma</div>
      <div class="exlist">${sug.map(e => cardHTML(e, 'sg')).join('')}</div>
      <div style="height:14px"></div>`;
    $$('#pksug [data-sg]').forEach(c => c.addEventListener('click', () => {
      const id = c.dataset.sg;
      onPick(id);
      paintSug(id);
    }));
  };

  const paint = q => {
    const ql = norm((q || '').trim());
    /* EX ya está ordenada: filtrar y cortar alcanza */
    const res = EX.filter(e =>
      !ql || e._n.includes(ql) || e._nes.includes(ql) ||
      e._t.includes(ql) || e._bp.includes(ql) || e._eq.includes(ql)
    ).slice(0, 40);
    $('#pklist').innerHTML = res.map(e => cardHTML(e, 'pk')).join('') ||
      '<div class="muted small">Sin resultados.</div>';
    $$('#pklist [data-pk]').forEach(c => c.addEventListener('click', () => {
      const id = c.dataset.pk;
      onPick(id);
      paintSug(id);
    }));
  };
  if (multi) $('#pkdest').addEventListener('click', ev => {
    const b = ev.target.closest('[data-dest]');
    if (!b) return;
    const id = b.dataset.dest;
    if (targets.sel.has(id)) {
      if (targets.sel.size === 1) { toast('Tiene que quedar al menos una rutina'); return; }
      targets.sel.delete(id);
    } else targets.sel.add(id);
    b.classList.toggle('on', targets.sel.has(id));
    if (ultimo) paintSug(ultimo);   /* cambió el destino: se recalcula qué falta */
  });
  $('#pkq').addEventListener('input', debounce(ev => {
    $('#pksug').innerHTML = '';   /* si buscás algo nuevo, ya sabés lo que querés */
    paint(ev.target.value);
  }, 100));
  $('#pkDone').addEventListener('click', () => { closeSheet(); onDone && onDone(); });
  sheetOnBack = () => { onDone && onDone(); }; /* "atrás" = "Listo": vuelve a la vista que abrió el buscador */
  paint('');
}

/* ============================== rutinas ============================== */
function renderRoutines() {
  const root = $('#view-routines');
  root.innerHTML = `
    <div class="card" style="margin-top:6px">
      <div class="row">
        <input id="newRName" class="grow" placeholder="Nombre de la nueva rutina (ej: Lunes — Pecho)"
          style="background:var(--surface2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:11px 12px;min-width:0">
        <button class="btn primary" id="btnNewRoutine">Crear</button>
      </div>
    </div>
    <div class="section-title">Mis rutinas</div>
    <div id="rlist"></div>`;
  const crear = () => {
    const name = $('#newRName').value.trim();
    if (!name) { toast('Escribí un nombre para la rutina'); return; }
    const r = { id: uid(), name, items: [] };
    state.routines.push(r);
    save(); renderRoutines(); openRoutine(r.id);
  };
  $('#btnNewRoutine').addEventListener('click', crear);
  $('#newRName').addEventListener('keydown', ev => { if (ev.key === 'Enter') crear(); });

  const rl = $('#rlist');
  if (!state.routines.length) {
    rl.innerHTML = `<div class="empty"><div class="big">📋</div>Todavía no tenés rutinas.<br>Poné un nombre arriba y tocá Crear.</div>`;
    return;
  }
  rl.innerHTML = state.routines.map(r => {
    const zonas = [...new Set(r.items.map(it => bpLabel(EXBYID.get(it.exId)?.body_part)))].filter(Boolean);
    return `
    <div class="card routine-item" data-r="${r.id}">
      <div class="row">
        <div class="grow">
          <div style="font-weight:700">${esc(r.name)}</div>
          <div class="muted small">${r.items.length} ejercicios${zonas.length ? ' · ' + esc(zonas.join(', ')) : ''}</div>
        </div>
        <button class="btn small primary" data-start="${r.id}">Entrenar</button>
      </div>
    </div>`;
  }).join('');
  $$('#rlist [data-start]').forEach(b => b.addEventListener('click', ev => {
    ev.stopPropagation(); startRoutine(b.dataset.start);
  }));
  $$('#rlist .routine-item').forEach(c => c.addEventListener('click', () => openRoutine(c.dataset.r)));
}

function openRoutine(rid) {
  const r = state.routines.find(x => x.id === rid);
  if (!r) return;
  const BP_ORDER = ['chest', 'back', 'shoulders', 'upper arms', 'lower arms', 'upper legs', 'lower legs', 'waist', 'cardio', 'neck'];

  openSheet(`
    <div class="row">
      <input id="rnName" class="grow" value="${esc(r.name)}"
        style="background:var(--surface2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:10px 12px;font-weight:700;font-size:18px;min-width:0">
      <button class="btn small" id="rnSave">Guardar</button>
    </div>
    <div class="section-title">Ejercicios · en este orden se entrenan</div>
    <div class="exlist">
      ${r.items.map((it, i) => {
        const e = EXBYID.get(it.exId);
        if (!e) return '';
        return `<div class="excard" style="cursor:default">
          ${imgTag(e.image)}
          <div class="grow" data-idx="${i}" style="cursor:pointer">
            <div class="name">${esc(exName(e))}</div>
            <div style="margin-top:2px"><span class="tag t ${bpClass(e.body_part)}">${esc(bpLabel(e.body_part))}</span>
            <span class="tag">${esc(tLabel(e.target))}</span></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:2px">
            <button class="del" data-up="${i}" ${i === 0 ? 'disabled style="opacity:.25"' : ''} aria-label="Subir">▲</button>
            <button class="del" data-down="${i}" ${i === r.items.length - 1 ? 'disabled style="opacity:.25"' : ''} aria-label="Bajar">▼</button>
          </div>
          <button class="del" data-rmitem="${i}" aria-label="Quitar">✕</button>
        </div>`;
      }).join('') || '<div class="muted small">Sin ejercicios todavía. Agregá el primero acá abajo.</div>'}
    </div>
    <div style="height:10px"></div>
    <div class="row">
      <button class="btn grow" id="rAddEx">＋ Agregar ejercicio</button>
      ${r.items.length > 1 ? '<button class="btn grow" id="rSort">Agrupar por músculo</button>' : ''}
    </div>
    <div style="height:8px"></div>
    <button class="btn primary block" id="rStart">Entrenar esta rutina</button>
    <div style="height:8px"></div>
    <button class="btn danger block" id="rDelete">Eliminar rutina</button>`);

  $('#rnSave').addEventListener('click', () => {
    const name = $('#rnName').value.trim();
    if (name) { r.name = name; save(); syncActiveWithRoutine(r); toast('Nombre guardado'); renderRoutines(); }
  });
  $('#rStart').addEventListener('click', () => { closeSheet(); startRoutine(rid); });
  $('#rDelete').addEventListener('click', () => {
    if (confirm(`¿Eliminar la rutina "${r.name}"?`)) {
      state.routines = state.routines.filter(x => x.id !== rid);
      if (state.active && state.active.routineId === rid) state.active.routineId = null; /* sigue como entrenamiento suelto */
      save(); closeSheet(); renderRoutines();
    }
  });
  $('#rAddEx').addEventListener('click', () => {
    /* destinos: arranca sólo con la rutina que estás editando; podés marcar más */
    const sel = new Set([rid]);
    const rutinaDe = id => state.routines.find(x => x.id === id);
    const enTodas = exId => [...sel].every(id => {
      const rr = rutinaDe(id);
      return rr && rr.items.some(it => it.exId === exId);
    });
    openExercisePicker({
      subtitle: `Rutina: ${r.name}`,
      targets: { rutinas: state.routines, sel },
      onPick: exId => {
        const nuevas = [];
        sel.forEach(id => {
          const rr = rutinaDe(id);
          if (!rr || rr.items.some(it => it.exId === exId)) return;
          rr.items.push({ exId });
          syncActiveWithRoutine(rr);   /* si esa rutina está en curso, se actualiza sola */
          nuevas.push(rr.name);
        });
        if (!nuevas.length) { toast(sel.size > 1 ? 'Ya está en esas rutinas' : 'Ya está en la rutina'); return; }
        save();
        toast(nuevas.length === 1 ? `Agregado a «${nuevas[0]}»`
            : nuevas.length === 2 ? `Agregado a «${nuevas[0]}» y «${nuevas[1]}»`
            : `Agregado a ${nuevas.length} rutinas`);
      },
      onDone: () => openRoutine(rid),
      has: enTodas,
    });
  });
  const sortBtn = $('#rSort');
  if (sortBtn) sortBtn.addEventListener('click', () => {
    r.items.sort((a, b) => {
      const ea = EXBYID.get(a.exId), eb = EXBYID.get(b.exId);
      const d = BP_ORDER.indexOf(ea.body_part) - BP_ORDER.indexOf(eb.body_part);
      return d !== 0 ? d : ea.target.localeCompare(eb.target);
    });
    save(); syncActiveWithRoutine(r); openRoutine(rid); toast('Ordenado por grupo muscular');
  });
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= r.items.length) return;
    [r.items[i], r.items[j]] = [r.items[j], r.items[i]];
    save(); syncActiveWithRoutine(r); openRoutine(rid);
  };
  $$('#sheet [data-up]').forEach(b => b.addEventListener('click', () => move(Number(b.dataset.up), -1)));
  $$('#sheet [data-down]').forEach(b => b.addEventListener('click', () => move(Number(b.dataset.down), 1)));
  $$('#sheet [data-rmitem]').forEach(b => b.addEventListener('click', () => {
    r.items.splice(Number(b.dataset.rmitem), 1); save(); syncActiveWithRoutine(r); openRoutine(rid);
  }));
  $$('#sheet [data-idx]').forEach(c => c.addEventListener('click', () => {
    openExercise(r.items[Number(c.dataset.idx)].exId);
  }));
}

function startRoutine(rid) {
  const r = state.routines.find(x => x.id === rid);
  if (!r || !r.items.length) { toast('La rutina está vacía'); return; }
  if (state.active && state.active.entries.length && !confirm('Ya hay un entrenamiento activo. ¿Reemplazarlo?')) return;
  state.active = {
    startedAt: new Date().toISOString(),
    routineName: r.name,
    routineId: r.id, /* vínculo con la rutina: si la editás, el entrenamiento se actualiza */
    entries: r.items.map(it => ({ exId: it.exId, sets: prefillSets(it.exId), mode: 'total' })),
  };
  save(); show('train');
}

/* si hay un entrenamiento en curso que salió de esta rutina, se sincroniza con ella:
   - se respeta el orden de la rutina
   - los ejercicios que siguen en la rutina conservan lo que ya cargaste
   - los quitados de la rutina desaparecen, SALVO que ya tengan series hechas ✓
     (el trabajo hecho nunca se borra solo) */
function syncActiveWithRoutine(r) {
  const a = state.active;
  if (!a || a.routineId !== r.id) return;
  const previas = new Map(a.entries.map(en => [en.exId, en]));
  const enRutina = new Set(r.items.map(it => it.exId));
  a.entries = [
    ...r.items.map(it => previas.get(it.exId) || { exId: it.exId, sets: prefillSets(it.exId), mode: 'total' }),
    ...a.entries.filter(en => !enRutina.has(en.exId) && en.sets.some(s => s.done)),
  ];
  a.routineName = r.name;
  save();
  if (currentView === 'train') renderTrain();
  if (currentView === 'home') renderHome();
}

function pickRoutineFor(exId) {
  const e = EXBYID.get(exId);
  openSheet(`
    <h2>Agregar a rutina</h2>
    <div class="muted small">${esc(exName(e))}</div>
    <div style="height:10px"></div>
    ${state.routines.map(r => `
      <div class="card routine-item" data-pick="${r.id}">
        <div class="row"><div class="grow"><b>${esc(r.name)}</b>
        <div class="muted small">${r.items.length} ejercicios</div></div>
        <span class="muted" style="font-size:20px">＋</span></div>
      </div>`).join('') || '<div class="muted small">Todavía no tenés rutinas: creá la primera acá abajo.</div>'}
    <div class="section-title">O crear una nueva</div>
    <div class="row">
      <input id="nrName" class="grow" placeholder="Ej: Lunes — Pecho y tríceps"
        style="background:var(--surface2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:11px 12px;min-width:0">
      <button class="btn" id="nrCreate">Crear y agregar</button>
    </div>`);
  const agregar = rid => {
    const r = state.routines.find(x => x.id === rid);
    if (!r) return;
    if (r.items.some(it => it.exId === exId)) { toast('Ya estaba en esa rutina'); closeSheet(); return; }
    r.items.push({ exId });
    save(); syncActiveWithRoutine(r); closeSheet(); toast(`Agregado a "${r.name}"`);
  };
  $$('#sheet [data-pick]').forEach(c => c.addEventListener('click', () => agregar(c.dataset.pick)));
  $('#nrCreate').addEventListener('click', () => {
    const name = $('#nrName').value.trim();
    if (!name) { toast('Escribí un nombre'); return; }
    const r = { id: uid(), name, items: [] };
    state.routines.push(r);
    agregar(r.id);
  });
}

/* ============================== progreso ============================== */
function renderProgress() {
  const root = $('#view-progress');
  const logs = [...state.logs].sort((a, b) => b.date.localeCompare(a.date));
  const weekCut = mondayISO();
  const weekLogs = logs.filter(l => l.date >= weekCut);
  const weekVol = weekLogs.reduce((a, l) => a + l.entries.reduce((x, en) => x + volume(en.sets), 0), 0);

  const trained = new Map(); // exId -> sessions
  for (const l of state.logs) for (const en of l.entries) {
    if (!trained.has(en.exId)) trained.set(en.exId, 0);
    trained.set(en.exId, trained.get(en.exId) + 1);
  }
  const topEx = [...trained.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);

  root.innerHTML = `
    <div class="statgrid" style="margin-top:8px">
      <div class="stat"><div class="v">${weekLogs.length}</div><div class="l">Entrenos<br>esta semana</div></div>
      <div class="stat"><div class="v">${Math.round(weekVol).toLocaleString('es-AR')}</div><div class="l">kg movidos<br>esta semana</div></div>
      <div class="stat"><div class="v">${logs.length}</div><div class="l">Entrenos<br>totales</div></div>
    </div>
    ${topEx.length ? `<div class="section-title">Progreso por ejercicio</div>
      <div class="exlist">${topEx.map(([id, n]) => {
        const e = EXBYID.get(id); if (!e) return '';
        return `<div class="excard" data-prog="${id}">
          ${imgTag(e.image)}
          <div class="grow"><div class="name">${esc(exName(e))}</div>
          <div class="muted small">${n} sesiones · mejor: ${bestOf(id)} kg</div></div>
          <span class="muted">›</span></div>`;
      }).join('')}</div>` : ''}
    <div class="section-title">Historial</div>
    <div id="histlist">${logs.map(l => `
      <div class="card histitem" data-log="${l.id}">
        <div class="row">
          <div class="grow">
            <div class="date">${esc(fmtDate(l.date))}${l.routineName ? ` · ${esc(l.routineName)}` : ''}</div>
            <div class="muted small">${l.entries.length} ejercicios · ${Math.round(l.entries.reduce((a, en) => a + volume(en.sets), 0)).toLocaleString('es-AR')} kg de volumen</div>
          </div>
          <span class="muted">›</span>
        </div>
      </div>`).join('') || '<div class="empty"><div class="big">📈</div>Cuando guardes tu primer entrenamiento, acá vas a ver tu progreso.</div>'}
    </div>`;

  $$('#view-progress [data-prog]').forEach(c => c.addEventListener('click', () => openProgressFor(c.dataset.prog)));
  $$('#histlist .histitem').forEach(c => c.addEventListener('click', () => openLog(c.dataset.log)));
}
function bestOf(exId) {
  let best = 0;
  for (const s of sessionsOf(exId)) best = Math.max(best, maxW(s.sets));
  return best;
}

function openProgressFor(exId) {
  const e = EXBYID.get(exId);
  if (!e) return;
  const sessions = sessionsOf(exId);
  const ptsMax = sessions.map(s => ({ x: s.date, y: maxW(s.sets) }));
  const ptsVol = sessions.map(s => ({ x: s.date, y: volume(s.sets) }));
  const record = Math.max(0, ...ptsMax.map(p => p.y));
  const recordFecha = record > 0 ? (ptsMax.find(p => p.y === record) || {}).x : null;
  openSheet(`
    <h2>${esc(exName(e))}</h2>
    <div class="muted small">${sessions.length} sesiones registradas${record > 0 ? ` · 🏆 mejor marca: <b style="color:var(--plate15)">${record} kg</b> (${esc(fmtDate(recordFecha))})` : ''}</div>
    <div class="section-title">Peso máximo por sesión (kg)</div>
    <div class="chartbox">${svgLineChart(ptsMax, 'var(--accent)')}</div>
    <div class="section-title">Volumen por sesión (kg totales)</div>
    <div class="chartbox">${svgLineChart(ptsVol, 'var(--plate15)')}</div>
    <div class="section-title">Detalle</div>
    ${[...sessions].reverse().map(s => `
      <div class="card"><div class="row">
        <div class="grow"><b>${esc(fmtDate(s.date))}</b>${record > 0 && maxW(s.sets) === record ? ' 🏆' : ''}
        <div class="muted small">${s.sets.map(x => `${esc(x.w || 0)}×${esc(x.r)}`).join(' · ')}</div></div>
        <div class="muted small">máx ${maxW(s.sets)} kg</div>
      </div></div>`).join('')}
  `);
}

function svgLineChart(pts, color) {
  if (!pts.length) return '<div class="muted small">Sin datos todavía.</div>';
  const W = 340, H = 150, P = 28;
  const ys = pts.map(p => p.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min = Math.max(0, min - 5); max = max + 5; }
  const X = i => pts.length === 1 ? W / 2 : P + i * (W - 2 * P) / (pts.length - 1);
  const Y = v => H - P - (v - min) * (H - 2 * P) / (max - min);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de progreso">
    <line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="var(--line)"/>
    <text x="${P - 4}" y="${Y(max) + 4}" fill="var(--muted)" font-size="10" text-anchor="end">${max}</text>
    <text x="${P - 4}" y="${Y(min) + 4}" fill="var(--muted)" font-size="10" text-anchor="end">${min}</text>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.4" fill="${color}"/>`).join('')}
    <text x="${P}" y="${H - 8}" fill="var(--muted)" font-size="10">${fmtDate(pts[0].x)}</text>
    <text x="${W - P}" y="${H - 8}" fill="var(--muted)" font-size="10" text-anchor="end">${fmtDate(pts[pts.length - 1].x)}</text>
  </svg>`;
}

function openLog(logId) {
  const l = state.logs.find(x => x.id === logId);
  if (!l) return;
  openSheet(`
    <h2>${esc(fmtDate(l.date))}</h2>
    <div class="muted small">${l.routineName ? esc(l.routineName) + ' · ' : ''}${l.entries.length} ejercicios</div>
    <div style="height:10px"></div>
    ${l.entries.map(en => {
      const e = EXBYID.get(en.exId);
      if (!e) return `<div class="card"><div class="muted small">Ejercicio no disponible · ${en.sets.map(s => `${esc(s.w || 0)}kg × ${esc(s.r)}`).join(' · ')}</div></div>`;
      return `<div class="card"><div class="row">
        ${imgTag(e.image)}
        <div class="grow"><div style="font-weight:700">${esc(exName(e))}</div>
        <div class="muted small">${en.sets.map(s => `${esc(s.w || 0)}kg × ${esc(s.r)}`).join(' · ')}</div></div>
      </div></div>`;
    }).join('')}
    <div class="row" style="margin-top:8px">
      <button class="btn grow" id="logEdit">✏ Editar</button>
      <button class="btn danger grow" id="logDel">Eliminar</button>
    </div>`);
  $('#logEdit').addEventListener('click', () => openLogEdit(logId));
  $('#logDel').addEventListener('click', () => {
    if (confirm('¿Eliminar este entrenamiento del historial?')) {
      state.logs = state.logs.filter(x => x.id !== logId);
      save(); closeSheet(); renderProgress();
    }
  });
}

/* editar un entrenamiento guardado: fecha, nombre, series y ejercicios.
   Se trabaja sobre un borrador; nada se toca hasta "Guardar cambios". */
const inputCss = 'background:var(--surface2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:10px 12px;min-width:0';
function openLogEdit(logId, draft) {
  const orig = state.logs.find(x => x.id === logId);
  if (!orig) return;
  draft = draft || JSON.parse(JSON.stringify(orig));

  openSheet(`
    <h2>Editar entrenamiento</h2>
    <div class="section-title">Fecha</div>
    <input type="date" id="edDate" value="${esc(draft.date)}" max="${todayISO()}" style="${inputCss};color-scheme:dark;width:100%">
    <div class="section-title">Nombre (opcional)</div>
    <input id="edName" value="${esc(draft.routineName || '')}" placeholder="Ej: Lunes — Pecho" style="${inputCss};width:100%">
    <div class="section-title">Series · kg totales × reps</div>
    ${draft.entries.map((en, i) => {
      const e = EXBYID.get(en.exId);
      return `
      <div class="card">
        <div class="row" style="margin-bottom:8px">
          <div class="grow" style="font-weight:700">${esc(e ? exName(e) : 'Ejercicio no disponible')}</div>
          <button class="del" data-edrm="${i}" aria-label="Quitar ejercicio">✕</button>
        </div>
        <div class="sets">
          <div class="labels" style="grid-template-columns:28px 1fr 1fr 34px"><span>Serie</span><span>Peso (kg)</span><span>Reps</span><span></span></div>
          ${en.sets.map((s, si) => `
          <div class="setrow" style="grid-template-columns:28px 1fr 1fr 34px">
            <span class="n">${si + 1}</span>
            <input inputmode="decimal" value="${s.w ?? ''}" data-edw="${i}:${si}">
            <input inputmode="numeric" value="${s.r ?? ''}" data-edr="${i}:${si}">
            <button class="del" data-eddel="${i}:${si}" aria-label="Borrar serie">✕</button>
          </div>`).join('')}
        </div>
        <button class="btn small" data-edadd="${i}" style="margin-top:8px">＋ Serie</button>
      </div>`;
    }).join('')}
    <button class="btn block" id="edAddEx">＋ Agregar ejercicio olvidado</button>
    <div style="height:10px"></div>
    <button class="btn primary block" id="edSave">Guardar cambios</button>
    <div style="height:8px"></div>
    <button class="btn ghost block" id="edCancel">Cancelar</button>`);

  sheetOnBack = () => openLog(logId); /* "atrás" = Cancelar: vuelve al detalle */
  /* los inputs actualizan el borrador al tipear (así nada se pierde al redibujar) */
  $('#edDate').addEventListener('input', ev => { draft.date = ev.target.value || draft.date; });
  $('#edName').addEventListener('input', ev => { draft.routineName = ev.target.value; });
  $$('#sheet [data-edw], #sheet [data-edr]').forEach(inp => inp.addEventListener('input', () => {
    const [i, si] = (inp.dataset.edw || inp.dataset.edr).split(':').map(Number);
    const s = draft.entries[i].sets[si];
    if (inp.dataset.edw != null) s.w = numInput(inp.value);
    else s.r = numInput(inp.value, true);
  }));
  $$('#sheet [data-eddel]').forEach(b => b.addEventListener('click', () => {
    const [i, si] = b.dataset.eddel.split(':').map(Number);
    draft.entries[i].sets.splice(si, 1);
    openLogEdit(logId, draft);
  }));
  $$('#sheet [data-edadd]').forEach(b => b.addEventListener('click', () => {
    const sets = draft.entries[Number(b.dataset.edadd)].sets;
    const prev = sets[sets.length - 1];
    sets.push({ w: prev ? prev.w : '', r: prev ? prev.r : '' });
    openLogEdit(logId, draft);
  }));
  $$('#sheet [data-edrm]').forEach(b => b.addEventListener('click', () => {
    draft.entries.splice(Number(b.dataset.edrm), 1);
    openLogEdit(logId, draft);
  }));
  $('#edAddEx').addEventListener('click', () => openExercisePicker({
    subtitle: 'Se agrega al entrenamiento que estás editando',
    onPick: id => {
      if (draft.entries.some(en => en.exId === id)) { toast('Ya está en este entrenamiento'); return; }
      draft.entries.push({ exId: id, sets: [{ w: '', r: '' }] });
      toast('Agregado · tocá Listo para volver');
    },
    onDone: () => openLogEdit(logId, draft),
    has: id => draft.entries.some(en => en.exId === id),
  }));
  $('#edCancel').addEventListener('click', () => openLog(logId));
  $('#edSave').addEventListener('click', () => {
    /* limpieza: series sin reps afuera, ejercicios sin series afuera */
    const entries = draft.entries
      .map(en => ({
        exId: en.exId,
        sets: en.sets.filter(s => (+s.r || 0) > 0).map(s => ({ w: +s.w || 0, r: +s.r || 0 })),
      }))
      .filter(en => en.sets.length);
    if (!entries.length) { toast('No quedó ninguna serie: usá Eliminar si querés borrar el registro'); return; }
    /* fecha: formato válido, existente en el calendario y nunca futura */
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || isNaN(new Date(draft.date + 'T12:00:00').getTime())) {
      toast('La fecha no es válida'); return;
    }
    if (draft.date > todayISO()) { toast('La fecha no puede ser futura'); return; }
    orig.date = draft.date;
    orig.routineName = (draft.routineName || '').trim() || null;
    orig.entries = entries;
    save(); closeSheet(); renderProgress(); toast('Cambios guardados ✔');
  });
}

/* ============================== respaldo y menú ============================== */
function exportBackup() {
  flushSave();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gympress-respaldo-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Respaldo descargado');
}

function openMenu() {
  openSheet(`
    <h2>Menú</h2>
    <div class="section-title">Respaldo de tus datos</div>
    <div class="muted small" style="margin-bottom:10px">Tus rutinas e historial viven <b>solo en este dispositivo</b>. Exportá un respaldo cada tanto por las dudas, o para pasar tus datos a otro celu o compu.</div>
    <div class="row">
      <button class="btn grow" id="mExport">⬇ Exportar respaldo</button>
      <button class="btn grow" id="mImport">⬆ Importar respaldo</button>
    </div>
    <div class="section-title">Descanso entre series</div>
    <div class="row">
      <div class="muted small grow">Segundos de descanso al marcar una serie ✓ (0 = desactivado)</div>
      <input id="mRest" inputmode="numeric" value="${state.settings.restSec ?? 90}"
        style="width:70px;background:var(--surface2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:9px 8px;text-align:center;font-weight:600">
      <button class="btn small" id="mRestOk">Guardar</button>
    </div>
    <div class="section-title">Barra</div>
    <div class="row">
      <div class="muted small grow">Peso de la barra para el cálculo de discos por lado</div>
      <input id="mBarW" inputmode="decimal" value="${state.settings.barWeight || 20}"
        style="width:70px;background:var(--surface2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:9px 8px;text-align:center;font-weight:600">
      <button class="btn small" id="mBarOk">Guardar</button>
    </div>
    <div class="section-title">Acerca de la app</div>
    <div class="card">
      <div class="muted small" id="mInfo">Cargando…</div>
      <button class="btn small block" id="mUpd" style="margin-top:10px">🔄 Buscar actualización</button>
    </div>
    <div class="attr" style="margin-top:18px">GymPress · Datos de ejercicios: hasaneyldrm/exercises-dataset · Media © Gym visual — gymvisual.com</div>
  `);
  /* diagnóstico: versión corriendo, caché del service worker, modo e instalación.
     Con esto se ve en el celular qué versión está activa de verdad. */
  (async () => {
    const el = $('#mInfo');
    if (!el) return;
    const lineas = [`Código: <b>${APP_VERSION}</b>`];
    try {
      const keys = await caches.keys();
      if (keys.length) lineas.push(`Caché offline: <b>${keys.map(esc).join(', ')}</b>`);
    } catch (e) {}
    lineas.push(`Abierta como: <b>${enAppInstalada() ? 'app instalada' : 'pestaña del navegador'}</b>`);
    lineas.push(`Instalación recordada: <b>${recordadaInstalada() ? 'sí' : 'no'}</b>`);
    if (navigator.getInstalledRelatedApps) {
      try {
        const apps = await navigator.getInstalledRelatedApps();
        lineas.push(`El navegador la ve instalada: <b>${apps.length ? 'sí' : 'no'}</b>`);
      } catch (e) {}
    }
    el.innerHTML = lineas.join('<br>');
  })();
  $('#mUpd').addEventListener('click', async () => {
    toast('Buscando actualización…');
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.update()));
    } catch (e) {}
    setTimeout(() => location.reload(), 900); /* recarga: si había versión nueva, entra ahora */
  });
  $('#mExport').addEventListener('click', () => { exportBackup(); closeSheet(); });
  $('#mImport').addEventListener('click', () => { closeSheet(); $('#fileImport').click(); });
  $('#mRestOk').addEventListener('click', () => {
    const v = parseInt($('#mRest').value, 10);
    state.settings.restSec = isNaN(v) || v < 0 ? 90 : v;
    save(); toast(state.settings.restSec ? `Descanso: ${state.settings.restSec} s` : 'Descanso desactivado');
  });
  $('#mBarOk').addEventListener('click', () => {
    state.settings.barWeight = parseFloat(($('#mBarW').value || '').replace(',', '.')) || 20;
    save(); toast(`Barra: ${state.settings.barWeight} kg`);
  });
}
$('#btnMenu').addEventListener('click', openMenu);
$('#fileImport').addEventListener('change', async ev => {
  const f = ev.target.files[0];
  if (!f) return;
  try {
    if (f.size > 20 * 1024 * 1024) throw new Error('demasiado grande');
    const data = JSON.parse(await f.text());
    /* un respaldo de verdad tiene estas dos listas; cualquier otra cosa se rechaza */
    if (!Array.isArray(data.routines) || !Array.isArray(data.logs)) throw new Error('formato');
    if (!confirm('Esto reemplaza tus datos actuales por los del respaldo. ¿Continuar?')) return;
    state = sanitizeState(data);   /* nunca se confía en el archivo: se reconstruye entero */
    save(); render(currentView); toast('Respaldo importado');
  } catch { toast('El archivo no es un respaldo válido'); }
  ev.target.value = '';
});

/* ============================== instalar como app ============================== */
/* El botón sólo tiene sentido si la app NO está instalada. Tres defensas:
   1. dentro de la app instalada (standalone) no se muestra NUNCA;
   2. cuando el navegador avisa que se instaló, queda RECORDADO (clave aparte,
      no toca gympress.v1) y el botón no vuelve a aparecer en visitas siguientes;
   3. en Chrome/Android se verifica con getInstalledRelatedApps() (por si se
      desinstaló: ahí el botón vuelve). En Safari de iPhone no existe forma de
      saberlo desde el navegador, así que ahí el botón se muestra igual. */
const INSTALL_KEY = 'gympress.instalada';
let installEvt = null;
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && 'ontouchend' in document); /* iPad moderno se presenta como Mac */
const enAppInstalada = () =>
  (window.matchMedia ? window.matchMedia('(display-mode: standalone)').matches : false) || navigator.standalone === true;
/* '1' = detectada automáticamente · '2' = el usuario dijo "ya la tengo" (manda sobre todo) */
const recordadaInstalada = () => { try { return +localStorage.getItem(INSTALL_KEY) >= 1; } catch (e) { return false; } };
const instaladaManual = () => { try { return localStorage.getItem(INSTALL_KEY) === '2'; } catch (e) { return false; } };
const marcarInstalada = si => { try { localStorage.setItem(INSTALL_KEY, si ? '1' : '0'); } catch (e) {} };
const marcarInstaladaManual = () => { try { localStorage.setItem(INSTALL_KEY, '2'); } catch (e) {} };
const pintarBtnInstall = visible => { const b = $('#btnInstall'); if (b) b.hidden = !visible; };

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvt = e;
  if (enAppInstalada() || recordadaInstalada()) return; /* ya la tiene: no molestar */
  pintarBtnInstall(true);
});
window.addEventListener('appinstalled', () => {
  marcarInstalada(true);
  pintarBtnInstall(false);
  toast('¡App instalada! 🎉');
});
$('#btnInstall').addEventListener('click', async () => {
  if (installEvt) { /* el navegador ofrece el cartel nativo: es el mejor camino */
    installEvt.prompt();
    await installEvt.userChoice;
    installEvt = null;
    return;
  }
  /* sin cartel nativo: instrucciones + salida manual definitiva */
  const pasos = esIOS
    ? `<ol class="steps">
        <li>Tocá el botón <b>Compartir</b> de Safari (el cuadradito con la flecha ↑).</li>
        <li>Bajá y elegí <b>«Agregar a pantalla de inicio»</b>.</li>
        <li>Tocá <b>«Agregar»</b>. Queda con su ícono como cualquier app 🏋️</li>
      </ol>`
    : `<div class="muted small" style="margin:6px 0 2px">Abrí el menú del navegador (⋮) y elegí <b>«Agregar a pantalla de inicio»</b> o <b>«Instalar app»</b>.<br><br>Ojo: el navegador solo ofrece instalar cuando el sitio corre con HTTPS (como en Vercel) o en localhost.</div>`;
  openSheet(`
    <h2>Instalar GymPress</h2>
    ${pasos}
    <button class="btn primary block" id="instOk" style="margin-top:10px">Entendido</button>
    <div style="height:8px"></div>
    <button class="btn ghost block" id="instYa">✓ Ya la tengo instalada — no mostrar más</button>`);
  $('#instOk').addEventListener('click', () => closeSheet());
  $('#instYa').addEventListener('click', () => {
    marcarInstaladaManual();
    pintarBtnInstall(false);
    closeSheet();
    toast('Listo: no te lo muestro más en este navegador');
  });
});
(async function initInstall() {
  if (enAppInstalada()) { marcarInstalada(true); return; } /* estás DENTRO de la app: botón jamás */
  /* Chrome/Android puede confirmar la instalación (necesita related_applications
     en el manifest). Si se desinstaló, esto limpia el recuerdo y el botón vuelve.
     EXCEPCIÓN: si vos dijiste "ya la tengo", tu palabra manda sobre el detector. */
  if (navigator.getInstalledRelatedApps) {
    try {
      const apps = await navigator.getInstalledRelatedApps();
      if (apps.length) marcarInstalada(true);
      else if (!instaladaManual()) marcarInstalada(false);
    } catch (e) { /* sin permiso o sin soporte: se usa lo recordado */ }
  }
  if (recordadaInstalada()) { pintarBtnInstall(false); return; }
  /* Safari de iPhone nunca dispara beforeinstallprompt: el botón se muestra
     igual en iOS para que las instrucciones existan. En el resto, si el aviso
     del navegador llegó antes que esta verificación, ahora sí se muestra. */
  if (esIOS || installEvt) pintarBtnInstall(true);
})();

/* ============================== init ============================== */
(async function init() {
  try {
    await loadData();
  } catch (e) {
    document.body.insertAdjacentHTML('afterbegin',
      `<div class="card" style="margin:14px;border-color:var(--accent)">No pude cargar los datos de ejercicios. Si estás sin conexión, probá de nuevo con internet (después queda guardado para usar offline). Si estás desarrollando, abrí la app con Live Server y verificá que exista <b>data/exercises.es.json</b>.</div>`);
    return;
  }
  /* migración: entrenamientos empezados antes del vínculo con rutinas
     se adoptan por nombre y se sincronizan una vez */
  if (state.active && !state.active.routineId && state.active.routineName) {
    const r = state.routines.find(x => x.name === state.active.routineName);
    if (r) { state.active.routineId = r.id; syncActiveWithRoutine(r); }
  }
  show('home');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();