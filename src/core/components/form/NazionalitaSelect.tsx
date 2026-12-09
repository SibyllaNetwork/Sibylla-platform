import React, { useState, useRef, useLayoutEffect, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { PAESI, countryFlag } from '../../utils/countryFlags'
import FlagCircle from '../FlagCircle'
import './NazionalitaSelect.sass'

/**
 * Tastiera dentro una lista di opzioni in portale: ↑/↓ (e Home/Fine) spostano il
 * fuoco tra le opzioni, Esc chiude. Condivisa con NazionalitaMultiSelect.
 */
export function navigaOpzioni(e: React.KeyboardEvent<HTMLElement>, onEsc: () => void) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onEsc(); return }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const opts = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'))
  if (!opts.length) return
  e.preventDefault()
  const i = opts.indexOf(document.activeElement as HTMLElement)
  const next = e.key === 'Home' ? 0
    : e.key === 'End' ? opts.length - 1
    : e.key === 'ArrowDown' ? (i < 0 ? 0 : Math.min(opts.length - 1, i + 1))
    : (i <= 0 ? 0 : i - 1)
  opts[next].focus()
}

// Bandiera tonda: SVG circolare condiviso (vedi FlagCircle), con l'emoji come
// solo ripiego per i paesi senza SVG.
export function FlagBadge({ name, className }: { name?: string; className?: string }) {
  return (
    <FlagCircle
      name={name}
      emoji={countryFlag(name)}
      size={18}
      className={clsx('nazsel__flag', className)}
    />
  )
}

export interface NazionalitaSelectProps {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  /** Nome accessibile del campo (di solito l'etichetta che gli sta accanto). */
  ariaLabel?: string
}

// Select delle nazionalità con bandierine tonde. Dropdown custom (le <option>
// native non possono contenere immagini/HTML), reso in un portale con
// position:fixed per non essere mai tagliato dalle card contenitrici.
export default function NazionalitaSelect({
  value, onChange, placeholder = 'Seleziona nazionalità', disabled = false, className, ariaLabel = 'Nazionalità',
}: NazionalitaSelectProps) {
  const [open, setOpen] = useState(false)
  const trigRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null)

  const reposition = useCallback(() => {
    const trig = trigRef.current
    if (!trig) return
    const r = trig.getBoundingClientRect()
    const gap = 4
    const popH = popRef.current?.offsetHeight ?? 280
    const vh = window.innerHeight
    let top = r.bottom + gap
    if (top + popH > vh - 8 && r.top - gap - popH > 8) top = r.top - gap - popH
    setPos({ top, left: r.left, width: Math.max(r.width, 200) })
  }, [])

  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    reposition()
    const onScroll = () => reposition()
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open, reposition])

  // All'apertura il fuoco va sull'opzione scelta (o sulla prima), appena la lista è posizionata
  useEffect(() => {
    if (!open || !pos || !popRef.current) return
    if (popRef.current.contains(document.activeElement)) return
    const el = popRef.current.querySelector<HTMLElement>('[aria-selected="true"]')
      ?? popRef.current.querySelector<HTMLElement>('[role="option"]')
    el?.focus({ preventScroll: false })
  }, [open, pos])

  const chiudi = () => { setOpen(false); trigRef.current?.focus() }

  return (
    <div className={clsx('nazsel', className)}>
      <button
        ref={trigRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={value ? `${ariaLabel}: ${value}` : ariaLabel}
        className="nazsel__trigger"
        onClick={() => !disabled && setOpen((o) => !o)}
      >
        {value
          ? (<><FlagBadge name={value} /><span className="nazsel__val">{value}</span></>)
          : (<span className="nazsel__ph">{placeholder}</span>)}
        <i className="fa-solid fa-chevron-down nazsel__chev" aria-hidden="true" />
      </button>

      {open && createPortal(
        <>
          <div className="nazsel__overlay" onClick={() => setOpen(false)} />
          <div
            ref={popRef}
            className="nazsel__list"
            role="listbox"
            aria-label={ariaLabel}
            onKeyDown={(e) => navigaOpzioni(e, chiudi)}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width, visibility: pos ? 'visible' : 'hidden' }}
          >
            {PAESI.map((p) => (
              <button
                key={p}
                type="button"
                role="option"
                aria-selected={value === p}
                className={clsx('nazsel__opt', value === p && 'is-selected')}
                onClick={() => { onChange(p); chiudi() }}
              >
                <FlagBadge name={p} />
                <span className="nazsel__opt-name">{p}</span>
                {value === p && <i className="fa-solid fa-check nazsel__opt-check" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </>,
        document.body,
      )}
    </div>
  )
}
