import { describe, expect, it } from 'vitest'
import { chordToAccompaniment } from '../acompanamiento/chordToAccompaniment'
import { compas, nota, partitura } from '../simplificacion/ayudantesPrueba'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import { aplicarPropuestaArmonica, armonizarMelodia } from './melodyHarmonizer'

describe('melodyHarmonizer', () => {
  it('propone el acorde diatónico que mejor encaja con la melodía y devuelve top 3', () => {
    const score = partitura(
      compas([
        nota({ id: 'c', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 1 }),
        nota({ id: 'e', midi: 76, pitchName: 'E5', startBeat: 1, durationBeats: 1 }),
        nota({ id: 'g', midi: 79, pitchName: 'G5', startBeat: 2, durationBeats: 2 }),
      ]),
    )
    const propuestas = armonizarMelodia(score)

    expect(propuestas).toHaveLength(1)
    expect(propuestas[0].elegido).toBe('C')
    expect(propuestas[0].candidatos).toHaveLength(3)
    expect(new Set(propuestas[0].candidatos.map((c) => c.symbol)).size).toBe(3)
    expect(propuestas[0].candidatos[0].symbol).toBe('C')
  })

  it('da más peso a las notas que caen en tiempos fuertes', () => {
    const score = partitura(
      compas(
        [
          nota({ id: 'f', midi: 77, pitchName: 'F5', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'c', midi: 72, pitchName: 'C5', startBeat: 1, durationBeats: 1 }),
        ],
        { timeSignature: [3, 4] },
      ),
      { ...compas([], { number: 2 }), chords: [{ symbol: 'C', startBeat: 0 }] },
    )
    const propuestas = armonizarMelodia(score)

    expect(propuestas).toHaveLength(1)
    expect(propuestas[0].elegido).toBe('F')
  })

  it('favorece progresiones naturales y resuelve el final en la tónica', () => {
    const score = partitura(
      compas(
        [
          nota({ id: 'g', midi: 67, pitchName: 'G4', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'b', midi: 71, pitchName: 'B4', startBeat: 1, durationBeats: 1 }),
          nota({ id: 'd', midi: 74, pitchName: 'D5', startBeat: 2, durationBeats: 2 }),
        ],
        { number: 1 },
      ),
      compas(
        [
          nota({ id: 'e', midi: 76, pitchName: 'E5', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'g2', midi: 79, pitchName: 'G5', startBeat: 1, durationBeats: 1 }),
          nota({ id: 'g3', midi: 79, pitchName: 'G5', startBeat: 2, durationBeats: 2 }),
        ],
        { number: 2 },
      ),
    )
    const propuestas = armonizarMelodia(score)

    expect(propuestas.map((p) => p.elegido)).toEqual(['G', 'C'])
  })

  it('usa la mano izquierda existente como evidencia armónica', () => {
    const score = partitura(
      compas([
        nota({ id: 'mel', midi: 67, pitchName: 'G4', startBeat: 0, durationBeats: 1 }),
        nota({
          id: 'izq-1',
          midi: 53,
          pitchName: 'F3',
          startBeat: 0,
          durationBeats: 4,
          hand: 'left',
          voice: 2,
        }),
        nota({
          id: 'izq-2',
          midi: 57,
          pitchName: 'A3',
          startBeat: 0,
          durationBeats: 4,
          hand: 'left',
          voice: 2,
        }),
        nota({
          id: 'izq-3',
          midi: 60,
          pitchName: 'C4',
          startBeat: 0,
          durationBeats: 4,
          hand: 'left',
          voice: 2,
        }),
      ]),
      { ...compas([], { number: 2 }), chords: [{ symbol: 'C', startBeat: 0 }] },
    )
    const propuestas = armonizarMelodia(score)

    expect(propuestas).toHaveLength(1)
    expect(propuestas[0].elegido).toBe('F')
  })

  it('aplica propuestas respetando cifrados existentes y selecciones manuales', () => {
    const score = partitura(
      compas(
        [
          nota({ id: 'c', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'e', midi: 76, pitchName: 'E5', startBeat: 1, durationBeats: 1 }),
        ],
        { number: 1 },
      ),
      compas(
        [
          nota({ id: 'a', midi: 69, pitchName: 'A4', startBeat: 0, durationBeats: 4 }),
        ],
        { number: 2 },
      ),
      compas(
        [
          nota({ id: 'f', midi: 77, pitchName: 'F5', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'a2', midi: 69, pitchName: 'A4', startBeat: 1, durationBeats: 1 }),
        ],
        { number: 3 },
      ),
    )
    score.measures[1].chords = [{ symbol: 'Am', startBeat: 0 }]
    const propuestas = armonizarMelodia(score)

    expect(propuestas.map((p) => p.indice)).toEqual([0, 1, 2])
    expect(propuestas[1]).toMatchObject({ elegido: 'Am', existente: true })

    const aplicada = aplicarPropuestaArmonica(score, propuestas, { 0: 'Am' })
    expect(aplicada.measures[0].chords).toEqual([
      { symbol: 'Am', startBeat: 0, isSuggested: true },
    ])
    expect(aplicada.measures[1].chords).toEqual([{ symbol: 'Am', startBeat: 0 }])
    expect(aplicada.measures[2].chords?.[0].symbol).toBe('F')
    expect(aplicada.measures[2].chords?.[0].isSuggested).toBe(true)
    expect(score.measures[0].chords).toBeUndefined()
  })

  it('permite sustituir el cifrado original de un compás y normaliza el símbolo', () => {
    const score = partitura(
      compas(
        [
          nota({ id: 'c', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'g', midi: 79, pitchName: 'G5', startBeat: 1, durationBeats: 1 }),
        ],
        { number: 1 },
      ),
    )
    score.measures[0].chords = [{ symbol: 'C', startBeat: 0 }]
    const propuestas = armonizarMelodia(score)

    const sustituida = aplicarPropuestaArmonica(score, propuestas, { 0: 'g7' })
    expect(sustituida.measures[0].chords).toEqual([{ symbol: 'G7', startBeat: 0 }])

    const ignorada = aplicarPropuestaArmonica(score, propuestas, { 0: 'H' })
    expect(ignorada.measures[0].chords).toEqual([{ symbol: 'C', startBeat: 0 }])
  })

  it('el cifrado elegido a mano encadena las propuestas del compás siguiente', () => {
    const score = partitura(
      compas(
        [
          nota({ id: 'g', midi: 67, pitchName: 'G4', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'b', midi: 71, pitchName: 'B4', startBeat: 1, durationBeats: 1 }),
          nota({ id: 'd', midi: 74, pitchName: 'D5', startBeat: 2, durationBeats: 2 }),
        ],
        { number: 1 },
      ),
      compas(
        [
          nota({ id: 'c', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'e', midi: 76, pitchName: 'E5', startBeat: 1, durationBeats: 1 }),
          nota({ id: 'g2', midi: 79, pitchName: 'G5', startBeat: 2, durationBeats: 2 }),
        ],
        { number: 2 },
      ),
    )
    const automaticas = armonizarMelodia(score)
    const conSeleccion = armonizarMelodia(score, { seleccion: { 0: 'C' } })
    const puntuacionC = (propuestas: typeof automaticas) =>
      propuestas[1].candidatos.find((candidato) => candidato.symbol === 'C')?.puntuacion ?? 0

    expect(automaticas[0].elegido).toBe('G')
    expect(conSeleccion[0].elegido).toBe('C')
    expect(puntuacionC(conSeleccion)).toBeLessThan(puntuacionC(automaticas))
  })

  it('anota un cifrado por cada acorde que la mano izquierda cambia dentro del compás', () => {
    const score = partitura(
      compas([
        nota({ id: 'mel', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 4 }),
        ...[0, 1].flatMap((beat) =>
          [60, 64, 67].map((midi, posicion) =>
            nota({
              id: `do-${beat}-${posicion}`,
              midi,
              pitchName: ['C4', 'E4', 'G4'][posicion],
              startBeat: beat,
              durationBeats: 1,
              hand: 'left',
              voice: 2,
            }),
          ),
        ),
        ...[2, 3].flatMap((beat) =>
          [53, 57, 60].map((midi, posicion) =>
            nota({
              id: `fa-${beat}-${posicion}`,
              midi,
              pitchName: ['F3', 'A3', 'C4'][posicion],
              startBeat: beat,
              durationBeats: 1,
              hand: 'left',
              voice: 2,
            }),
          ),
        ),
      ]),
    )
    const propuestas = armonizarMelodia(score)

    expect(propuestas[0].tramos).toEqual([
      { symbol: 'C', startBeat: 0 },
      { symbol: 'F', startBeat: 2 },
    ])
    const aplicada = aplicarPropuestaArmonica(score, propuestas)
    expect(aplicada.measures[0].chords).toEqual([
      { symbol: 'C', startBeat: 0, isSuggested: true },
      { symbol: 'F', startBeat: 2, isSuggested: true },
    ])
  })

  it('genera una mano izquierda métricamente válida reutilizando chordToAccompaniment', () => {
    const score = partitura(
      compas(
        [
          nota({ id: 'c', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'e', midi: 76, pitchName: 'E5', startBeat: 1, durationBeats: 1 }),
          nota({ id: 'g', midi: 79, pitchName: 'G5', startBeat: 2, durationBeats: 2 }),
        ],
        { number: 1 },
      ),
      compas(
        [
          nota({ id: 'g2', midi: 67, pitchName: 'G4', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'b', midi: 71, pitchName: 'B4', startBeat: 1, durationBeats: 1 }),
          nota({ id: 'd', midi: 74, pitchName: 'D5', startBeat: 2, durationBeats: 2 }),
        ],
        { number: 2 },
      ),
    )
    const propuestas = armonizarMelodia(score)
    expect(propuestas.map((p) => p.elegido)).toEqual(['C', 'G'])

    const armonizada = aplicarPropuestaArmonica(score, propuestas)
    const resultado = chordToAccompaniment(armonizada, { patron: 'bajo_alberti' })

    expect(resultado.measures.every((m) => m.events.some((e) => e.hand === 'left'))).toBe(
      true,
    )
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })
})
