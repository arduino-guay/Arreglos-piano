# Armonización automática de melodías: cómo se eligen los acordes

Referencia del armonizador determinista de Fase 1 definido en
[`src/armonia/melodyHarmonizer.ts`](../src/armonia/melodyHarmonizer.ts), con el
análisis tonal de [`src/armonia/analisisTonal.ts`](../src/armonia/analisisTonal.ts)
y su integración con el generador de mano izquierda de
[`src/acompanamiento/chordToAccompaniment.ts`](../src/acompanamiento/chordToAccompaniment.ts).

El objetivo de la opción **ARMONIZAR** es proponer, para cada compás con notas,
el acorde diatónico que mejor explica la melodía y la mano izquierda existentes,
devolviendo además dos alternativas por compás para que el usuario pueda
revisarlas y cambiarlas, incluso escribiendo un cifrado libre. Todo el proceso
es determinista, se ejecuta en el cliente y no utiliza IA ni aleatoriedad.

## 1. Flujo general dentro de la aplicación

La armonización se aplica sobre la partitura **ya simplificada** (y, si procede,
ya transpuesta), no directamente sobre el MusicXML de entrada:

```text
MusicXML de entrada
        │
        ▼
ScoreModel original ──► transposición opcional
        │
        ▼
aplicarPerfil(...)  ──► partituraSimplificada
        │
        ├─► armonizarMelodia(partituraSimplificada, { seleccion: seleccionCifrado })
        │       └─► propuestasArmonicas: un cifrado efectivo + hasta 3 alternativas por compás con notas o cifrado
        │
        ├─► aplicarPropuestaArmonica(partituraSimplificada, propuestas, seleccionCifrado)
        │       └─► añade <harmony> sugerido en compases sin cifrado y respeta o sustituye el cifrado según la selección manual
        │
        └─► chordToAccompaniment(...)  (solo si "Acompañar mano izquierda con acordes" está activo)
                └─► construye la mano izquierda con el patrón elegido
```

En [`src/App.tsx`](../src/App.tsx) hay dos formas de activar el armonizador:

| Control del panel | Cuándo se activa | Resultado |
| --- | --- | --- |
| **Acompañar mano izquierda con acordes** | `acompanamientoActivo === true` | Calcula propuestas, añade el cifrado sugerido y genera la mano izquierda con `chordToAccompaniment`. |
| **Añadir cifrado basado en el acompañamiento actual** | `anotarAcordes && !acompanamientoActivo && !tieneAcordes` | Calcula propuestas y solo añade el cifrado al pentagrama, sin tocar las notas. |

Consecuencias importantes del flujo:

- Si la partitura ya trae acordes, el control de «Añadir cifrado basado en el
  acompañamiento actual» no se muestra. Con acompañamiento activo, el
  armonizador devuelve propuesta también para los compases con cifrado original
  (`existente: true`), que se conserva salvo que el usuario elija otro acorde.
- Si hay acompañamiento activo y la partitura ya trae acordes, se usan esos
  acordes para la mano izquierda y el armonizador completa los compases que no
  tenían cifrado.
- La edición de acordes se hace en el **inspector de cifrado** del margen
  derecho, sobre el compás marcado con un clic en la partitura.
- `partituraSimplificada` es la entrada real: las reglas de simplificación
  activas pueden haber eliminado notas, haber marcado la melodía principal con
  `isMelody` o haber modificado la mano izquierda antes del análisis armónico.
- La vista **Simplificada** muestra el resultado del cifrado y del acompañamiento;
  la vista **Original** sigue mostrando la partitura de entrada.
- Cualquier cambio de opciones (perfil, reglas, acompañamiento, patrón, vista,
  transposición, etc.) detiene la reproducción antes de recalcular la partitura
  para no destruir OSMD en mitad de la reproducción.

## 2. Qué datos se analizan en cada compás

`armonizarMelodia(score, opciones)` recorre los compases en orden y mantiene un
índice de grado previo para las transiciones armónicas.

### 2.1. Tonalidad del compás

La tonalidad se toma de `compas.keySignature`; si un compás no tiene armadura
propia se usa la del primer compás y, en último término, `C` (`ARMADURA_DEFECTO`).
Se aceptan tonalidades mayores (`C`, `Bb`, `F#`...) y menores con sufijo `m`
(`Am`, `F#m`...).

La tonalidad **no se infiere de la melodía**: se confía en la armadura del
MusicXML. Una partitura sin armadura se analiza como Do mayor.

### 2.2. Cifrado existente

Antes de proponer nada se busca el último cifrado válido del compás:

- Se descartan cifrados vacíos o que `tonal` (`Chord.get`) no reconozca.
- Si hay varios, se ordenan por `startBeat` y se toma el de mayor posición
  (`ultimoCifrado`).
- Si el compás tiene algún cifrado válido, ese cifrado pasa a ser su `elegido`
  (`existente: true`) y su grado diatónico (si la fundamental coincide con una
  de las siete tríadas de la tonalidad) se guarda como `gradoPrevio` para
  condicionar la transición del compás siguiente. Si el acorde no es diatónico,
  `gradoPrevio` queda en `null` y se interrumpe el encadenamiento de
  transiciones. El compás sigue recibiendo sus alternativas para poder editarlo,
  pero `aplicarPropuestaArmonica` no lo modifica si no hay selección manual.

### 2.3. Notas de melodía

`eventosMelodia(compas)` selecciona las notas que representan la melodía:

1. Se excluyen notas de adorno (`isGraceNote`) y eventos sin duración métrica
   (`durationBeats <= 0`).
2. Se toman las notas de la mano derecha (`hand === 'right'`).
3. Si alguna de ellas tiene la marca `isMelody` (la pone `tagMelody` durante la
   simplificación), se usan **solo las marcadas**. Si no hay ninguna marcada
   (por ejemplo, perfil **Original** sin reglas activas), se usan todas las notas
   métricas de la mano derecha.
4. Si el compás no tiene notas de mano derecha, la mano izquierda completa pasa
   a ser la melodía de análisis y deja de contarse como evidencia armónica
   independiente.

Esto significa que el armonizador analiza la melodía tal como queda después de
la simplificación: si el perfil ha quitado voces o ha reducido la mano derecha a
su línea principal, esas son las notas que pesan.

### 2.4. Evidencia de la mano izquierda

Cuando sí hay melodía en la mano derecha, las notas métricas de la mano
izquierda se usan como **evidencia armónica** adicional:

- Cada nota izquierda que pertenece al acorde candidato suma puntuación.
- La nota más grave de la mano izquierda (el bajo) recibe una bonificación
  extra si su clase de altura coincide con la fundamental del candidato.

La idea es que, si la mano izquierda ya está tocando un acorde, el armonizador
prefiera un cifrado coherente con ese bajo y esas notas en lugar de proponer un
acorde que las contradiga.

### 2.5. Varios acordes dentro de un compás

Si la mano izquierda cambia de acorde dentro del mismo compás (por ejemplo, dos
bloques de acordes en mitades distintas), el armonizador detecta los bloques por
su posición de inicio y compara su conjunto de clases de altura. Cuando dos
bloques consecutivos con al menos dos clases distintas difieren, divide el compás
en tramos. Cada tramo se puntúa solo con las notas de la mano izquierda de ese
tramo (encadenando la transición con el tramo anterior) y la propuesta guarda
`tramos: [{ symbol, startBeat }, ...]`. Si todos los tramos coinciden en el mismo
cifrado, no se añade `tramos` y se mantiene el comportamiento de un acorde por
compás. Los arpegios de una sola nota no se fragmentan.

## 3. Peso de cada evento musical

Cada evento (nota) recibe un peso que combina su duración y su posición métrica:

```text
peso_evento = max(durationBeats, TOLERANCIA_METRICA_BEATS)
              × (1.5 si el inicio cae en tiempo fuerte, 1 si cae en tiempo débil)
```

Las posiciones fuertes dependen de la indicación de compás:

| Compás | Posiciones fuertes (en negras) |
| --- | --- |
| `4/4` | `0` y `2` (tiempos 1 y 3) |
| `2/4` | `0` (tiempo 1) |
| `3/4` | `0` (tiempo 1) |
| `6/8` | `0` y `1.5` |
| Otros | `0` (inicio del compás) |

La comparación de posiciones usa `TOLERANCIA_METRICA_BEATS` (`1e-6`) para
evitar problemas de coma flotante. Así, una nota larga en tiempo fuerte pesa
mucho más que una corchea en tiempo débil, lo que hace que el acorde propuesto
tienda a sostener las notas estructurales de la melodía.

## 4. Tonalidad y candidatos: solo tríadas diatónicas

Para cada compás se construyen las siete tríadas diatónicas de su tonalidad
mediante `obtenerAcordesDiatonicos` (que usa `Key.majorKey` o
`Key.minorKey(...).natural` de `tonal`) y la escala diatónica mediante
`obtenerEscalaTonalidad`.

En **mayor** los grados son `I, ii, iii, IV, V, vi, vii°`. En **menor natural**
son `i, ii°, III, iv, v, VI, VII`. Por ejemplo:

| Tonalidad | Tríadas candidatas (orden de grado 0 a 6) |
| --- | --- |
| Do mayor | `C`, `Dm`, `Em`, `F`, `G`, `Am`, `Bdim` |
| La menor | `Am`, `Bdim`, `C`, `Dm`, `Em`, `F`, `G` |

Cada candidato interno guarda:

- `symbol`: cifrado a mostrar (`C`, `Am`, `Bdim`...);
- `grado`: índice `0..6` dentro de la lista diatónica;
- `pcRaiz`: clase de altura de la fundamental (0–11);
- `pcsAcorde`: clases de altura que forman la tríada;
- `pcsEscala`: clases de altura de la escala de la tonalidad.

No se generan acordes de séptima, dominantes secundarios, préstamos modales ni
tríadas fuera de la tonalidad. Los cifrados importados que ya existan se
respetan y se usan para el acompañamiento, pero no se proponen como candidatos
nuevos. Esto mantiene el armonizador de Fase 1 predecible y fácil de revisar.

## 5. Puntuación local de un candidato

Para cada candidato se calcula una puntuación local (sin transiciones ni
cadencia final todavía):

```text
puntuacion_local =
    PESOS_GRADOS[grado]
    + (si el símbolo contiene "dim": -2)
    + Σ melodía   peso_evento × 1 × aporte_nota(candidato, nota)
    + Σ izquierda peso_evento × 1 × aporte_nota(candidato, nota)
    + (si hay mano izquierda y su nota más grave es la fundamental: peso_evento(bajo) × 1.5)
```

Donde `aporte_nota` vale:

- `+peso_evento × 2` si la clase de altura de la nota pertenece al acorde;
- `+peso_evento × 1.5` adicional si además es la fundamental del acorde
  (una nota raíz suma en total `3.5 × peso_evento`);
- `-peso_evento × 1.5` si la nota ni pertenece al acorde ni a la escala
  (nota ajena a la tonalidad);
- `0` si la nota pertenece a la escala pero no al acorde (nota de paso, bordado
  o tensión diatónica aceptada sin premio ni castigo).

### 5.1. Pesos por grado

Los pesos iniciales de cada grado están definidos en `PESOS_GRADOS_MAYOR` y
`PESOS_GRADOS_MENOR`:

| Grado (índice) | Mayor | Menor natural |
| --- | ---: | ---: |
| 0 | `3` (I) | `3` (i) |
| 1 | `0.5` (ii) | `-0.5` (ii°) |
| 2 | `0` (iii) | `1` (III) |
| 3 | `2` (IV) | `2` (iv) |
| 4 | `2` (V) | `1.5` (v) |
| 5 | `1.5` (vi) | `2` (VI) |
| 6 | `-2` (vii°) | `0.5` (VII) |

Además, cualquier tríada disminuida recibe `PESO_ACORDE_DISMINUIDO = -2`. Por
ejemplo, `Bdim` en Do mayor suma `-2` por grado y otros `-2` por ser disminuida
(`-4` en total), mientras que `Bdim` en La menor suma `-0.5 - 2 = -2.5`. El
objetivo es que las tríadas principales (`I`, `IV`, `V`, `vi` en mayor; `i`,
`iv`, `v`/`VI` en menor) partan con ventaja y que los acordes inestables solo
ganen si la melodía los justifica claramente.

### 5.2. Efecto de la melodía y de la mano izquierda

- La melodía se puntúa con factor `PESO_MELODIA = 1`; la mano izquierda con
  factor `PESO_MANO_IZQUIERDA = 1`. Ambos usan el mismo `peso_evento`, así que
  una nota larga y fuerte de la mano izquierda puede pesar tanto como una nota
  melódica equivalente.
- El bajo de la mano izquierda se localiza como el evento de menor MIDI. Si su
  clase de altura coincide con la fundamental del candidato, se añade
  `PESO_BAJO_RAIZ = 1.5` multiplicado por el peso de ese bajo.
- Las notas ajenas a la escala penalizan, pero las notas diatónicas que no son
  parte del acorde no penalizan: esto permite armonizar melodías con notas de
  paso y bordados sin forzar un cambio de acorde en cada nota.

## 6. Progresión entre compases y cadencia final

Después de la puntuación local se añaden dos reglas globales.

### 6.1. Bonificaciones de transición

`BONUS_TRANSICIONES` premia tres pares de grados consecutivos, usando los
grados **indexados desde 0**:

| Clave (`gradoPrevio-gradoActual`) | Progresión | Bonificación |
| --- | --- | ---: |
| `4-0` | `V → I` (en menor natural, `v → i`) | `+3` |
| `3-4` | `IV → V` (en menor, `iv → v`) | `+2` |
| `1-4` | `ii → V` (en menor, `ii° → v`) | `+2` |

Solo se aplica si `gradoPrevio !== null`. `gradoPrevio` se actualiza con el grado
del candidato ganador del compás anterior; si el compás anterior tenía un cifrado
existente, se usa el grado de ese cifrado; si el compás no tenía melodía o no
generó propuesta, `gradoPrevio` no cambia.

### 6.2. Resolución final en la tónica

Si el compás es el último de la partitura y el candidato es el grado 0 (tónica),
se añade:

```text
peso_total_compas × 1.5
```

`peso_total_compas` es la suma de los `peso_evento` de todas las notas de melodía
y de la evidencia de mano izquierda del compás (sin multiplicar por los factores
de cada fuente). La bonificación escala con la densidad del último compás, de
modo que en un compás final con muchas notas o notas largas pesa más la
resolución en tónica.

## 7. Selección de candidatos y propuestas

Para cada compás con melodía (o con cifrado existente) se puntúan las siete
tríadas diatónicas, se ordenan de mayor a menor puntuación y se conservan las
`maxCandidatos` mejores. El valor por defecto es `3`
(`OPCIONES_ARMONIZACION_DEFECTO`), que cumple el criterio de devolver 2–3
alternativas por compás. Los compases sin notas y sin cifrado no reciben
propuesta, aunque el inspector permite escribirles un acorde a mano.

`OpcionesArmonizacion.seleccion` es el mapa `índice → símbolo` elegido a mano.
El armonizador lo normaliza con `normalizarSimboloAcorde` y, en cada compás:

1. Puntúa los candidatos con el `gradoPrevio` del compás anterior.
2. Fija `elegido` al cifrado manual válido, si existe; si no, al cifrado
   original; si tampoco, al mejor candidato.
3. Actualiza `gradoPrevio` con el grado diatónico de ese cifrado efectivo (o
   con el mejor candidato cuando no hay cifrado previo), de modo que cambiar un
   acorde a mano recalcula las propuestas de los compases siguientes.

Cada `PropuestaArmonica` contiene:

```ts
{
  indice: number          // índice del compás en score.measures (clave estable)
  numeroCompas: number    // número visible en la partitura
  candidatos: { symbol: string; puntuacion: number }[] // top 3 ordenado
  elegido: string         // selección manual ?? cifrado original ?? candidatos[0].symbol
  existente: boolean      // true si el compás ya traía cifrado en la partitura
}
```

La puntuación que se expone en `candidatos` se redondea a dos decimales
(`FACTOR_REDONDEO_PUNTUACION = 100`); el orden y la elección se hacen con el
valor sin redondear. En caso de empate se mantiene el orden diatónico de la
lista de partida.

## 8. Ejemplo paso a paso

Tonalidad Do mayor, compás 4/4. Se muestran las puntuaciones locales y los
bonus globales.

### Compás 1 (no es el último)

Melodía: `G4` en el pulso 0 (duración 1 negra), `B4` en el pulso 1 (duración 1)
y `D5` en el pulso 2 (duración 2). Pesos de evento:

- `G4`: pulso fuerte → `1 × 1.5 = 1.5`
- `B4`: pulso débil → `1 × 1 = 1`
- `D5`: pulso fuerte → `2 × 1.5 = 3`

Candidato `G` (grado 4, peso `2`):

- `G4` es la fundamental del acorde → `1.5 × 2 + 1.5 × 1.5 = 5.25`
- `B4` es tercera del acorde → `1 × 2 = 2`
- `D5` es quinta del acorde → `3 × 2 = 6`
- Total local: `2 + 5.25 + 2 + 6 = 15.25`

Resultado del compás: `G` (15.25), `Dm` (11), `C` (6). El elegido es `G`.

### Compás 2 (último)

Melodía: `E5` en el pulso 0 (duración 1), `G5` en el pulso 1 (duración 1) y
`G5` en el pulso 2 (duración 2). Pesos: `E5 → 1.5`, `G5 → 1`, `G5 → 3`.
`gradoPrevio` es 4 (el `V` del compás anterior).

Candidato `C` (grado 0, peso `3`):

- `E5` es tercera de Do → `1.5 × 2 = 3`
- `G5` (pulso 1) es quinta de Do → `1 × 2 = 2`
- `G5` (pulso 2) es quinta de Do → `3 × 2 = 6`
- Base local: `3 + 3 + 2 + 6 = 14`
- Transición `V → I` (`4-0`): `+3`
- Cadencia final en tónica: `(1.5 + 1 + 3) × 1.5 = 5.5 × 1.5 = +8.25`
- Total: `14 + 3 + 8.25 = 25.25`

Resultado del compás: `C` (25.25), `G` (16), `Em` (13.25). El elegido es `C`.
La propuesta completa queda `G → C`.

Estos mismos ejemplos están cubiertos por
[`src/armonia/melodyHarmonizer.test.ts`](../src/armonia/melodyHarmonizer.test.ts),
junto con el uso de la mano izquierda como evidencia, el respeto a cifrados
existentes y las selecciones manuales.

## 9. Aplicación de la propuesta al modelo

`aplicarPropuestaArmonica(score, propuestas, seleccion)` devuelve una copia de la
partitura y aplica estos pasos a cada compás:

1. Si `seleccion[indice]` existe y `tonal` lo reconoce, escribe en el compás
   `chords: [{ symbol, startBeat: 0 }]` con ese único acorde al inicio. Si el
   compás no tenía cifrado propio, el acorde lleva `isSuggested: true`; si lo
   tenía, la selección sustituye su cifrado original (deja de marcarse como
   sugerido).
2. Si no hay selección manual y el compás ya tiene algún cifrado, lo deja
   intacto (incluidos varios acordes por compás).
3. Si no tiene cifrado y existe propuesta, escribe un acorde por cada tramo
   (`propuesta.tramos`) con su `startBeat` e `isSuggested: true`; si no hay
   tramos, escribe `chords: [{ symbol: propuesta.elegido, startBeat: 0, isSuggested: true }]`.
4. Si el símbolo manual no es válido, se ignora y se aplican las reglas
   anteriores.

La interfaz [`src/componentes/InspectorCifrado.tsx`](../src/componentes/InspectorCifrado.tsx)
vive en el margen derecho y trabaja sobre el compás marcado con un clic en la
partitura. Muestra el cifrado efectivo, su estado (*Propuesta automática*,
*Cifrado original* o *Elegido por ti*), los tres candidatos con su puntuación,
una entrada libre validada con `normalizarSimboloAcorde` (`am` → `Am`, `G7`,
`F/A`…) y los botones para volver al cifrado base del compás, deshacer el
último cambio o restablecer todos. Cada cambio se guarda en `seleccionCifrado`
(`índice → símbolo`) con historial de deshacer, se mantiene al cambiar de perfil
y se transpone con la armadura del compás al cambiar la transposición. El
cifrado se dibuja en OSMD porque `aplicarPropuestaArmonica` lo incorpora al
`ScoreModel` antes de re-serializar el MusicXML de la vista visible.

## 10. Del cifrado a la mano izquierda: `chordToAccompaniment`

Si la opción de acompañamiento está activa, después de aplicar el cifrado se
llama a `chordToAccompaniment`. Resumen del proceso:

### 10.1. Segmentos de armonía

- Se filtran los cifrados no vacíos y reconocidos por `obtenerAcordeTonal`.
- Se ordenan por `startBeat` dentro del compás y se limitan a `[0, totalBeats]`.
- Si el primer acorde empieza después del pulso 1, se prolonga hasta el inicio
  del compás.
- Cada acorde ocupa desde su inicio hasta el del siguiente acorde (o el final del
  compás). Los acordes consecutivos con el mismo símbolo se fusionan.
- Un compás sin acordes válidos conserva su mano izquierda original.

### 10.2. Selección de notas del acorde

`clasesAcordeParaCantidad` decide qué notas del cifrado forman el voicing según
el selector **Nº de notas**:

| Opción | Notas que se usan |
| --- | --- |
| `1` | Solo la fundamental |
| `2` | Fundamental y la quinta (justa, disminuida o aumentada; si no se encuentra, solo la fundamental) |
| `3` | Las tres primeras notas de `tonal` (tríada) |
| `todas` | Todas las notas del cifrado, incluidas séptimas y extensiones |

Excepción: el patrón **Acorde quebrado** fuerza al menos la tríada (`3`) salvo
que se elija `todas`.

### 10.3. Conducción de voces

Para cada segmento se generan todos los voicings cerrados posibles (incluidas
inversiones) dentro de la tesitura de la mano izquierda
`AMBITO_MANO_IZQUIERDA_DEFECTO = [36, 60]` (Do2–Do4) y se elige el de menor
coste:

- **Primer compás/segmento**: penaliza con `50` que el bajo no sea la fundamental
  preferida, suma la distancia del bajo a Do3 (`MIDI 48`) y añade `0.01 × apertura`.
- **Segmentos siguientes**: minimiza `costeMovimiento` (suma de distancias
  mínimas entre notas del voicing candidato y el anterior, en ambos sentidos) más
  `0.01 × apertura`.
- El voicing elegido se convierte en referencia para el siguiente segmento,
  incluso si hay compases intermedios sin cifrado.

Así se favorece la posición fundamental en el primer acorde y se mantiene la
mano izquierda cerca de la tesitura y del voicing anterior en el resto.

### 10.4. Patrones rítmicos

`crearAtaques` genera una rejilla que cubre exactamente el compás (lo que
garantiza la integridad métrica):

| Patrón | Rejilla |
| --- | --- |
| 1 acorde / compás | Un ataque en el inicio con la duración total del compás |
| 2 acordes / compás | Dos ataques de `totalBeats / 2` |
| 4 acordes / compás | Un ataque por negra (`paso = 1`) |
| Acorde quebrado, Arpegio, Bajo Alberti | Densidad `blanca`: dos grupos (mitad y resto del compás); `una`: un ataque por negra; `dos`: un ataque por corchea (`0.5`) |

Después, cada patrón decide cómo suena el voicing:

- **Acordes en bloque**: en cada ataque se emiten todas las notas del voicing
  activo (`generarEventosBloque`).
- **Acorde quebrado**: alterna, dentro de cada segmento, la fundamental (ataques
  pares) y el resto de notas del acorde (3ª + 5ª, ataques impares).
- **Arpegio**: parte del voicing ordenado y añade la fundamental en la octava
  superior si cabe en el ámbito (`1–3–5–8`); recorre la secuencia en sentido
  ascendente y descendente con periodo `2 × notas - 2`.
- **Bajo Alberti**: ordena el voicing y repite el ciclo
  `bajo – agudo – medio – agudo` (por ejemplo `C3–G3–E3–G3`).

### 10.5. Modo sustituir o añadir

- `sustituir`: elimina todos los eventos de mano izquierda del compás y coloca
  los generados.
- `anadir`: conserva la mano izquierda original y añade los eventos generados en
  una voz libre, buscando desde la voz base detectada en la partitura (o `2` si
  no había mano izquierda) la primera voz no usada en ese compás.

Los eventos generados llevan IDs `ac-1`, `ac-2`..., la voz calculada y el nombre
de altura enarmónico coherente con la armadura del compás
(`nombreNotaDesdeMidi`).

## 11. Parámetros y constantes del armonizador

| Constante | Valor | Uso |
| --- | ---: | --- |
| `OPCIONES_ARMONIZACION_DEFECTO.maxCandidatos` | `3` | Número de candidatos devueltos por compás |
| `OPCIONES_ARMONIZACION_DEFECTO.seleccion` | `{}` | Selección manual de cifrado por índice de compás |
| `TOLERANCIA_METRICA_BEATS` | `1e-6` | Comparación de posiciones y duraciones |
| `PESO_TIEMPO_FUERTE` | `1.5` | Multiplicador de notas en tiempo fuerte |
| `PESO_TIEMPO_DEBIL` | `1` | Multiplicador de notas en tiempo débil |
| `PESO_MELODIA` | `1` | Factor de las notas melódicas |
| `PESO_MANO_IZQUIERDA` | `1` | Factor de las notas de mano izquierda |
| `PESO_ACORDE_TONO` | `2` | Nota que pertenece al acorde |
| `PESO_ACORDE_RAIZ` | `1.5` | Extra si la nota es la fundamental |
| `PESO_NOTA_AJENA` | `1.5` | Penalización de nota fuera de la escala |
| `PESO_BAJO_RAIZ` | `1.5` | Extra si el bajo de la izquierda es la fundamental |
| `PESO_ACORDE_DISMINUIDO` | `-2` | Penalización de tríadas disminuidas |
| `BONUS_CADENCIA_FINAL` | `1.5` | Multiplicador de la resolución final en tónica |
| `FACTOR_REDONDEO_PUNTUACION` | `100` | Redondeo a dos decimales para mostrar |

La lógica de análisis tonal (`semitonoDesdeClaseAltura`, `obtenerEscalaTonalidad`,
`obtenerAcordesDiatonicos`, `obtenerAcordeTonal`, `nombreNotaDesdeMidi`) está en
[`src/armonia/analisisTonal.ts`](../src/armonia/analisisTonal.ts).

## 12. Límites conocidos de la Fase 1

- Solo se proponen **tríadas diatónicas** de la tonalidad: no hay séptimas,
  dominantes secundarios, préstamos modales ni sustituciones tritonales. Los
  acordes con extensiones solo aparecen si ya venían en el MusicXML.
- En menor se usa exclusivamente el modo **natural**; no se genera el `V` mayor
  de la menor armónica.
- Se propone un acorde por tramo cuando la mano izquierda cambia de acorde
  dentro del compás; en el resto de compases se propone **un acorde por compás**
  (al inicio, `startBeat: 0`). La segmentación depende de bloques de al menos dos
  notas simultáneas y no fragmenta arpegios de una sola nota.
- La tonalidad se toma de la armadura del MusicXML; no se hace detección
  automática de tonalidad a partir de las notas.
- Los compases con cifrado existente se respetan tal cual salvo que el usuario
  elija otro acorde para ese compás; esa edición manual sustituye su cifrado
  por un único acorde al inicio del compás.
- Las transiciones explícitas son solo `V → I`, `IV → V` y `ii → V`; el resto de
  coherencia procede de los pesos de grado y de la resolución final.
- La tesitura de la mano izquierda usada por `chordToAccompaniment` es fija
  (`Do2–Do4`) en la interfaz actual.

Estas limitaciones son deliberadas para el MVP determinista; la Fase 2 contempla
rearmonización avanzada (séptimas, dominantes secundarios, préstamos modales y
estilos) y una capa opcional de IA que devolvería propuestas en JSON antes de
pasar por el mismo validador métrico.
