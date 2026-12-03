import React, { useEffect, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'
import Tooltip from '../components/Tooltip'
import './useBiPrint.sass'

// ─── STAMPA DI UNA CARD BI ──────────────────────────────────────────────────────
//  Rende stampabile un grafico (o una tabella) in due modi: con i pulsanti diretti
//  Stampa / PDF da mettere nelle azioni della card, e col tasto destro sulla card
//  (menu Stampa grafico / Salva come PDF). La cattura è un'immagine della card in
//  A4 orizzontale; i pulsanti stessi e il menu non finiscono nella stampa.
//
//    const stampa = useBiPrint({ title: 'Costi per mese 2026', file: 'costi-mese-2026' })
//    <div ref={stampa.ref} onContextMenu={stampa.onContextMenu}>
//      <ChartCard actions={stampa.buttons} …/>
//    </div>
//    {stampa.menu}

const NON_STAMPARE = 'bi-print__skip'

/** Immagine della card: il browser stesso disegna il DOM (supporta anche i
 *  colori CSS moderni, che html2canvas non legge). */
async function cattura(el: HTMLElement): Promise<{ url: string; width: number; height: number }> {
  const url = await toPng(el, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
    filter: (n) => !(n instanceof HTMLElement && n.classList.contains(NON_STAMPARE)),
  })
  const r = el.getBoundingClientRect()
  return { url, width: r.width, height: r.height }
}

export interface UseBiPrintOptions {
  /** Titolo della stampa e del PDF. */
  title: string
  /** Nome del file PDF, senza estensione. */
  file: string
}

export function useBiPrint({ title, file }: UseBiPrintOptions) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!pos) return
    const chiudi = () => setPos(null)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') chiudi() }
    window.addEventListener('click', chiudi)
    window.addEventListener('scroll', chiudi, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('click', chiudi)
      window.removeEventListener('scroll', chiudi, true)
      window.removeEventListener('keydown', esc)
    }
  }, [pos])

  async function stampa() {
    setPos(null)
    const el = ref.current
    if (!el) return
    const canvas = await cattura(el)
    const frame = document.createElement('iframe')
    frame.className = 'bi-print__frame'
    document.body.appendChild(frame)
    const doc = frame.contentDocument
    if (!doc) { frame.remove(); return }
    doc.open()
    doc.write(`<!DOCTYPE html><html><head><title>${title}</title><style>@page{size:A4 landscape;margin:12mm}body{margin:0}img{width:100%;height:auto}</style></head><body><img src="${canvas.url}"/></body></html>`)
    doc.close()
    const img = doc.querySelector('img')
    const vai = () => {
      frame.contentWindow?.focus()
      frame.contentWindow?.print()
      setTimeout(() => frame.remove(), 1000)
    }
    if (img && !img.complete) img.onload = vai
    else vai()
  }

  async function pdf() {
    setPos(null)
    const el = ref.current
    if (!el) return
    const canvas = await cattura(el)
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const W = doc.internal.pageSize.getWidth()
    const H = doc.internal.pageSize.getHeight()
    const m = 12
    doc.setFontSize(12)
    doc.text(title, m, m)
    const maxW = W - m * 2
    const maxH = H - m * 2 - 6
    const r = Math.min(maxW / canvas.width, maxH / canvas.height)
    doc.addImage(canvas.url, 'PNG', m, m + 4, canvas.width * r, canvas.height * r)
    doc.save(`${file}.pdf`)
  }

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    setPos({ x: e.clientX, y: e.clientY })
  }

  const buttons = (
    <span className={`bi-print__btns ${NON_STAMPARE}`}>
      <Tooltip text="Stampa">
        <button type="button" className="bi-print__btn" aria-label={`Stampa ${title}`} onClick={stampa}>
          <i className="fa-solid fa-print" aria-hidden="true" />
        </button>
      </Tooltip>
      <Tooltip text="Salva come PDF">
        <button type="button" className="bi-print__btn" aria-label={`Salva ${title} come PDF`} onClick={pdf}>
          <i className="fa-regular fa-file-pdf" aria-hidden="true" />
        </button>
      </Tooltip>
    </span>
  )

  const menu = pos ? (
    <div
      className={`bi-print__menu ${NON_STAMPARE}`} role="menu" aria-label={title}
      /* --mx/--my = posizione del clic destro (valori runtime) */
      style={{ ['--mx' as any]: `${pos.x}px`, ['--my' as any]: `${pos.y}px` }}
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" role="menuitem" className="bi-print__item" onClick={stampa}>
        <i className="fa-solid fa-print" aria-hidden="true" />Stampa grafico
      </button>
      <button type="button" role="menuitem" className="bi-print__item" onClick={pdf}>
        <i className="fa-regular fa-file-pdf" aria-hidden="true" />Salva come PDF
      </button>
    </div>
  ) : null

  return { ref, onContextMenu, buttons, menu, stampa, pdf }
}
