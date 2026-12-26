import { describe, expect, it } from 'vitest'
import type { ChordSymbol, Measure } from '../modelo/tipos'
import { compas, nota, partitura } from '../simplificacion/ayudantesPrueba'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import {
  chordToAccompaniment,
  type PatronAcompanamiento,
} from './chordToAccompaniment'

function conAcordes(compasBase: Measure, ...chords: ChordSymbol[]): Measure {
  return { ...compasBase, chords }
}

function melodiaSolida(): ReturnType<typeof nota> {
  return nota({
    id: 'mel',
    midi: 72,
    pitchName: 'C5',
    startBeat: 0,
    durationBeats: 4,
    isMelody: true,
  })
}

function izquierda(compases: ReturnType<typeof partitura>['measures']) {
  return compases.flatMap((compasActual) =>
    compasActual.events.filter((evento) => evento.hand === 'left'),
  )
}

describe('chordToAccompaniment', () => {
  it('crea la mano izquierda cuando la partitura no la tiene', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original)

    const eventosIzquierda = izquierda(resultado.measures)
    expect(eventosIzquierda).toHaveLength(3)
    expect(eventosIzquierda.map((evento) => evento.midi).sort((a, b) => a - b)).toEqual([
      48, 52, 55,
    ])
    expect(eventosIzquierda.every((evento) => evento.startBeat === 0)).toBe(true)
    expect(eventosIzquierda.every((evento) => evento.durationBeats === 4)).toBe(true)
    expect(resultado.measures[0].events.filter((evento) => evento.hand === 'right')).toHaveLength(1)
    expect(izquierda(original.measures)).toHaveLength(0)
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })

  it('sustituye las notas existentes de la mano izquierda', () => {
    const original = partitura(
      conAcordes(
        compas([
          melodiaSolida(),
          nota({
            id: 'izq-1',
            midi: 36,
            pitchName: 'C2',
            startBeat: 0,
            durationBeats: 2,
            hand: 'left',
            voice: 2,
          }),
          nota({
            id: 'izq-2',
            midi: 43,
            pitchName: 'G2',
            startBeat: 2,
            durationBeats: 2,
            hand: 'left',
            voice: 2,
          }),
        ]),
        { symbol: 'C', startBeat: 0 },
      ),
    )
    const resultado = chordToAccompaniment(original)

    const eventosIzquierda = izquierda(resultado.measures)
    expect(eventosIzquierda.some((evento) => evento.id === 'izq-1')).toBe(false)
    expect(eventosIzquierda.map((evento) => evento.midi).sort((a, b) => a - b)).toEqual([
      48, 52, 55,
    ])
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('separa la cantidad de notas del patrón de acompañamiento', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'G7', startBeat: 0 }),
    )

    const unaNota = chordToAccompaniment(original, { cantidadNotas: '1' })
    expect(izquierda(unaNota.measures)).toHaveLength(1)
    expect(edicionEsValida(unaNota)).toBe(true)

    const dosNotas = chordToAccompaniment(original, {
      cantidadNotas: '2',
      patron: 'cuatro_acordes_compas',
    })
    expect(izquierda(dosNotas.measures)).toHaveLength(8)
    expect(new Set(izquierda(dosNotas.measures).map((evento) => evento.startBeat)).size).toBe(4)
    expect(edicionEsValida(dosNotas)).toBe(true)

    const tresNotas = chordToAccompaniment(original, { cantidadNotas: '3' })
    expect(izquierda(tresNotas.measures)).toHaveLength(3)
    expect(edicionEsValida(tresNotas)).toBe(true)

    const todasNotas = chordToAccompaniment(original, { cantidadNotas: 'todas' })
    expect(izquierda(todasNotas.measures)).toHaveLength(4)
    expect(edicionEsValida(todasNotas)).toBe(true)
  })

  it('aplica dos y cuatro acordes por compás en los tiempos esperados', () => {
    const base = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )
    const dos = chordToAccompaniment(base, { patron: 'dos_acordes_compas' })
    const iniciosDos = Array.from(new Set(izquierda(dos.measures).map((evento) => evento.startBeat)))
    expect(iniciosDos).toEqual([0, 2])
    expect(izquierda(dos.measures).every((evento) => evento.durationBeats === 2)).toBe(true)

    const cuatro = chordToAccompaniment(base, { patron: 'cuatro_acordes_compas' })
    const iniciosCuatro = Array.from(
      new Set(izquierda(cuatro.measures).map((evento) => evento.startBeat)),
    )
    expect(iniciosCuatro).toEqual([0, 1, 2, 3])
    expect(izquierda(cuatro.measures).every((evento) => evento.durationBeats === 1)).toBe(true)
  })

  it('genera bajo Alberti con el patrón bajo – agudo – medio – agudo', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, { patron: 'bajo_alberti' })
    const eventosIzquierda = izquierda(resultado.measures)

    expect(eventosIzquierda).toHaveLength(8)
    expect(eventosIzquierda.slice(0, 4).map((evento) => evento.midi)).toEqual([48, 55, 52, 55])
    expect(eventosIzquierda.every((evento) => evento.durationBeats === 0.5)).toBe(true)
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('genera acorde quebrado con fundamental en blanca y 3ª+5ª juntas en la segunda blanca', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, { patron: 'acorde_quebrado' })
    const eventosIzquierda = izquierda(resultado.measures)
    const grupo = (inicio: number) =>
      eventosIzquierda.filter((evento) => evento.startBeat === inicio)

    expect(grupo(0).map((evento) => evento.midi)).toEqual([48])
    expect(grupo(0)[0]?.durationBeats).toBe(2)
    expect(grupo(2).map((evento) => evento.midi)).toEqual([52, 55])
    expect(grupo(2).every((evento) => evento.durationBeats === 2)).toBe(true)
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('adapta el acorde quebrado a 3/4 con negra y blanca', () => {
    const melodia = nota({
      id: 'mel',
      midi: 72,
      pitchName: 'C5',
      startBeat: 0,
      durationBeats: 3,
      isMelody: true,
    })
    const original = partitura(
      conAcordes(compas([melodia], { timeSignature: [3, 4] }), { symbol: 'C', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, { patron: 'acorde_quebrado' })
    const eventosIzquierda = izquierda(resultado.measures)
    const grupo = (inicio: number) =>
      eventosIzquierda.filter((evento) => evento.startBeat === inicio)

    expect(grupo(0).map((evento) => evento.midi)).toEqual([48])
    expect(grupo(0)[0]?.durationBeats).toBe(1)
    expect(grupo(1).map((evento) => evento.midi)).toEqual([52, 55])
    expect(grupo(1).every((evento) => evento.durationBeats === 2)).toBe(true)
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('mantiene 3ª + 5ª en el acorde quebrado aunque el número de notas sea 2', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, {
      patron: 'acorde_quebrado',
      cantidadNotas: '2',
    })
    const eventosIzquierda = izquierda(resultado.measures)
    const grupo = (inicio: number) =>
      eventosIzquierda.filter((evento) => evento.startBeat === inicio).map((evento) => evento.midi)

    expect(grupo(0)).toEqual([48])
    expect(grupo(2)).toEqual([52, 55])
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('toma la fundamental del acorde como primer grupo aunque el voicing esté invertido', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()], { number: 1 }), { symbol: 'C', startBeat: 0 }),
      conAcordes(compas([melodiaSolida()], { number: 2 }), { symbol: 'F', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, { patron: 'acorde_quebrado' })
    const compas2 = izquierda([resultado.measures[1]])
    const grupo0 = compas2.filter((evento) => evento.startBeat === 0).map((evento) => evento.midi % 12)
    const grupo2 = compas2
      .filter((evento) => evento.startBeat === 2)
      .map((evento) => evento.midi % 12)
      .sort((a, b) => a - b)

    expect(grupo0).toEqual([5])
    expect(grupo2).toEqual([0, 9])
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('permite acorde quebrado en corcheas con densidad de dos notas por negra', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, {
      patron: 'acorde_quebrado',
      densidad: 'dos',
    })
    const eventosIzquierda = izquierda(resultado.measures)
    const grupo = (inicio: number) =>
      eventosIzquierda.filter((evento) => evento.startBeat === inicio).map((evento) => evento.midi)

    expect(grupo(0)).toEqual([48])
    expect(grupo(0.5)).toEqual([52, 55])
    expect(grupo(1)).toEqual([48])
    expect(grupo(1.5)).toEqual([52, 55])
    expect(eventosIzquierda.every((evento) => evento.durationBeats === 0.5)).toBe(true)
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('permite una nota por negra en arpegio, bajo Alberti y acorde quebrado', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )

    const arpegio = chordToAccompaniment(original, {
      patron: 'arpegio',
      densidad: 'una',
    })
    const eventosArpegio = izquierda(arpegio.measures)
    expect(eventosArpegio.map((evento) => evento.midi)).toEqual([48, 52, 55, 60])
    expect(eventosArpegio.map((evento) => evento.startBeat)).toEqual([0, 1, 2, 3])
    expect(eventosArpegio.every((evento) => evento.durationBeats === 1)).toBe(true)
    expect(edicionEsValida(arpegio)).toBe(true)

    const alberti = chordToAccompaniment(original, {
      patron: 'bajo_alberti',
      densidad: 'una',
    })
    const eventosAlberti = izquierda(alberti.measures)
    expect(eventosAlberti.map((evento) => evento.midi)).toEqual([48, 55, 52, 55])
    expect(eventosAlberti.every((evento) => evento.durationBeats === 1)).toBe(true)
    expect(edicionEsValida(alberti)).toBe(true)

    const quebrado = chordToAccompaniment(original, {
      patron: 'acorde_quebrado',
      densidad: 'una',
    })
    const eventosQuebrado = izquierda(quebrado.measures)
    expect(Array.from(new Set(eventosQuebrado.map((evento) => evento.startBeat)))).toEqual([
      0, 1, 2, 3,
    ])
    expect(eventosQuebrado.filter((evento) => evento.startBeat === 0)).toHaveLength(1)
    expect(eventosQuebrado.filter((evento) => evento.startBeat === 1)).toHaveLength(2)
    expect(eventosQuebrado.every((evento) => evento.durationBeats === 1)).toBe(true)
    expect(edicionEsValida(quebrado)).toBe(true)
  })

  it('genera arpegio ascendente-descendente en corcheas', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()]), { symbol: 'C', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, { patron: 'arpegio' })
    const eventosIzquierda = izquierda(resultado.measures)

    expect(eventosIzquierda).toHaveLength(8)
    expect(eventosIzquierda.slice(0, 4).map((evento) => evento.midi)).toEqual([48, 52, 55, 60])
    expect(eventosIzquierda.map((evento) => evento.midi)).toEqual([48, 52, 55, 60, 55, 52, 48, 52])
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('divide los acordes por compás cuando hay cambio de cifrado a mitad', () => {
    const original = partitura(
      conAcordes(
        compas([melodiaSolida()]),
        { symbol: 'G7', startBeat: 0 },
        { symbol: 'C', startBeat: 2 },
      ),
    )
    const resultado = chordToAccompaniment(original)
    const eventosIzquierda = izquierda(resultado.measures)
    const inicios = Array.from(new Set(eventosIzquierda.map((evento) => evento.startBeat)))

    expect(inicios).toEqual([0, 2])
    expect(eventosIzquierda.filter((evento) => evento.startBeat === 0).every((evento) => evento.durationBeats === 2)).toBe(true)
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('aplica conducción de voces eligiendo la inversión más cercana al compás anterior', () => {
    const original = partitura(
      conAcordes(compas([melodiaSolida()], { number: 1 }), { symbol: 'C', startBeat: 0 }),
      conAcordes(compas([melodiaSolida()], { number: 2 }), { symbol: 'F', startBeat: 0 }),
    )
    const resultado = chordToAccompaniment(original, { patron: 'dos_acordes_compas' })
    const acordeInicialCompas2 = izquierda([resultado.measures[1]]).filter(
      (evento) => evento.startBeat === 0,
    )

    // Fa mayor en segunda inversión (Do–Fa–La) mantiene Do y mueve el resto un tono.
    expect(acordeInicialCompas2.map((evento) => evento.midi)).toEqual([48, 53, 57])
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('mantiene la mano izquierda original en modo añadir usando otra voz', () => {
    const original = partitura(
      conAcordes(
        compas([
          melodiaSolida(),
          nota({
            id: 'izq-original',
            midi: 36,
            pitchName: 'C2',
            startBeat: 0,
            durationBeats: 4,
            hand: 'left',
            voice: 2,
          }),
        ]),
        { symbol: 'C', startBeat: 0 },
      ),
    )
    const resultado = chordToAccompaniment(original, { modo: 'anadir', patron: 'acorde_compas' })
    const eventosIzquierda = izquierda(resultado.measures)

    expect(eventosIzquierda.some((evento) => evento.id === 'izq-original')).toBe(true)
    expect(new Set(eventosIzquierda.map((evento) => evento.voice)).size).toBe(2)
    expect(edicionEsValida(resultado)).toBe(true)
  })

  it('no modifica la partitura si no hay anotaciones de acordes', () => {
    const original = partitura(
      compas([
        melodiaSolida(),
        nota({
          id: 'izq',
          midi: 48,
          pitchName: 'C3',
          startBeat: 0,
          durationBeats: 4,
          hand: 'left',
          voice: 2,
        }),
      ]),
    )
    const resultado = chordToAccompaniment(original, { patron: 'arpegio' })

    expect(resultado).not.toBe(original)
    expect(resultado.measures[0].events).toEqual(original.measures[0].events)
  })

  it('genera métrica válida con todos los patrones', () => {
    const patrones: PatronAcompanamiento[] = [
      'acorde_compas',
      'dos_acordes_compas',
      'cuatro_acordes_compas',
      'acorde_quebrado',
      'arpegio',
      'bajo_alberti',
    ]
    for (const patron of patrones) {
      const original = partitura(
        conAcordes(compas([melodiaSolida()], { number: 1 }), { symbol: 'C', startBeat: 0 }),
        conAcordes(compas([melodiaSolida()], { number: 2 }), { symbol: 'Am', startBeat: 0 }),
        conAcordes(compas([melodiaSolida()], { number: 3 }), { symbol: 'F', startBeat: 0 }),
        conAcordes(compas([melodiaSolida()], { number: 4 }), { symbol: 'G7', startBeat: 0 }),
      )
      const resultado = chordToAccompaniment(original, { patron })
      expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
    }
  })
})

function edicionEsValida(score: ReturnType<typeof partitura>): boolean {
  return validarIntegridadMetrica(score).esValido
}
