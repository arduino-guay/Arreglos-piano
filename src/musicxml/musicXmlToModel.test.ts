import { describe, expect, it } from 'vitest'
import ejemploPianoXml from '../ejemplos/ejemploPiano.musicxml?raw'
import { parsearMusicXml } from './musicXmlToModel'

const XML_MINIMO = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>1</divisions>
        <key><fifths>-2</fifths><mode>minor</mode></key>
        <time><beats>3</beats><beat-type>4</beat-type></time>
      </attributes>
      <harmony>
        <root><root-step>B</root-step><root-alter>-1</root-alter></root>
        <kind>major-seventh</kind>
        <bass><bass-step>D</bass-step></bass>
      </harmony>
      <note>
        <pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch>
        <duration>3</duration>
        <voice>1</voice>
        <staff>1</staff>
      </note>
    </measure>
  </part>
</score-partwise>`

describe('parsearMusicXml', () => {
  it('extrae metadatos, compases, pentagramas, voces y acordes del ejemplo', () => {
    const score = parsearMusicXml(ejemploPianoXml)

    expect(score.title).toBe('Estudio en Do')
    expect(score.tempoBpm).toBe(96)
    expect(score.measures).toHaveLength(4)

    const compas1 = score.measures[0]
    expect(compas1.number).toBe(1)
    expect(compas1.timeSignature).toEqual([4, 4])
    expect(compas1.keySignature).toBe('C')
    expect(compas1.chords).toEqual([{ symbol: 'C', startBeat: 0 }])
    expect(compas1.events).toHaveLength(5)

    const manoDerecha = compas1.events.filter((evento) => evento.hand === 'right')
    expect(manoDerecha.map((evento) => evento.pitchName)).toEqual(['C5', 'E5', 'G5'])
    expect(manoDerecha[0]).toMatchObject({
      midi: 72,
      startBeat: 0,
      durationBeats: 2,
      voice: 1,
      hand: 'right',
    })
    expect(manoDerecha[2]).toMatchObject({ startBeat: 3, durationBeats: 1 })

    const manoIzquierda = compas1.events.filter((evento) => evento.hand === 'left')
    expect(manoIzquierda.map((evento) => evento.pitchName)).toEqual(['C3', 'G3'])
    expect(manoIzquierda[0]).toMatchObject({ midi: 48, voice: 2, startBeat: 0, durationBeats: 2 })
  })

  it('detecta notas de adorno sin duración métrica y respeta el cursor', () => {
    const compas2 = parsearMusicXml(ejemploPianoXml).measures[1]
    const gracia = compas2.events.find((evento) => evento.pitchName === 'D5')

    expect(gracia).toMatchObject({ isGraceNote: true, durationBeats: 0, startBeat: 2 })

    const mi5 = compas2.events.find((evento) => evento.pitchName === 'E5')
    expect(mi5).toMatchObject({ startBeat: 2, durationBeats: 2 })
    expect(compas2.chords).toEqual([{ symbol: 'Am', startBeat: 0 }])
  })

  it('lee acordes con offset, notas simultáneas con chord y voces adicionales', () => {
    const compas4 = parsearMusicXml(ejemploPianoXml).measures[3]

    expect(compas4.chords).toEqual([
      { symbol: 'G7', startBeat: 0 },
      { symbol: 'C', startBeat: 2 },
    ])

    const izquierda = compas4.events.filter((evento) => evento.hand === 'left')
    expect(izquierda.map((evento) => evento.pitchName)).toEqual(['G2', 'D3', 'C3'])
    expect(izquierda[0]).toMatchObject({ startBeat: 0, durationBeats: 2 })
    expect(izquierda[1]).toMatchObject({ startBeat: 0, durationBeats: 2 })
    expect(izquierda[2]).toMatchObject({ startBeat: 2, durationBeats: 2 })

    const voz3 = compas4.events.find((evento) => evento.voice === 3)
    expect(voz3).toMatchObject({
      pitchName: 'C4',
      startBeat: 0,
      durationBeats: 4,
      hand: 'right',
    })
  })

  it('interpreta armadura menor con bemoles, cifrado con bajo y compás ternario', () => {
    const score = parsearMusicXml(XML_MINIMO)
    const compas = score.measures[0]

    expect(compas.keySignature).toBe('Gm')
    expect(compas.timeSignature).toEqual([3, 4])
    expect(compas.chords).toEqual([{ symbol: 'Bbmaj7/D', startBeat: 0 }])
    expect(compas.events[0]).toMatchObject({
      midi: 70,
      pitchName: 'Bb4',
      durationBeats: 3,
      hand: 'right',
    })
  })

  it('lee título, subtítulo y compositor desde los créditos cuando no hay work-title', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <credit page="1">
    <credit-words justify="center" valign="top">Atlantico</credit-words>
  </credit>
  <credit page="1">
    <credit-words justify="right" valign="bottom">Roberto Cacciapaglia</credit-words>
  </credit>
  <credit page="1">
    <credit-words justify="center" valign="top">Piano solo</credit-words>
  </credit>
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>` +
      '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note>' +
      '</measure></part></score-partwise>'
    const score = parsearMusicXml(xml)
    expect(score.title).toBe('Atlantico')
    expect(score.subtitle).toBe('Piano solo')
    expect(score.composer).toBe('Roberto Cacciapaglia')
  })

  it('lee el subtítulo con credit-type y prioriza el crédito de compositor', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <work><work-title>Carol of the bells</work-title></work>
  <identification><creator type="composer">Composer / arranger</creator></identification>
  <credit page="1">
    <credit-type>title</credit-type>
    <credit-words justify="center" valign="top">Carol of the bells</credit-words>
  </credit>
  <credit page="1">
    <credit-type>subtitle</credit-type>
    <credit-words justify="center" valign="top">(Easy piano solo)</credit-words>
  </credit>
  <credit page="1">
    <credit-type>composer</credit-type>
    <credit-words justify="right" valign="bottom">Arranged by A. B.</credit-words>
  </credit>
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>` +
      '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note>' +
      '</measure></part></score-partwise>'
    const score = parsearMusicXml(xml)
    expect(score.title).toBe('Carol of the bells')
    expect(score.subtitle).toBe('(Easy piano solo)')
    expect(score.composer).toBe('Arranged by A. B.')
  })

  it('fusiona una parte por mano en los pentagramas derecho e izquierdo', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
    <score-part id="P2"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice></note>
      <note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice></note>
    </measure>
  </part>
  <part id="P2">
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <harmony><root><root-step>F</root-step></root><kind>major</kind></harmony>
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>1</voice></note>
    </measure>
  </part>
</score-partwise>`
    const score = parsearMusicXml(xml)

    expect(score.measures).toHaveLength(1)
    const compas = score.measures[0]
    // Los metadatos y cifrados salen solo de la parte principal.
    expect(compas.timeSignature).toEqual([4, 4])
    expect(compas.chords).toEqual([{ symbol: 'C', startBeat: 0 }])

    const derecha = compas.events.filter((evento) => evento.hand === 'right')
    expect(derecha.map((evento) => evento.pitchName)).toEqual(['C5', 'D5'])
    expect(derecha[0]).toMatchObject({ startBeat: 0, durationBeats: 2 })

    const izquierda = compas.events.filter((evento) => evento.hand === 'left')
    expect(izquierda).toHaveLength(1)
    // La parte izquierda usa sus propias divisiones (1), no las de la primera parte (2).
    expect(izquierda[0]).toMatchObject({ pitchName: 'C3', startBeat: 0, durationBeats: 4, voice: 1 })
    expect(new Set(compas.events.map((evento) => evento.id)).size).toBe(compas.events.length)
  })

  it('mide la duración real de una anacrusa incluyendo sus silencios', () => {
    const xml = `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="0" implicit="yes">
      <attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><staff>1</staff></note>
      <note><pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch><duration>1</duration><voice>1</voice><staff>1</staff></note>
      <backup><duration>2</duration></backup>
      <note><rest/><duration>2</duration><voice>5</voice><staff>2</staff></note>
    </measure>
    <measure number="1">
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>6</duration><voice>1</voice><staff>1</staff></note>
    </measure>
  </part>
</score-partwise>`
    const score = parsearMusicXml(xml)

    expect(score.measures[0].durationBeats).toBeCloseTo(1, 6)
    expect(score.measures[0].timeSignature).toEqual([3, 4])
    expect(score.measures[1].durationBeats).toBeCloseTo(3, 6)
  })

  it('rechaza XML mal formado o documentos que no son score-partwise', () => {
    expect(() => parsearMusicXml('<score-partwise><part>')).toThrow('XML válido')
    expect(() => parsearMusicXml('<otra-cosa/>')).toThrow('score-partwise')
    expect(() => parsearMusicXml('<score-partwise version="3.1"></score-partwise>')).toThrow(
      'parte instrumental',
    )
  })
})
