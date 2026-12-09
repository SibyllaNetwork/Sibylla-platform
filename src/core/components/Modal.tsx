import React, { useEffect, useId, useRef } from 'react'
import Ico from '../icons/Ico'

interface Props {
  open     : boolean
  onClose  : () => void
  title?   : string
  children : React.ReactNode
  size?    : 'sm' | 'md' | 'lg' | 'xl'
  className?: string   // skin opzionale applicata a .modal__box
}

const FOCUSABILI = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',')

function Modal({ open, onClose, title, children, size = 'md', className = '' }: Props) {
  const titleId = useId()
  const boxRef = useRef<HTMLDivElement>(null)
  // onClose arriva quasi sempre come arrow inline: in un ref, così gli effetti
  // sotto girano solo all'apertura/chiusura e non a ogni render del chiamante.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // Esc chiude
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open])

  // Focus: entra nella modale all'apertura e torna al pulsante d'origine alla chiusura
  useEffect(() => {
    if (!open) return
    const origine = document.activeElement as HTMLElement | null
    const box = boxRef.current
    // Un campo con autoFocus dentro la modale ha già il fuoco: si rispetta
    if (box && !box.contains(document.activeElement)) box.focus({ preventScroll: true })
    return () => {
      if (origine && origine.isConnected && typeof origine.focus === 'function') origine.focus({ preventScroll: true })
    }
  }, [open])

  if (!open) return null

  // Tab e Shift+Tab girano dentro la modale, senza finire sulla pagina sotto
  const trappola = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !boxRef.current) return
    const els = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABILI))
      .filter(el => !el.closest('[hidden], [inert], [aria-hidden="true"]'))
    if (els.length === 0) { e.preventDefault(); return }
    const primo = els[0], ultimo = els[els.length - 1]
    const att = document.activeElement
    if (e.shiftKey && (att === primo || att === boxRef.current)) { e.preventDefault(); ultimo.focus() }
    else if (!e.shiftKey && att === ultimo) { e.preventDefault(); primo.focus() }
  }

  return (
    <div className="modal__overlay">
      <div className="modal__backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={boxRef}
        className={`modal__box modal__box--${size} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        onKeyDown={trappola}
      >
        {title && (
          <div className="modal__header">
            <h2 className="modal__title" id={titleId}>{title}</h2>
            <button type="button" className="modal__close" onClick={onClose} aria-label="Chiudi">
              <Ico n="x" s={18} c="currentColor" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

export default Modal
