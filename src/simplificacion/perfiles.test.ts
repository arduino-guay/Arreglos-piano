import { describe, expect, it } from 'vitest'
import { diagnosticarDificultad } from '../analisis/diagnostico'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import { parsearMusicXml } from '../musicxml/musicXmlToModel'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import { aplicarPerfil, obtenerPerfilDificultad, PERFILES_DIFICULTAD } from './perfiles'

describe('perfiles de dificultad', () => {
  it('define los cuatro perfiles preestablecidos de RF-03', () => {
    expect(PERFILES_DIFICULTAD.map((perfil) => perfil.nombre)).toEqual([
      'Principiante Inicial',
      'Principiante',
      'Intermedio Inicial',
      'Original',
    ])
  })

  it('el perfil Original no modifica la partitura', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const resultado = aplicarPerfil(original, obtenerPerfilDificultad('original'))
    expect(resultado).toEqual(original)
    expect(resultado).not.toBe(original)
  })

  it('todos los perfiles mantienen la integridad métrica del ejemplo', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    for (const perfil of PERFILES_DIFICULTAD) {
      const resultado = aplicarPerfil(original, perfil)
      expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
    }
  })

  it('Principiante Inicial reduce notas, densidad y adornos del ejemplo', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const perfil = obtenerPerfilDificultad('principiante_inicial')
    const resultado = aplicarPerfil(original, perfil)
    const antes = diagnosticarDificultad(original)
    const despues = diagnosticarDificultad(resultado)

    expect(despues.notas).toBeLessThan(antes.notas)
    expect(despues.adornos).toBe(0)
    expect(despues.densidadArmonicaMaxima).toBeLessThan(antes.densidadArmonicaMaxima)
    expect(despues.aperturaMaximaSemitonos).toBeLessThanOrEqual(antes.aperturaMaximaSemitonos)
    const izquierda = resultado.measures[0].events.filter((evento) => evento.hand === 'left')
    expect(izquierda).toHaveLength(1)
    expect(izquierda[0]).toMatchObject({ midi: 48, durationBeats: 4 })
  })

  it('activar las cinco reglas sobre Original equivale a Principiante Inicial', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const manual = aplicarPerfil(original, obtenerPerfilDificultad('original'), {
      removeOrnaments: true,
      collapseArpeggios: true,
      reduceChordDensity: true,
      constrainHandRange: true,
      estabilizarRitmo: true,
    })
    const perfil = aplicarPerfil(original, obtenerPerfilDificultad('principiante_inicial'))
    expect(manual).toEqual(perfil)
  })

  it('permite desactivar una regla concreta sobre un perfil', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const perfil = obtenerPerfilDificultad('principiante')
    const resultado = aplicarPerfil(original, perfil, { removeOrnaments: false })
    expect(resultado.measures[1].events.some((evento) => evento.isGraceNote)).toBe(true)
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })

  it('las reglas solo afectan a las manos seleccionadas', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const perfil = obtenerPerfilDificultad('principiante_inicial')
    const eventosMano = (score: typeof original, mano: 'left' | 'right') =>
      score.measures.map((compas) =>
        compas.events
          .filter((evento) => evento.hand === mano)
          .sort((a, b) => a.id.localeCompare(b.id)),
      )

    const soloIzquierda = aplicarPerfil(original, perfil, {}, { right: false, left: true })
    expect(eventosMano(soloIzquierda, 'right')).toEqual(eventosMano(original, 'right'))
    expect(soloIzquierda.measures[0].events.filter((evento) => evento.hand === 'left')).toHaveLength(1)
    expect(validarIntegridadMetrica(soloIzquierda).esValido).toBe(true)

    const soloDerecha = aplicarPerfil(original, perfil, {}, { right: true, left: false })
    expect(eventosMano(soloDerecha, 'left')).toEqual(eventosMano(original, 'left'))
    expect(validarIntegridadMetrica(soloDerecha).esValido).toBe(true)

    const sinManos = aplicarPerfil(original, perfil, {}, { right: false, left: false })
    expect(sinManos).toEqual(original)
  })
})
