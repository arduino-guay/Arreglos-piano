## Plan de Implementación por Fases

### Fase 1: Núcleo Algorítmico y MVP Funcional (Sin IA)

#### Sprint 1: Cimientos, Modelo Interno, Flujo MusicXML y Audio (`smplr`)

* **Tareas:**

  * Configurar proyecto Vite + React + TypeScript + Tailwind CSS.

  * Definir las interfaces de `ScoreModel`, `Measure`, `ChordSymbol` y `NoteEvent`.

  * Implementar `musicXmlToModel.ts` y `modelToMusicXml.ts` manejando doble pentagrama (`staff 1` / `staff 2`) y etiquetas `<harmony>` para acordes.

  * Integrar `opensheetmusicdisplay` (OSMD) para renderizado visual de MusicXML.

  * Integrar `smplr` (p. ej. `SplendidGrandPiano`) para reproducir los eventos del `ScoreModel` con control de Play/Pause y velocidad (`50%`–`100%`).

  * Implementar el validador de integridad métrica por compás.

  * Añadir la opción de coloreado de notas por nombre (independiente de octava y enarmonía) con las opciones de coloreado de OSMD (`coloringSetCustom`) y su interruptor en el panel de control.

* **Entregable:** Aplicación capaz de cargar una pieza MusicXML (con o sin acordes), visualizarla con OSMD (con coloreado opcional de notas por nombre), reproducirla con sonido realista de piano (`smplr`) y re-serializarla sin pérdida de información.

#### Sprint 2: Motor de Análisis y Reglas Base de Simplificación

* **Tareas:**

  * Integrar `tonal` para análisis armónico por compás/tiempo y transposición.

  * Implementar `tagMelody`: aislamiento y protección de la voz melódica superior.

  * Implementar reglas puras de reducción: `removeOrnaments`, `collapseArpeggios`, `reduceChordDensity`, `constrainHandRange`.

  * Crear los 4 perfiles preestablecidos de dificultad y métricas de diagnóstico (antes vs. después).

* **Entregable:** Nivelador funcional en tiempo real para partituras MusicXML de dos manos.

#### Sprint 3: Acompañamiento por Acordes y Armonizador Automático

* **Tareas:**

  * Implementar `chordToAccompaniment.ts`: librería de patrones puros para mano izquierda (1 acorde/compás, 2 acordes, 4 acordes, arpegio/acorde quebrado, bajo Alberti) con algoritmo de conducción de voces (*voice leading*).

  * Implementar `melodyHarmonizer.ts`: motor de puntuación diatónica (usando `tonal`) y transiciones armónicas básicas para proponer acordes a melodías sueltas, devolviendo candidatos alternativos por compás.

  * Crear UI de revisión/edición de acordes sobre el pentagrama y selector de patrón de acompañamiento.

* **Entregable:** Sustitución/generación de mano izquierda desde acordes existentes y armonización automática de melodías.

#### Sprint 4: Práctica, Retoque Manual, Exportación y Soporte ABC

* **Tareas:**

  * Añadir herramienta independiente de **Transposición de Tonalidad** (aplicada a notas y acordes).

  * Añadir vista comparativa (Original vs. Simplificada) y editor de retoque rápido por compás (Piano Roll / Inspector).

  * Implementar exportación a `.musicxml`, `.mid` y vista de impresión PDF.

  * *(Diferido)* Implementar `abcToModel.ts` y `modelToAbc.ts` junto con `abcjs` para añadir soporte de importación/exportación ABC.

* **Entregable:** Versión 1.0 completa, 100 % determinista y ejecutada en navegador.

### Fase 2: Evolución Inteligente (Incorporación Opcional de IA)

Una vez consolidado el motor determinista y su validador métrico, se puede incorporar una capa de IA en servidor ligero (*Edge Functions* / API) para ampliar la calidad estilística:

1. **Separación inteligente de melodía en texturas polifónicas:** Identificar la melodía principal cuando cruza entre manos o se oculta en voces intermedias.

2. **Rearmonización avanzada:** Complementar el armonizador determinista de la Fase 1 proponiendo acordes de séptima, dominantes secundarios, préstamos modales o progresiones de estilo pop/jazz/clásico.

3. **Arreglos idiomáticos por género:** Generar patrones de acompañamiento específicos según estilo (vals, balada, bossa nova, *stride* básico) respetando el nivel de dificultad elegido.

4. **Sugerencia automática de digitación (*fingering*):** Proponer números de dedos (`1`–`5`) para pasajes simplificados destinados a principiantes.

5. **Arquitectura de seguridad (IA + Validador):** La IA nunca generará MusicXML/ABC libre; devolverá únicamente operaciones estructuradas (JSON) o listas de `ChordSymbol` sobre el `ScoreModel` que pasarán obligatoriamente por el **Validador Métrico de la Fase 1** antes de renderizarse.