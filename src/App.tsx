import { useMemo, useState, type FormEvent } from 'react'
import ejemploPianoXml from './ejemplos/ejemploPiano.musicxml?raw'
import {
  chordToAccompaniment,
  densidadDefectoParaPatron,
  OPCIONES_ACOMPANAMIENTO_DEFECTO,
  type CantidadNotasAcorde,
  type DensidadAcompanamiento,
  type ModoManoIzquierda,
  type PatronAcompanamiento,
} from './acompanamiento/chordToAccompaniment'
import { diagnosticarDificultad } from './analisis/diagnostico'
import { aplicarPropuestaArmonica, armonizarMelodia } from './armonia/melodyHarmonizer'
import { construirLineaDeTiempo } from './audio/lineaDeTiempo'
import { acotarTempoReproduccion, factorVelocidadDesdeTempo } from './audio/tiempoReproduccion'
import { useReproductor } from './audio/useReproductor'
import { CabeceraAplicacion } from './componentes/CabeceraAplicacion'
import { InspectorCifrado } from './componentes/InspectorCifrado'
import { NotasMargen } from './componentes/NotasMargen'
import { PanelControl } from './componentes/PanelControl'
import { VistaImpresion } from './componentes/VistaImpresion'
import { VisorPartitura } from './componentes/VisorPartitura'
import {
  BALANCE_MANOS_DEFECTO,
  MAXIMO_PASOS_HISTORIAL_CIFRADO,
  SEMITONOS_TRANSPOSICION_MAXIMOS,
  SEMITONOS_TRANSPOSICION_MINIMOS,
  TEMPO_DEFECTO_BPM,
  TITULO_DEFECTO,
  TRANSPOSICION_DEFECTO_SEMITONOS,
} from './modelo/constantes'
import { formatearDuracion } from './modelo/formato'
import type { ScoreModel, VistaPartitura } from './modelo/tipos'
import { serializarMusicXml } from './musicxml/modelToMusicXml'
import { leerMusicXmlDeArchivo } from './musicxml/archivoMusicXml'
import { parsearMusicXml } from './musicxml/musicXmlToModel'
import { transponerPartitura, transponerSeleccionCifrado } from './transposicion/transponerPartitura'
import {
  aplicarPerfil,
  clonarReglasPerfil,
  MANOS_ACTIVAS_DEFECTO,
  obtenerPerfilDificultad,
  PERFILES_DIFICULTAD,
  type IdPerfilDificultad,
  type IdRegla,
  type ManosActivas,
  type ReglasActivas,
} from './simplificacion/perfiles'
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
  // `null` sigue el tempo de la partitura cargada; un número fija el BPM elegido.
  const [tempoEditado, setTempoEditado] = useState<number | null>(null)
  const [balance, setBalance] = useState(BALANCE_MANOS_DEFECTO)
  const [colorearNotas, setColorearNotas] = useState(true)
  const [idPerfil, setIdPerfil] = useState<IdPerfilDificultad>('original')
  const [reglasActivas, setReglasActivas] = useState<ReglasActivas>(() =>
    clonarReglasPerfil(obtenerPerfilDificultad('original')),
  )
  const [manosActivas, setManosActivas] = useState<ManosActivas>(MANOS_ACTIVAS_DEFECTO)
  const [vista, setVista] = useState<VistaPartitura>('original')
  const [acompanamientoActivo, setAcompanamientoActivo] = useState(false)
  const [anotarAcordes, setAnotarAcordes] = useState(false)
  const [patronAcompanamiento, setPatronAcompanamiento] = useState<PatronAcompanamiento>(
    OPCIONES_ACOMPANAMIENTO_DEFECTO.patron,
  )
  const [cantidadNotasAcorde, setCantidadNotasAcorde] = useState<CantidadNotasAcorde>(
    OPCIONES_ACOMPANAMIENTO_DEFECTO.cantidadNotas,
  )
  const [densidadAcompanamiento, setDensidadAcompanamiento] = useState<DensidadAcompanamiento>(
    OPCIONES_ACOMPANAMIENTO_DEFECTO.densidad,
  )
  const [modoAcompanamiento, setModoAcompanamiento] = useState<ModoManoIzquierda>(
    OPCIONES_ACOMPANAMIENTO_DEFECTO.modo,
  )
  const [seleccionCifrado, setSeleccionCifrado] = useState<Record<number, string>>({})
  const [historialCifrado, setHistorialCifrado] = useState<Record<number, string>[]>([])
  const [versionPartitura, setVersionPartitura] = useState(0)
  const [transposicion, setTransposicion] = useState(TRANSPOSICION_DEFECTO_SEMITONOS)
  const [vistaImpresion, setVistaImpresion] = useState(false)
  const [tituloEditado, setTituloEditado] = useState<string | null>(null)
  const [subtituloEditado, setSubtituloEditado] = useState<string | null>(null)
  const [editandoObra, setEditandoObra] = useState(false)
  const [tituloBorrador, setTituloBorrador] = useState('')
  const [subtituloBorrador, setSubtituloBorrador] = useState('')
  const [compasMarcado, setCompasMarcado] = useState<{ indice: number } | null>(null)

  const partituraOriginal = estado.partitura
  const partitura = useMemo(
    () =>
      partituraOriginal && transposicion !== TRANSPOSICION_DEFECTO_SEMITONOS
        ? transponerPartitura(partituraOriginal, transposicion)
        : partituraOriginal,
    [partituraOriginal, transposicion],
  )
  const tituloObra = tituloEditado ?? partitura?.title ?? ''
  const subtituloObra = (subtituloEditado ?? partitura?.subtitle ?? '').trim()
  const tieneAcordes = useMemo(
    () => partitura?.measures.some((compas) => (compas.chords?.length ?? 0) > 0) ?? false,
    [partitura],
  )
  const tieneManoIzquierda = useMemo(
    () =>
      partitura?.measures.some((compas) =>
        compas.events.some((evento) => evento.hand === 'left'),
      ) ?? false,
    [partitura],
  )
  const perfilActivo = useMemo(() => obtenerPerfilDificultad(idPerfil), [idPerfil])
  const partituraSimplificada = useMemo(
    () => (partitura ? aplicarPerfil(partitura, perfilActivo, reglasActivas, manosActivas) : null),
    [partitura, perfilActivo, reglasActivas, manosActivas],
  )
  // Sin acompañamiento activo, el cifrado puede añadirse solo cuando la partitura no trae acordes.
  const anotarAcordesActivo = anotarAcordes && !acompanamientoActivo && !tieneAcordes
  const propuestasArmonicas = useMemo(
    () =>
      partituraSimplificada && (acompanamientoActivo || anotarAcordesActivo)
        ? armonizarMelodia(partituraSimplificada, { seleccion: seleccionCifrado })
        : [],
    [partituraSimplificada, acompanamientoActivo, anotarAcordesActivo, seleccionCifrado],
  )
  const partituraConAcompanamiento = useMemo(() => {
    if (!partituraSimplificada) return null
    if (!acompanamientoActivo) {
      return anotarAcordesActivo
        ? aplicarPropuestaArmonica(partituraSimplificada, propuestasArmonicas, seleccionCifrado)
        : partituraSimplificada
    }
    const partituraArmonizada = aplicarPropuestaArmonica(
      partituraSimplificada,
      propuestasArmonicas,
      seleccionCifrado,
    )
    return chordToAccompaniment(partituraArmonizada, {
      patron: patronAcompanamiento,
      cantidadNotas: cantidadNotasAcorde,
      densidad: densidadAcompanamiento,
      modo: modoAcompanamiento,
    })
  }, [
    partituraSimplificada,
    acompanamientoActivo,
    anotarAcordesActivo,
    propuestasArmonicas,
    seleccionCifrado,
    patronAcompanamiento,
    cantidadNotasAcorde,
    densidadAcompanamiento,
    modoAcompanamiento,
  ])
  const diagnosticoOriginal = useMemo(
    () => (partitura ? diagnosticarDificultad(partitura) : null),
    [partitura],
  )
  const diagnosticoSimplificado = useMemo(
    () =>
      partituraConAcompanamiento
        ? diagnosticarDificultad(partituraConAcompanamiento)
        : null,
    [partituraConAcompanamiento],
  )
  const partituraVista = vista === 'simplificada' ? partituraConAcompanamiento : partitura
  const validacion = partituraVista
    ? partituraVista === partituraOriginal
      ? estado.validacion
      : validarIntegridadMetrica(partituraVista)
    : null
  const xmlVista = useMemo(() => {
    if (!partituraVista) return ''
    const sinCambios =
      vista === 'original' &&
      transposicion === TRANSPOSICION_DEFECTO_SEMITONOS &&
      tituloEditado === null &&
      subtituloEditado === null
    if (sinCambios && estado.xmlOriginal) return estado.xmlOriginal
    const { subtitle: _subtitulo, ...sinSubtitulo } = partituraVista
    return serializarMusicXml({
      ...sinSubtitulo,
      title: tituloObra.trim() || TITULO_DEFECTO,
      ...(subtituloObra ? { subtitle: subtituloObra } : {}),
    })
  }, [
    partituraVista,
    vista,
    transposicion,
    tituloEditado,
    subtituloEditado,
    tituloObra,
    subtituloObra,
    estado.xmlOriginal,
  ])

  const tempoPartituraBpm = partituraVista?.tempoBpm ?? TEMPO_DEFECTO_BPM
  const tempoReproduccionBpm = acotarTempoReproduccion(tempoEditado ?? tempoPartituraBpm)
  const velocidad = factorVelocidadDesdeTempo(tempoReproduccionBpm, tempoPartituraBpm)

  const reproductor = useReproductor(partituraVista, velocidad, balance)
  const totalCompases = partituraVista?.measures.length ?? 0
  const totalNotas = partituraVista
    ? partituraVista.measures.reduce((suma, compas) => suma + compas.events.length, 0)
    : 0
  const compasesValidos = validacion
    ? validacion.compases.filter((compas) => compas.esValido).length
    : 0
  const duracionTotalSegundos = partituraVista
    ? construirLineaDeTiempo(partituraVista, velocidad).duracionTotalSegundos
    : 0

  /**
   * Detiene la reproducción antes de aplicar cambios que recomponen la partitura
   * o el MusicXML. Conserva el compás marcado para no perder el punto de edición.
   */
  const detenerAntesDeCambiar = (): void => {
    if (reproductor.reproduciendo || reproductor.cargando) reproductor.detener()
  }

  /** Marca un compás pulsado con el ratón y sitúa la reproducción en su inicio. */
  const marcarCompas = (indiceCompas: number): void => {
    // Objeto nuevo en cada clic para que repetir el mismo compás también reubique el cursor.
    setCompasMarcado({ indice: indiceCompas })
    void reproductor.moverACompas(indiceCompas)
  }

  /** Cambia de perfil y restablece las reglas activas a las de ese perfil. */
  const cambiarPerfil = (nuevoId: IdPerfilDificultad): void => {
    detenerAntesDeCambiar()
    const perfil = obtenerPerfilDificultad(nuevoId)
    setIdPerfil(nuevoId)
    setReglasActivas(clonarReglasPerfil(perfil))
    setVista(nuevoId === 'original' ? 'original' : 'simplificada')
  }

  /** Activa o desactiva una regla individual y muestra el resultado simplificado. */
  const alternarRegla = (regla: IdRegla, activa: boolean): void => {
    detenerAntesDeCambiar()
    setReglasActivas((previas) => ({ ...previas, [regla]: activa }))
    if (activa) setVista('simplificada')
  }

  /** Activa o desactiva una mano en las reglas y muestra el resultado simplificado. */
  const alternarMano = (mano: keyof ManosActivas, activa: boolean): void => {
    detenerAntesDeCambiar()
    setManosActivas((previas) => ({ ...previas, [mano]: activa }))
    if (activa) setVista('simplificada')
  }

  /** Activa el acompañamiento por acordes y muestra la vista resultante. */
  const alternarAcompanamiento = (activo: boolean): void => {
    detenerAntesDeCambiar()
    setAcompanamientoActivo(activo)
    if (activo) {
      setAnotarAcordes(false)
      setVista('simplificada')
    }
  }

  /** Añade cifrado de acordes sobre el acompañamiento actual sin modificar las notas. */
  const alternarAnotarAcordes = (activo: boolean): void => {
    detenerAntesDeCambiar()
    setAnotarAcordes(activo)
    if (activo) setVista('simplificada')
  }

  /** Cambia el patrón de acompañamiento y mantiene visible la vista resultante. */
  const cambiarPatronAcompanamiento = (patron: PatronAcompanamiento): void => {
    detenerAntesDeCambiar()
    setPatronAcompanamiento(patron)
    setDensidadAcompanamiento(densidadDefectoParaPatron(patron))
    if (acompanamientoActivo) setVista('simplificada')
  }

  /** Cambia la cantidad de notas de cada acorde y mantiene visible la vista resultante. */
  const cambiarCantidadNotasAcorde = (cantidad: CantidadNotasAcorde): void => {
    detenerAntesDeCambiar()
    setCantidadNotasAcorde(cantidad)
    if (acompanamientoActivo) setVista('simplificada')
  }

  /** Cambia la densidad de ataques por negra y mantiene visible la vista resultante. */
  const cambiarDensidadAcompanamiento = (densidad: DensidadAcompanamiento): void => {
    detenerAntesDeCambiar()
    setDensidadAcompanamiento(densidad)
    if (acompanamientoActivo) setVista('simplificada')
  }

  /** Cambia entre sustituir la mano izquierda o añadir una voz nueva. */
  const cambiarModoAcompanamiento = (modo: ModoManoIzquierda): void => {
    detenerAntesDeCambiar()
    setModoAcompanamiento(modo)
    if (acompanamientoActivo) setVista('simplificada')
  }

  /** Guarda una nueva selección de cifrado conservando la anterior para deshacer. */
  const guardarSeleccionCifrado = (nueva: Record<number, string>): void => {
    detenerAntesDeCambiar()
    setHistorialCifrado((historial) =>
      [...historial, seleccionCifrado].slice(-MAXIMO_PASOS_HISTORIAL_CIFRADO),
    )
    setSeleccionCifrado(nueva)
    setVista('simplificada')
  }

  /** Fija el cifrado elegido manualmente para un compás. */
  const seleccionarCifrado = (indice: number, symbol: string): void => {
    guardarSeleccionCifrado({ ...seleccionCifrado, [indice]: symbol })
  }

  /** Quita el cambio manual de un compás y vuelve a su cifrado base. */
  const restablecerCifradoCompas = (indice: number): void => {
    if (!(indice in seleccionCifrado)) return
    const copia = { ...seleccionCifrado }
    delete copia[indice]
    guardarSeleccionCifrado(copia)
  }

  /** Deshace el último cambio de cifrado recuperando la selección anterior. */
  const deshacerCifrado = (): void => {
    const anterior = historialCifrado[historialCifrado.length - 1]
    if (!anterior) return
    detenerAntesDeCambiar()
    setHistorialCifrado(historialCifrado.slice(0, -1))
    setSeleccionCifrado(anterior)
    setVista('simplificada')
  }

  /** Descarta todos los cambios manuales de cifrado y vuelve a la propuesta (se puede deshacer). */
  const descartarCambiosCifrado = (): void => {
    if (Object.keys(seleccionCifrado).length === 0) return
    guardarSeleccionCifrado({})
  }

  /** Abre la edición del título y el subtítulo con los valores visibles actuales. */
  const iniciarEdicionObra = (): void => {
    setTituloBorrador(tituloObra)
    setSubtituloBorrador(subtituloObra)
    setEditandoObra(true)
  }

  /** Guarda los metadatos editados de la obra; el título vacío vuelve al valor por defecto. */
  const guardarEdicionObra = (evento: FormEvent<HTMLFormElement>): void => {
    evento.preventDefault()
    detenerAntesDeCambiar()
    setTituloEditado(tituloBorrador.trim() || TITULO_DEFECTO)
    setSubtituloEditado(subtituloBorrador.trim())
    setEditandoObra(false)
  }

  /** Detiene la reproducción y abre la vista de impresión de la partitura visible. */
  const abrirVistaImpresion = (): void => {
    reproductor.detener()
    setCompasMarcado(null)
    setVistaImpresion(true)
  }

  /** Cambia la vista activa deteniendo antes la reproducción para evitar re-renderizar OSMD en marcha. */
  const cambiarVista = (nuevaVista: VistaPartitura): void => {
    detenerAntesDeCambiar()
    setVista(nuevaVista)
  }

  /** Cambia el transporte en semitonos dentro del rango permitido y transpone los cifrados manuales. */
  const cambiarTransposicion = (nuevoDesplazamiento: number): void => {
    detenerAntesDeCambiar()
    const limitado = Math.max(
      SEMITONOS_TRANSPOSICION_MINIMOS,
      Math.min(SEMITONOS_TRANSPOSICION_MAXIMOS, nuevoDesplazamiento),
    )
    const desplazamiento = limitado - transposicion
    if (partitura && desplazamiento !== 0) {
      setSeleccionCifrado(transponerSeleccionCifrado(partitura, seleccionCifrado, desplazamiento))
      setHistorialCifrado((historial) =>
        historial.map((paso) => transponerSeleccionCifrado(partitura, paso, desplazamiento)),
      )
    }
    setTransposicion(limitado)
  }

  /** Lee el archivo seleccionado (XML plano o MXL comprimido) y actualiza el estado. */
  const manejarArchivo = (archivo: File): void => {
    detenerAntesDeCambiar()
    setCompasMarcado(null)
    void leerMusicXmlDeArchivo(archivo)
      .then((contenido) => {
        setEstado(analizarXml(contenido, archivo.name))
        setAcompanamientoActivo(false)
        setAnotarAcordes(false)
        setSeleccionCifrado({})
        setHistorialCifrado([])
        setVersionPartitura((version) => version + 1)
        setTransposicion(TRANSPOSICION_DEFECTO_SEMITONOS)
        setTempoEditado(null)
        setTituloEditado(null)
        setSubtituloEditado(null)
        setEditandoObra(false)
      })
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
        setTransposicion(TRANSPOSICION_DEFECTO_SEMITONOS)
      })
  }

  /** Descarga el MusicXML de la vista activa como archivo. */
  const descargarMusicXml = (): void => {
    if (!xmlVista) return
    const blob = new Blob([xmlVista], { type: 'application/xml' })
    const url = URL.createObjectURL(blob)
    const nombreBase = estado.nombreArchivo.replace(/\.[^.]+$/, '')
    const sufijo = vista === 'simplificada' ? '.simplificada' : '.serializado'
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `${nombreBase || 'partitura'}${sufijo}.musicxml`
    enlace.click()
    URL.revokeObjectURL(url)
  }

  if (vistaImpresion && partituraVista) {
    return (
      <VistaImpresion
        xml={xmlVista}
        titulo={tituloObra}
        nombreArchivo={estado.nombreArchivo}
        totalCompases={totalCompases}
        colorearNotas={colorearNotas}
        onVolver={() => setVistaImpresion(false)}
      />
    )
  }

  const editorCifradoActivo = acompanamientoActivo || anotarAcordesActivo

  return (
    <div className="aplicacion">
      <CabeceraAplicacion
        partitura={partituraVista ? { ...partituraVista, title: tituloObra } : null}
        nombreArchivo={estado.nombreArchivo}
        hayMusicXml={Boolean(xmlVista)}
        reproduciendo={reproductor.reproduciendo}
        cargandoAudio={reproductor.cargando}
        errorAudio={reproductor.error}
        tempoBpm={tempoReproduccionBpm}
        balance={balance}
        colorearNotas={colorearNotas}
        transposicion={transposicion}
        onCargarArchivo={manejarArchivo}
        onDescargarMusicXml={descargarMusicXml}
        onAlternarReproduccion={() => void reproductor.alternar()}
        onCambiarTempoBpm={setTempoEditado}
        onCambiarBalance={setBalance}
        onCambiarColoreado={setColorearNotas}
        onCambiarTransposicion={cambiarTransposicion}
      />

      <div className="cuerpo">
        <PanelControl
          partitura={partituraVista}
          vista={vista}
          perfiles={PERFILES_DIFICULTAD}
          perfilActivo={perfilActivo}
          reglasActivas={reglasActivas}
          manosActivas={manosActivas}
          tieneAcordes={tieneAcordes}
          tieneManoIzquierda={tieneManoIzquierda}
          acompanamientoActivo={acompanamientoActivo}
          anotarAcordes={anotarAcordesActivo}
          patronAcompanamiento={patronAcompanamiento}
          cantidadNotasAcorde={cantidadNotasAcorde}
          densidadAcompanamiento={densidadAcompanamiento}
          modoAcompanamiento={modoAcompanamiento}
          onCambiarPerfil={cambiarPerfil}
          onAlternarRegla={alternarRegla}
          onAlternarMano={alternarMano}
          onAlternarAcompanamiento={alternarAcompanamiento}
          onAlternarAnotarAcordes={alternarAnotarAcordes}
          onCambiarPatron={cambiarPatronAcompanamiento}
          onCambiarCantidadNotas={cambiarCantidadNotasAcorde}
          onCambiarDensidad={cambiarDensidadAcompanamiento}
          onCambiarModo={cambiarModoAcompanamiento}
        />

        <main className="principal">
          <div className="barra">
            <div className="vistas">
              <button
                type="button"
                className={`vista${vista === 'original' ? ' activa' : ''}`}
                aria-pressed={vista === 'original'}
                onClick={() => cambiarVista('original')}
              >
                Original
              </button>
              <button
                type="button"
                className={`vista${vista === 'simplificada' ? ' activa' : ''}`}
                aria-pressed={vista === 'simplificada'}
                onClick={() => cambiarVista('simplificada')}
              >
                Simplificada
              </button>
            </div>
            <button
              type="button"
              className="boton boton-impresion"
              onClick={abrirVistaImpresion}
              disabled={!partituraVista}
            >
              Vista de impresión
            </button>
            <div className="rango">
              {partituraVista ? (
                <>
                  <b>
                    Compases 1–{totalCompases}
                  </b>{' '}
                  de {totalCompases} · vista{' '}
                  {vista === 'simplificada' ? 'simplificada' : 'original'}
                </>
              ) : (
                'Sin partitura'
              )}
            </div>
          </div>

          <div className={`marco${editorCifradoActivo ? ' marco-con-inspector' : ''}`}>
            <section className="hoja" aria-label="Partitura">
              {partituraVista ? (
                <>
                  <div className="cabecera-obra">
                    {editandoObra ? (
                      <form className="editor-obra" onSubmit={guardarEdicionObra}>
                        <label>
                          <span>Título</span>
                          <input
                            value={tituloBorrador}
                            autoFocus
                            onChange={(evento) => setTituloBorrador(evento.currentTarget.value)}
                          />
                        </label>
                        <label>
                          <span>Subtítulo</span>
                          <input
                            value={subtituloBorrador}
                            placeholder="Sin subtítulo"
                            onChange={(evento) =>
                              setSubtituloBorrador(evento.currentTarget.value)
                            }
                          />
                        </label>
                        <div className="editor-obra-acciones">
                          <button type="submit" className="boton primario">
                            Guardar
                          </button>
                          <button
                            type="button"
                            className="boton"
                            onClick={() => setEditandoObra(false)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="obra-identidad">
                        <h1>{tituloObra || TITULO_DEFECTO}</h1>
                        {subtituloObra && <p className="subtitulo-obra">{subtituloObra}</p>}
                        <p>
                          {estado.nombreArchivo} · {totalCompases} compases ·{' '}
                          {vista === 'simplificada' ? 'Arreglo simplificado' : 'MusicXML original'}
                        </p>
                      </div>
                    )}
                    <div className="acciones-obra">
                      {!editandoObra && (
                        <button
                          type="button"
                          className="boton boton-editar-obra"
                          onClick={iniciarEdicionObra}
                        >
                          Editar título
                        </button>
                      )}
                      <div className="sello">Edición de estudio · {perfilActivo.nombre}</div>
                    </div>
                  </div>

                  <VisorPartitura
                    xml={xmlVista}
                    versionPartitura={versionPartitura}
                    reproduciendo={reproductor.reproduciendo}
                    obtenerPosicionBeats={reproductor.obtenerPosicionBeats}
                    colorearNotas={colorearNotas}
                    compasMarcado={compasMarcado}
                    onSeleccionarCompas={marcarCompas}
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

            <NotasMargen
              partitura={partituraVista}
              validacion={validacion}
              diagnosticoOriginal={diagnosticoOriginal}
              diagnosticoSimplificado={diagnosticoSimplificado}
            >
              {editorCifradoActivo && (
                <InspectorCifrado
                  propuestas={propuestasArmonicas}
                  totalCompases={totalCompases}
                  indiceMarcado={compasMarcado?.indice ?? null}
                  seleccion={seleccionCifrado}
                  hayCambios={Object.keys(seleccionCifrado).length > 0}
                  puedeDeshacer={historialCifrado.length > 0}
                  onMarcarCompas={marcarCompas}
                  onCambiarCifrado={seleccionarCifrado}
                  onRestablecerCompas={restablecerCifradoCompas}
                  onDeshacer={deshacerCifrado}
                  onDescartarCambios={descartarCambiosCifrado}
                />
              )}
            </NotasMargen>
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
