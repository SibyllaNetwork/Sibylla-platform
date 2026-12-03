import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import CheckboxField from '../components/form/CheckboxField'
import Tooltip from '../components/Tooltip'
import './BiTreeFilter.sass'

// ─── BI TREE FILTER ─────────────────────────────────────────────────────────────
//  Filtro a imbuto su una gerarchia (es. centri di costo L1 → L4): il pulsante
//  apre un pannello con i livelli in testa (scelta rapida di un intero livello)
//  e l'albero sotto, ogni voce con la propria casella. Si scelgono una o più
//  voci di QUALSIASI livello: le caselle sono indipendenti (scegliere un gruppo
//  non accende i figli), così il grafico può mettere a confronto un macro-centro
//  con il dettaglio di un altro.

export interface BiTreeFilterNode {
  id: string
  label: string
  children?: BiTreeFilterNode[]
}

export interface BiTreeFilterProps {
  nodes: BiTreeFilterNode[]
  selected: string[]
  onChange: (next: string[]) => void
  /** Titolo del pannello (es. «Centri di costo»). */
  title: string
  /** Numero di livelli mostrati nelle scelte rapide (default: profondità dell'albero). */
  levels?: number
  className?: string
}

/** Nodi a una data profondità (1 = radici). */
export function nodiDiLivello<T extends BiTreeFilterNode>(nodi: T[], livello: number, d = 1): T[] {
  return nodi.flatMap((n) => (d === livello ? [n] : nodiDiLivello((n.children ?? []) as T[], livello, d + 1)))
}

function profondita(nodi: BiTreeFilterNode[]): number {
  return nodi.reduce((m, n) => Math.max(m, 1 + profondita(n.children ?? [])), 0)
}

export default function BiTreeFilter({
  nodes, selected, onChange, title, levels, className,
}: BiTreeFilterProps) {
  const [open, setOpen] = useState(false)
  const [aperti, setAperti] = useState<Set<string>>(() => new Set(nodes.map((n) => n.id)))
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const nLivelli = levels ?? profondita(nodes)
  const sel = new Set(selected)

  // Pannello in portal sul body, ancorato sotto l'imbuto e tenuto nel viewport
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const w = 320
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) })
  }, [open])

  useEffect(() => {
    if (!open) return
    const fuori = (e: MouseEvent) => {
      const t = e.target as Node
      if (panelRef.current?.contains(t) || btnRef.current?.contains(t)) return
      setOpen(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', fuori)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fuori)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const flip = (id: string) => onChange(sel.has(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const apri = (id: string) => setAperti((a) => {
    const n = new Set(a)
    if (n.has(id)) n.delete(id); else n.add(id)
    return n
  })
  const livelloPieno = (l: number) => {
    const ids = nodiDiLivello(nodes, l).map((n) => n.id)
    return ids.length > 0 && ids.every((id) => sel.has(id))
  }
  const flipLivello = (l: number) => {
    const ids = nodiDiLivello(nodes, l).map((n) => n.id)
    if (livelloPieno(l)) onChange(selected.filter((x) => !ids.includes(x)))
    else onChange([...selected, ...ids.filter((id) => !sel.has(id))])
  }

  const riga = (n: BiTreeFilterNode, depth: number): React.ReactNode => {
    const gruppo = !!n.children?.length
    const aperto = aperti.has(n.id)
    return (
      <li key={n.id}>
        <div
          className="bitf__row"
          /* --d = profondità (rientro, valore runtime) */
          style={{ ['--d' as any]: depth }}
        >
          {gruppo ? (
            <button
              type="button"
              className={clsx('bitf__chev', aperto && 'bitf__chev--open')}
              aria-expanded={aperto}
              aria-label={`${aperto ? 'Chiudi' : 'Apri'} ${n.label}`}
              onClick={() => apri(n.id)}
            >
              <i className="fa-solid fa-chevron-right" aria-hidden="true" />
            </button>
          ) : <span className="bitf__chev" aria-hidden="true" />}
          <CheckboxField
            name={`bitf-${n.id}`}
            label={n.label}
            checked={sel.has(n.id)}
            onChange={() => flip(n.id)}
            className={clsx('bitf__check', gruppo && 'bitf__check--group')}
          />
          <span className={`bitf__lv bitf__lv--${Math.min(depth + 1, 4)}`}>L{depth + 1}</span>
        </div>
        {gruppo && aperto && <ul className="bitf__list">{n.children!.map((c) => riga(c, depth + 1))}</ul>}
      </li>
    )
  }

  return (
    <>
      <Tooltip text={selected.length ? `${title}: ${selected.length} selezionati` : `Filtra per ${title.toLowerCase()}`}>
        <button
          ref={btnRef}
          type="button"
          className={clsx('bitf__btn', selected.length > 0 && 'bitf__btn--on', className)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Filtra per ${title.toLowerCase()}`}
          onClick={() => setOpen((o) => !o)}
        >
          <i className="fa-solid fa-filter" aria-hidden="true" />
          {selected.length > 0 && <span className="bitf__count">{selected.length}</span>}
        </button>
      </Tooltip>
      {open && pos && createPortal(
        <div
          ref={panelRef}
          className="bitf"
          role="dialog"
          aria-label={title}
          /* --top/--left = ancoraggio sotto l'imbuto (valori runtime) */
          style={{ ['--top' as any]: `${pos.top}px`, ['--left' as any]: `${pos.left}px` }}
        >
          <div className="bitf__head">
            <span className="bitf__title">{title}</span>
            {selected.length > 0 && (
              <button type="button" className="bitf__reset" onClick={() => onChange([])}>
                <i className="fa-solid fa-rotate-left" aria-hidden="true" />Azzera
              </button>
            )}
          </div>
          <div className="bitf__levels" role="group" aria-label="Seleziona un livello intero">
            {Array.from({ length: nLivelli }, (_, i) => i + 1).map((l) => (
              <button
                key={l}
                type="button"
                className={clsx('bitf__level', `bitf__level--${Math.min(l, 4)}`, livelloPieno(l) && 'bitf__level--on')}
                aria-pressed={livelloPieno(l)}
                onClick={() => flipLivello(l)}
              >
                <i className={clsx('fa-solid', livelloPieno(l) ? 'fa-square-check' : 'fa-square')} aria-hidden="true" />
                Livello {l}
              </button>
            ))}
          </div>
          <ul className="bitf__list bitf__tree">{nodes.map((n) => riga(n, 0))}</ul>
        </div>,
        document.body,
      )}
    </>
  )
}
