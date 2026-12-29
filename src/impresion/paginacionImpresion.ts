import { PAGINAS_MINIMAS_IMPRESION } from '../modelo/constantes'

/** Opciones de paginación de la vista de impresión. */
export interface OpcionesPaginaImpresion {
  /** Compases que se fuerzan por sistema (línea). */
  compasesPorLinea: number
  /** Sistemas que se fuerzan por página. */
  lineasPorPagina: number
}

/** Disposición real de la partitura: por página, compases que tiene cada sistema. */
export type DisposicionImpresion = readonly (readonly number[])[]

/** Atributos que el CSS lee con `attr()` para estampar la numeración y el título de cada página. */
export const ATRIBUTO_NUMERACION_PAGINA = 'data-numeracion-pagina'
export const ATRIBUTO_TITULO_PARTITURA = 'data-titulo-partitura'

/**
 * Estampa en cada página renderizada por OSMD la numeración «x/n» y el título de
 * la obra; el CSS los pinta con pseudo-elementos en las esquinas de la página.
 * @param contenedor Contenedor de OSMD con un hijo por página.
 * @param titulo Título de la obra (solo se muestra en las páginas posteriores a la primera).
 */
export function estamparNumeracionYTituloPaginas(contenedor: HTMLElement, titulo: string): void {
  const paginas = Array.from(contenedor.children)
  paginas.forEach((pagina, indice) => {
    pagina.setAttribute(ATRIBUTO_NUMERACION_PAGINA, `${indice + 1}/${paginas.length}`)
    pagina.setAttribute(ATRIBUTO_TITULO_PARTITURA, titulo)
  })
}

/** Forma mínima de la hoja gráfica de OSMD necesaria para leer su disposición. */
interface HojaGraficaImpresion {
  MusicPages: readonly {
    MusicSystems: readonly {
      /** Un elemento por compás del sistema; cada uno contiene sus pentagramas. */
      GraphicalMeasures: readonly unknown[]
    }[]
  }[]
}

/**
 * Extrae la disposición real de una hoja gráfica de OSMD: por página, cantidad
 * de compases de cada sistema (`GraphicalMeasures` tiene una entrada por compás).
 * @param hoja Hoja gráfica renderizada.
 * @returns Cantidades de compases agrupadas por página y sistema.
 */
export function obtenerDisposicionImpresion(hoja: HojaGraficaImpresion): DisposicionImpresion {
  return hoja.MusicPages.map((pagina) =>
    pagina.MusicSystems.map((sistema) => sistema.GraphicalMeasures.length),
  )
}

/**
 * Comprueba que la disposición generada cumple la paginación solicitada:
 * cada página completa tiene sus líneas y cada línea sus compases; solo la
 * última página y su último sistema pueden quedarse cortos.
 * @param disposicion Por página, cantidad de compases de cada sistema.
 * @param opciones Paginación solicitada.
 * @param totalCompases Total de compases de la partitura.
 * @returns `true` si no hay páginas ni líneas de más o de menos.
 */
export function esDisposicionImpresionValida(
  disposicion: DisposicionImpresion,
  opciones: OpcionesPaginaImpresion,
  totalCompases: number,
): boolean {
  const { compasesPorLinea, lineasPorPagina } = opciones
  const compasesPorPagina = compasesPorLinea * lineasPorPagina
  if (compasesPorPagina <= 0) return false
  const paginasEsperadas = Math.max(
    PAGINAS_MINIMAS_IMPRESION,
    Math.ceil(totalCompases / compasesPorPagina),
  )
  if (disposicion.length !== paginasEsperadas) return false

  const sistemasEsperados = Math.ceil(totalCompases / compasesPorLinea)
  let sistemasContados = 0
  for (let indicePagina = 0; indicePagina < disposicion.length; indicePagina += 1) {
    const sistemas = disposicion[indicePagina]
    const esUltimaPagina = indicePagina === disposicion.length - 1
    if (sistemas.length === 0 || sistemas.length > lineasPorPagina) return false
    if (!esUltimaPagina && sistemas.length !== lineasPorPagina) return false

    for (const cantidad of sistemas) {
      sistemasContados += 1
      const esUltimoSistema = sistemasContados === sistemasEsperados
      if (esUltimoSistema) {
        if (cantidad <= 0 || cantidad > compasesPorLinea) return false
      } else if (cantidad !== compasesPorLinea) {
        return false
      }
    }
  }
  return sistemasContados === sistemasEsperados
}

/**
 * Elimina los saltos de sistema y página declarados en el MusicXML original
 * para que mande la configuración de impresión elegida por el usuario.
 * @param compases Compases de la parte principal.
 */
function limpiarSaltosExistentes(compases: readonly Element[]): void {
  for (const compas of compases) {
    for (const hijo of Array.from(compas.children)) {
      if (hijo.tagName !== 'print') continue
      hijo.removeAttribute('new-page')
      hijo.removeAttribute('new-system')
      const sinAtributos = hijo.attributes.length === 0
      const sinContenido = hijo.children.length === 0 && !hijo.textContent?.trim()
      if (sinAtributos && sinContenido) hijo.remove()
    }
  }
}

/**
 * Marca un compás como inicio de página reutilizando su `<print>` si ya existe.
 * @param doc Documento XML de trabajo.
 * @param compas Compás que inicia la página.
 */
function marcarNuevaPagina(doc: Document, compas: Element): void {
  const existente = Array.from(compas.children).find((hijo) => hijo.tagName === 'print')
  if (existente) {
    existente.setAttribute('new-page', 'yes')
    return
  }
  const impresion = doc.createElement('print')
  impresion.setAttribute('new-page', 'yes')
  compas.insertBefore(impresion, compas.firstChild)
}

/**
 * Prepara el MusicXML para OSMD forzando saltos de página cada
 * `compasesPorLinea * lineasPorPagina` compases. Los saltos de línea los
 * impone OSMD con `RenderXMeasuresPerLineAkaSystem`.
 * @param xml MusicXML original.
 * @param opciones Compases por línea y líneas por página.
 * @returns MusicXML con los saltos de página insertados.
 */
export function prepararXmlImpresion(xml: string, opciones: OpcionesPaginaImpresion): string {
  const medidasPorPagina = opciones.compasesPorLinea * opciones.lineasPorPagina
  if (medidasPorPagina <= 0) return xml
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) return xml
  const parte = doc.getElementsByTagName('part')[0]
  if (!parte) return xml

  const compases = Array.from(parte.children).filter((hijo) => hijo.tagName === 'measure')
  limpiarSaltosExistentes(compases)
  compases.forEach((compas, indice) => {
    if (indice > 0 && indice % medidasPorPagina === 0) marcarNuevaPagina(doc, compas)
  })
  return new XMLSerializer().serializeToString(doc)
}
