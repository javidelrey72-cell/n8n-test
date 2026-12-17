// Funciones nativas de la app de iPhone (Capacitor).
// En el navegador o en la web instalada no hace nada: `isNative` es false y la app usa las APIs web.
// Dentro de la app de iPhone, el puente de Capacitor (capacitor.js) expone los plugins oficiales.

const C = typeof window !== 'undefined' ? window.Capacitor : undefined;
export const isNative = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform() && typeof C.registerPlugin === 'function');

const plugins = {};
function plugin(name) {
  if (!isNative) return null;
  if (!plugins[name]) plugins[name] = C.registerPlugin(name);
  return plugins[name];
}

// ---------- Pantalla encendida ----------
let awake = false;
export async function keepAwake(want) {
  const KeepAwake = plugin('KeepAwake');
  if (!KeepAwake || want === awake) return;
  awake = want;
  try { if (want) await KeepAwake.keepAwake(); else await KeepAwake.allowSleep(); } catch { awake = !want; }
}

// ---------- Vibración ----------
export async function vibrate() {
  const Haptics = plugin('Haptics');
  if (!Haptics) return false;
  try { await Haptics.notification({ type: 'SUCCESS' }); } catch { /* sin vibración */ }
  return true;
}

// ---------- Aviso de fin de descanso (llega aunque la app esté cerrada o el iPhone bloqueado) ----------
const REST_ID = 1001;
let scheduledEnd = null, notifAsked = false, notifQueue = Promise.resolve();
export function syncRestNotification(end, { sound = true, label = '' } = {}) {
  const LN = plugin('LocalNotifications');
  if (!LN) return;
  const want = end && end > Date.now() + 1500 ? end : null;
  if (want === scheduledEnd) return;
  scheduledEnd = want;
  notifQueue = notifQueue.then(async () => {
    try {
      await LN.cancel({ notifications: [{ id: REST_ID }] });
      if (!want || want !== scheduledEnd) return;
      if (!notifAsked) {
        notifAsked = true;
        const p = await LN.checkPermissions();
        if (p.display !== 'granted') await LN.requestPermissions();
      }
      if (want !== scheduledEnd) return;
      await LN.schedule({
        notifications: [{
          id: REST_ID,
          title: 'Descanso terminado',
          body: label ? `Siguiente: ${label}` : 'Toca para volver al entreno.',
          schedule: { at: new Date(want) },
          // Con la app abierta ya avisa la propia pantalla: no se duplica.
          foreground: false,
          ...(sound ? { sound: 'default' } : {}),
        }],
      });
    } catch { /* sin permiso o sin notificaciones */ }
  });
}

// ---------- Exportar copia (hoja de compartir de iOS: Guardar en Archivos, AirDrop, Mail…) ----------
export async function shareJSON(name, json, title) {
  const Filesystem = plugin('Filesystem'), Share = plugin('Share');
  if (!Filesystem || !Share) return false;
  const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
  try {
    await Share.share({ title, files: [uri] });
  } catch (e) {
    // Cerrar la hoja sin elegir nada no es un error.
    if (/cancel/i.test(String(e?.message || e))) return 'cancel';
    throw e;
  }
  return true;
}

// ---------- Barra de estado (hora, batería) legible en tema claro y oscuro ----------
export async function statusBar(theme) {
  const SystemBars = plugin('SystemBars');
  if (!SystemBars) return;
  try { await SystemBars.setStyle({ style: theme === 'light' ? 'LIGHT' : 'DARK' }); } catch { /* nada */ }
}
