# Checklist de Seguimiento — Nivelador, Simplificador y Armonizador de Partituras de Piano

Usa este documento para marcar el progreso de cada fase y sprint del proyecto.

---

## Fase 1: Núcleo Algorítmico y MVP Funcional (Sin IA)

### Sprint 1: Cimientos, Modelo Interno, Flujo MusicXML y Audio (`smplr`)
- [x] Configurar proyecto base con Vite + React + TypeScript + Tailwind CSS.
- [x] Definir interfaces del modelo interno: `ScoreModel`, `Measure`, `ChordSymbol` y `NoteEvent`.
- [x] Implementar parser `musicXmlToModel.ts` (doble pentagrama `staff 1` / `staff 2` y etiquetas `<harmony>`).
- [x] Implementar serializador `modelToMusicXml.ts` preservando compases, voces, armaduras y acordes.
- [x] Integrar `opensheetmusicdisplay` (OSMD) para renderizado visual de MusicXML.
- [x] Integrar `smplr` (p. ej. `SplendidGrandPiano`) para reproducción MIDI desde `ScoreModel`.
- [x] Añadir controles de reproducción Play/Pause y selector de velocidad (`50%`, `75%`, `100%`) sin cambiar afinación.
- [x] Implementar validador de integridad métrica por compás (`RNF-01`).
- [x] Añadir opción de coloreado de notas por nombre con OSMD (`coloringMode: CustomColorSet` y `coloringSetCustom`: Do marrón, Re rojo, Mi naranja, Fa amarillo, Sol verde, La azul, Si violeta; independiente de octava y enarmonía) (`RF-08.4`).
- [x] **Entregable Sprint 1:** Cargar un MusicXML (con o sin acordes), visualizarlo en OSMD, reproducirlo con `smplr` y re-serializarlo sin pérdida.

### Sprint 2: Motor de Análisis y Reglas Base de Simplificación
- [x] Integrar `tonal` (`@tonaljs/*`) para análisis armónico, intervalos y manejo enarmónico.
- [x] Implementar diagnóstico automático de dificultad (`RF-02`): densidad armónica, complejidad rítmica, extensión/saltos, tonalidad y tipo de entrada.
- [x] Implementar `tagMelody` para identificar y proteger la línea melódica principal.
- [x] Implementar regla pura `removeOrnaments` (trinos, mordentes, *grace notes*).
- [x] Implementar regla pura `collapseArpeggios` (usando `Chord.detect` de `tonal`).
- [x] Implementar regla pura `reduceChordDensity` (reducción de acordes densos).
- [x] Implementar regla pura `constrainHandRange` (reducción de aperturas y saltos).
- [x] Implementar estabilización rítmica respetando la suma exacta de cada compás.
- [x] Configurar los 3 perfiles preestablecidos: *Principiante*, *Intermedio Inicial* y *Original*.
- [x] Mostrar comparativa de métricas de diagnóstico (antes vs. después).
- [x] **Entregable Sprint 2:** Nivelador funcional en tiempo real para partituras MusicXML de dos manos.

### Sprint 3: Acompañamiento por Acordes y Armonizador Automático
- [x] Implementar `chordToAccompaniment.ts` con modo añadir/sustituir mano izquierda.
- [x] Crear patrones de acompañamiento:
  - [x] 1 acorde por compás (redonda: fundamental o fundamental + quinta).
  - [x] 2 acordes por compás (blancas en tiempos 1 y 3).
  - [x] 4 acordes por compás (negras en cada tiempo).
  - [x] Acorde quebrado en grupos (`fundamental` y después `3ª + 5ª`) y Arpegio (ascendente-descendente).
  - [x] Bajo Alberti (`bajo – agudo – medio – agudo`).
  - [x] Densidad de acompañamiento configurable (1 nota por blanca, 1 o 2 por negra) para acorde quebrado, arpegio y bajo Alberti.
- [x] Implementar conducción de voces (*voice leading*) para minimizar saltos entre compases.
- [x] Implementar `melodyHarmonizer.ts`: puntuación diatónica con `tonal` (`Key.majorKey` / `Key.minorKey`).
- [x] Añadir heurísticas de peso en tiempos fuertes y transiciones naturales (`V → I`, `IV → V`, `ii → V`).
- [x] Devolver top 2–3 candidatos de acorde por compás.
- [x] Crear UI de revisión/edición de cifrado sobre el pentagrama y selector de patrón de acompañamiento.
- [x] Inspector de cifrado por compás marcado: alternativas propuestas con puntuación, cifrado libre validado y deshacer/restablecer.
- [x] **Entregable Sprint 3:** Sustitución/generación de mano izquierda desde acordes existentes y armonización automática de melodías.

### Sprint 4: Práctica, Retoque Manual, Exportación y Soporte ABC
- [x] Implementar herramienta independiente de **Transposición de Tonalidad** (notas y acordes).
- [x] Añadir a la impresión el numerado de páginas y título en todas las páginas
- [ ] Añadir vista comparativa dual / alternable (Original vs. Simplificada).
- [ ] Implementar editor de retoque rápido por compás (Piano Roll / Inspector para borrar notas, ajustar duraciones o cambiar acordes).
- [ ] Implementar exportación a `.musicxml`.
- [ ] Implementar exportación a `.mid`.
- [x] Implementar vista de impresión limpia para PDF (impresión nativa del SVG).
- [x] Mostrar cifrado de acordes en el pentagrama al añadir/sustituir acompañamiento.
- [x] Añadir cifrado de acordes basado en el acompañamiento actual cuando la partitura no trae acordes y el acompañamiento está desactivado.
- [x] Permitir edición de título y subtítulo de la obra.
- [x] Añadir control deslizante de balance de volumen entre mano izquierda y derecha en la cabecera.
- [x] Marcar un compás con el ratón para situar el cursor y reproducir desde ese compás.
- [x] Activar el coloreado de notas por defecto.
- [ ] *(Diferido)* Integrar `abcjs` e implementar `abcToModel.ts` y `modelToAbc.ts`.
- [ ] **Entregable Sprint 4:** Versión 1.0 completa, 100 % determinista y ejecutada en navegador.

---

## Fase 2: Evolución Inteligente (Incorporación Opcional de IA)

- [ ] Definir endpoint ligero (*Edge Function* / API) con salida estructurada JSON.
- [ ] Separación inteligente de melodía en texturas polifónicas complejas.
- [ ] Rearmonización avanzada (séptimas, dominantes secundarios, préstamos modales, estilos pop/jazz/clásico).
- [ ] Arreglos idiomáticos por género (vals, balada, bossa nova, *stride* básico).
- [ ] Sugerencia automática de digitación (*fingering* `1`–`5`).
- [ ] Conectar la salida JSON de la IA al **Validador Métrico de la Fase 1** antes de renderizar.

---

## Criterios de Calidad Transversales
- [ ] `RNF-01`: Integridad métrica verificada con tests unitarios en todas las transformaciones.
- [ ] `RNF-02`: Procesamiento de Fase 1 ejecutado 100 % en cliente.
- [ ] `RNF-03`: Reglas de `simplifier/` implementadas como funciones puras (con tests en Vitest/Jest).
- [ ] `RNF-04`: Nivelación o armonización de piezas de 64–128 compases en menos de `150 ms`.