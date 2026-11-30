import React from 'react'
import clsx from 'clsx'
import './SplitRange.sass'

// ─── SPLIT RANGE (potenziometro fra due quote) ─────────────────────────────────
//  Cursore compatto su una riga che divide 100% fra due quote complementari:
//  tutto a sinistra = 100% della quota sinistra, tutto a destra = 100% della
//  destra, in mezzo tutte le misure intermedie. La barra è divisa nei due
//  colori e la maniglia sta sul confine. Es. Fisso ↔ Variabile.
//  Niente stili inline: la barra colorata è un SVG con larghezze in attributo.

export interface SplitRangeProps {
  name: string
  /** Quota della parte SINISTRA (0–100). */
  value: number
  onChange: (sinistra: number) => void
  sinistra: { breve: string; nome: string }
  destra: { breve: string; nome: string }
  step?: number
  disabled?: boolean
  className?: string
}

export default function SplitRange({ name, value, onChange, sinistra, destra, step = 5, disabled, className }: SplitRangeProps) {
  const s = Math.max(0, Math.min(100, Math.round(value)))
  const d = 100 - s
  return (
    <span className={clsx('split-range', disabled && 'split-range--disabled', className)}>
      <span className="split-range__sx">{sinistra.breve} <strong>{s}%</strong></span>
      <span className="split-range__track">
        {/* Sfumatura fissa dalla quota sinistra (blu) alla destra (arancio): la maniglia dice dove sei */}
        <svg className="split-range__bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`sr-${name}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" className="split-range__stop-sx" />
              <stop offset="100%" className="split-range__stop-dx" />
            </linearGradient>
          </defs>
          <rect x={0} y={0} width={100} height={6} rx={3} fill={`url(#sr-${name})`} />
        </svg>
        <input
          type="range" name={name} min={0} max={100} step={step} value={d} disabled={disabled}
          className="split-range__input"
          aria-label={`${sinistra.nome} / ${destra.nome}`}
          aria-valuetext={`${s}% ${sinistra.nome.toLowerCase()}, ${d}% ${destra.nome.toLowerCase()}`}
          onChange={e => onChange(100 - Number(e.target.value))}
        />
      </span>
      <span className="split-range__dx"><strong>{d}%</strong> {destra.breve}</span>
    </span>
  )
}
