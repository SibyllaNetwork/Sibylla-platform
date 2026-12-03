import React, { useState } from 'react'
import clsx from 'clsx'
import Tooltip from '../components/Tooltip'
import TruncatedText from '../components/TruncatedText'
import './BiBarTree.sass'

// ─── BI BAR TREE ────────────────────────────────────────────────────────────────
//  Selettore gerarchico a barre: ogni voce è una riga con nome, valore e barra
//  proporzionale. Cliccando la riga la voce entra o esce dalla selezione (e con
//  lei tutte le voci sotto); la freccia apre il dettaglio del gruppo. La barra di
//  un gruppo è piena per la parte selezionata e tenue per il resto, così si vede
//  a colpo d'occhio QUANTO del totale si sta guardando.
//  La selezione è l'insieme delle FOGLIE accese: i gruppi ne sono la somma.

export interface BiBarTreeNode {
  id: string
  label: string
  /** Valore della voce (per un gruppo: somma delle foglie, calcolata se assente). */
  value?: number
  children?: BiBarTreeNode[]
}

export interface BiBarTreeRoot extends BiBarTreeNode {
  /** Colore della serie (es. series(0) per i ricavi). */
  color: string
  icon?: string
}

export interface BiBarTreeProps {
  roots: BiBarTreeRoot[]
  selected: Set<string>
  onChange: (next: Set<string>) => void
  format: (n: number) => string
  /** Gruppi aperti all'avvio. */
  defaultOpen?: string[]
  className?: string
}

export function foglieDi(n: BiBarTreeNode): string[] {
  return n.children?.length ? n.children.flatMap(foglieDi) : [n.id]
}

function valoreDi(n: BiBarTreeNode, sel?: Set<string>): number {
  if (n.children?.length) return n.children.reduce((s, c) => s + valoreDi(c, sel), 0)
  if (sel && !sel.has(n.id)) return 0
  return n.value ?? 0
}

export default function BiBarTree({
  roots, selected, onChange, format, defaultOpen = [], className,
}: BiBarTreeProps) {
  const [aperti, setAperti] = useState<Set<string>>(() => new Set(defaultOpen))
  const apri = (id: string) => setAperti((a) => {
    const n = new Set(a)
    if (n.has(id)) n.delete(id); else n.add(id)
    return n
  })
  const imposta = (ids: string[], accendi: boolean) => {
    const next = new Set(selected)
    ids.forEach((id) => (accendi ? next.add(id) : next.delete(id)))
    onChange(next)
  }

  const riga = (n: BiBarTreeNode, depth: number, color: string, scala: number): React.ReactNode => {
    const gruppo = !!n.children?.length
    const ids = foglieDi(n)
    const on = ids.filter((id) => selected.has(id)).length
    const all = on === ids.length
    const none = on === 0
    const tot = valoreDi(n)
    const sel = valoreDi(n, selected)
    const open = aperti.has(n.id)
    const azione = all ? 'Escludi' : 'Includi'
    return (
      <li key={n.id} className="btree__item">
        <div
          className={clsx('btree__row', gruppo && 'btree__row--group', none && 'btree__row--off', !all && !none && 'btree__row--part')}
          /* --d = profondità, --w = barra totale, --ws = parte selezionata (runtime) */
          style={{
            ['--d' as any]: depth,
            ['--w' as any]: `${scala ? (tot / scala) * 100 : 0}%`,
            ['--ws' as any]: `${tot ? (sel / tot) * 100 : 0}%`,
          }}
        >
          {gruppo ? (
            <button
              type="button"
              className={clsx('btree__chev', open && 'btree__chev--open')}
              aria-expanded={open}
              aria-label={`${open ? 'Chiudi' : 'Apri'} il dettaglio di ${n.label}`}
              onClick={() => apri(n.id)}
            >
              <i className="fa-solid fa-chevron-right" aria-hidden="true" />
            </button>
          ) : <span className="btree__chev btree__chev--leaf" aria-hidden="true" />}
          <button
            type="button"
            className="btree__hit"
            aria-pressed={all ? true : none ? false : 'mixed'}
            onClick={() => imposta(ids, !all)}
          >
            <TruncatedText text={n.label} className="btree__lbl" />
            <span className="btree__bar" aria-hidden="true">
              <span className="btree__bar-tot"><span className="btree__bar-sel" /></span>
            </span>
            <span className="btree__val">{format(none ? tot : sel)}</span>
            <span className="btree__eye" aria-hidden="true">
              <i className={clsx('fa-solid', all ? 'fa-eye' : none ? 'fa-eye-slash' : 'fa-circle-half-stroke')} />
            </span>
            <span className="btree__sr">{azione} {n.label}</span>
          </button>
        </div>
        {gruppo && open && (
          <ul className="btree__list">
            {n.children!.map((c) => riga(c, depth + 1, color, scala))}
          </ul>
        )}
      </li>
    )
  }

  return (
    <div className={clsx('btree', className)}>
      {roots.map((r) => {
        const ids = foglieDi(r)
        const on = ids.filter((id) => selected.has(id)).length
        const tot = valoreDi(r)
        const sel = valoreDi(r, selected)
        const all = on === ids.length
        // Scala delle barre: il figlio più grande della radice = barra piena
        const scala = Math.max(...(r.children ?? []).map((c) => valoreDi(c)), 1)
        return (
          <section
            key={r.id}
            className="btree__root"
            /* --c = colore della serie (runtime) */
            style={{ ['--c' as any]: r.color }}
          >
            <header className="btree__head">
              {r.icon && <i className={`fa-solid ${r.icon} btree__head-ico`} aria-hidden="true" />}
              <span className="btree__head-lbl">{r.label}</span>
              <span className="btree__head-val">
                {format(sel)}
                {!all && <span className="btree__head-of"> di {format(tot)}</span>}
              </span>
              <Tooltip text={all ? `Escludi tutte le voci di ${r.label.toLowerCase()}` : `Includi tutte le voci di ${r.label.toLowerCase()}`}>
                <button
                  type="button"
                  className="btree__head-all"
                  aria-pressed={all}
                  aria-label={all ? `Escludi ${r.label}` : `Includi ${r.label}`}
                  onClick={() => imposta(ids, !all)}
                >
                  <i className={clsx('fa-solid', all ? 'fa-eye' : on ? 'fa-circle-half-stroke' : 'fa-eye-slash')} aria-hidden="true" />
                </button>
              </Tooltip>
            </header>
            <ul className="btree__list">
              {(r.children ?? []).map((c) => riga(c, 0, r.color, scala))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
