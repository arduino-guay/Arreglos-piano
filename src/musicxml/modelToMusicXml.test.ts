import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import type { NoteEvent, ScoreModel } from '../modelo/tipos'
import { serializarMusicXml } from './modelToMusicXml'
import { parsearMusicXml } from './musicXmlToModel'

/** Elimina identificadores y ordena eventos para comparar contenido musical. */
function normalizar(score: ScoreModel): object {
  return {
    title: score.title,
    tempoBpm: score.tempoBpm,
    measures: score.measures.map((compas) => ({
      number: compas.number,
      timeSignature: compas.timeSignature,
      keySignature: compas.keySignature,
      chords: compas.chords ?? [],
      events: compas.events
        .map((evento: NoteEvent) => ({
          midi: evento.midi,
          pitchName: evento.pitchName,
          startBeat: evento.startBeat,
          durationBeats: evento.durationBeats,
          voice: evento.voice,
          hand: evento.hand,
          isGraceNote: Boolean(evento.isGraceNote),
          tieStart: Boolean(evento.tieStart),
          tieStop: Boolean(evento.tieStop),
        }))
        .sort(
          (a, b) =>
            a.startBeat - b.startBeat ||
            a.hand.localeCompare(b.hand) ||
            a.voice - b.voice ||
            a.midi - b.midi ||
            a.durationBeats - b.durationBeats,
        ),
    })),
  }
}

describe('serializarMusicXml', () => {
  it('re-serializa el ejemplo sin pérdida de compases, voces, armaduras y acordes', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const xml = serializarMusicXml(original)
    const recuperado = parsearMusicXml(xml)

    expect(normalizar(recuperado)).toEqual(normalizar(original))
    expect(xml).toContain('<backup>')
    expect(xml).toContain('<harmony>')
    expect(xml).toContain('<voice>3</voice>')
    expect(xml).toContain('<staff>2</staff>')
  })

  it('serializa título, subtítulo y compositor como créditos recuperables', () => {
    const modelo: ScoreModel = {
      title: 'Atlantico',
      subtitle: 'Piano solo',
      composer: 'Roberto Cacciapaglia',
      tempoBpm: 80,
      measures: [
        {
          number: 1,
          timeSignature: [4, 4],
          keySignature: 'C',
          events: [
            {
              id: 'n1',
              midi: 60,
              pitchName: 'C4',
              startBeat: 0,
              durationBeats: 4,
              voice: 1,
              hand: 'right',
            },
          ],
        },
      ],
    }
    const xml = serializarMusicXml(modelo)
    const recuperado = parsearMusicXml(xml)

    expect(xml).toContain('<credit-type>subtitle</credit-type>')
    expect(xml).toContain('<credit-type>composer</credit-type>')
    expect(recuperado.title).toBe('Atlantico')
    expect(recuperado.subtitle).toBe('Piano solo')
    expect(recuperado.composer).toBe('Roberto Cacciapaglia')
  })

  it('preserva ligaduras y rellena huecos con silencios hasta completar el compás', () => {
    const modelo: ScoreModel = {
      title: 'Ligadura',
      tempoBpm: 80,
      measures: [
        {
          number: 1,
          timeSignature: [4, 4],
          keySignature: 'C',
          events: [
            {
              id: 'n1',
              midi: 60,
              pitchName: 'C4',
              startBeat: 0,
              durationBeats: 4,
              voice: 1,
              hand: 'right',
              tieStart: true,
            },
          ],
        },
        {
          number: 2,
          timeSignature: [4, 4],
          keySignature: 'C',
          events: [
            {
              id: 'n2',
              midi: 60,
              pitchName: 'C4',
              startBeat: 2,
              durationBeats: 2,
              voice: 1,
              hand: 'right',
              tieStop: true,
            },
          ],
        },
      ],
    }

    const recuperado = parsearMusicXml(serializarMusicXml(modelo))
    const eventosCompas1 = recuperado.measures[0].events
    const eventosCompas2 = recuperado.measures[1].events

    expect(eventosCompas1[0].tieStart).toBe(true)
    expect(eventosCompas2).toHaveLength(1)
    expect(eventosCompas2[0]).toMatchObject({ startBeat: 2, durationBeats: 2, tieStop: true })
  })

  it('conserva cifrados con alteraciones, séptimas y bajo oblicuo', () => {
    const modelo: ScoreModel = {
      title: 'Acordes',
      tempoBpm: 100,
      measures: [
        {
          number: 1,
          timeSignature: [4, 4],
          keySignature: 'Bb',
          chords: [
            { symbol: 'Bb/D', startBeat: 0 },
            { symbol: 'F#m7', startBeat: 2 },
            { symbol: 'G7', startBeat: 0, isSuggested: true },
          ],
          events: [],
        },
      ],
    }

    const recuperado = parsearMusicXml(serializarMusicXml(modelo))
    expect(recuperado.measures[0].keySignature).toBe('Bb')
    expect(recuperado.measures[0].chords?.map((acorde) => acorde.symbol)).toEqual([
      'Bb/D',
      'F#m7',
      'G7',
    ])
    expect(recuperado.measures[0].chords?.[0].startBeat).toBe(0)
    expect(recuperado.measures[0].chords?.[1].startBeat).toBe(2)
  })

  it('agrupa corcheas por pulso con etiquetas beam', () => {
    const modelo: ScoreModel = {
      title: 'Corcheas',
      tempoBpm: 100,
      measures: [
        {
          number: 1,
          timeSignature: [3, 4],
          keySignature: 'C',
          events: [61, 66, 68, 69, 68, 66].map((midi, indice) => ({
            id: `n${indice + 1}`,
            midi,
            pitchName: `C${indice + 4}`,
            startBeat: indice * 0.5,
            durationBeats: 0.5,
            voice: 1,
            hand: 'right' as const,
          })),
        },
      ],
    }

    const doc = new DOMParser().parseFromString(serializarMusicXml(modelo), 'application/xml')
    const notes = Array.from(doc.getElementsByTagName('note')).filter(
      (note) => note.getElementsByTagName('pitch').length > 0,
    )
    expect(notes).toHaveLength(6)
    expect(
      notes.map((note) =>
        Array.from(note.getElementsByTagName('beam')).map(
          (beam) => `${beam.getAttribute('number')}:${beam.textContent}`,
        ),
      ),
    ).toEqual([
      ['1:begin'],
      ['1:end'],
      ['1:begin'],
      ['1:end'],
      ['1:begin'],
      ['1:end'],
    ])
  })

  it('genera dos niveles de plica para semicorcheas', () => {
    const modelo: ScoreModel = {
      title: 'Semicorcheas',
      tempoBpm: 100,
      measures: [
        {
          number: 1,
          timeSignature: [2, 4],
          keySignature: 'C',
          events: [0, 0.25].map((startBeat, indice) => ({
            id: `s${indice + 1}`,
            midi: 60 + indice,
            pitchName: indice === 0 ? 'C4' : 'D4',
            startBeat,
            durationBeats: 0.25,
            voice: 1,
            hand: 'right' as const,
          })),
        },
      ],
    }

    const doc = new DOMParser().parseFromString(serializarMusicXml(modelo), 'application/xml')
    const notes = Array.from(doc.getElementsByTagName('note')).filter(
      (note) => note.getElementsByTagName('pitch').length > 0,
    )
    expect(
      notes.map((note) =>
        Array.from(note.getElementsByTagName('beam')).map(
          (beam) => `${beam.getAttribute('number')}:${beam.textContent}`,
        ),
      ),
    ).toEqual([
      ['1:begin', '2:begin'],
      ['1:end', '2:end'],
    ])
  })

  it('serializa figuras con tresillo usando time-modification', () => {
    const modelo: ScoreModel = {
      title: 'Tresillo',
      tempoBpm: 100,
      measures: [
        {
          number: 1,
          timeSignature: [2, 4],
          keySignature: 'C',
          events: [
            {
              id: 't1',
              midi: 60,
              pitchName: 'C4',
              startBeat: 0,
              durationBeats: 1 / 3,
              voice: 1,
              hand: 'right',
            },
            {
              id: 't2',
              midi: 62,
              pitchName: 'D4',
              startBeat: 1 / 3,
              durationBeats: 1 / 3,
              voice: 1,
              hand: 'right',
            },
            {
              id: 't3',
              midi: 64,
              pitchName: 'E4',
              startBeat: 2 / 3,
              durationBeats: 1 / 3,
              voice: 1,
              hand: 'right',
            },
          ],
        },
      ],
    }

    const xml = serializarMusicXml(modelo)
    const recuperado = parsearMusicXml(xml)

    expect(xml).toContain('<time-modification>')
    expect(recuperado.measures[0].events[0].durationBeats).toBeCloseTo(1 / 3, 5)
    expect(recuperado.measures[0].events[2].startBeat).toBeCloseTo(2 / 3, 5)
  })
})
