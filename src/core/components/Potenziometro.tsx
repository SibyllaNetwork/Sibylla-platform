import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import './Potenziometro.sass'

// ─── POTENZIOMETRO (quota fra due estremi) ─────────────────────────────────────
//  Divide 100% fra due quote complementari con una manopola a mezzaluna:
//  lancetta tutta a sinistra = 100% della quota sinistra, tutta a destra =
//  100% della destra, in mezzo tutte le misure intermedie (es. Fisso ↔ Variabile).
//  • In lista: mini-quadrante + valore su una riga sola (non ingombra).
//  • Clic: riquadro con il quadrante grande (trascina la lancetta, frecce da
//    tastiera), posizioni rapide e lettura chiara delle due quote.
//  Niente stili inline nel JSX: la posizione del riquadro si assegna via ref.

export interface PotenziometroProps {
  /** Quota della parte SINISTRA (0–100). */
  value: number
  onChange: (sinistra: number) => void
  sinistra: { breve: string; nome: string }
  destra: { breve: string; nome: string }
  /** Titolo del riquadro (es. il nome della voce). */
  titolo?: string
  step?: number
  className?: string
}

const CX = 60
const CY = 60
const R = 46
/** Lancetta: 100% sinistra → angolo π (punta a sinistra), 0% → 0 (punta a destra). */
const punta = (sx: number, r = R) => {
  const t = Math.PI * (sx / 100)
  return { x: CX + r * Math.cos(t), y: CY - r * Math.sin(t) }
}
let seq = 0

function Quadrante({ value, grande, gid }: { value: number; grande?: boolean; gid: string }) {
  const p = punta(value, R - (grande ? 6 : 4))
  return (
    <svg className={clsx('pot__svg', grande && 'pot__svg--grande')} viewBox="0 0 120 68" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" className="pot__stop-sx" />
          <stop offset="100%" className="pot__stop-dx" />
        </linearGradient>
      </defs>
      <path d={`M${CX - R},${CY} A${R},${R} 0 0 1 ${CX + R},${CY}`} className="pot__arco" stroke={`url(#${gid})`} />
      {grande && [0, 25, 50, 75, 100].map(t => {
        const a = punta(t, R + 7)
        const b = punta(t, R + 12)
        return <line key={t} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="pot__tacca" />
      })}
      <line x1={CX} y1={CY} x2={p.x} y2={p.y} className="pot__lancetta" />
      <circle cx={CX} cy={CY} r={grande ? 5 : 7} className="pot__mozzo" />
    </svg>
  )
}

export default function Potenziometro({ value, onChange, sinistra, destra, titolo, step = 5, className }: PotenziometroProps) {
  const [aperto, setAperto] = useState(false)
  const [gid] = useState(() => `pot-${++seq}`)
  const trigRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const dialRef = useRef<HTMLDivElement>(null)
  const trascina = useRef(false)
  const sx = Math.max(0, Math.min(100, Math.round(value)))
  const dx = 100 - sx
  const imposta = (v: number) => onChange(Math.max(0, Math.min(100, Math.round(v / step) * step)))

  // Posiziona il riquadro sotto la manopola (dentro la finestra)
  useLayoutEffect(() => {
    if (!aperto || !trigRef.current || !boxRef.current) return
    const r = trigRef.current.getBoundingClientRect()
    const b = boxRef.current
    const w = b.offsetWidth
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8)
    const sotto = r.bottom + 8 + b.offsetHeight < window.innerHeight
    b.style.left = `${left}px`
    b.style.top = `${sotto ? r.bottom + 8 : r.top - 8 - b.offsetHeight}px`
  }, [aperto])

  // Chiusura: clic fuori o Esc
  useEffect(() => {
    if (!aperto) return
    const fuori = (e: MouseEvent) => {
      const t = e.target as Node
      if (!boxRef.current?.contains(t) && !trigRef.current?.contains(t)) setAperto(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAperto(false); trigRef.current?.focus() } }
    document.addEventListener('mousedown', fuori)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuori); document.removeEventListener('keydown', esc) }
  }, [aperto])

  // Trascinamento della lancetta sul quadrante
  function daPuntatore(e: React.PointerEvent) {
    const el = dialRef.current?.querySelector('svg')
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 120 - CX
    const y = CY - ((e.clientY - r.top) / r.height) * 68
    const t = Math.atan2(Math.max(y, 0), x)
    imposta((t / Math.PI) * 100)
  }

  const preset = [
    { v: 100, t: `Tutto ${sinistra.nome.toLowerCase()}` }, { v: 75, t: '75 / 25' }, { v: 50, t: '50 / 50' },
    { v: 25, t: '25 / 75' }, { v: 0, t: `Tutto ${destra.nome.toLowerCase()}` },
  ]

  return (
    <>
      <button ref={trigRef} type="button" className={clsx('pot__trig', className)} aria-haspopup="dialog" aria-expanded={aperto}
        aria-label={`${titolo ? `${titolo}: ` : ''}${sx}% ${sinistra.nome.toLowerCase()}, ${dx}% ${destra.nome.toLowerCase()}. Modifica`}
        onClick={() => setAperto(a => !a)}>
        <Quadrante value={sx} gid={`${gid}-m`} />
        <span className="pot__trig-val">
          {sx >= dx ? <><strong className="pot__sx">{sx}%</strong> {sinistra.breve}</> : <><strong className="pot__dx">{dx}%</strong> {destra.breve}</>}
        </span>
      </button>

      {aperto && createPortal(
        <div ref={boxRef} className="pot__box" role="dialog" aria-label={`${sinistra.nome} / ${destra.nome}${titolo ? ` · ${titolo}` : ''}`}>
          <header className="pot__head">
            <strong>{sinistra.nome} / {destra.nome}</strong>
            {titolo && <span>{titolo}</span>}
          </header>

          <div ref={dialRef} className="pot__dial" role="slider" tabIndex={0}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={sx}
            aria-valuetext={`${sx}% ${sinistra.nome.toLowerCase()}, ${dx}% ${destra.nome.toLowerCase()}`}
            aria-label={`Quota ${sinistra.nome.toLowerCase()}`}
            onPointerDown={e => { trascina.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); daPuntatore(e) }}
            onPointerMove={e => trascina.current && daPuntatore(e)}
            onPointerUp={() => { trascina.current = false }}
            onKeyDown={e => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); imposta(sx + step) }
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); imposta(sx - step) }
            }}>
            <span className="pot__estremo pot__estremo--sx">{sinistra.nome}</span>
            <Quadrante value={sx} grande gid={`${gid}-g`} />
            <span className="pot__estremo pot__estremo--dx">{destra.nome}</span>
          </div>

          <div className="pot__lettura">
            <span className="pot__sx"><strong>{sx}%</strong> {sinistra.nome.toLowerCase()}</span>
            <span className="pot__dx"><strong>{dx}%</strong> {destra.nome.toLowerCase()}</span>
          </div>

          <div className="pot__preset">
            {preset.map(p => (
              <button key={p.v} type="button" className={clsx('pot__chip', sx === p.v && 'is-on')} onClick={() => imposta(p.v)}>{p.t}</button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
