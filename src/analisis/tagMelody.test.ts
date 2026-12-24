import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import { parsearMusicXml } from '../musicxml/musicXmlToModel'
import { compas, nota, partitura } from '../simplificacion/ayudantesPrueba'
import { tagMelody } from './tagMelody'

describe('tagMelody', () => {
  it('marca la voz melódica dominante de la mano derecha', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const etiquetada = tagMelody(original)

    const compas4 = etiquetada.measures[3]
    const melodia = compas4.events.filter((evento) => evento.isMelody)
    expect(melodia.map((evento) => evento.pitchName)).toEqual(['D5', 'B4', 'C5'])
    expect(compas4.events.some((evento) => evento.isMelody && evento.pitchName === 'C4')).toBe(false)
    expect(etiquetada.measures[1].events.find((evento) => evento.isGraceNote)?.isMelody).toBeUndefined()
    expect(original.measures[3].events.some((evento) => evento.isMelody)).toBe(false)
  })

  it('en un acorde de la voz dominante solo protege la nota superior', () => {
    const score = partitura(
      compas([
        nota({ id: 'a', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 1 }),
        nota({ id: 'b', midi: 67, pitchName: 'G4', startBeat: 0, durationBeats: 1 }),
        nota({ id: 'c', midi: 64, pitchName: 'E4', startBeat: 0, durationBeats: 1 }),
      ]),
    )
    const etiquetada = tagMelody(score)
    const melodia = etiquetada.measures[0].events.filter((evento) => evento.isMelody)
    expect(melodia.map((evento) => evento.pitchName)).toEqual(['C5'])
  })
})
