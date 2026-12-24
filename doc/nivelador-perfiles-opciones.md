# Nivelador: perfiles, reglas y opciones (Sprint 2)

Referencia de la configuración del motor de simplificación definido en
[`src/simplificacion/perfiles.ts`](../src/simplificacion/perfiles.ts).

## Orden de aplicación

Al aplicar un perfil, el pipeline es siempre el mismo y cada paso solo se ejecuta
si su regla está activa:

1. `tagMelody` — marca la melodía principal (se ejecuta siempre que haya alguna regla activa).
2. `removeOrnaments`
3. `collapseArpeggios`
4. `reduceChordDensity`
5. `constrainHandRange`
6. `estabilizarRitmo`

Si ninguna regla está activa (perfil **Original**), se devuelve una copia sin cambios.

Las reglas individuales del panel lateral son las mismas cinco; activarlas o
desactivarlas conserva las opciones del perfil seleccionado. Cambiar de perfil
restablece los interruptores a los valores por defecto de ese perfil.

Las casillas **Mano Izq** y **Mano Der** (ambas activas por defecto) limitan a qué
manos se aplican las reglas: las notas de una mano no seleccionada se conservan
intactas. Como cada regla opera por mano, el pipeline se ejecuta completo y al
final se restauran los eventos originales de la mano excluida.

El perfil **Original** tiene todas las reglas desactivadas; si se activan reglas
manualmente sobre él, usan los parámetros base de **Principiante Inicial**, de modo
que marcar las cinco casillas equivale a elegir ese perfil. Sobre cualquier otro
perfil, los interruptores conservan los parámetros propios de ese perfil (por
ejemplo, *Principiante* mantiene su límite de 2 notas por mano y su rejilla de
corcheas).

## Reglas

| Regla (casilla en UI) | Función | Qué hace |
| --- | --- | --- |
| Quitar adornos | `removeOrnaments` | Elimina notas de adorno (`isGraceNote`: apoyaturas y *grace notes*). No altera duraciones ni posiciones del resto. |
| Colapsar arpegios | `collapseArpeggios` | Detecta secuencias contiguas de notas sueltas (una por inicio, misma mano y voz) y las sustituye por su acorde base o su fundamental usando `Chord.detect` de `tonal`. El reemplazo conserva el inicio y la duración total de la secuencia. |
| Reducir densidad | `reduceChordDensity` | Limita las notas simultáneas por mano. Prioridad de conservación: melodía primero; después notas agudas en la mano derecha y graves (bajo) en la izquierda. Conserva duraciones. |
| Limitar extensión y saltos | `constrainHandRange` | Transpone notas por octavas para reducir aperturas simultáneas, saltos entre eventos consecutivos y ajustar la mano izquierda a una tesitura cómoda. No cambia ritmo ni posiciones y elimina duplicados que pueda generar. |
| Estabilizar ritmo | `estabilizarRitmo` | Cuantiza inicios y duraciones a una rejilla, absorbe colisiones entre notas y recorta cada grupo al hueco disponible para que el compás nunca exceda su métrica. En una misma posición de rejilla nunca se acumulan varias notas de melodía: se elige una única nota representativa. |

## Opciones por regla

### `collapseArpeggios` (`OpcionesColapsoArpegios`)

| Opción | Significado |
| --- | --- |
| `modo` | `'fundamental'`: deja la nota raíz del acorde detectado. `'acorde'`: genera un acorde en bloque. |
| `maxDuracionNotaBeats` | Duración máxima (en negras) de las notas que pueden formar parte de un arpegio. |
| `minimoNotas` | Número mínimo de notas contiguas para considerarlo arpegio. |
| `cantidadNotasAcorde` | Notas del acorde en bloque: `1` raíz, `2` raíz + quinta, `3` tríada. |
| `duracionMaximaSecuenciaBeats` | Duración total máxima de la secuencia colapsada. |
| `respetarMelodia` | Si es `true`, no colapsa secuencias que contengan notas marcadas como melodía. |

### `reduceChordDensity` (`OpcionesDensidadAcordes`)

| Opción | Significado |
| --- | --- |
| `maxNotasManoDerecha` | Máximo de notas simultáneas en la mano derecha (`0` = sin límite). |
| `maxNotasManoIzquierda` | Máximo de notas simultáneas en la mano izquierda (`0` = sin límite). |

La melodía siempre tiene prioridad cuando el límite obliga a descartar notas.

### `constrainHandRange` (`OpcionesExtensionMano`)

| Opción | Significado |
| --- | --- |
| `extensionMaximaManoDerechaSemitonos` | Apertura máxima simultánea de la mano derecha en semitonos (`0` = sin límite). `12` = una octava. |
| `extensionMaximaManoIzquierdaSemitonos` | Igual para la mano izquierda. |
| `saltoMaximoManoDerechaSemitonos` | Distancia máxima entre eventos consecutivos de la mano derecha (`0` = sin límite). |
| `saltoMaximoManoIzquierdaSemitonos` | Igual para la mano izquierda. |
| `ambitoManoDerecha` | Tesitura opcional `[mínimo, máximo]` en MIDI para la mano derecha. |
| `ambitoManoIzquierda` | Tesitura opcional `[mínimo, máximo]` en MIDI para la mano izquierda. |
| `respetarMelodia` | Si es `true`, no transpone notas marcadas como melodía ni grupos que la contengan. |

Ancla para reducir la apertura: la nota más aguda en la derecha y la más grave
(bajo) en la izquierda. El desplazamiento por saltos se aplica al grupo completo
solo si cabe dentro de la tesitura.

### `estabilizarRitmo` (`OpcionesEstabilizacionRitmica`)

| Opción | Significado |
| --- | --- |
| `subdivisionBeats` | Rejilla a la que se ajustan inicios y duraciones, en negras (`0.5` = corcheas, `0.25` = semicorcheas). |
| `duracionMinimaBeats` | Duración mínima tras regularizar, en negras. |
| `duracionesPermitidas` | Lista de figuras objetivo en negras. Si se omite, se conserva la duración cuantizada a la rejilla. |
| `absorberNotasBreves` | Si dos notas caen en la misma posición de rejilla, conserva el grupo más largo y descarta el otro. Si es `false`, fusiona los grupos. |
| `respetarMelodia` | Si es `true`, la melodía tiene prioridad en las colisiones de rejilla y nunca se fusiona con otra melodía (se elige la más cercana al pulso). Si es `false`, se trata como cualquier nota. |

Los adornos presentes se conservan intactos fuera de la cuantización.

## Perfiles preestablecidos

| Regla | Principiante Inicial | Principiante | Intermedio Inicial | Original |
| --- | :---: | :---: | :---: | :---: |
| Quitar adornos | ✔ | ✔ | ✔ | — |
| Colapsar arpegios | ✔ | ✔ | — | — |
| Reducir densidad | ✔ | ✔ | ✔ | — |
| Limitar extensión y saltos | ✔ | ✔ | ✔ | — |
| Estabilizar ritmo | ✔ | ✔ | ✔ | — |

### Parámetros por perfil

| Parámetro | Principiante Inicial | Principiante | Intermedio Inicial | Original (reglas manuales) |
| --- | --- | --- | --- | --- |
| Modo de colapso | fundamental | acorde | acorde | fundamental |
| Duración máx. por nota del arpegio | 2 negras | 2 negras | 2 negras | 2 negras |
| Mínimo de notas del arpegio | 2 | 3 | 3 | 2 |
| Notas del acorde en bloque | 1 | 2 | 2 | 1 |
| Duración máx. de la secuencia de arpegio | 4 negras | 4 negras | 4 negras | 4 negras |
| Máx. notas simultáneas mano derecha | 1 | 2 | 3 | 1 |
| Máx. notas simultáneas mano izquierda | 1 | 2 | 3 | 1 |
| Apertura máx. por mano | 12 st (octava) | 12 st | 12 st | 12 st |
| Salto máx. por mano | 12 st | 12 st | 12 st | 12 st |
| Tesitura mano derecha | Sin límite | Sin límite | Sin límite | Sin límite |
| Tesitura mano izquierda | Do2–Sol3 (36–55) | Do2–Do4 (36–60) | Do2–Do4 (36–60) | Do2–Sol3 (36–55) |
| Rejilla rítmica | 1 negra | 0.5 negras | 0.25 negras | 1 negra |
| Duración mínima | 1 negra | 0.5 negras | 0.25 negras | 1 negra |
| Figuras permitidas | 1, 2, 4 negras | 0.5, 1, 2, 4 negras | Ninguna (se conserva la cuantizada) | 1, 2, 4 negras |
| Absorber notas breves | Sí | Sí | No | Sí |
| Respetar melodía | Sí | Sí | Sí | Sí |

La columna **Original (reglas manuales)** muestra los parámetros que se aplican si
se activa manualmente alguna regla con el perfil Original seleccionado: son los
mismos de **Principiante Inicial**, de modo que activar las cinco casillas produce
el mismo resultado que elegir ese perfil.

## Protección de melodía (`tagMelody`)

La melodía se identifica en cada compás como la nota más aguda de la voz dominante
de la mano derecha (la de mayor altura media, desempatando por altura máxima y voz).
Si no hay mano derecha, se usa la mano izquierda como respaldo. La marca `isMelody`
se conserva en las reglas posteriores para que las transformaciones no la oculten.
