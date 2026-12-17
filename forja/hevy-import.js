// Importa el CSV de entrenos que exporta Hevy (Perfil → Ajustes → Export & Import Data → Export Data).
// Formato: una fila por serie con las columnas
// title, start_time, end_time, description, exercise_title, superset_id, exercise_notes,
// set_index, set_type, weight_kg (o weight_lbs), reps, distance_km, duration_seconds, rpe.

// ---------- CSV ----------
export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// ---------- Fechas ("22 Dec 2025, 08:00", también en español o ISO) ----------
const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
  ene: 0, abr: 3, ago: 7, dic: 11,
};
export function parseHevyDate(s) {
  s = String(s || '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{1,2})\s+([A-Za-zé.]+)\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?m\.?)?$/i);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase().replace(/\./g, '').slice(0, 4)] ?? MONTHS[m[2].toLowerCase().slice(0, 3)];
    if (mon == null) return null;
    let h = Number(m[4]);
    if (m[7]) { const pm = /^p/i.test(m[7]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    return new Date(Number(m[3]), mon, Number(m[1]), h, Number(m[5]), Number(m[6] || 0)).getTime();
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime();
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

// ---------- Equivalencias de ejercicios ----------
const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();

// nombre base (sin el material entre paréntesis) → id de Forja; o un objeto por material.
const MAP = {
  'bench press': { barbell: 'press-banca', dumbbell: 'press-banca-mancuernas', 'smith machine': 'press-banca-multipower', _: 'press-banca' },
  'incline bench press': { barbell: 'press-inclinado-barra', dumbbell: 'press-inclinado-mancuernas', 'smith machine': 'ek-0081', _: 'press-inclinado-barra' },
  'decline bench press': { barbell: 'press-declinado-barra', dumbbell: 'ek-0052', _: 'press-declinado-barra' },
  'close grip bench press': { 'smith machine': 'ek-0195', _: 'press-cerrado' },
  'chest press': 'press-pecho-maquina',
  'incline chest press': 'press-pecho-maquina',
  'chest fly': { cable: 'ek-0057', _: 'aperturas-mancuernas' },
  'incline chest fly': { cable: 'ek-0060', _: 'ek-0062' },
  'cable fly crossovers': 'cruces-polea',
  'cable crossover': 'cruces-polea',
  'butterfly': 'contractor-pecho',
  'pec deck': 'contractor-pecho',
  'chest dip': 'fondos-paralelas',
  'push up': 'flexiones',
  'pushup': 'flexiones',
  'diamond push up': 'ek-0188',
  'pull up': 'dominadas',
  'wide pull up': 'ek-0091',
  'chin up': 'dominadas-supinas',
  'lat pulldown': 'jalon-pecho',
  'lat pulldown - close grip': 'jalon-estrecho',
  'close grip lat pulldown': 'jalon-estrecho',
  'reverse grip lat pulldown': 'ek-0093',
  'bent over row': { barbell: 'remo-barra', dumbbell: 'remo-mancuerna', _: 'remo-barra' },
  'pendlay row': 'remo-barra',
  'dumbbell row': 'remo-mancuerna',
  'single arm dumbbell row': 'remo-mancuerna',
  'seated row': { machine: 'remo-maquina', cable: 'remo-polea-baja', _: 'remo-maquina' },
  'seated cable row': 'remo-polea-baja',
  'seated cable row - v grip': 'remo-polea-baja',
  't bar row': 'remo-t',
  'inverted row': 'ek-0086',
  'deadlift': { barbell: 'peso-muerto', dumbbell: 'ek-0107', 'smith machine': 'ek-0100', _: 'peso-muerto' },
  'romanian deadlift': { dumbbell: 'peso-muerto-rumano-mancuernas', _: 'peso-muerto-rumano' },
  'straight leg deadlift': 'peso-muerto-rumano',
  'good morning': { 'smith machine': 'ek-0102', _: 'buenos-dias' },
  'back extension': 'hiperextensiones',
  'hyperextension': 'hiperextensiones',
  'superman': 'ek-0105',
  'straight arm pulldown': 'pullover-polea',
  'pullover': { dumbbell: 'ek-0079', _: 'pullover-polea' },
  'shrug': { barbell: 'ek-0030', cable: 'ek-0009', 'smith machine': 'ek-0041', _: 'encogimientos' },
  'overhead press': { dumbbell: 'press-hombro-mancuernas', machine: 'press-hombro-maquina', _: 'press-militar' },
  'military press': 'press-militar',
  'seated overhead press': { barbell: 'ek-0004', _: 'press-hombro-mancuernas' },
  'shoulder press': { dumbbell: 'press-hombro-mancuernas', machine: 'press-hombro-maquina', barbell: 'press-militar', _: 'press-hombro-mancuernas' },
  'seated shoulder press': { machine: 'press-hombro-maquina', barbell: 'ek-0004', _: 'press-hombro-mancuernas' },
  'arnold press': 'press-arnold',
  'lateral raise': { cable: 'elevaciones-laterales-polea', _: 'elevaciones-laterales' },
  'front raise': { cable: 'ek-0008', _: 'elevaciones-frontales' },
  'rear delt reverse fly': { machine: 'contractor-inverso', cable: 'ek-0035', _: 'pajaros' },
  'reverse fly': { machine: 'contractor-inverso', _: 'pajaros' },
  'face pull': 'face-pull',
  'upright row': { dumbbell: 'ek-0016', cable: 'ek-0015', 'smith machine': 'ek-0013', _: 'remo-menton' },
  'bicep curl': { barbell: 'curl-barra', dumbbell: 'curl-mancuernas', cable: 'curl-polea', machine: 'ek-0253', _: 'curl-mancuernas' },
  'biceps curl': { barbell: 'curl-barra', dumbbell: 'curl-mancuernas', cable: 'curl-polea', machine: 'ek-0253', _: 'curl-mancuernas' },
  'ez bar biceps curl': 'curl-barra-z',
  'hammer curl': { cable: 'ek-0216', _: 'curl-martillo' },
  'preacher curl': { machine: 'ek-0236', dumbbell: 'ek-0249', cable: 'ek-0217', _: 'curl-predicador' },
  'concentration curl': 'curl-concentrado',
  'incline curl': 'curl-inclinado',
  'spider curl': 'ek-0245',
  'drag curl': 'ek-0222',
  'reverse curl': { dumbbell: 'ek-0257', _: 'ek-0257' },
  'zottman curl': 'ek-0251',
  'triceps pushdown': 'extension-polea',
  'tricep pushdown': 'extension-polea',
  'triceps rope pushdown': 'extension-cuerda',
  'triceps extension': { dumbbell: 'extension-tras-nuca', cable: 'extension-polea', machine: 'ek-0210', barbell: 'ek-0201', _: 'extension-tras-nuca' },
  'overhead triceps extension': { cable: 'ek-0177', barbell: 'ek-0201', _: 'extension-tras-nuca' },
  'skullcrusher': { dumbbell: 'ek-0181', _: 'press-frances' },
  'lying triceps extension': { dumbbell: 'ek-0181', _: 'press-frances' },
  'triceps kickback': 'patada-triceps',
  'bench dip': 'fondos-banco',
  'triceps dip': { machine: 'ek-0171', _: 'ek-0172' },
  'jm press': 'ek-0175',
  'squat': { barbell: 'sentadilla', dumbbell: 'ek-0130', 'smith machine': 'sentadilla-multipower', _: 'sentadilla' },
  'full squat': 'sentadilla',
  'front squat': 'sentadilla-frontal',
  'goblet squat': 'sentadilla-goblet',
  'hack squat': { barbell: 'ek-0125', _: 'sentadilla-hack' },
  'pendulum squat': 'sentadilla-pendular',
  'overhead squat': 'ek-0151',
  'sumo squat': 'ek-0152',
  'zercher squat': 'ek-0161',
  'leg press': 'prensa',
  'leg press horizontal': 'prensa',
  'leg extension': 'extension-cuadriceps',
  'lunge': { barbell: 'ek-0114', _: 'zancadas' },
  'walking lunge': 'ek-0121',
  'reverse lunge': { barbell: 'ek-0128', _: 'ek-0129' },
  'bulgarian split squat': 'sentadilla-bulgara',
  'step up': { barbell: 'ek-0134', _: 'ek-0137' },
  'lying leg curl': 'curl-femoral-tumbado',
  'seated leg curl': 'curl-femoral-sentado',
  'standing leg curl': 'ek-0120',
  'hip thrust': 'hip-thrust',
  'glute bridge': 'puente-gluteo',
  'glute kickback': 'patada-gluteo-polea',
  'hip abduction': 'abduccion-maquina',
  'hip adduction': 'aduccion-maquina',
  'standing calf raise': { barbell: 'ek-0281', 'smith machine': 'ek-0280', _: 'gemelos-pie' },
  'calf raise': 'gemelos-pie',
  'seated calf raise': 'gemelos-sentado',
  'calf press': 'gemelos-prensa',
  'calf press on leg press': 'gemelos-prensa',
  'crunch': { cable: 'crunch-polea', machine: 'crunch-maquina', _: 'crunch' },
  'cable crunch': 'crunch-polea',
  'decline crunch': 'ek-0292',
  'bicycle crunch': 'ek-0284',
  'hanging leg raise': 'elevaciones-piernas-colgado',
  'leg raise': 'elevaciones-piernas-colgado',
  'lying leg raise': 'ek-0021',
  'ab wheel': 'rueda-abdominal',
  'russian twist': 'russian-twist',
  'side bend': 'ek-0294',
  'kettlebell swing': 'swing-kettlebell',
  'power clean': 'cargada',
  'thruster': 'thruster',
  'wrist curl': 'curl-muneca',
  'reverse wrist curl': 'curl-muneca-inverso',
};

const EQUIP = [
  ['smith machine', 'Multipower'], ['ez bar', 'Barra Z'], ['barbell', 'Barra'], ['dumbbell', 'Mancuernas'], ['machine', 'Máquina'],
  ['cable', 'Polea'], ['kettlebell', 'Kettlebell'], ['band', 'Banda elástica'], ['bodyweight', 'Peso corporal'],
  ['weighted', 'Peso corporal'], ['assisted', 'Máquina'], ['plate', 'Otro'],
];
const MUSCLE_HINTS = [
  [/curl.*(leg|hamstring)|leg curl|hamstring|nordic/, 'Isquios'],
  [/wrist/, 'Antebrazo'],
  [/curl/, 'Bíceps'],
  [/tricep|skull|pushdown|kickback|dip/, 'Tríceps'],
  [/calf/, 'Gemelos'],
  [/crunch|ab |abs|sit up|plank|leg raise|oblique|twist|core/, 'Abdomen'],
  [/glute|hip thrust|abduct|adduct|bridge|swing|clean/, 'Glúteos'],
  [/squat|leg press|lunge|leg extension|step up|split|thruster/, 'Cuádriceps'],
  [/deadlift|row|pull|lat |chin|shrug|back|pulldown/, 'Espalda'],
  [/shoulder|lateral|delt|overhead press|military|raise|face pull|arnold/, 'Hombros'],
  [/bench|chest|fly|push up|pec/, 'Pecho'],
];

function splitTitle(title) {
  const m = String(title).match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  return m ? { base: norm(m[1]), equip: norm(m[2]) } : { base: norm(title), equip: '' };
}
export function matchExercise(title) {
  const { base, equip } = splitTitle(title);
  // En Hevy, "(Assisted)" registra el peso que te ayuda, no el que levantas: se guarda como ejercicio aparte.
  if (equip.includes('assisted')) return null;
  const entry = MAP[base];
  if (!entry) return null;
  if (typeof entry === 'string') return entry;
  return entry[equip] ?? entry._ ?? null;
}
function guessEquipment(title) {
  const t = norm(title);
  for (const [k, v] of EQUIP) if (t.includes(k)) return v;
  return 'Otro';
}
// Grupo muscular principal según el nombre. Si no se reconoce, queda sin asignar ('') para elegirlo a mano.
export function guessMuscle(title) {
  const t = ` ${norm(title)} `;
  for (const [re, m] of MUSCLE_HINTS) if (re.test(t)) return m;
  return '';
}
function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// ---------- Conversión ----------
// exercises: ejercicios actuales de Forja; existingWorkoutIds: Set con los ids ya guardados.
export function convertHevy(text, exercises, existingWorkoutIds) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('El archivo está vacío.');
  const head = rows[0].map((h) => norm(h));
  const col = (name) => head.indexOf(name);
  const C = {
    title: col('title'), start: col('start_time'), end: col('end_time'), ex: col('exercise_title'),
    notes: col('exercise_notes'), ss: col('superset_id'), type: col('set_type'), rpe: col('rpe'), kg: col('weight_kg'), lbs: col('weight_lbs'), reps: col('reps'),
  };
  if (C.start < 0 || C.ex < 0 || C.reps < 0 || (C.kg < 0 && C.lbs < 0)) {
    throw new Error('No parece un archivo de entrenos de Hevy (faltan columnas como start_time, exercise_title, weight_kg o reps).');
  }
  const byName = new Map(exercises.map((e) => [norm(e.name), e]));
  const ids = new Set(exercises.map((e) => e.id));
  const newExercises = new Map();
  const resolve = (title) => {
    const id = matchExercise(title);
    if (id && ids.has(id)) return { id, matched: true };
    const existing = byName.get(norm(title));
    if (existing) return { id: existing.id, matched: true };
    if (!newExercises.has(norm(title))) {
      newExercises.set(norm(title), { id: `hevy-${hash(norm(title))}`, name: String(title).trim(), muscle: guessMuscle(title), sec: [], equipment: guessEquipment(title), type: 'aislamiento', img: null, rest: null, custom: true });
    }
    return { id: newExercises.get(norm(title)).id, matched: false };
  };

  const workouts = new Map();
  const stats = { sets: 0, warmups: 0, skippedNoReps: 0, matchedNames: new Set(), unmatchedNames: new Set(), badDates: 0 };
  for (const r of rows.slice(1)) {
    const get = (i) => (i >= 0 ? (r[i] ?? '').trim() : '');
    const start = parseHevyDate(get(C.start));
    if (start == null) { stats.badDates++; continue; }
    const title = get(C.title) || 'Entreno';
    const key = `${title}|${get(C.start)}`;
    if (!workouts.has(key)) {
      const end = parseHevyDate(get(C.end));
      workouts.set(key, { id: `hevy-${hash(key)}`, name: title, routineId: null, start, end: end && end > start ? end : start + 60 * 60000, exercises: [], source: 'hevy' });
    }
    const w = workouts.get(key);
    const exTitle = get(C.ex);
    if (!exTitle) continue;
    const reps = Math.round(Number(get(C.reps).replace(',', '.')));
    if (!(reps > 0)) { stats.skippedNoReps++; continue; }
    let kg = Number(get(C.kg).replace(',', '.'));
    if (C.kg < 0 || get(C.kg) === '') {
      const lb = Number(get(C.lbs).replace(',', '.'));
      kg = Number.isFinite(lb) && get(C.lbs) !== '' ? Math.round(lb * 0.45359237 * 100) / 100 : 0;
    }
    if (!Number.isFinite(kg) || kg < 0) kg = 0;
    const isWarmup = /warm/i.test(get(C.type));
    const { id, matched } = resolve(exTitle);
    (matched ? stats.matchedNames : stats.unmatchedNames).add(exTitle);
    let block = w.exercises[w.exercises.length - 1];
    if (!block || block.exerciseId !== id) {
      block = { exerciseId: id, notes: get(C.notes), sets: [] };
      // Superserie de Hevy: los ejercicios seguidos con el mismo superset_id forman un grupo.
      const ss = C.ss >= 0 ? get(C.ss).trim() : '';
      if (ss !== '') block.ss = `hevy-${ss}`;
      w.exercises.push(block);
    }
    // RPE → RIR con la escala de RPE basada en repeticiones en reserva (RPE 10 = RIR 0, RPE 9 = RIR 1…).
    // Los medios puntos (8,5 = "seguro 1, quizá 2") se redondean a la baja; 5 o más se guarda como "5+".
    const rpe = Number(get(C.rpe).replace(',', '.'));
    const rir = get(C.rpe) !== '' && rpe >= 1 && rpe <= 10 ? Math.min(5, Math.max(0, Math.floor(10 - rpe + 1e-9))) : null;
    block.sets.push({ w: kg, r: reps, rir, done: true, warmup: isWarmup });
    stats.sets++;
    if (isWarmup) stats.warmups++;
  }
  for (const w of workouts.values()) {
    // Un ejercicio suelto no es una superserie.
    w.exercises.forEach((e, i, a) => { if (e.ss && a[i - 1]?.ss !== e.ss && a[i + 1]?.ss !== e.ss) delete e.ss; });
  }
  const all = [...workouts.values()].filter((w) => w.exercises.length);
  const fresh = all.filter((w) => !existingWorkoutIds.has(w.id));
  const usedNew = new Set(fresh.flatMap((w) => w.exercises.map((e) => e.exerciseId)));
  return {
    workouts: fresh,
    duplicates: all.length - fresh.length,
    newExercises: [...newExercises.values()].filter((e) => usedNew.has(e.id)),
    stats,
  };
}
