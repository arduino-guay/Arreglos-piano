import JSZip from 'jszip'

const EXTENSION_MXL = '.mxl'
const EXTENSION_MUSICXML = '.musicxml'
const EXTENSION_XML = '.xml'
const RUTA_CONTENEDOR = 'META-INF/container.xml'
const PREFIJO_META_INF = 'META-INF/'
const PREFIJO_MAC = '__MACOSX/'
const LONGITUD_FIRMA_ZIP = 4
const FIRMA_ZIP_LOCAL = 0x04034b50
const FIRMA_ZIP_CENTRAL = 0x02014b50
const FIRMA_ZIP_FIN = 0x06054b50
const FIRMA_ZIP_SPAN = 0x08074b50
const URL_POR_DEFECTO = 'UTF-8'

/** Comprueba si el nombre de archivo termina con la extensión indicada, sin distinguir mayúsculas. */
function tieneExtension(nombre: string, extension: string): boolean {
  return nombre.toLowerCase().endsWith(extension)
}

/**
 * Detecta si los primeros bytes de un archivo corresponden a una cabecera ZIP.
 * @param datos Contenido binario del archivo.
 * @returns `true` si empieza con alguna firma ZIP conocida.
 */
export function esCabeceraZip(datos: ArrayBuffer): boolean {
  if (datos.byteLength < LONGITUD_FIRMA_ZIP) return false
  const firma = new DataView(datos).getUint32(0, true)
  return (
    firma === FIRMA_ZIP_LOCAL ||
    firma === FIRMA_ZIP_CENTRAL ||
    firma === FIRMA_ZIP_FIN ||
    firma === FIRMA_ZIP_SPAN
  )
}

/**
 * Determina si un archivo debe tratarse como MusicXML comprimido (`.mxl`).
 * Acepta la extensión `.mxl` o la firma binaria ZIP aunque el archivo se llame `.xml`.
 * @param nombreArchivo Nombre original del archivo.
 * @param datos Contenido binario del archivo.
 * @returns `true` si debe descomprimirse como MXL.
 */
export function esArchivoMxl(nombreArchivo: string, datos: ArrayBuffer): boolean {
  return tieneExtension(nombreArchivo, EXTENSION_MXL) || esCabeceraZip(datos)
}

/** Comprueba si una entrada del ZIP puede ser el MusicXML principal. */
function esCandidatoMusicXml(nombre: string): boolean {
  const normalizado = nombre.replaceAll('\\', '/')
  if (normalizado.startsWith(PREFIJO_META_INF) || normalizado.startsWith(PREFIJO_MAC)) return false
  return tieneExtension(normalizado, EXTENSION_MUSICXML) || tieneExtension(normalizado, EXTENSION_XML)
}

/**
 * Lee la ruta del MusicXML declarada en `META-INF/container.xml`.
 * @param zip Archivo ZIP abierto.
 * @returns Ruta interna del rootfile o `null` si no existe o no es válida.
 */
async function leerRutaContenedor(zip: JSZip): Promise<string | null> {
  const archivoContenedor = zip.file(RUTA_CONTENEDOR)
  if (!archivoContenedor) return null
  try {
    const texto = await archivoContenedor.async('string')
    const doc = new DOMParser().parseFromString(texto, 'application/xml')
    if (doc.getElementsByTagName('parsererror').length > 0) return null
    const rootfile = Array.from(doc.getElementsByTagName('rootfile')).find((elemento) =>
      Boolean(elemento.getAttribute('full-path')),
    )
    return rootfile?.getAttribute('full-path') ?? null
  } catch {
    return null
  }
}

/**
 * Busca el MusicXML dentro del ZIP cuando no hay contenedor o su ruta no es válida.
 * Prioriza extensiones `.musicxml` sobre `.xml` y descarta `META-INF` y `__MACOSX`.
 * @param zip Archivo ZIP abierto.
 * @returns Entrada del archivo a leer o `null` si no hay candidatos.
 */
function buscarCandidatoMusicXml(zip: JSZip): JSZip.JSZipObject | null {
  const candidatos = Object.values(zip.files).filter(
    (entrada) => !entrada.dir && esCandidatoMusicXml(entrada.name),
  )
  const principal = candidatos.find((entrada) => tieneExtension(entrada.name, EXTENSION_MUSICXML))
  return principal ?? candidatos[0] ?? null
}

/**
 * Extrae el XML de una partitura a partir de un archivo MusicXML comprimido `.mxl`.
 * Usa `META-INF/container.xml` si está disponible y, como respaldo, busca el primer
 * `.musicxml` o `.xml` fuera de las carpetas de metadatos.
 * @param datos Contenido binario del archivo `.mxl`.
 * @returns Texto MusicXML listo para parsear y renderizar.
 */
export async function extraerMusicXmlDesdeMxl(datos: ArrayBuffer): Promise<string> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(datos)
  } catch {
    throw new Error('El archivo .mxl no es un ZIP válido.')
  }

  const rutaContenedor = await leerRutaContenedor(zip)
  let archivo = rutaContenedor ? zip.file(rutaContenedor) : null
  if (!archivo) archivo = buscarCandidatoMusicXml(zip)
  if (!archivo) throw new Error('El archivo .mxl no contiene ningún MusicXML.')

  const contenido = (await archivo.async('string')).trim()
  if (!contenido) throw new Error('El MusicXML contenido en el archivo .mxl está vacío.')
  return contenido
}

/**
 * Lee un archivo seleccionado por el usuario y devuelve su MusicXML textual.
 * Detecta automáticamente `.mxl` (comprimido) o XML plano.
 * @param archivo Archivo del selector de entrada.
 * @returns Contenido MusicXML como texto UTF-8.
 */
export async function leerMusicXmlDeArchivo(archivo: File): Promise<string> {
  const datos = await archivo.arrayBuffer()
  if (esArchivoMxl(archivo.name, datos)) return extraerMusicXmlDesdeMxl(datos)
  return new TextDecoder(URL_POR_DEFECTO).decode(datos)
}
