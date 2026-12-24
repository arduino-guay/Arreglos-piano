import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import { parsearMusicXml } from '../musicxml/musicXmlToModel'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import { removeOrnaments } from './removeOrnaments'

describe('removeOrnaments', () => {
  it('elimina notas de adorno sin mutar la entrada ni romper la métrica', () => {
    const original = parsearMusicXml(ejemploPianoXml)
    const resultado = removeOrnaments(original)

    expect(resultado.measures[1].events.some((evento) => evento.isGraceNote)).toBe(false)
    expect(original.measures[1].events.some((evento) => evento.isGraceNote)).toBe(true)
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })
})
