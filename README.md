# Arreglos-piano

Aplicación web estática para **nivelar, simplificar y armonizar partituras de piano** en el navegador. Carga un MusicXML (`.musicxml`, `.xml` o `.mxl`), diagnostica su dificultad técnica y genera arreglos progresivamente más sencillos que conservan la melodía original, listos para practicar, exportar o imprimir.

Todo el procesamiento del MVP ocurre en el cliente: sin servidor ni IA, con reglas deterministas y un validador métrico que garantiza que ninguna transformación rompe la suma de duraciones de cada compás.

## Funcionalidades

- **Importación MusicXML** (plano o `.mxl` comprimido) con doble pentagrama y cifrado de acordes (`<harmony>`), normalizado a un modelo interno propio y re-serializable sin pérdida.
- **Diagnóstico de dificultad** antes y después de simplificar: densidad armónica, complejidad rítmica, extensión y saltos, tonalidad y tipo de partitura.
- **Nivelador por perfiles**: *Principiante*, *Intermedio Inicial* y *Original*, con interruptores finos por regla y por mano:
  - quitar adornos (trinos, mordentes, *grace notes*),
  - colapsar arpegios,
  - reducir densidad de acordes,
  - limitar extensión y saltos,
  - estabilizar el ritmo.
- **Protección de la melodía** principal en todas las transformaciones.
- **Acompañamiento por acordes**: sustituir la mano izquierda o añadir una voz nueva, con patrones de 1, 2 y 4 acordes por compás, acorde quebrado en grupos (fundamental y 3ª + 5ª), arpegio y bajo Alberti, con densidad configurable (1 nota por blanca, 1 o 2 por negra) y conducción de voces.
- **Armonizador automático** de melodías con inspector de cifrado por compás en el margen derecho (alternativas propuestas con puntuación, cifrado libre validado, deshacer y restablecer) y opción de añadir cifrado sobre el acompañamiento actual cuando la partitura no trae acordes.
- **Reproducción** con sonido de piano muestreado (`smplr`) y control de velocidad (50 %, 75 %, 100 %) sin alterar la afinación.
- **Renderizado de partitura** con OpenSheetMusicDisplay, coloreado de notas por nombre activado por defecto, cifrado visible en el pentagrama y vista Original / Simplificada.
- **Edición de título y subtítulo** de la obra desde la cabecera de la partitura.
- **Exportación** de la vista activa a `MusicXML` y **vista de impresión** A4 configurable (compases por línea y líneas por página) con espaciado horizontal compacto y ajuste automático de escala para respetar la paginación, lista para imprimir o guardar en PDF.

El estado detallado por fases y sprints se mantiene en [doc/fases.md](doc/fases.md).

## Stack

| Capa | Tecnología |
| --- | --- |
| Lenguaje y build | TypeScript + Vite |
| Interfaz | React + Tailwind CSS |
| Renderizado de partituras | `opensheetmusicdisplay` |
| Síntesis de audio | `smplr` |
| Teoría musical | `tonal` |
| MusicXML | `@stringsync/musicxml`, `jszip`, `DOMParser` |
| Pruebas | Vitest + jsdom |

## Requisitos

- Node.js 22 o superior (ver `.github/workflows/publicar.yml`).
- npm.
- Navegador de escritorio con Web Audio (la aplicación está pensada solo para escritorio).

## Puesta en marcha

```bash
npm install
npm run dev
```

| Script | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo de Vite. |
| `npm run build` | Comprueba tipos y genera la aplicación estática en `dist/`. |
| `npm run preview` | Sirve localmente la build de producción. |
| `npm test` | Ejecuta las pruebas unitarias con Vitest. |
| `npm run typecheck` | Comprueba tipos con `tsc -b`. |

## Uso básico

1. Abre la aplicación: se carga una partitura de ejemplo. Usa la cabecera para abrir tu propio archivo MusicXML.
2. Elige un **perfil de dificultad** o activa/desactiva reglas y manos en el panel lateral.
3. Alterna entre la vista **Original** y **Simplificada** y compara el diagnóstico en las notas al margen.
4. Opcionalmente activa el **acompañamiento** y elige acción, número de notas y patrón; revisa o cambia el cifrado propuesto por compás.
5. Reproduce con Play/Pause y velocidad, y descarga la vista activa como MusicXML.

## Estructura del proyecto

```text
src/
  acompanamiento/   Generación de acompañamiento desde cifrado y patrones de mano izquierda
  analisis/         Diagnóstico de dificultad y detección de la melodía principal
  armonia/          Armonización automática de melodías y análisis tonal
  audio/            Línea de tiempo, motor de reproducción y hook del reproductor
  componentes/      Componentes React (cabecera, panel de control, visor, notas al margen…)
  ejemplos/         Partitura MusicXML de ejemplo
  estilos/          Hojas de estilo y fuentes
  modelo/           Tipos, constantes y utilidades del modelo interno
  musicxml/         Lectura, parseo y serialización MusicXML / MXL
  simplificacion/   Reglas puras de simplificación y perfiles de dificultad
  validacion/       Validador de integridad métrica por compás
doc/                Seguimiento de fases y opciones del nivelador
partituras/         Partituras de ejemplo
```

## Flujo interno

```text
Archivo .musicxml / .mxl
        │  musicxml/musicXmlToModel.ts
        ▼
   ScoreModel  ──► validacion/validadorMetrico.ts
        │           analisis/diagnostico.ts
        │           simplificacion/perfiles.ts (reglas puras)
        │           armonia/melodyHarmonizer.ts
        │           acompanamiento/chordToAccompaniment.ts
        ▼
   musicxml/modelToMusicXml.ts ──► OSMD (render) y smplr (audio)
```

## Documentación

- [especificacion-de-requerimientos.md](especificacion-de-requerimientos.md): requisitos funcionales y no funcionales.
- [plan-implementacion.md](plan-implementacion.md): plan de implementación por fases.
- [doc/fases.md](doc/fases.md): checklist de progreso.
- [doc/nivelador-perfiles-opciones.md](doc/nivelador-perfiles-opciones.md): opciones de perfiles del nivelador.
- [doc/armonizacion-acordes.md](doc/armonizacion-acordes.md): cómo funciona la armonización automática y la elección de acordes para la melodía.
- [AGENTS.md](AGENTS.md): convenciones de código del proyecto.

## Despliegue

El flujo [`.github/workflows/publicar.yml`](.github/workflows/publicar.yml) ejecuta las pruebas, genera la aplicación y la publica en GitHub Pages en cada push a `master` (requiere que la fuente de Pages sea «GitHub Actions»). La ruta base de publicación se configura con la variable de entorno `VITE_BASE` (`/Arreglos-piano/` en el flujo), por lo que la app queda en <https://arduino-guay.github.io/Arreglos-piano/>.

## Fases pendientes

El Sprint 4 de la Fase 1 (transposición de tonalidad, vista comparativa dual, editor por compás, exportación MIDI/PDF y soporte ABC diferido) y la Fase 2 (capa opcional de IA) están pendientes; consulta [doc/fases.md](doc/fases.md) para el detalle.
