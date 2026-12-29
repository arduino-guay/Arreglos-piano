import { describe, expect, it } from 'vitest'
import {
  ATRIBUTO_NUMERACION_PAGINA,
  ATRIBUTO_TITULO_PARTITURA,
  esDisposicionImpresionValida,
  estamparNumeracionYTituloPaginas,
  obtenerDisposicionImpresion,
  prepararXmlImpresion,
} from './paginacionImpresion'

/** Construye un MusicXML mínimo con el número de compases indicado. */
function xmlConCompases(cantidad: number): string {
  const compases = Array.from(
    { length: cantidad },
    (_, indice) =>
      `<measure number="${indice + 1}"><attributes><divisions>1</divisions></attributes>` +
      '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure>',
  ).join('')
  return (
    '<?xml version="1.0"?><score-partwise version="3.1">' +
    '<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>' +
    `<part id="P1">${compases}</part></score-partwise>`
  )
}

/** Devuelve, por compás, el valor de new-page de su primer `<print>`. */
function paginasPorCompas(xml: string): (string | null)[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const parte = doc.getElementsByTagName('part')[0]
  return Array.from(parte.children)
    .filter((hijo) => hijo.tagName === 'measure')
    .map((compas) => {
      const impresion = Array.from(compas.children).find((hijo) => hijo.tagName === 'print')
      return impresion?.getAttribute('new-page') ?? null
    })
}

describe('prepararXmlImpresion', () => {
  it('inserta saltos de página cada compasesPorLinea × lineasPorPagina', () => {
    const resultado = prepararXmlImpresion(xmlConCompases(9), {
      compasesPorLinea: 4,
      lineasPorPagina: 2,
    })
    expect(paginasPorCompas(resultado)).toEqual([null, null, null, null, null, null, null, null, 'yes'])
  })

  it('respeta varias páginas y elimina los saltos previos del MusicXML', () => {
    const xml = xmlConCompases(9).replace(
      '<measure number="2"><attributes>',
      '<measure number="2"><print new-page="yes" new-system="yes"/><attributes>',
    )
    const resultado = prepararXmlImpresion(xml, {
      compasesPorLinea: 2,
      lineasPorPagina: 2,
    })
    const paginas = paginasPorCompas(resultado)
    expect(paginas).toEqual([null, null, null, null, 'yes', null, null, null, 'yes'])
    expect(resultado).not.toContain('new-system')
  })
})

describe('estamparNumeracionYTituloPaginas', () => {
  it('numera cada página como «x/n» y asigna el título de la obra a todas', () => {
    const contenedor = document.createElement('div')
    contenedor.innerHTML = '<div></div><div></div><div></div>'

    estamparNumeracionYTituloPaginas(contenedor, 'Nocturno')

    const paginas = Array.from(contenedor.children)
    expect(paginas.map((pagina) => pagina.getAttribute(ATRIBUTO_NUMERACION_PAGINA))).toEqual([
      '1/3',
      '2/3',
      '3/3',
    ])
    expect(paginas.map((pagina) => pagina.getAttribute(ATRIBUTO_TITULO_PARTITURA))).toEqual([
      'Nocturno',
      'Nocturno',
      'Nocturno',
    ])
  })
})

describe('obtenerDisposicionImpresion', () => {
  it('cuenta compases por sistema y no los pentagramas de cada compás', () => {
    const sistemaDeDosCompasesYDosPentagramas = {
      GraphicalMeasures: [[{}, {}], [{}, {}]],
    }
    const hoja = {
      MusicPages: [{ MusicSystems: [sistemaDeDosCompasesYDosPentagramas] }],
    }
    expect(obtenerDisposicionImpresion(hoja)).toEqual([[2]])
  })
})

describe('esDisposicionImpresionValida', () => {
  const opciones = { compasesPorLinea: 4, lineasPorPagina: 4 }

  it('acepta páginas completas de 4×4 y una última página o línea más cortas', () => {
    expect(esDisposicionImpresionValida([[4, 4, 4, 4]], opciones, 16)).toBe(true)
    expect(
      esDisposicionImpresionValida(
        [
          [4, 4, 4, 4],
          [4, 4, 4, 4],
          [4, 2],
        ],
        opciones,
        38,
      ),
    ).toBe(true)
  })

  it('rechaza páginas incompletas o líneas con menos compases de los pedidos', () => {
    expect(
      esDisposicionImpresionValida(
        [
          [4, 4, 4],
          [4, 4, 4, 4],
        ],
        opciones,
        19,
      ),
    ).toBe(false)
    expect(
      esDisposicionImpresionValida(
        [
          [3, 4, 4, 4],
          [1],
        ],
        opciones,
        17,
      ),
    ).toBe(false)
  })
})
