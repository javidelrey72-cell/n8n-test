# Forja · registro de entrenos

App web instalable (PWA) para registrar entrenos de gimnasio en el iPhone. Rutinas ilimitadas, funciona sin conexión y guarda los datos solo en el móvil (IndexedDB), sin cuenta ni servidor.

Sin dependencias ni paso de compilación: HTML, CSS y JavaScript.

| Archivo | Qué es |
|---|---|
| `index.html` | Página de entrada |
| `app.js` | Toda la lógica y las pantallas |
| `db.js` | Guardado en IndexedDB |
| `coach.js` | Asistente sin conexión: base de conocimiento con fuentes citadas y buscador |
| `hevy-import.js` | Importación del CSV exportado de Hevy |
| `exercises.js`, `exercises-ek.js` | Biblioteca de 276 ejercicios (250 con ilustración) |
| `img/ex/` | Ilustraciones de los ejercicios |
| `tools/` | Script que genera las ilustraciones y la lista (no se publica) |
| `styles.css` | Diseño neutro (modo oscuro por defecto) |
| `sw.js` | Service worker (modo offline) |
| `manifest.webmanifest`, `icons/` | Instalación en la pantalla de inicio |
| `native.js` | Funciones de la app de iPhone (repositorio forja, carpeta `ios/`); en la web no hace nada |

## Probar en el ordenador

```bash
cd forja && python3 -m http.server 8000
```

Abre http://localhost:8000.

## Publicar una actualización

1. Cambia los archivos.
2. En `sw.js`, sube el número de `VERSION` (p. ej. `forja-v1.0.1`); sin esto, los iPhone siguen usando la versión guardada.
3. Publica los archivos. Al abrir la app aparecerá «Nueva versión disponible · Toca para actualizar». Tus datos no se tocan.

## Ilustraciones

Las ilustraciones vienen del proyecto [Everkinetic](https://github.com/everkinetic/data) (Greg Priday), con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Se han recortado, unido y reducido, y se comparten con la misma licencia (ver `img/ex/LICENCIA.txt`). Para regenerarlas:

```bash
python3 tools/build-everkinetic.py RUTA_A_everkinetic/data
```

## Fuentes de los cálculos

- 1RM estimado: fórmula de Epley (1985), `peso × (1 + reps / 30)`, solo con series de 10 repeticiones o menos (Reynolds et al., *J Strength Cond Res* 2006;20(3):584-592).
- Series por grupo muscular (resumen semanal): cada serie cuenta 1 para el músculo principal y 0,5 para cada secundario, el método «fraccional» de Pelland et al. (*Sports Med* 2025, doi:10.1007/s40279-025-02344-w). Los secundarios se asignan por patrón de movimiento solo en ejercicios compuestos; las fuentes de cada patrón están en `exercises.js` (`secondaryFor`).
- Descanso por defecto de 90 s: el ACSM (2009) recomienda 1-2 min para cargas de 6-12 RM y 3-5 min para cargas de 1-6 RM (*Med Sci Sports Exerc* 2009;41(3):687-708).

## Asistente

No es un modelo de lenguaje: busca la pregunta en `coach.js`, donde cada respuesta resume un estudio o guía publicada y cita su fuente, o calcula la respuesta con los entrenos guardados. Si no hay respuesta verificada, lo dice. Para añadir un tema, añade una entrada a `KB` con su fuente.
