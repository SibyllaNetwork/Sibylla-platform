import React, { useEffect, useRef, useState } from 'react'
import { reducedMotion, useCountUp } from '../../../core/bi'
import { Conto, fmtCompatto } from './mwfData'

/**
 * Racconto in 3 tempi condiviso da Flusso e Imbuto:
 *   1. entrano i ricavi · 2. escono i costi (variabili e fissi) ·
 *   3. resta l'utile (o la perdita).
 * useRacconto fa avanzare i tempi; Passi è la barra delle tappe con contatori,
 * Riproduci e la didascalia del tempo corrente.
 */
export const ULTIMA = 3

export function useRacconto(riproduci: string, passoMs: number, ultima = ULTIMA) {
  const still = reducedMotion()
  const [fase, setFase] = useState(still ? ultima : 0)
  const [play, setPlay] = useState(0)
  const timer = useRef<number[]>([])

  // Parte all'apertura e quando cambiano struttura, anno, prospettiva o filtro
  useEffect(() => {
    timer.current.forEach(clearTimeout)
    if (still) { setFase(ultima); return }
    setFase(0)
    timer.current = Array.from({ length: ultima }, (_, i) => window.setTimeout(() => setFase(i + 1), 250 + i * passoMs))
    return () => timer.current.forEach(clearTimeout)
  }, [riproduci, play, still, passoMs, ultima])

  const vaiA = (f: number) => { timer.current.forEach(clearTimeout); setFase(f) }
  const ricomincia = () => setPlay(x => x + 1)
  return { fase, still, vaiA, ricomincia }
}

function Tappa({ n, titolo, valore, segno, attiva, raggiunta, tono, onClick }: {
  n: number; titolo: string; valore: number; segno: string; attiva: boolean; raggiunta: boolean; tono: string; onClick: () => void
}) {
  const v = useCountUp(raggiunta ? Math.abs(valore) : 0, 1100)
  return (
    <button type="button" onClick={onClick} aria-current={attiva ? 'step' : undefined}
      className={`mwf-flx__tappa mwf-flx__tappa--${tono} ${attiva ? 'mwf-flx__tappa--attiva' : ''} ${raggiunta ? 'mwf-flx__tappa--fatta' : ''}`}>
      <span className="mwf-flx__tappa-n">{n}</span>
      <span className="mwf-flx__tappa-txt">
        <span className="mwf-flx__tappa-tit">{titolo}</span>
        <span className="mwf-flx__tappa-val">{raggiunta ? `${segno}${fmtCompatto(v)}` : '—'}</span>
      </span>
    </button>
  )
}

export interface TappaDef { titolo: string; valore: number; segno: string; tono: string }

export function Passi({ totale, nSorgenti, fase, vaiA, ricomincia, didascalie, tappe }: {
  totale: Conto; nSorgenti: number; fase: number; vaiA: (f: number) => void; ricomincia: () => void
  /** Testi propri della vista; se assenti quelli standard del flusso del denaro. */
  didascalie?: string[]
  /** Tappe proprie della vista; se assenti le 3 standard (ricavi → costi → utile). */
  tappe?: TappaDef[]
}) {
  const r = totale.ricavi || 1
  const perdita = totale.utile < 0
  const TAPPE: TappaDef[] = tappe ?? [
    { titolo: 'Entrano i ricavi', valore: totale.ricavi, segno: '', tono: 'ric' },
    { titolo: 'Escono i costi', valore: totale.costiVariabili + totale.costiFissi, segno: '−', tono: 'cv' },
    { titolo: perdita ? 'Resta una perdita' : "Resta l'utile", valore: totale.utile, segno: perdita ? '−' : '', tono: perdita ? 'perdita' : 'utile' },
  ]
  const testi = didascalie ?? [
    'Il denaro sta per entrare…',
    `Entrano i ricavi di ${nSorgenti === 1 ? 'una voce' : `${nSorgenti} voci`}: insieme fanno ${fmtCompatto(totale.ricavi)}.`,
    `Escono i costi: ${fmtCompatto(totale.costiVariabili)} variabili e ${fmtCompatto(totale.costiFissi)} fissi, ${Math.round(((totale.costiVariabili + totale.costiFissi) / r) * 100)} € ogni 100 € incassati.`,
    perdita
      ? `I ricavi non coprono i costi: perdita di ${fmtCompatto(-totale.utile)}.`
      : `Alla fine, di ogni 100 € di ricavi restano ${Math.round((totale.utile / r) * 100)} € di utile: ${fmtCompatto(totale.utile)}.`,
  ]
  return (
    <>
      <div className="mwf-flx__passi" aria-label="Passaggi">
        {TAPPE.map((t, i) => (
          <React.Fragment key={t.titolo}>
            <Tappa n={i + 1} {...t} attiva={fase === i + 1} raggiunta={fase >= i + 1} onClick={() => vaiA(i + 1)} />
            {i < TAPPE.length - 1 && <i className={`fa-solid fa-chevron-right mwf-flx__sep ${fase > i + 1 ? 'mwf-flx__sep--on' : ''}`} aria-hidden="true" />}
          </React.Fragment>
        ))}
        <button type="button" className="sib-btn sib-btn--icon mwf-flx__play" aria-label="Riproduci il racconto" onClick={ricomincia}>
          <i className="fa-solid fa-rotate-right" />
        </button>
      </div>
      <p className="mwf-flx__didascalia" aria-live="polite" key={fase}>{testi[fase]}</p>
    </>
  )
}
