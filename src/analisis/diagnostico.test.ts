import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import { parsearMusicXml } from '../musicxml/musicXmlToModel'
import { compas, nota, partitura } from '../simplificacion/ayudantesPrueba'
import { diagnosticarDificultad } from './diagnostico'

describe('diagnosticarDificultad', () => {
  it('resume las métricas del ejemplo de dos manos', () => {
    const diagnostico = diagnosticarDificultad(parsearMusicXml(ejemploPianoXml))

    expect(diagnostico).toMatchObject({
      compases: 4,
      adornos: 1,
      tipoEntrada: 'dos_manos',
      tonalidad: 'C',
      alteracionesArmadura: 0,
    })
    expect(diagnostico.notas).toBeGreaterThan(0)
    expect(diagnostico.densidadArmonicaMaxima).toBeGreaterThanOrEqual(4)
  })

  it('mide densidad, ritmo, saltos, armadura y tipo de entrada', () => {
    const score = partitura(
      compas(
        [
          nota({ id: 'r1', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 1.5 }),
          nota({ id: 'r2', midi: 76, pitchName: 'E5', startBeat: 1.5, durationBeats: 0.5 }),
          nota({ id: 'r3', midi: 79, pitchName: 'G5', startBeat: 2, durationBeats: 0.25 }),
          nota({ id: 'r4', midi: 81, pitchName: 'A5', startBeat: 2.25, durationBeats: 0.25 }),
          nota({ id: 'r5', midi: 83, pitchName: 'B5', startBeat: 2.5, durationBeats: 1.5 }),
          nota({ id: 'l1', midi: 48, pitchName: 'C3', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
          nota({ id: 'l2', midi: 52, pitchName: 'E3', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
        ],
        { keySignature: 'Bb' },
      ),
    )

    const diagnostico = diagnosticarDificultad(score)

    expect(diagnostico.tonalidad).toBe('Bb')
    expect(diagnostico.alteracionesArmadura).toBe(2)
    expect(diagnostico.eventosRapidos).toBe(2)
    expect(diagnostico.puntillosComplejos).toBe(2)
    expect(diagnostico.sincopas).toBe(1)
    expect(diagnostico.complejidadRitmica).toBeGreaterThan(0)
    expect(diagnostico.aperturaMaximaSemitonos).toBe(4)
    expect(diagnostico.saltoMaximoSemitonos).toBe(4)
    expect(diagnostico.extensionManoDerechaSemitonos).toBe(11)
    expect(diagnostico.extensionManoIzquierdaSemitonos).toBe(4)
    expect(diagnostico.tipoEntrada).toBe('dos_manos')
  })

  it('distingue melodía con cifrado de melodía sola', () => {
    const soloMelodia = partitura(
      compas([nota({ id: 'm1', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 4 })]),
    )
    expect(diagnosticarDificultad(soloMelodia).tipoEntrada).toBe('solo_melodia')

    const conCifrado = partitura(
      compas([nota({ id: 'm1', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 4 })]),
    )
    conCifrado.measures[0].chords = [{ symbol: 'C', startBeat: 0 }]
    expect(diagnosticarDificultad(conCifrado).tipoEntrada).toBe('melodia_con_acordes')
  })

  it('calcula densidad armónica promedio y máxima', () => {
    const score = partitura(
      compas([
        nota({ id: 'r1', midi: 60, pitchName: 'C4', startBeat: 0, durationBeats: 4 }),
        nota({ id: 'r2', midi: 64, pitchName: 'E4', startBeat: 0, durationBeats: 4 }),
        nota({ id: 'l1', midi: 48, pitchName: 'C3', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
        nota({ id: 'l2', midi: 55, pitchName: 'G3', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
      ]),
    )
    const diagnostico = diagnosticarDificultad(score)
    expect(diagnostico.densidadArmonicaPromedio).toBe(4)
    expect(diagnostico.densidadArmonicaMaxima).toBe(4)
  })
})
