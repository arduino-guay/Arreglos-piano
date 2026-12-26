# Producto

<!-- impeccable:product-schema 1 -->

## Plataforma

web

## Stack

TypeScript + Vite, React y Tailwind CSS (definido en `especificacion-de-requerimientos.md`). Renderizado de partituras con `opensheetmusicdisplay`, síntesis de piano con `smplr`, teoría musical con `tonal` y `abcjs` diferido para la Fase 1. Despliegue previsto como app web estática publicada; procesamiento 100 % en cliente en el MVP.

## Usuarios

Uso personal del autor del proyecto, que quiere convertir partituras de piano en arreglos progresivamente simplificados para practicar a su nivel. La especificación original también menciona estudiantes de piano como beneficiarios del resultado, pero el usuario confirmado de la herramienta es el propio autor.

## Propósito del producto

Importar una partitura editable (MusicXML como formato principal y ABC en una fase posterior), diagnosticar su dificultad técnica y generar arreglos simplificados progresivos que preserven la melodía original. Permite aligerar el acompañamiento, estabilizar ritmos, reducir aperturas de mano, generar acompañamiento a partir de cifrado de acordes, armonizar melodías sueltas, retocar manualmente y exportar. El éxito es obtener en el navegador un arreglo determinista, métricamente íntegro y reproducible, listo para practicar o imprimir.

## Posicionamiento

Herramienta local en navegador que combina un motor determinista de nivelación por reglas puras (con integridad métrica absoluta) y generación/armonización de acompañamiento desde acordes, con retoque manual y exportación MusicXML/MIDI; sin depender de servidor ni de IA en la Fase 1.

## Contexto operativo

El autor carga archivos `.musicxml` / `.xml` / `.mxl` (y `.abc` más adelante) en una web estática. La pantalla es más ancha que alta: sidebar izquierdo para controles y mayor espacio vertical para las partituras. Flujos reales: diagnóstico antes/después, comparación Original vs. Simplificada, reproducción con control de tempo (50/75/100 %), edición por compás y exportación. Las fases y el progreso se siguen en `doc/fases.md`; el trabajo sigue las convenciones de código en español de `AGENTS.md`.

**Uso exclusivo en escritorio:** la aplicación nunca se utiliza desde móvil. Los ajustes visuales y las pruebas se realizan únicamente en viewport de escritorio; no es necesario repetir comprobaciones ni adaptaciones móviles en cada cambio.

## Capacidades y restricciones

- Ingesta y normalización a un `ScoreModel` agnóstico al formato, conservando original en memoria para comparación A/B.
- Diagnóstico automático: densidad armónica, complejidad rítmica, extensión/saltos, complejidad de tonalidad y tipo de partitura.
- Niveles 1–4 (Principiante Inicial, Principiante, Intermedio Inicial, Original) e interruptores finos.
- Protección de melodía, colapso de arpegios, estabilización rítmica, reducción de rango.
- Acompañamiento desde cifrado (añadir/sustituir mano izquierda) con patrones: 1, 2 y 4 acordes por compás, acorde quebrado en grupos, arpegio y bajo Alberti, con densidad configurable (1 nota por blanca, 1 o 2 por negra) y conducción de voces.
- Armonización automática de melodías con candidatos editables por compás.
- Transposición independiente de tonalidad, vista dual, reproducción, inspector de compás y exportación MusicXML/MIDI/impresión PDF.
- Restricciones: integridad métrica absoluta; todo en cliente en el MVP; reglas como funciones puras testeables; rendimiento < 150 ms en piezas de 64–128 compases.
- Fase 2 (IA y separación avanzada de melodía) es opcional y posterior; ABC queda diferido al final de la Fase 1.
- Pendiente de decidir: sin archivos de partituras de ejemplo ni fixtures en el repositorio.

## Compromisos de marca

Interfaz en español. Nombre visible: «Arreglos-piano». Sin identidad visual, logotipo ni referencias estéticas definidas todavía.

## Evidencia disponible

Solo documentación: `especificacion-de-requerimientos.md`, `plan-implementacion.md`, `doc/fases.md` y `AGENTS.md`. No hay partituras de muestra ni activos gráficos; el trabajo futuro no debe inventar testimonios, clientes ni datos de ejemplo inexistentes.

## Principios de producto

1. La métrica manda: ninguna transformación puede romper la suma de duraciones de un compás.
2. La melodía original es intocable en su contorno e identidad.
3. El motor es determinista y puro en el MVP; la IA solo entrará como capa opcional tras el validador métrico.
4. Todo ocurre en el cliente, sin latencia de servidor ni costes de API.
5. El arreglo generado es un borrador editable, no una caja negra.
