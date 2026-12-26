# Documento de Requerimientos y Plan de Implementación: Nivelador, Simplificador y Armonizador de Partituras de Piano

## 1. Visión General del Proyecto

Desarrollar una aplicación web en **TypeScript** capaz de importar partituras en formato editable (**MusicXML** como formato principal y **ABC** en una fase posterior), analizar sus factores de dificultad técnica y generar arreglos simplificados progresivos para estudiantes de piano. El sistema debe **proteger la melodía original** para que la pieza siga siendo reconocible, aligerar el acompañamiento, estabilizar los ritmos, reducir las aperturas de mano, **generar acompañamientos a partir de cifrado de acordes**, **armonizar automáticamente melodías sueltas** y permitir retoques manuales antes de exportar.
El aspecto de la web debe ser moderno, aprovechando que la pantalla es mas ancha que alta, utiliza un sidebar izquierdo para los controles y dejar mas espacio en vertical para las partituras. 

## 2. Stack Tecnológico

| Capa | Tecnología / Librería | Propósito | 
| ----- | ----- | ----- | 
| **Lenguaje y Build** | TypeScript + Vite | Tipado estricto para modelos musicales y compilación rápida en cliente. | 
| **Framework UI** | React (o Vue/Svelte) + Tailwind CSS | Interfaz reactiva para controles de nivelación, armonización, comparación y edición. | 
| **Renderizado MusicXML (Principal)** | `opensheetmusicdisplay` (OSMD) | Renderizado visual fiel de partituras de piano en doble pentagrama (clave de Sol y Fa). | 
| **Parseo / Edición MusicXML** | `@stringsync/musicxml` / `DOMParser` nativo | Lectura, manipulación (incluyendo etiquetas `<harmony>`) y serialización válida de `.musicxml` / `.mxl`. | 
| **Síntesis de Audio** | `smplr` | Reproducción con timbre de piano real (Soundfonts/Samples) y control de velocidad (*tempo*) sin alterar afinación. | 
| **Teoría Musical y Armonía** | `tonal` (`@tonaljs/*`) | Detección de acordes, escalas diatónicas, conducción de voces (*voice leading*), transposición y manejo enarmónico. | 
| **Notación ABC (Diferida)** | `abcjs` | Parseo y serialización de sintaxis ABC (incluyendo cifrado de acordes `"C"`, `"Am7"`) para una iteración final. | 

## 3. Requerimientos Funcionales (RF)

### RF-01: Ingesta y Normalización de Partituras

* **RF-01.1:** Importación prioritaria de archivos `.musicxml` (`.xml` / `.mxl`). Soporte para `.abc` planificado al final de la Fase 1.

* **RF-01.2:** Conversión de ambos formatos a un **Modelo Interno Unificado (`ScoreModel`)** agnóstico al formato de origen, preservando compases, armaduras, métricas, voces, asignación de manos (`right` / `left`) y **anotaciones de acordes** (`<harmony>` en MusicXML o cifrado entre comillas en ABC).

* **RF-01.3:** Conservación intacta de la versión original en memoria para permitir comparación A/B en cualquier momento.

### RF-02: Diagnóstico Automático de Dificultad

Evaluación automática antes y después de simplificar según cinco factores clave:

* **RF-02.1 Densidad armónica:** Promedio y máximo de notas simultáneas por tiempo/compás.

* **RF-02.2 Complejidad rítmica:** Presencia de síncopas, puntillos complejos y subdivisiones rápidas (semicorcheas o menores).

* **RF-02.3 Extensión y desplazamientos:** Apertura máxima de intervalos en una misma mano (ej. octavas o décimas) y distancia de saltos entre eventos consecutivos.

* **RF-02.4 Complejidad de tonalidad:** Número de sostenidos o bemoles en la armadura.

* **RF-02.5 Detección de tipo de partitura:** Identificación automática de si la entrada tiene dos manos completas, incluye cifrado de acordes (`chords`) o contiene únicamente melodía en la mano derecha.

### RF-03: Motor de Nivelación Progresiva (Reglas Deterministas)

Escalera de niveles preconfigurados (además de interruptores individuales para ajustes finos):

* **Nivel 1 — Principiante Inicial:**

  * *Mano derecha:* Solo línea melódica principal (sin voces interiores, octavas ni adornos).

  * *Mano izquierda:* Una sola nota fundamental (*root*) por compás o cada dos tiempos, restringida a una octava cómoda (`C2`–`G3`).

  * *Ritmo:* Regularización a figuras estables (negras, blancas, redondas).

* **Nivel 2 — Principiante:**

  * *Mano derecha:* Melodía principal + notas de apoyo puntual en tiempos fuertes; eliminación de trinos, mordentes y notas de adorno (*grace notes*).

  * *Mano izquierda:* Conversión de arpegios y bajos de Alberti en acordes en bloque sencillos (fundamental + quinta o tríada cerrada) en tiempos fuertes.

* **Nivel 3 — Intermedio Inicial:**

  * *Mano derecha:* Conserva acordes de hasta 2–3 notas con apertura máxima de sexta u octava reducida.

  * *Mano izquierda:* Mantiene patrones rítmicos básicos de acompañamiento (ej. bajo + acorde alternado) pero eliminando saltos mayores a una octava y reduciendo acordes de 4 notas a tríadas.

* **Nivel 4 — Original:** Partitura sin modificaciones estructurales.

### RF-04: Protección de Melodía y Transformaciones Específicas

* **RF-04.1 Protección de melodía:** Identificación de la voz melódica dominante (habitualmente la nota más aguda en la mano derecha) para garantizar que su contorno intervállico y frases principales permanezcan reconocibles.

* **RF-04.2 Colapso de arpegios:** Agrupación de notas arpegiadas en un mismo tiempo/compás mediante `Chord.detect` (`tonal`) para sintetizarlas en su acorde base o nota fundamental.

* **RF-04.3 Estabilización rítmica:** Absorción de notas de paso muy breves o síncopas complejas hacia el pulso principal más cercano, recalculando duraciones para que cada compás sume exactamente su métrica.

* **RF-04.4 Reducción de rango (Ergonomía):** Transposición por octavas de notas aisladas en el bajo o inversión de acordes para evitar que la mano supere una extensión configurable (ej. máximo 1 octava o sexta) o realice saltos bruscos.

### RF-05: Generación de Acompañamiento desde Anotaciones de Acordes (*Chord-to-Accompaniment*)

Para partituras que incluyan anotaciones de cifrado americano (ej. `C`, `Am7`, `G7`, `F/A`):

* **RF-05.1 Modo de sustitución/adición:** Opción para **añadir** (si no existe mano izquierda) o **sustituir** las notas de la mano izquierda por patrones generados a partir de los acordes anotados.

* **RF-05.2 Selector de patrones por dificultad:**

  * **1 acorde por compás:** Redonda en el tiempo 1 (fundamental sola o fundamental + quinta).

  * **2 acordes por compás:** Dos blancas en tiempos 1 y 3 (en 4/4).

  * **4 acordes por compás:** Negras en cada tiempo (estilo balada/pop, en bloque o bajo + acorde).

  * **Acorde quebrado:** Acorde en grupos: fundamental y después 3ª + 5ª (por ejemplo `1`, `3+5`), con densidad de una nota por blanca (en 3/4, negra y blanca) o de una o dos notas por negra.

  * **Arpegio:** Notas ascendentes o ascendente-descendente (`1–5–8` o `1–3–5–8`), con densidad configurable de una nota por blanca o de una o dos notas por negra.

  * **Bajo Alberti:** `bajo – agudo – medio – agudo` (ej. `C3–G3–E3–G3`), con densidad configurable de una nota por blanca o de una o dos notas por negra.

* **RF-05.3 Conducción de voces (*Voice Leading*):** Selección automática de la inversión de acorde más cercana al compás anterior dentro de una tesitura cómoda (`C2`–`G3`/`C4`) para minimizar saltos en la mano izquierda.

### RF-06: Armonización Automática de Melodías (*Melody-to-Chord Harmonizer*)

Para partituras que únicamente contengan la línea melódica en la mano derecha:

* **RF-06.1 Sugerencia algorítmica de acordes:** Análisis por compás (o medio compás) utilizando la tonalidad (`Key.majorKey` / `Key.minorKey` de `tonal`) para puntuar y proponer los acordes diatónicos que mejor encajan con la melodía:

  * Priorización de acordes principales (`I`, `IV`, `V`, `vi`).

  * Mayor peso a las notas melódicas que caen en tiempos fuertes o tienen mayor duración.

  * Reglas de coherencia de progresión (favorecer cadencias naturales como `V → I`, `IV → V`, `ii → V` y resolución final en la tónica `I`).

* **RF-06.2 Revisión y edición de la propuesta:** Los acordes propuestos se muestran sobre el pentagrama como cifrado editable, permitiendo al usuario aceptar la sugerencia global o cambiar un acorde puntual eligiendo entre los 2–3 mejores candidatos para ese compás.

* **RF-06.3 Integración con el generador de mano izquierda:** Una vez definidos o editados los acordes, el sistema reutiliza directamente el motor del **RF-05** para construir la mano izquierda con el patrón elegido (1, 2, 4 acordes, arpegio, bajo Alberti, etc.).

### RF-07: Transposición Independiente de Tonalidad

* **RF-07.1:** Herramienta separada de la nivelación de notas para transportar la pieza completa (notas y cifrado de acordes) a tonalidades más amigables para principiantes (ej. **Do Mayor / La menor**, **Sol Mayor / Mi menor**, **Fa Mayor / Re menor**), recalculando alteraciones con `tonal`.

### RF-08: Previsualización, Práctica y Retoque Manual

* **RF-08.1 Vista dual / comparativa:** Visualización sincronizada o alternable entre la partitura original y la nivelada/armonizada.

* **RF-08.2 Reproducción con `smplr` y control de velocidad:** Botón Play/Pause con selector de tempo (`50%`, `75%`, `100%`) sin alterar la afinación, utilizando los eventos MIDI de `ScoreModel`.

* **RF-08.3 Editor de retoque rápido (Piano Roll / Inspector de compás):** Selección de cualquier compás tras el proceso automático para eliminar una nota sobrante, alargar una figura, cambiar el acorde sugerido o recuperar una nota original.

* **RF-08.4 Coloreado de notas por nombre:** Opción activable/desactivable en el panel de control que colorea las cabezas de nota según su nombre natural, independientemente de la octava y de la enarmonía, usando las opciones de coloreado de OSMD (`coloringMode: ColoringModes.CustomColorSet`, `coloringSetCustom` y `coloringEnabled`). Mapa de colores: Do marrón, Re rojo, Mi naranja, Fa amarillo, Sol verde, La azul, Si violeta (el conjunto de 8 colores que exige OSMD incluye además el color de los silencios).

### RF-09: Exportación

* **RF-09.1:** Exportar la partitura resultante (incluyendo acordes si existen) en formato **MusicXML** (principal) y **ABC** (diferido).

* **RF-09.2:** Exportar a **MIDI** y vista de impresión limpia (**PDF** mediante impresión nativa del SVG renderizado).

## 4. Requerimientos No Funcionales (RNF)

* **RNF-01 Integridad métrica absoluta:** Ninguna regla de simplificación, sustitución por acordes ni armonización puede generar compases incompletos o excedidos en duración respecto a la indicación de compás vigente.

* **RNF-02 Procesamiento 100 % en cliente (MVP):** Toda la lógica de parseo, análisis, nivelación, armonización y reproducción debe ejecutarse en el navegador sin latencia de servidor ni costes de API en la Fase 1.

* **RNF-03 Arquitectura funcional pura:** Las reglas de transformación y generación de patrones deben implementarse como funciones puras para facilitar pruebas unitarias con Vitest/Jest.

* **RNF-04 Rendimiento:** La nivelación o generación de acompañamiento de una pieza estándar de 64–128 compases debe ejecutarse en menos de `150 ms`.

## 5. Modelo de Datos Interno (`ScoreModel`)

```ts
export type Hand = 'right' | 'left';

export interface ChordSymbol {
  symbol: string;          // Ej. "C", "Am7", "G7", "F/A"
  startBeat: number;       // Posición dentro del compás (0, 2...)
  isSuggested?: boolean;   // true si fue propuesto por el armonizador automático
}

export interface NoteEvent {
  id: string;
  midi: number;            // Ej. 60 = C4
  pitchName: string;       // Ej. "C4", "F#4"
  startBeat: number;       // Posición dentro del compás (0, 0.5, 1...)
  durationBeats: number;   // Duración en negras (1 = negra, 0.5 = corchea)
  voice: number;
  hand: Hand;
  isGraceNote?: boolean;   // Adornos / apoyaturas
  tieStart?: boolean;
  tieStop?: boolean;
  isMelody?: boolean;      // Etiquetado por el detector de melodía
}

export interface Measure {
  number: number;
  timeSignature: [number, number]; // Ej. [4, 4]
  keySignature: string;            // Ej. "C", "Bb", "F#m"
  chords?: ChordSymbol[];          // Anotaciones de acordes (originales o sugeridas)
  events: NoteEvent[];
}

export interface ScoreModel {
  title: string;
  tempoBpm: number;
  measures: Measure[];
}
```

## 6. Plan de Implementación por Fases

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