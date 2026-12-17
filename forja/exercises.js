// Biblioteca de ejercicios precargada. id estable para no perder el historial.
import { EK_IMG, EK_NEW } from './exercises-ek.js';

export const MUSCLES = ['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Antebrazo', 'Cuádriceps', 'Isquios', 'Glúteos', 'Gemelos', 'Abdomen'];
export const EQUIPMENT = ['Barra', 'Mancuernas', 'Máquina', 'Polea', 'Peso corporal', 'Barra Z', 'Multipower', 'Kettlebell', 'Banda elástica', 'Otro'];

const B = 'Barra', M = 'Mancuernas', MQ = 'Máquina', P = 'Polea', PC = 'Peso corporal', Z = 'Barra Z', SM = 'Multipower', K = 'Kettlebell', O = 'Otro';
const C = 'compuesto', A = 'aislamiento';

const RAW = [
  // Pecho
  ['press-banca', 'Press de banca', 'Pecho', B, C],
  ['press-inclinado-barra', 'Press inclinado con barra', 'Pecho', B, C],
  ['press-declinado-barra', 'Press declinado con barra', 'Pecho', B, C],
  ['press-banca-mancuernas', 'Press de banca con mancuernas', 'Pecho', M, C],
  ['press-inclinado-mancuernas', 'Press inclinado con mancuernas', 'Pecho', M, C],
  ['press-banca-multipower', 'Press de banca en multipower', 'Pecho', SM, C],
  ['press-pecho-maquina', 'Press de pecho en máquina', 'Pecho', MQ, C],
  ['aperturas-mancuernas', 'Aperturas con mancuernas', 'Pecho', M, A],
  ['cruces-polea', 'Cruces en polea', 'Pecho', P, A],
  ['contractor-pecho', 'Contractor de pecho (pec deck)', 'Pecho', MQ, A],
  ['fondos-paralelas', 'Fondos en paralelas', 'Pecho', PC, C],
  ['flexiones', 'Flexiones', 'Pecho', PC, C],
  // Espalda
  ['dominadas', 'Dominadas', 'Espalda', PC, C],
  ['dominadas-supinas', 'Dominadas supinas', 'Espalda', PC, C],
  ['jalon-pecho', 'Jalón al pecho', 'Espalda', P, C],
  ['jalon-estrecho', 'Jalón agarre estrecho', 'Espalda', P, C],
  ['remo-barra', 'Remo con barra', 'Espalda', B, C],
  ['remo-mancuerna', 'Remo con mancuerna a una mano', 'Espalda', M, C],
  ['remo-polea-baja', 'Remo en polea baja', 'Espalda', P, C],
  ['remo-maquina', 'Remo en máquina', 'Espalda', MQ, C],
  ['remo-t', 'Remo en T', 'Espalda', B, C],
  ['peso-muerto', 'Peso muerto', 'Espalda', B, C],
  ['pullover-polea', 'Pull-over en polea', 'Espalda', P, A],
  ['hiperextensiones', 'Hiperextensiones lumbares', 'Espalda', PC, A],
  ['encogimientos', 'Encogimientos con mancuernas', 'Espalda', M, A],
  // Hombros
  ['press-militar', 'Press militar con barra', 'Hombros', B, C],
  ['press-hombro-mancuernas', 'Press de hombro con mancuernas', 'Hombros', M, C],
  ['press-arnold', 'Press Arnold', 'Hombros', M, C],
  ['press-hombro-maquina', 'Press de hombro en máquina', 'Hombros', MQ, C],
  ['elevaciones-laterales', 'Elevaciones laterales', 'Hombros', M, A],
  ['elevaciones-laterales-polea', 'Elevaciones laterales en polea', 'Hombros', P, A],
  ['elevaciones-frontales', 'Elevaciones frontales', 'Hombros', M, A],
  ['pajaros', 'Pájaros (deltoides posterior)', 'Hombros', M, A],
  ['face-pull', 'Face pull', 'Hombros', P, A],
  ['remo-menton', 'Remo al mentón', 'Hombros', B, C],
  ['contractor-inverso', 'Contractor inverso', 'Hombros', MQ, A],
  // Bíceps
  ['curl-barra', 'Curl con barra', 'Bíceps', B, A],
  ['curl-barra-z', 'Curl con barra Z', 'Bíceps', Z, A],
  ['curl-mancuernas', 'Curl con mancuernas', 'Bíceps', M, A],
  ['curl-martillo', 'Curl martillo', 'Bíceps', M, A],
  ['curl-inclinado', 'Curl inclinado con mancuernas', 'Bíceps', M, A],
  ['curl-predicador', 'Curl predicador (Scott)', 'Bíceps', Z, A],
  ['curl-polea', 'Curl en polea', 'Bíceps', P, A],
  ['curl-concentrado', 'Curl concentrado', 'Bíceps', M, A],
  // Tríceps
  ['press-frances', 'Press francés', 'Tríceps', Z, A],
  ['extension-polea', 'Extensión de tríceps en polea', 'Tríceps', P, A],
  ['extension-cuerda', 'Extensión de tríceps con cuerda', 'Tríceps', P, A],
  ['extension-tras-nuca', 'Extensión tras nuca con mancuerna', 'Tríceps', M, A],
  ['press-cerrado', 'Press de banca agarre cerrado', 'Tríceps', B, C],
  ['patada-triceps', 'Patada de tríceps', 'Tríceps', M, A],
  ['fondos-banco', 'Fondos en banco', 'Tríceps', PC, A],
  // Antebrazo
  ['curl-muneca', 'Curl de muñeca', 'Antebrazo', B, A],
  ['curl-muneca-inverso', 'Curl de muñeca inverso', 'Antebrazo', B, A],
  // Cuádriceps
  ['sentadilla', 'Sentadilla con barra', 'Cuádriceps', B, C],
  ['sentadilla-frontal', 'Sentadilla frontal', 'Cuádriceps', B, C],
  ['sentadilla-goblet', 'Sentadilla goblet', 'Cuádriceps', M, C],
  ['sentadilla-multipower', 'Sentadilla en multipower', 'Cuádriceps', SM, C],
  ['sentadilla-hack', 'Sentadilla hack', 'Cuádriceps', MQ, C],
  ['sentadilla-pendular', 'Sentadilla pendular', 'Cuádriceps', MQ, C],
  ['prensa', 'Prensa de piernas', 'Cuádriceps', MQ, C],
  ['extension-cuadriceps', 'Extensión de cuádriceps', 'Cuádriceps', MQ, A],
  ['zancadas', 'Zancadas con mancuernas', 'Cuádriceps', M, C],
  ['sentadilla-bulgara', 'Sentadilla búlgara', 'Cuádriceps', M, C],
  // Isquios
  ['peso-muerto-rumano', 'Peso muerto rumano', 'Isquios', B, C],
  ['peso-muerto-rumano-mancuernas', 'Peso muerto rumano con mancuernas', 'Isquios', M, C],
  ['curl-femoral-tumbado', 'Curl femoral tumbado', 'Isquios', MQ, A],
  ['curl-femoral-sentado', 'Curl femoral sentado', 'Isquios', MQ, A],
  ['buenos-dias', 'Buenos días', 'Isquios', B, C],
  // Glúteos
  ['hip-thrust', 'Hip thrust con barra', 'Glúteos', B, C],
  ['puente-gluteo', 'Puente de glúteo', 'Glúteos', PC, A],
  ['patada-gluteo-polea', 'Patada de glúteo en polea', 'Glúteos', P, A],
  ['abduccion-maquina', 'Abducción en máquina', 'Glúteos', MQ, A],
  ['aduccion-maquina', 'Aducción en máquina', 'Glúteos', MQ, A],
  // Gemelos
  ['gemelos-pie', 'Elevación de gemelos de pie', 'Gemelos', MQ, A],
  ['gemelos-sentado', 'Elevación de gemelos sentado', 'Gemelos', MQ, A],
  ['gemelos-prensa', 'Gemelos en prensa', 'Gemelos', MQ, A],
  // Abdomen
  ['crunch', 'Crunch abdominal', 'Abdomen', PC, A],
  ['crunch-polea', 'Crunch en polea', 'Abdomen', P, A],
  ['crunch-maquina', 'Crunch en máquina', 'Abdomen', MQ, A],
  ['elevaciones-piernas-colgado', 'Elevaciones de piernas colgado', 'Abdomen', PC, A],
  ['rueda-abdominal', 'Rueda abdominal', 'Abdomen', O, A],
  ['russian-twist', 'Giros rusos', 'Abdomen', PC, A],
  // Movimientos de varios grupos: se asignan a su músculo principal
  ['swing-kettlebell', 'Swing con kettlebell', 'Glúteos', K, C],
  ['cargada', 'Cargada de potencia', 'Glúteos', B, C],
  ['thruster', 'Thruster', 'Cuádriceps', B, C],
];

// ---------- Músculos secundarios ----------
// En el resumen semanal, cada serie cuenta 1 para el músculo principal y 0,5 para cada secundario
// (método «fraccional» de Pelland et al., Sports Med 2025, doi:10.1007/s40279-025-02344-w).
// Solo los ejercicios compuestos tienen secundarios. Se asignan por patrón de movimiento, con los
// sinergistas que listan estas fuentes:
// - Press de pecho: deltoides anterior y tríceps (weighttraining.guide, press de banca).
// - Press cerrado y fondos de tríceps: deltoides anterior y pectoral (NASM, press cerrado y biomecánica del press de banca).
// - Dominadas, jalones y remos: braquial/bíceps y deltoides posterior (ExRx, jalón; Healthline y StrengthLog, remo).
// - Peso muerto: glúteos, cuádriceps e isquios (weighttraining.guide, peso muerto).
// - Press de hombro: tríceps (weighttraining.guide, press militar).
// - Remo al mentón: trapecio y bíceps (Myprotein, Nike).
// - Sentadillas, zancadas, prensa y subidas: glúteo mayor (weighttraining.guide, sentadilla, zancada y subida).
// - Peso muerto rumano y buenos días: glúteos (Muscle & Strength; weighttraining.guide).
// - Hip thrust y swing: isquios (Myprotein, Gymshark; ACE). Cargada: isquios y cuádriceps (Human Kinetics).
// - Thruster: glúteos, hombros y tríceps (Garage Gym Reviews). Arrancada a una mano: isquios, dorsal, tríceps, bíceps (Loadmuscle).
// - Combinados con curl de bíceps: también bíceps.
const SEC_BY_ID = {
  thruster: ['Glúteos', 'Hombros', 'Tríceps'],
  'ek-0148': ['Isquios', 'Espalda', 'Tríceps', 'Bíceps'],
  cargada: ['Isquios', 'Cuádriceps'],
};
export function secondaryFor({ id, name, muscle, type }) {
  if (type !== 'compuesto') return [];
  if (SEC_BY_ID[id]) return SEC_BY_ID[id];
  const n = name.toLowerCase();
  const plusCurl = (l) => (/curl de b[ií]ceps/.test(n) ? [...l, 'Bíceps'] : l);
  switch (muscle) {
    case 'Pecho': return ['Tríceps', 'Hombros'];
    case 'Tríceps': return ['Pecho', 'Hombros'];
    case 'Espalda': return /peso muerto/.test(n) ? plusCurl(['Glúteos', 'Cuádriceps', 'Isquios']) : ['Bíceps', 'Hombros'];
    case 'Hombros': return /remo al ment[oó]n/.test(n) ? ['Espalda', 'Bíceps'] : ['Tríceps'];
    case 'Cuádriceps': return plusCurl(['Glúteos']);
    case 'Isquios': return ['Glúteos'];
    case 'Glúteos': return ['Isquios'];
    default: return [];
  }
}

export const BUILTIN = [
  ...RAW.map(([id, name, muscle, equipment, type]) => ({ id, name, muscle, equipment, type, img: EK_IMG[id] ?? null, rest: null, custom: false })),
  ...EK_NEW.map((e) => ({ ...e, rest: null, custom: false })),
].map((e) => ({ ...e, sec: secondaryFor(e) }));
