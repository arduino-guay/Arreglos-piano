import { SplendidGrandPiano, type Smplr } from 'smplr'
import {
  BALANCE_MANOS_DEFECTO,
  CONSTANTE_TIEMPO_VOLUMEN_SEGUNDOS,
  MILISEGUNDOS_POR_SEGUNDO,
  RETRASO_INICIO_REPRODUCCION_SEGUNDOS,
  TOLERANCIA_TIEMPO_SEGUNDOS,
  VELOCIDAD_NOTA_MIDI,
  VELOCIDAD_REPRODUCCION_DEFECTO,
} from '../modelo/constantes'
import type { Hand, ScoreModel } from '../modelo/tipos'
import { factorVolumenMano } from './balanceManos'
import {
  beatsASegundos,
  calcularBeatsTotales,
  construirLineaDeTiempo,
  segundosABeats,
} from './lineaDeTiempo'

/** Manos con instrumento propio para poder balancear su volumen por separado. */
const MANOS: readonly Hand[] = ['right', 'left']

interface PianoMano {
  piano: Smplr
  ganancia: GainNode
  claveNotas: string
}

/**
 * Agrupa las alturas MIDI que usa cada mano, sin contar notas de adorno.
 * @param score Partitura a analizar.
 * @returns Alturas MIDI ordenadas y sin repeticiones por mano.
 */
function agruparNotasPorMano(score: ScoreModel): Record<Hand, number[]> {
  const notas: Record<Hand, Set<number>> = { right: new Set(), left: new Set() }
  for (const compas of score.measures) {
    for (const evento of compas.events) {
      if (!evento.isGraceNote) notas[evento.hand].add(evento.midi)
    }
  }
  return {
    right: Array.from(notas.right).sort((a, b) => a - b),
    left: Array.from(notas.left).sort((a, b) => a - b),
  }
}

/**
 * Motor de reproducción de partituras con `smplr` (`SplendidGrandPiano`).
 * Programa las notas en un `AudioContext`, permite pausar/reanudar por posición
 * en negras, cambiar la velocidad sin tocar la altura MIDI de las notas y
 * balancear el volumen entre mano izquierda y derecha en caliente.
 */
export class MotorReproduccion {
  private contexto: AudioContext | null = null
  // Un instrumento por mano, cada uno con su propio nodo de ganancia para el balance.
  private pianos: Record<Hand, PianoMano | null> = { right: null, left: null }
  private balance = BALANCE_MANOS_DEFECTO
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
   * Carga las muestras del piano necesarias para una partitura, con un instrumento
   * independiente por mano para poder balancear su volumen.
   * Si una mano usa las mismas notas que su piano ya cargado, reutiliza el instrumento.
   * @param score Partitura que se va a reproducir.
   */
  async asegurarPiano(score: ScoreModel): Promise<void> {
    const notasPorMano = agruparNotasPorMano(score)
    if (MANOS.every((mano) => notasPorMano[mano].length === 0)) return

    const contexto = this.obtenerContexto()
    if (contexto.state === 'suspended') await contexto.resume()

    await Promise.all(
      MANOS.map((mano) => this.asegurarPianoMano(mano, notasPorMano[mano], contexto)),
    )
  }

  /**
   * Crea o reutiliza el piano de una mano con un nodo de ganancia que refleja el balance actual.
   * @param mano Mano del instrumento.
   * @param notas Alturas MIDI que interpreta la mano.
   * @param contexto Contexto de audio ya activo.
   */
  private async asegurarPianoMano(
    mano: Hand,
    notas: number[],
    contexto: AudioContext,
  ): Promise<void> {
    const existente = this.pianos[mano]
    const clave = notas.join(',')
    if (existente && existente.claveNotas === clave) return
    if (existente) this.liberarPianoMano(mano)
    if (notas.length === 0) return

    const ganancia = contexto.createGain()
    ganancia.gain.value = factorVolumenMano(mano, this.balance)
    ganancia.connect(contexto.destination)

    const piano = SplendidGrandPiano(contexto, {
      destination: ganancia,
      // Solo se descargan las notas usadas y la capa de velocidad que realmente se interpreta.
      notesToLoad: {
        notes: notas,
        velocityRange: [VELOCIDAD_NOTA_MIDI, VELOCIDAD_NOTA_MIDI],
        fallback: 'nearest',
      },
    })
    this.pianos[mano] = { piano, ganancia, claveNotas: clave }
    await piano.ready
    // Si se detuvo o se recargó mientras se descargaban las muestras, se descarta esta instancia.
    if (this.pianos[mano]?.piano !== piano) {
      piano.dispose()
      ganancia.disconnect()
    }
  }

  /** Libera el instrumento y el nodo de ganancia de una mano. */
  private liberarPianoMano(mano: Hand): void {
    const actual = this.pianos[mano]
    if (!actual) return
    this.pianos[mano] = null
    actual.piano.dispose()
    actual.ganancia.disconnect()
  }

  /** Detiene todas las notas programadas sin liberar los instrumentos. */
  private detenerPianos(): void {
    for (const mano of MANOS) this.pianos[mano]?.piano.stop()
  }

  /**
   * Ajusta el balance de volumen entre manos, también durante la reproducción.
   * @param balance Posición del balance: negativo favorece a la izquierda y positivo a la derecha (como el deslizador).
   */
  establecerBalance(balance: number): void {
    this.balance = balance
    const contexto = this.contexto
    if (!contexto) return
    for (const mano of MANOS) {
      const actual = this.pianos[mano]
      if (!actual) continue
      // Rampa corta sobre la ganancia para evitar chasquidos al arrastrar el deslizante.
      actual.ganancia.gain.setTargetAtTime(
        factorVolumenMano(mano, balance),
        contexto.currentTime,
        CONSTANTE_TIEMPO_VOLUMEN_SEGUNDOS,
      )
    }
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
      this.pianos[evento.hand]?.piano.start({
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
    this.detenerPianos()
    this.reproduciendo = false
  }

  /** Detiene la reproducción y vuelve al inicio de la obra. */
  detener(): void {
    this.generacion += 1
    this.limpiarTemporizador()
    this.detenerPianos()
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
      this.detenerPianos()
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
      this.detenerPianos()
      this.reproduciendo = false
    }
    this.velocidad = velocidad
    if (estabaReproduciendo) await this.reproducir(score, velocidad)
  }

  /** Libera los instrumentos y el contexto de audio; la instancia queda reutilizable. */
  dispose(): void {
    this.generacion += 1
    this.limpiarTemporizador()
    this.detenerPianos()
    for (const mano of MANOS) this.liberarPianoMano(mano)
    this.reproduciendo = false
    this.posicionBeats = 0
    const contexto = this.contexto
    this.contexto = null
    if (contexto) void contexto.close()
  }
}
