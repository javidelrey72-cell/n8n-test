// Asistente de Forja: funciona sin conexión.
// No es un modelo de lenguaje: busca la pregunta en una base de conocimiento escrita a mano,
// donde cada respuesta resume un estudio o una guía publicada y cita su fuente.
// Así no se inventa nada: si no hay una respuesta verificada, lo dice.

const PM = (id) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
const PMC = (id) => `https://pmc.ncbi.nlm.nih.gov/articles/${id}/`;

export const KB = [
  {
    id: 'volumen',
    title: 'Series por músculo a la semana',
    q: ['¿Cuántas series por músculo a la semana?', '¿Cuánto volumen necesito para ganar músculo?'],
    kw: 'series semana semanales volumen cuantas musculo grupo muscular hipertrofia ganar masa crecer',
    a: [
      'Un metaanálisis de 15 estudios encontró una relación dosis-respuesta: más series semanales por grupo muscular se asociaron con más aumento de masa muscular. Hacer 10 o más series semanales por músculo dio mejores resultados que hacer menos.',
      'Limitaciones: el análisis solo pudo valorar hasta unas 10 series semanales, porque había pocos estudios con volúmenes mayores, y la mayoría de participantes no estaban entrenados.',
      'Si tienes poco tiempo, una revisión de 2021 propone como mínimo eficiente 4 series semanales por grupo muscular en un rango de 6–15 repeticiones máximas.',
    ],
    src: [
      { t: 'Schoenfeld, Ogborn y Krieger. Dose-response relationship between weekly resistance training volume and increases in muscle mass. J Sports Sci, 2017.' },
      { t: 'Iversen et al. No Time to Lift? Designing Time-Efficient Training Programs for Strength and Hypertrophy. Sports Med, 2021.', u: PM(34125411) },
    ],
    rel: ['frecuencia', 'semana-datos', 'poco-tiempo'],
  },
  {
    id: 'frecuencia',
    title: 'Cuántas veces entrenar cada músculo',
    q: ['¿Cuántas veces a la semana entreno cada músculo?', '¿Es mejor entrenar cada músculo una o dos veces?'],
    kw: 'frecuencia veces semana dias cada musculo una dos tres entrenar hipertrofia rutina dividida weider fullbody torso pierna',
    a: [
      'Un metaanálisis de 2016 concluyó que entrenar cada grupo muscular al menos dos veces por semana produjo más ganancia muscular que una vez por semana.',
      'Un metaanálisis posterior de los mismos autores matizó que, cuando el volumen semanal total es el mismo, la frecuencia no influye de forma significativa en la hipertrofia. Es decir, lo más importante parece ser el total de series; repartirlas en más días ayuda sobre todo a poder hacer más volumen.',
    ],
    src: [
      { t: 'Schoenfeld, Ogborn y Krieger. Effects of Resistance Training Frequency on Measures of Muscle Hypertrophy. Sports Med, 2016.', u: PM(27102172) },
      { t: 'Schoenfeld, Grgic y Krieger. How many times per week should a muscle be trained to maximize muscle hypertrophy? 2018.', u: 'https://vuir.vu.edu.au/38370/' },
    ],
    rel: ['volumen', 'frecuencia-fuerza'],
  },
  {
    id: 'frecuencia-fuerza',
    title: 'Frecuencia y fuerza máxima',
    q: ['¿Cuántos días entrenar para ganar fuerza?'],
    kw: 'frecuencia fuerza maxima dias veces semana 1rm powerlifting',
    a: [
      'En un metaanálisis sobre fuerza, entrenar más veces por semana se asoció con más ganancia de fuerza, pero ese efecto desapareció al comparar programas con el mismo volumen total. Los autores concluyen que la ventaja de entrenar más días se debe sobre todo a que se hace más volumen.',
    ],
    src: [
      { t: 'Grgic et al. Effect of Resistance Training Frequency on Gains in Muscular Strength. Sports Med, 2018.', u: PM(29470825) },
    ],
    rel: ['cargas', 'frecuencia'],
  },
  {
    id: 'cargas',
    title: 'Peso pesado o ligero, ¿cuántas repeticiones?',
    q: ['¿Cuántas repeticiones hago para ganar músculo?', '¿Pesado o ligero para fuerza?'],
    kw: 'repeticiones reps rango carga pesado ligero porcentaje 1rm fuerza hipertrofia musculo cuantas intensidad',
    a: [
      'Un metaanálisis de 21 estudios comparó cargas bajas (60 % del 1RM o menos) con cargas altas (más del 60 %). La fuerza máxima mejoró más con cargas pesadas, mientras que la hipertrofia fue similar en todo el rango de cargas.',
      'En la práctica: para fuerza máxima conviene incluir trabajo pesado; para ganar músculo puedes usar un rango amplio de repeticiones si las series son exigentes.',
    ],
    src: [
      { t: 'Schoenfeld, Grgic, Ogborn y Krieger. Strength and Hypertrophy Adaptations Between Low- vs. High-Load Resistance Training. J Strength Cond Res, 2017.', u: PM(28834797) },
    ],
    rel: ['fallo', 'descanso'],
  },
  {
    id: 'descanso',
    title: 'Descanso entre series',
    q: ['¿Cuánto descanso entre series?', '¿Descansar 1 o 3 minutos?'],
    kw: 'descanso descansar entre series minutos segundos pausa recuperar tiempo temporizador',
    a: [
      'En un estudio con 21 hombres entrenados durante 8 semanas, descansar 3 minutos entre series produjo más fuerza en sentadilla y press de banca, y más grosor muscular en el muslo, que descansar 1 minuto.',
      'Una revisión sistemática de 2017 concluyó que tanto descansos cortos como largos pueden servir para ganar músculo, aunque los estudios con personas entrenadas apuntan a una posible ventaja de los descansos largos.',
      'El ACSM (2009) recomienda 1–2 minutos con cargas de 6–12 repeticiones y 3–5 minutos con cargas muy pesadas de 1–6 repeticiones.',
    ],
    src: [
      { t: 'Schoenfeld et al. Longer Interset Rest Periods Enhance Muscle Strength and Hypertrophy in Resistance-Trained Men. J Strength Cond Res, 2016.', u: PM(26605807) },
      { t: 'Grgic et al. The effects of short versus long inter-set rest intervals in resistance training on measures of muscle hypertrophy. 2017.', u: PM(28641044) },
      { t: 'ACSM. Progression Models in Resistance Training for Healthy Adults. Med Sci Sports Exerc, 2009.', u: PM(19204579) },
    ],
    rel: ['cargas', 'poco-tiempo'],
  },
  {
    id: 'fallo',
    title: 'Entrenar al fallo',
    q: ['¿Tengo que llegar al fallo?', '¿Cuántas repeticiones en reserva dejo?'],
    kw: 'fallo fallar muscular reserva rir rpe cerca intensidad esfuerzo dejar',
    a: [
      'Un metaanálisis de 15 estudios encontró solo una ventaja trivial de llegar al fallo frente a no llegar para la hipertrofia. Los autores sugieren que la relación entre cercanía al fallo y crecimiento muscular podría no ser lineal: acercarse más no siempre produce más músculo.',
      'Una revisión de la ACSM publicada en 2026 indica que entrenar hasta el fallo no influyó de forma consistente en los resultados de adultos sanos.',
      'En Forja puedes anotar el RIR (repeticiones en reserva) de cada serie para controlar lo cerca del fallo que entrenas.',
    ],
    src: [
      { t: 'Refalo et al. Influence of Resistance Training Proximity-to-Failure on Skeletal Muscle Hypertrophy. Sports Med, 2023.', u: PM(36334240) },
      { t: 'ACSM. Resistance training guidelines update, 2026.', u: 'https://acsm.org/resistance-training-guidelines-update-2026/' },
    ],
    rel: ['rir', 'cargas'],
  },
  {
    id: 'rir',
    title: 'Qué es el RIR y el RPE',
    q: ['¿Qué es el RIR?', '¿Cómo se relaciona el RPE con el RIR?'],
    kw: 'rir rpe repeticiones reserva escala esfuerzo percibido que significa',
    a: [
      'El RIR es el número de repeticiones que podrías haber hecho antes de llegar al fallo. Por ejemplo, RIR 2 significa que te quedaban 2 repeticiones.',
      'La escala de RPE basada en RIR usa RPE = 10 − RIR: RPE 10 equivale a RIR 0 (fallo) y RPE 8 a RIR 2.',
    ],
    src: [
      { t: 'Zourdos et al. Escala de RPE basada en repeticiones en reserva. J Strength Cond Res, 2016.' },
      { t: 'Helms et al. Aplicación de la escala de RPE basada en RIR. Strength Cond J, 2016.' },
    ],
    rel: ['fallo'],
  },
  {
    id: 'progresion',
    title: 'Cuándo subir el peso',
    q: ['¿Cuándo subo el peso?', '¿Cuánto peso aumento?'],
    kw: 'subir aumentar peso carga progresion progresar sobrecarga progresiva cuando cuanto kilos estancado estancamiento',
    a: [
      'El ACSM (2009) recomienda aumentar la carga un 2–10 % cuando puedes hacer 1–2 repeticiones más de las que buscabas con el peso actual en dos sesiones seguidas.',
      'El aumento suele ser menor en ejercicios de músculos pequeños y mayor en ejercicios grandes de varias articulaciones.',
      'Pregúntame por un ejercicio concreto (por ejemplo, «¿subo peso en press de banca?») y te enseño tus dos últimas sesiones.',
    ],
    src: [
      { t: 'ACSM. Progression Models in Resistance Training for Healthy Adults. Med Sci Sports Exerc, 2009.', u: PM(19204579) },
    ],
    rel: ['periodizacion', 'descarga'],
  },
  {
    id: 'periodizacion',
    title: 'Periodización',
    q: ['¿Merece la pena periodizar?'],
    kw: 'periodizacion periodizar ciclos bloques mesociclo variar variacion programa planificacion',
    a: [
      'Un metaanálisis de 18 estudios encontró que el entrenamiento periodizado mejoró más la fuerza máxima (1RM) que el no periodizado. Los autores concluyen que variar los estímulos parece importante para la fuerza máxima.',
      'La revisión de la ACSM de 2026 matiza que una periodización compleja no influyó de forma consistente en los resultados del adulto sano medio.',
    ],
    src: [
      { t: 'Williams et al. Comparison of Periodized and Non-Periodized Resistance Training on Maximal Strength. Sports Med, 2017.', u: PM(28497285) },
      { t: 'ACSM. Resistance training guidelines update, 2026.', u: 'https://acsm.org/resistance-training-guidelines-update-2026/' },
    ],
    rel: ['progresion', 'descarga'],
  },
  {
    id: 'descarga',
    title: 'Semana de descarga',
    q: ['¿Qué es una descarga?', '¿Necesito hacer deload?'],
    kw: 'descarga deload descargar semana suave fatiga cansancio recuperar recuperacion',
    a: [
      'Un consenso Delphi con entrenadores expertos de fuerza y físico definió la descarga como un periodo de menor estrés de entrenamiento para reducir la fatiga física y mental, favorecer la recuperación y preparar el siguiente bloque.',
      'Ojo: es un consenso de expertos, no un experimento. La evidencia directa sobre descargas todavía es escasa.',
    ],
    src: [
      { t: 'Bell et al. Integrating Deloading into Strength and Physique Sports Training Programmes: An International Delphi Consensus Approach. Sports Med Open, 2023.', u: PMC('PMC10511399') },
    ],
    rel: ['periodizacion', 'sueno'],
  },
  {
    id: 'proteina',
    title: 'Cuánta proteína al día',
    q: ['¿Cuánta proteína necesito?', '¿Cuántos gramos de proteína por kilo?'],
    kw: 'proteina proteinas gramos kilo dia diaria comer dieta nutricion batido whey suplemento musculo',
    a: [
      'Un metaanálisis de 49 estudios con 1863 participantes encontró que, por encima de unos 1,6 g de proteína por kg de peso al día, no hubo más ganancia de masa libre de grasa con el entrenamiento de fuerza.',
      'La Sociedad Internacional de Nutrición Deportiva (ISSN) considera suficientes 1,4–2,0 g/kg/día para la mayoría de personas que entrenan. En déficit calórico, para conservar masa muscular en personas entrenadas, pueden necesitarse 2,3–3,1 g/kg/día.',
    ],
    src: [
      { t: 'Morton et al. A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains. Br J Sports Med, 2018.', u: PM(28698222) },
      { t: 'Jäger et al. International Society of Sports Nutrition Position Stand: protein and exercise. J Int Soc Sports Nutr, 2017.', u: PM(28642676) },
    ],
    rel: ['proteina-reparto', 'creatina'],
  },
  {
    id: 'proteina-reparto',
    title: 'Cómo repartir la proteína',
    q: ['¿Cuánta proteína por comida?', '¿Tomo proteína antes de dormir?'],
    kw: 'proteina comida comidas reparto repartir dosis toma caseina noche antes de dormir',
    a: [
      'La ISSN recomienda unos 0,25 g de proteína de calidad por kg de peso en cada toma, o 20–40 g, repartidos de forma uniforme cada 3–4 horas a lo largo del día.',
      'También indica que 30–40 g de caseína antes de dormir aumentan la síntesis de proteína muscular durante la noche.',
    ],
    src: [
      { t: 'Jäger et al. International Society of Sports Nutrition Position Stand: protein and exercise. J Int Soc Sports Nutr, 2017.', u: PM(28642676) },
    ],
    rel: ['proteina'],
  },
  {
    id: 'creatina',
    title: 'Creatina',
    q: ['¿Cómo tomo la creatina?', '¿Hace falta fase de carga de creatina?'],
    kw: 'creatina monohidrato carga dosis gramos suplemento tomar mantenimiento',
    a: [
      'Según la ISSN, la forma más rápida de saturar el músculo es una fase de carga: unos 5 g de creatina monohidrato cuatro veces al día (≈0,3 g/kg/día) durante 5–7 días.',
      'Después, las reservas se mantienen con 3–5 g al día; algunos deportistas grandes pueden necesitar 5–10 g. Tomarla con carbohidratos, o con carbohidratos y proteína, favorece que se retenga más.',
    ],
    src: [
      { t: 'Kreider et al. International Society of Sports Nutrition position stand: safety and efficacy of creatine supplementation. J Int Soc Sports Nutr, 2017.', u: PM(28615996) },
    ],
    rel: ['cafeina', 'proteina'],
  },
  {
    id: 'cafeina',
    title: 'Cafeína antes de entrenar',
    q: ['¿Cuánta cafeína antes de entrenar?'],
    kw: 'cafeina cafe preentreno pre entreno estimulante dosis antes',
    a: [
      'La ISSN indica que la cafeína mejora el rendimiento con dosis de 3–6 mg por kg de peso. La toma más habitual es unos 60 minutos antes de entrenar, aunque el momento óptimo depende de la forma (por ejemplo, el chicle actúa antes).',
      'Dosis de unos 9 mg/kg se asocian con efectos secundarios frecuentes y no parecen necesarias.',
    ],
    src: [
      { t: 'Guest et al. International society of sports nutrition position stand: caffeine and exercise performance. J Int Soc Sports Nutr, 2021.', u: PMC('PMC7777221') },
    ],
    rel: ['creatina', 'sueno'],
  },
  {
    id: 'sueno',
    title: 'Sueño',
    q: ['¿Cuántas horas tengo que dormir?'],
    kw: 'sueno dormir horas noche descanso recuperacion cansado',
    a: [
      'La Academia Americana de Medicina del Sueño y la Sleep Research Society recomiendan que los adultos de 18 a 60 años duerman 7 horas o más por noche de forma habitual.',
      'Dormir menos de 7 horas de forma regular se asocia con aumento de peso, diabetes, hipertensión, enfermedad cardiaca, depresión y mayor riesgo de muerte.',
    ],
    src: [
      { t: 'Watson et al. Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the AASM and SRS. 2015.', u: PMC('PMC4434546') },
    ],
    rel: ['descarga'],
  },
  {
    id: 'oms',
    title: 'Recomendaciones generales de actividad física',
    q: ['¿Cuánto ejercicio recomienda la OMS?'],
    kw: 'oms salud recomendaciones minutos semana actividad fisica aerobico cardio general minimo sedentario',
    a: [
      'La OMS (2020) recomienda a los adultos 150–300 minutos semanales de actividad aeróbica moderada, o 75–150 de vigorosa, o una combinación equivalente.',
      'Además, recomienda ejercicios de fortalecimiento muscular de intensidad moderada o mayor, que trabajen todos los grupos musculares principales, 2 o más días por semana.',
    ],
    src: [
      { t: 'Bull et al. World Health Organization 2020 guidelines on physical activity and sedentary behaviour. Br J Sports Med, 2020.', u: PMC('PMC7719906') },
    ],
    rel: ['acsm-2026', 'cardio'],
  },
  {
    id: 'acsm-2026',
    title: 'Lo esencial según la ACSM (2026)',
    q: ['¿Qué es lo más importante para progresar?', '¿Qué dice la última guía de la ACSM?'],
    kw: 'importante esencial basico principiante empezar acsm guia 2026 constancia adherencia consejo general',
    a: [
      'La ACSM publicó en 2026 una nueva postura sobre el entrenamiento de fuerza, basada en 137 revisiones sistemáticas con más de 30 000 participantes.',
      'Su mensaje principal: el mayor beneficio está en pasar de no entrenar a entrenar. Lo prioritario para la mayoría es entrenar con regularidad, con un programa que se ajuste a tus objetivos, que te guste y que sea seguro, porque un programa demasiado exigente para mantenerlo pierde eficacia.',
      'Entrenar al fallo, el tipo de material (máquinas o peso libre) y la periodización compleja no influyeron de forma consistente en el adulto sano medio. Las rutinas en casa, con bandas o con el propio peso también mostraron beneficios claros.',
    ],
    src: [
      { t: 'ACSM. Resistance training guidelines update, 2026.', u: 'https://acsm.org/resistance-training-guidelines-update-2026/' },
    ],
    rel: ['oms', 'maquinas'],
  },
  {
    id: 'maquinas',
    title: 'Máquinas o peso libre',
    q: ['¿Es mejor máquina o peso libre?', '¿Puedo entrenar en casa?'],
    kw: 'maquina maquinas peso libre mancuernas barra casa bandas elasticas propio peso calistenia material',
    a: [
      'Según la revisión de la ACSM de 2026, el tipo de material (máquinas o peso libre) no influyó de forma consistente en los resultados del adulto sano medio.',
      'Las rutinas en casa, con bandas elásticas o con el propio peso corporal también mostraron beneficios claros en fuerza, masa muscular y función física.',
    ],
    src: [
      { t: 'ACSM. Resistance training guidelines update, 2026.', u: 'https://acsm.org/resistance-training-guidelines-update-2026/' },
    ],
    rel: ['acsm-2026'],
  },
  {
    id: 'calentamiento',
    title: 'Calentamiento',
    q: ['¿Sirve calentar antes de entrenar?'],
    kw: 'calentar calentamiento antes previo warm up activacion',
    a: [
      'Una revisión sistemática con metaanálisis de 32 estudios de alta calidad encontró que calentar mejoró el rendimiento en el 79 % de los criterios analizados.',
      'Para ahorrar tiempo, una revisión de 2021 sugiere limitar el calentamiento a series de aproximación específicas del ejercicio.',
    ],
    src: [
      { t: 'Fradkin, Zazryn y Smoliga. Effects of warming-up on physical performance: a systematic review with meta-analysis. J Strength Cond Res, 2010.', u: PM(19996770) },
      { t: 'Iversen et al. No Time to Lift? Sports Med, 2021.', u: PM(34125411) },
    ],
    rel: ['estiramientos'],
  },
  {
    id: 'estiramientos',
    title: 'Estirar antes de entrenar',
    q: ['¿Estiro antes de entrenar?', '¿El estiramiento quita fuerza?'],
    kw: 'estirar estiramiento estiramientos estatico antes flexibilidad perder fuerza',
    a: [
      'Una revisión sistemática encontró que el estiramiento estático reduce poco el rendimiento si se mantiene menos de 60 segundos por músculo (−1,1 %) y más si se mantiene 60 segundos o más (−4,6 %).',
      'Los autores recomiendan, si estiras, hacerlo dentro de un calentamiento que después incluya actividad dinámica.',
    ],
    src: [
      { t: 'Behm et al. Acute effects of muscle stretching on physical performance, range of motion, and injury incidence. Appl Physiol Nutr Metab, 2016.', u: PM(26642915) },
    ],
    rel: ['calentamiento', 'recorrido'],
  },
  {
    id: 'tempo',
    title: 'Velocidad de las repeticiones',
    q: ['¿Bajo el peso lento?', '¿Qué tempo uso?'],
    kw: 'tempo velocidad lento rapido bajar subir excentrica duracion repeticion segundos cadencia',
    a: [
      'Un metaanálisis encontró una hipertrofia similar con duraciones de repetición de 0,5 a 8 segundos. Las repeticiones voluntariamente muy lentas (más de 10 segundos) parecieron peores.',
      'La evidencia es limitada: solo se incluyeron 8 estudios.',
    ],
    src: [
      { t: 'Schoenfeld, Ogborn y Krieger. Effect of repetition duration during resistance training on muscle hypertrophy. Sports Med, 2015.', u: PM(25601394) },
    ],
    rel: ['recorrido', 'cargas'],
  },
  {
    id: 'recorrido',
    title: 'Recorrido completo o parcial',
    q: ['¿Hago el recorrido completo?', '¿Sirven las parciales?'],
    kw: 'recorrido rango movimiento completo parcial parciales profundidad rom bajar',
    a: [
      'Un metaanálisis de 16 estudios encontró que entrenar con recorrido completo mejoró más la fuerza y la hipertrofia de piernas que el recorrido parcial.',
      'Un reanálisis posterior encontró una diferencia trivial a favor del recorrido completo y sugirió que las parciales en posición de músculo estirado podrían funcionar igual de bien para ganar músculo.',
    ],
    src: [
      { t: 'Pallarés et al. Effects of range of motion on resistance training adaptations: A systematic review and meta-analysis. Scand J Med Sci Sports, 2021.', u: PM(34170576) },
      { t: 'Wolf et al. Reanálisis bayesiano de recorrido parcial frente a completo. Int J Strength Cond, 2023.' },
    ],
    rel: ['tempo'],
  },
  {
    id: 'cardio',
    title: 'Cardio y pesas a la vez',
    q: ['¿El cardio quita músculo?', '¿Hago cardio antes o después de pesas?'],
    kw: 'cardio correr bici aerobico resistencia concurrente interferencia pesas antes despues orden quitar musculo',
    a: [
      'Un metaanálisis encontró que combinar cardio y fuerza produjo algo menos de hipertrofia y fuerza que entrenar solo fuerza. La interferencia dependió del tipo, la frecuencia y la duración del cardio: más frecuencia y más duración se asociaron con peores resultados.',
      'Otro metaanálisis encontró que, en la misma sesión, hacer primero fuerza y luego cardio favoreció la fuerza dinámica de piernas.',
    ],
    src: [
      { t: 'Wilson et al. Concurrent training: a meta-analysis examining interference of aerobic and resistance exercises. J Strength Cond Res, 2012.' },
      { t: 'Eddens et al. The Role of Intra-Session Exercise Sequence in the Interference Effect. Sports Med, 2017.', u: PM(28917030) },
    ],
    rel: ['oms'],
  },
  {
    id: 'poco-tiempo',
    title: 'Entrenar con poco tiempo',
    q: ['Tengo poco tiempo, ¿cómo entreno?', '¿Sirven las superseries?'],
    kw: 'poco tiempo rapido corto superserie superseries biserie drop set rest pause eficiente prisa minutos',
    a: [
      'Según una revisión de 2021, las superseries, las series descendentes (drop sets) y el rest-pause reducen aproximadamente a la mitad el tiempo de entrenamiento manteniendo el volumen.',
      'También recomienda priorizar ejercicios multiarticulares con recorrido completo, al menos 4 series semanales por grupo muscular y 6–15 repeticiones máximas. Estos métodos probablemente sirven más para ganar músculo que para la fuerza máxima.',
    ],
    src: [
      { t: 'Iversen et al. No Time to Lift? Designing Time-Efficient Training Programs for Strength and Hypertrophy. Sports Med, 2021.', u: PM(34125411) },
    ],
    rel: ['volumen', 'descanso'],
  },
  {
    id: 'mayores',
    title: 'Fuerza en personas mayores',
    q: ['¿Es seguro entrenar fuerza con más de 65 años?'],
    kw: 'mayores mayor edad anciano anciana jubilado tercera edad años abuelo seguro',
    a: [
      'La NSCA publicó en 2019 una postura sobre el entrenamiento de fuerza en personas mayores. Concluye que sus beneficios superan con creces los riesgos cuando se aplica correctamente, y que los programas deben individualizarse.',
    ],
    src: [
      { t: 'Fragala et al. Resistance Training for Older Adults: Position Statement From the National Strength and Conditioning Association. J Strength Cond Res, 2019.', u: PM(31343601) },
    ],
    rel: ['oms', 'acsm-2026'],
  },
  {
    id: '1rm',
    title: 'Cómo calcula Forja el 1RM',
    q: ['¿Cómo se calcula el 1RM estimado?'],
    kw: '1rm rm repeticion maxima estimado estimar calcular epley formula maximo',
    a: [
      'Forja usa la fórmula de Epley: 1RM = peso × (1 + repeticiones / 30).',
      'Solo la aplica con series de 10 repeticiones o menos, porque las estimaciones son más precisas con pocas repeticiones.',
    ],
    src: [
      { t: 'Reynolds et al. J Strength Cond Res, 2006;20(3):584-592.' },
    ],
    rel: ['cargas'],
  },
  {
    id: 'dolor',
    title: 'Dolor o lesiones',
    q: ['Me duele al hacer un ejercicio'],
    kw: 'dolor duele lesion lesionado molestia hombro rodilla espalda lumbar pinchazo tendinitis medico',
    a: [
      'No puedo valorar dolores ni lesiones. Si un ejercicio te causa dolor, detente y consulta a un profesional sanitario (médico o fisioterapeuta).',
    ],
    src: [],
    note: 'Aviso de seguridad.',
    rel: [],
  },
];

// ---------- Búsqueda ----------
export const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const STOP = new Set(('a al algo como con cual cuales cuando de del el ella en es esa ese eso esta este esto la las le lo los me mi mis mas muy o para pero por porque que se si sin sobre su sus te tu tus un una unos unas y ya hay hacer hago hace debo deberia puedo tengo tiene cuanto cuanta cuantos cuantas mejor ser son era yo usar uso sirve vale merece pena dime explica quiero saber').split(' '));
export const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
export function stem(w) {
  let t = w;
  if (t.length > 4) t = t.replace(/(es|s)$/, '');
  return t.length > 6 ? t.slice(0, 6) : t;
}
export const stems = (s) => words(s).filter((w) => !STOP.has(w)).map(stem);

const INDEX = KB.map((e) => ({ e, set: new Set(stems(`${e.title} ${e.q.join(' ')} ${e.kw}`)), title: new Set(stems(e.title)) }));
const DF = new Map();
for (const { set } of INDEX) for (const s of set) DF.set(s, (DF.get(s) || 0) + 1);
const idf = (s) => Math.log(1 + KB.length / (DF.get(s) || KB.length));

export function search(q) {
  const qs = [...new Set(stems(q))];
  // Las palabras del título pesan un 50 % más, para desempatar entre temas parecidos.
  return INDEX.map(({ e, set, title }) => ({ e, score: qs.reduce((a, s) => a + (set.has(s) ? idf(s) * (title.has(s) ? 1.5 : 1) : 0), 0) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}
export const byId = (id) => KB.find((e) => e.id === id);
// Umbral mínimo: al menos una palabra poco común de la pregunta tiene que coincidir.
export const MIN_SCORE = 1.6;
