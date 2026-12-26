import { SplendidGrandPiano, type Smplr } from 'smplr'
import {
  MILISEGUNDOS_POR_SEGUNDO,
  RETRASO_INICIO_REPRODUCCION_SEGUNDOS,
  TOLERANCIA_TIEMPO_SEGUNDOS,
  VELOCIDAD_NOTA_MIDI,
  VELOCIDAD_REPRODUCCION_DEFECTO,
} from '../modelo/constantes'
import type { ScoreModel } from '../modelo/tipos'
import {
  beatsASegundos,
  calcularBeatsTotales,
  construirLineaDeTiempo,
  segundosABeats,
} from './lineaDeTiempo'

/**
 * Motor de reproducción de partituras con `smplr` (`SplendidGrandPiano`).
 * Programa las notas en un `AudioContext`, permite pausar/reanudar por posición
 * en negras y cambiar la velocidad sin tocar la altura MIDI de las notas.
 */
export class MotorReproduccion {
  private contexto: AudioContext | null = null
  private piano: Smplr | null = null
  private claveNotas = ''
  private velocidad = VELOCIDAD_REPRODUCCION_DEFECTO
  private reproduciendo = false
  private posicionBeats = 0
  private inicioContexto = 0
  private beatsInicioSegmento = 0
  private temporizadorFin: number | null = null
  // Identificador de la reproducción en curso para cancelar cargas pendientes si se detiene.
  private generacion = 0
  private readonly alTerminar: () => void

  /**
   * @param alTerminar Callback invocado cuando la reproducción llega al final.
   */
  constructor(alTerminar: () => void = () => {}) {
    this.alTerminar = alTerminar
  }

  /** Indica si hay una reproducción activa. */
  estaReproduciendo(): boolean {
    return this.reproduciendo
  }

  /** Devuelve el contexto de audio, creándolo de forma perezosa. */
  private obtenerContexto(): AudioContext {
    if (!this.contexto) this.contexto = new AudioContext()
    return this.contexto
  }

  /** Cancela el temporizador de finalización si está activo. */
  private limpiarTemporizador(): void {
    if (this.temporizadorFin !== null) {
      window.clearTimeout(this.temporizadorFin)
      this.temporizadorFin = null
    }
  }

  /**
   * Calcula la posición actual de la obra en negras a partir del reloj de audio.
   * Si está pausado, devuelve la última posición guardada.
   * @param score Partitura en reproducción.
   * @returns Posición actual limitada a la duración total.
   */
  obtenerPosicionBeats(score: ScoreModel): number {
    if (!this.reproduciendo || !this.contexto) return this.posicionBeats
    const transcurrido = Math.max(0, this.contexto.currentTime - this.inicioContexto)
    const beatsTranscurridos = segundosABeats(transcurrido, score.tempoBpm, this.velocidad)
    return Math.min(calcularBeatsTotales(score), this.beatsInicioSegmento + beatsTranscurridos)
  }

  /**
   * Carga las muestras del piano necesarias para una partitura.
   * Si la partitura usa las mismas notas que el piano ya cargado, reutiliza el instrumento.
   * @param score Partitura que se va a reproducir.
   */
  async asegurarPiano(score: ScoreModel): Promise<void> {
    const notas = Array.from(
      new Set(
        score.measures.flatMap((compas) =>
          compas.events.filter((evento) => !evento.isGraceNote).map((evento) => evento.midi),
        ),
      ),
    ).sort((a, b) => a - b)

    if (notas.length === 0) return
    const clave = notas.join(',')
    if (this.piano && this.claveNotas === clave) return

    const contexto = this.obtenerContexto()
    if (contexto.state === 'suspended') await contexto.resume()

    if (this.piano) {
      this.piano.dispose()
      this.piano = null
    }

    const piano = SplendidGrandPiano(contexto, {
      // Solo se descargan las notas usadas y la capa de velocidad que realmente se interpreta.
      notesToLoad: {
        notes: notas,
        velocityRange: [VELOCIDAD_NOTA_MIDI, VELOCIDAD_NOTA_MIDI],
        fallback: 'nearest',
      },
    })
    this.piano = piano
    await piano.ready
    if (this.piano !== piano) {
      piano.dispose()
      return
    }
    this.claveNotas = clave
  }

  /**
   * Inicia o reanuda la reproducción desde la última posición guardada.
   * @param score Partitura a reproducir.
   * @param velocidad Factor de velocidad (0.5, 0.75 o 1).
   */
  async reproducir(score: ScoreModel, velocidad: number): Promise<void> {
    if (this.reproduciendo) return
    const generacion = ++this.generacion
    this.velocidad = velocidad
    await this.asegurarPiano(score)
    if (generacion !== this.generacion) return

    const linea = construirLineaDeTiempo(score, velocidad)
    if (this.posicionBeats >= linea.duracionTotalBeats) this.posicionBeats = 0

    const beatsInicio = this.posicionBeats
    const offsetSegundos = beatsASegundos(beatsInicio, score.tempoBpm, velocidad)
    const contexto = this.obtenerContexto()
    if (contexto.state === 'suspended') await contexto.resume()
    if (generacion !== this.generacion) return

    const inicioContexto = contexto.currentTime + RETRASO_INICIO_REPRODUCCION_SEGUNDOS
    for (const evento of linea.eventos) {
      if (evento.inicioSegundos < offsetSegundos - TOLERANCIA_TIEMPO_SEGUNDOS) continue
      const desfase = Math.max(0, evento.inicioSegundos - offsetSegundos)
      this.piano?.start({
        note: evento.midi,
        time: inicioContexto + desfase,
        duration: evento.duracionSegundos,
        velocity: evento.velocity,
      })
    }

    this.inicioContexto = inicioContexto
    this.beatsInicioSegmento = beatsInicio
    this.reproduciendo = true

    const segundosRestantes = Math.max(0, linea.duracionTotalSegundos - offsetSegundos)
    this.limpiarTemporizador()
    this.temporizadorFin = window.setTimeout(() => {
      this.temporizadorFin = null
      this.reproduciendo = false
      this.posicionBeats = 0
      this.alTerminar()
    }, segundosRestantes * MILISEGUNDOS_POR_SEGUNDO)
  }

  /**
   * Pausa la reproducción y guarda la posición musical en negras.
   * @param score Partitura en reproducción.
   */
  pausar(score: ScoreModel): void {
    if (!this.reproduciendo) return
    this.posicionBeats = this.obtenerPosicionBeats(score)
    this.limpiarTemporizador()
    this.piano?.stop()
    this.reproduciendo = false
  }

  /** Detiene la reproducción y vuelve al inicio de la obra. */
  detener(): void {
    this.generacion += 1
    this.limpiarTemporizador()
    this.piano?.stop()
    this.reproduciendo = false
    this.posicionBeats = 0
  }

  /**
   * Sitúa la reproducción en un pulso concreto.
   * Si está sonando, detiene lo programado y reinicia desde esa posición con la misma velocidad.
   * @param score Partitura actual.
   * @param beatsPosicion Posición destino en negras.
   */
  async moverA(score: ScoreModel, beatsPosicion: number): Promise<void> {
    const estabaReproduciendo = this.reproduciendo
    const duracionTotal = calcularBeatsTotales(score)
    if (estabaReproduciendo) {
      this.generacion += 1
      this.limpiarTemporizador()
      this.piano?.stop()
      this.reproduciendo = false
    }
    this.posicionBeats = Math.max(0, Math.min(duracionTotal, beatsPosicion))
    if (estabaReproduciendo) await this.reproducir(score, this.velocidad)
  }

  /**
   * Cambia la velocidad manteniendo la misma posición musical.
   * Si estaba reproduciendo, reinicia la programación con el nuevo factor.
   * @param score Partitura actual.
   * @param velocidad Nueva velocidad (sin alterar afinación).
   */
  async cambiarVelocidad(score: ScoreModel, velocidad: number): Promise<void> {
    if (this.velocidad === velocidad) return
    const estabaReproduciendo = this.reproduciendo
    if (estabaReproduciendo) {
      this.posicionBeats = this.obtenerPosicionBeats(score)
      this.limpiarTemporizador()
      this.piano?.stop()
      this.reproduciendo = false
    }
    this.velocidad = velocidad
    if (estabaReproduciendo) await this.reproducir(score, velocidad)
  }

  /** Libera el instrumento y el contexto de audio; la instancia queda reutilizable. */
  dispose(): void {
    this.generacion += 1
    this.limpiarTemporizador()
    this.piano?.stop()
    this.piano?.dispose()
    this.piano = null
    this.claveNotas = ''
    this.reproduciendo = false
    this.posicionBeats = 0
    const contexto = this.contexto
    this.contexto = null
    if (contexto) void contexto.close()
  }
}
