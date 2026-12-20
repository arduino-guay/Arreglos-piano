import { useState } from 'react'
import ejemploPianoXml from './ejemplos/ejemploPiano.musicxml?raw'
import { construirLineaDeTiempo } from './audio/lineaDeTiempo'
import { useReproductor } from './audio/useReproductor'
import { CabeceraAplicacion } from './componentes/CabeceraAplicacion'
import { NotasMargen } from './componentes/NotasMargen'
import { PanelControl } from './componentes/PanelControl'
import { VisorPartitura } from './componentes/VisorPartitura'
import { VELOCIDAD_REPRODUCCION_DEFECTO } from './modelo/constantes'
import { formatearDuracion } from './modelo/formato'
import type { ScoreModel, VelocidadReproduccion } from './modelo/tipos'
import { serializarMusicXml } from './musicxml/modelToMusicXml'
import { leerMusicXmlDeArchivo } from './musicxml/archivoMusicXml'
import { parsearMusicXml } from './musicxml/musicXmlToModel'
import { validarIntegridadMetrica, type ResultadoValidacionMetrica } from './validacion/validadorMetrico'

interface EstadoCarga {
  nombreArchivo: string
  partitura: ScoreModel | null
  xmlOriginal: string
  xmlReserializado: string
  validacion: ResultadoValidacionMetrica | null
  error: string | null
}

/**
 * Analiza un MusicXML completo: parseo, validación métrica y re-serialización.
 * @param xml Contenido MusicXML.
 * @param nombreArchivo Nombre mostrado en la interfaz.
 * @returns Estado listo para renderizar y reproducir, o el error correspondiente.
 */
function analizarXml(xml: string, nombreArchivo: string): EstadoCarga {
  try {
    const partitura = parsearMusicXml(xml)
    const validacion = validarIntegridadMetrica(partitura)
    const xmlReserializado = serializarMusicXml(partitura)
    return {
      nombreArchivo,
      partitura,
      xmlOriginal: xml,
      xmlReserializado,
      validacion,
      error: null,
    }
  } catch (fallo) {
    return {
      nombreArchivo,
      partitura: null,
      xmlOriginal: '',
      xmlReserializado: '',
      validacion: null,
      error: fallo instanceof Error ? fallo.message : 'No se pudo leer el MusicXML.',
    }
  }
}

/**
 * Aplicación principal del Sprint 1 dentro de la dirección «Edición crítica»:
 * cabecera de archivo, sidebar editorial, hoja de partitura con OSMD,
 * notas al margen, reproducción con `smplr` y exportación MusicXML.
 * @returns Interfaz completa de la aplicación.
 */
function App() {
  const [estado, setEstado] = useState<EstadoCarga>(() =>
    analizarXml(ejemploPianoXml, 'ejemploPiano.musicxml'),
  )
  const [velocidad, setVelocidad] = useState<VelocidadReproduccion>(
    VELOCIDAD_REPRODUCCION_DEFECTO,
  )
  const [colorearNotas, setColorearNotas] = useState(false)
  const reproductor = useReproductor(estado.partitura, velocidad)

  const partitura = estado.partitura
  const validacion = estado.validacion
  const totalCompases = partitura?.measures.length ?? 0
  const totalNotas = partitura
    ? partitura.measures.reduce((suma, compas) => suma + compas.events.length, 0)
    : 0
  const compasesValidos = validacion
    ? validacion.compases.filter((compas) => compas.esValido).length
    : 0
  const duracionTotalSegundos = partitura
    ? construirLineaDeTiempo(partitura, velocidad).duracionTotalSegundos
    : 0

  /** Lee el archivo seleccionado (XML plano o MXL comprimido) y actualiza el estado. */
  const manejarArchivo = (archivo: File): void => {
    void leerMusicXmlDeArchivo(archivo)
      .then((contenido) => setEstado(analizarXml(contenido, archivo.name)))
      .catch((fallo: unknown) => {
        setEstado({
          nombreArchivo: archivo.name,
          partitura: null,
          xmlOriginal: '',
          xmlReserializado: '',
          validacion: null,
          error:
            fallo instanceof Error
              ? fallo.message
              : 'No se pudo leer el archivo seleccionado.',
        })
      })
  }

  /** Descarga el MusicXML generado desde el modelo interno como archivo. */
  const descargarMusicXml = (): void => {
    if (!estado.xmlReserializado) return
    const blob = new Blob([estado.xmlReserializado], { type: 'application/xml' })
    const url = URL.createObjectURL(blob)
    const nombreBase = estado.nombreArchivo.replace(/\.[^.]+$/, '')
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `${nombreBase || 'partitura'}.serializado.musicxml`
    enlace.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="aplicacion">
      <CabeceraAplicacion
        partitura={partitura}
        nombreArchivo={estado.nombreArchivo}
        hayMusicXml={Boolean(estado.xmlReserializado)}
        onCargarArchivo={manejarArchivo}
        onDescargarMusicXml={descargarMusicXml}
      />

      <div className="cuerpo">
        <PanelControl
          partitura={partitura}
          validacion={validacion}
          reproduciendo={reproductor.reproduciendo}
          cargandoAudio={reproductor.cargando}
          errorAudio={reproductor.error}
          velocidad={velocidad}
          duracionTotalSegundos={duracionTotalSegundos}
          colorearNotas={colorearNotas}
          onAlternarReproduccion={() => void reproductor.alternar()}
          onCambiarVelocidad={setVelocidad}
          onCambiarColoreado={setColorearNotas}
        />

        <main className="principal">
          <div className="barra">
            <div className="vistas">
              <span className="vista activa" aria-current="page">
                Original
              </span>
            </div>
            <div className="rango">
              {partitura ? (
                <>
                  <b>
                    Compases 1–{totalCompases}
                  </b>{' '}
                  de {totalCompases} · vista original
                </>
              ) : (
                'Sin partitura'
              )}
            </div>
          </div>

          <div className="marco">
            <section className="hoja" aria-label="Partitura">
              {partitura ? (
                <>
                  <div className="cabecera-obra">
                    <div>
                      <h1>{partitura.title}</h1>
                      <p>
                        {estado.nombreArchivo} · {totalCompases} compases · MusicXML original
                      </p>
                    </div>
                    <div className="sello">Edición de estudio · Original</div>
                  </div>

                  <VisorPartitura
                    xml={estado.xmlOriginal}
                    reproduciendo={reproductor.reproduciendo}
                    obtenerPosicionBeats={reproductor.obtenerPosicionBeats}
                    colorearNotas={colorearNotas}
                  />

                  <div className="pie">
                    <span>
                      <b>{validacion?.esValido ? 'Métrica válida' : 'Métrica con incidencias'}</b>{' '}
                      · {compasesValidos}/{totalCompases} compases
                    </span>
                    <span>{totalNotas} notas</span>
                    <span>{formatearDuracion(duracionTotalSegundos)}</span>
                    <span className="pie-derecha">
                      Compases 1–{totalCompases} de {totalCompases}
                    </span>
                  </div>
                </>
              ) : (
                <div className="hoja-vacia">
                  <div>
                    <h1>No hay partitura</h1>
                    <p className={estado.error ? 'error' : undefined}>
                      {estado.error ??
                        'Abre un archivo MusicXML para visualizarlo, validarlo y reproducirlo.'}
                    </p>
                  </div>
                </div>
              )}
            </section>

            <NotasMargen partitura={partitura} validacion={validacion} />
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
