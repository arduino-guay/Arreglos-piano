import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import { parsearMusicXml } from '../musicxml/musicXmlToModel'
import type { Measure, ScoreModel } from '../modelo/tipos'
import { validarIntegridadMetrica } from './validadorMetrico'

/** Construye una partitura de un compás con los eventos indicados. */
function partituraCon(compas: Partial<Measure>): ScoreModel {
  return {
    title: 'Prueba',
    tempoBpm: 100,
    measures: [
      {
        number: 1,
        timeSignature: [4, 4],
        keySignature: 'C',
        events: [],
        ...compas,
      },
    ],
  }
}

describe('validarIntegridadMetrica', () => {
  it('acepta el ejemplo completo sin incidencias', () => {
    const resultado = validarIntegridadMetrica(parsearMusicXml(ejemploPianoXml))

    expect(resultado.esValido).toBe(true)
    expect(resultado.compases).toHaveLength(4)
    expect(resultado.incidencias).toEqual([])
  })

  it('detecta notas que exceden la métrica del compás', () => {
    const resultado = validarIntegridadMetrica(
      partituraCon({
        events: [
          {
            id: 'n1',
            midi: 60,
            pitchName: 'C4',
            startBeat: 3,
            durationBeats: 2,
            voice: 1,
            hand: 'right',
          },
        ],
      }),
    )

    expect(resultado.esValido).toBe(false)
    expect(resultado.incidencias[0]).toMatchObject({ compas: 1, tipo: 'excede_compas' })
  })

  it('permite acordes simultáneos pero detecta solapamientos de voz', () => {
    const acorde = validarIntegridadMetrica(
      partituraCon({
        events: [
          {
            id: 'n1',
            midi: 60,
            pitchName: 'C4',
            startBeat: 0,
            durationBeats: 2,
            voice: 1,
            hand: 'right',
          },
          {
            id: 'n2',
            midi: 64,
            pitchName: 'E4',
            startBeat: 0,
            durationBeats: 1,
            voice: 1,
            hand: 'right',
          },
        ],
      }),
    )
    expect(acorde.esValido).toBe(true)

    const solapado = validarIntegridadMetrica(
      partituraCon({
        events: [
          {
            id: 'n1',
            midi: 60,
            pitchName: 'C4',
            startBeat: 0,
            durationBeats: 2,
            voice: 1,
            hand: 'right',
          },
          {
            id: 'n2',
            midi: 64,
            pitchName: 'E4',
            startBeat: 1,
            durationBeats: 1,
            voice: 1,
            hand: 'right',
          },
        ],
      }),
    )
    expect(solapado.esValido).toBe(false)
    expect(solapado.incidencias.map((incidencia) => incidencia.tipo)).toContain('solapamiento')
  })

  it('rechaza indicaciones de compás, inicios y duraciones inválidas', () => {
    const indicacion = validarIntegridadMetrica(
      partituraCon({ timeSignature: [4, 3] }),
    )
    expect(indicacion.incidencias[0].tipo).toBe('indicacion_invalida')

    const eventos = validarIntegridadMetrica(
      partituraCon({
        events: [
          {
            id: 'n1',
            midi: 60,
            pitchName: 'C4',
            startBeat: -1,
            durationBeats: 1,
            voice: 1,
            hand: 'right',
          },
          {
            id: 'n2',
            midi: 62,
            pitchName: 'D4',
            startBeat: 0,
            durationBeats: 0,
            voice: 1,
            hand: 'right',
          },
          {
            id: 'n3',
            midi: 64,
            pitchName: 'E4',
            startBeat: 0,
            durationBeats: 0,
            voice: 1,
            hand: 'right',
            isGraceNote: true,
          },
        ],
      }),
    )
    const tipos = eventos.incidencias.map((incidencia) => incidencia.tipo)
    expect(tipos).toContain('inicio_invalido')
    expect(tipos).toContain('duracion_invalida')
  })
})
