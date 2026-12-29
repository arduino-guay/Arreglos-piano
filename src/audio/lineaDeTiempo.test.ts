import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import { parsearMusicXml } from '../musicxml/musicXmlToModel'
import type { ScoreModel } from '../modelo/tipos'
import {
  beatsAlInicioDeCompas,
  beatsASegundos,
  calcularBeatsTotales,
  construirLineaDeTiempo,
  segundosABeats,
} from './lineaDeTiempo'

describe('lineaDeTiempo', () => {
  const score = parsearMusicXml(ejemploPianoXml)

  it('calcula la duración total según tempo y velocidad', () => {
    expect(calcularBeatsTotales(score)).toBe(16)
    expect(construirLineaDeTiempo(score, 1).duracionTotalSegundos).toBeCloseTo(10, 6)
    expect(construirLineaDeTiempo(score, 0.5).duracionTotalSegundos).toBeCloseTo(20, 6)
    expect(construirLineaDeTiempo(score, 0.75).duracionTotalSegundos).toBeCloseTo(40 / 3, 6)
  })

  it('calcula el pulso de inicio de cada compás', () => {
    expect(beatsAlInicioDeCompas(score, 0)).toBe(0)
    expect(beatsAlInicioDeCompas(score, 1)).toBe(4)
    expect(beatsAlInicioDeCompas(score, 3)).toBe(12)
    expect(beatsAlInicioDeCompas(score, 4)).toBe(16)
    expect(beatsAlInicioDeCompas(score, 99)).toBe(16)
    expect(beatsAlInicioDeCompas(score, -1)).toBe(0)
  })

  it('cambia solo los tiempos al variar la velocidad, nunca las alturas MIDI', () => {
    const lenta = construirLineaDeTiempo(score, 0.5)
    const normal = construirLineaDeTiempo(score, 1)

    expect(lenta.eventos.map((evento) => evento.midi)).toEqual(
      normal.eventos.map((evento) => evento.midi),
    )
    expect(lenta.eventos[1].inicioSegundos).toBeCloseTo(normal.eventos[1].inicioSegundos * 2, 6)
    expect(lenta.eventos[1].duracionSegundos).toBeCloseTo(normal.eventos[1].duracionSegundos * 2, 6)
  })

  it('excluye notas de adorno y comienza en el pulso 0 con las notas simultáneas del ejemplo', () => {
    const linea = construirLineaDeTiempo(score, 1)
    const eventosModelo = score.measures.flatMap((compas) => compas.events)
    const notasReales = eventosModelo.filter((evento) => !evento.isGraceNote)

    expect(linea.eventos).toHaveLength(notasReales.length)
    expect(linea.eventos[0].inicioSegundos).toBeCloseTo(0, 6)
    expect(linea.eventos.slice(0, 2).map((evento) => evento.midi).sort((a, b) => a - b)).toEqual([
      48, 72,
    ])
  })

  it('fusiona ligaduras de prolongación en una única nota sonora', () => {
    const modelo: ScoreModel = {
      title: 'Ligadura',
      tempoBpm: 60,
      measures: [
        {
          number: 1,
          timeSignature: [4, 4],
          keySignature: 'C',
          events: [
            {
              id: 'a',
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
              id: 'b',
              midi: 60,
              pitchName: 'C4',
              startBeat: 0,
              durationBeats: 2,
              voice: 1,
              hand: 'right',
              tieStop: true,
            },
          ],
        },
      ],
    }

    const linea = construirLineaDeTiempo(modelo, 1)
    expect(linea.eventos).toHaveLength(1)
    expect(linea.eventos[0].duracionSegundos).toBeCloseTo(6, 6)
  })

  it('respeta la duración reducida de una anacrusa al situar los compases y eventos', () => {
    const modelo: ScoreModel = {
      title: 'Anacrusa',
      tempoBpm: 60,
      measures: [
        {
          number: 0,
          timeSignature: [3, 4],
          durationBeats: 1,
          keySignature: 'C',
          events: [
            {
              id: 'a',
              midi: 69,
              pitchName: 'A4',
              startBeat: 0,
              durationBeats: 1,
              voice: 1,
              hand: 'right',
            },
          ],
        },
        {
          number: 1,
          timeSignature: [3, 4],
          keySignature: 'C',
          events: [
            {
              id: 'b',
              midi: 72,
              pitchName: 'C5',
              startBeat: 0,
              durationBeats: 2,
              voice: 1,
              hand: 'right',
            },
          ],
        },
      ],
    }

    expect(beatsAlInicioDeCompas(modelo, 1)).toBe(1)
    expect(calcularBeatsTotales(modelo)).toBe(4)
    const linea = construirLineaDeTiempo(modelo, 1)
    expect(linea.eventos[1].inicioSegundos).toBeCloseTo(1, 6)
  })

  it('convierte ida y vuelta entre negras y segundos', () => {
    const segundos = beatsASegundos(6, 120, 0.75)
    expect(segundos).toBeCloseTo(4, 6)
    expect(segundosABeats(segundos, 120, 0.75)).toBeCloseTo(6, 6)
  })
})
