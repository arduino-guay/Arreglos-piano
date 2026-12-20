import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import {
  esArchivoMxl,
  esCabeceraZip,
  extraerMusicXmlDesdeMxl,
  leerMusicXmlDeArchivo,
} from './archivoMusicXml'

/** Crea un ZIP en memoria con los archivos indicados y compresión DEFLATE. */
async function crearZip(archivos: Record<string, string>): Promise<ArrayBuffer> {
  const zip = new JSZip()
  for (const [ruta, contenido] of Object.entries(archivos)) {
    zip.file(ruta, contenido)
  }
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}

const CONTENEDOR = `<?xml version="1.0" encoding="UTF-8"?>
<container>
  <rootfiles>
    <rootfile full-path="partituras/estudio.musicxml" media-type="application/vnd.recordare.musicxml+xml"/>
  </rootfiles>
</container>`

describe('archivoMusicXml', () => {
  it('extrae el MusicXML usando META-INF/container.xml y prioriza su rootfile', async () => {
    const datos = await crearZip({
      'META-INF/container.xml': CONTENEDOR,
      'otra.xml': '<score-partwise version="3.1"/>',
      'partituras/estudio.musicxml': ejemploPianoXml,
    })

    expect(esCabeceraZip(datos)).toBe(true)
    expect(esArchivoMxl('archivo.mxl', datos)).toBe(true)
    expect(esArchivoMxl('archivo.xml', datos)).toBe(true)

    const xml = await extraerMusicXmlDesdeMxl(datos)
    expect(xml).toContain('<work-title>Estudio en Do</work-title>')
  })

  it('busca un MusicXML de respaldo si no existe container.xml', async () => {
    const datos = await crearZip({
      'META-INF/manifest.xml': '<manifest/>',
      'carpeta/leeme.txt': 'notas de la edición',
      'carpeta/partitura.xml': ejemploPianoXml,
    })

    const xml = await extraerMusicXmlDesdeMxl(datos)
    expect(xml).toContain('<score-partwise')
    expect(xml).not.toContain('notas de la edición')
  })

  it('prefiere .musicxml sobre .xml cuando faltan las rutas declaradas', async () => {
    const datos = await crearZip({
      'META-INF/container.xml': CONTENEDOR,
      'otro.xml': '<score-partwise version="3.1"><part-list/></score-partwise>',
      'principal.musicxml': ejemploPianoXml,
    })

    const xml = await extraerMusicXmlDesdeMxl(datos)
    expect(xml).toContain('<work-title>Estudio en Do</work-title>')
  })

  it('rechaza archivos que no son ZIP válidos o que no contienen MusicXML', async () => {
    await expect(extraerMusicXmlDesdeMxl(new TextEncoder().encode('no es zip').buffer)).rejects.toThrow(
      'ZIP válido',
    )

    const vacio = await crearZip({ 'META-INF/container.xml': CONTENEDOR, 'leeme.txt': 'hola' })
    await expect(extraerMusicXmlDesdeMxl(vacio)).rejects.toThrow('ningún MusicXML')
  })

  it('lee tanto MusicXML plano como archivos .mxl desde un File del navegador', async () => {
    const plano = new File([ejemploPianoXml], 'plano.musicxml', { type: 'application/xml' })
    expect(await leerMusicXmlDeArchivo(plano)).toContain('<work-title>Estudio en Do</work-title>')

    const datosMxl = await crearZip({
      'META-INF/container.xml': CONTENEDOR,
      'partituras/estudio.musicxml': ejemploPianoXml,
    })
    const comprimido = new File([datosMxl], 'comprimido.mxl', { type: 'application/octet-stream' })
    expect(await leerMusicXmlDeArchivo(comprimido)).toContain('<work-title>Estudio en Do</work-title>')
  })

  it('trata como plano un XML aunque no empiece por BOM o declaración', async () => {
    const datos = new TextEncoder().encode('<score-partwise/>').buffer
    expect(esCabeceraZip(datos)).toBe(false)
    expect(esArchivoMxl('partitura.xml', datos)).toBe(false)
    expect(esArchivoMxl('partitura.mxl', datos)).toBe(true)
  })
})
