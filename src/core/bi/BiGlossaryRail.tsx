import React, { useState } from 'react'
import clsx from 'clsx'
import Modal from '../components/Modal'
import { glossaryFor, type BiGlossaryEntry } from './biGlossary'
import './BiGlossaryRail.sass'

// ─── LEGENDA (standard della piattaforma) ───────────────────────────────────────
//  Ogni pagina ragiona con la stessa legenda: un'etichetta «Legenda» (verticale
//  sul bordo destro del contenuto, o orizzontale nelle azioni della testata,
//  a seconda di dove si riesce a metterla) che al clic apre la legenda AL
//  CENTRO della pagina, con lo sfondo oscurato dietro: si legge in grande e
//  la pagina resta ferma.
//  Contenuto: prima le domande sui concetti della pagina («Cos'è Q*?»), con
//  risposte brevi, poi la tabella degli acronimi (descrizione e modalità di
//  calcolo) dal dizionario condiviso `biGlossary`, così la stessa metrica ha la
//  stessa definizione ovunque.

export interface BiFaq {
  /** Domanda, es. «Cos'è Q*?». */
  q: string
  /** Risposta breve, in linguaggio piano. */
  a: React.ReactNode
}

export interface BiGlossaryRailProps {
  /** Chiavi del dizionario presenti nella pagina, nell'ordine di lettura. */
  keys?: string[]
  /** Voci locali alla pagina, non (ancora) nel dizionario condiviso. */
  extra?: BiGlossaryEntry[]
  /** Domande e risposte sui concetti della pagina, in testa alla legenda. */
  faq?: BiFaq[]
  /** Verticale (linguetta sul bordo destro) o orizzontale (nella testata). */
  orientation?: 'vertical' | 'horizontal'
  className?: string
}

export default function BiGlossaryRail({ keys = [], extra = [], faq = [], orientation = 'vertical', className }: BiGlossaryRailProps) {
  const [open, setOpen] = useState(false)
  const entries = [...glossaryFor(keys), ...extra]
  // Colonna del calcolo solo se almeno una voce ce l'ha
  const conCalcolo = entries.some((e) => e.formula)

  if (!entries.length && !faq.length) return null

  return (
    <div className={clsx('bi-gloss', `bi-gloss--${orientation}`, open && 'bi-gloss--open', className)}>
      <button
        type="button"
        className="bi-gloss__tab"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <i className="fa-solid fa-circle-info" aria-hidden="true" />
        <span className="bi-gloss__tab-lbl">Legenda</span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Legenda" size="xl" className="bi-gloss-box">
        <div className="bi-gloss__body">
          {faq.length > 0 && (
            <dl className="bi-gloss__faq">
              {faq.map((f) => (
                <div key={f.q} className="bi-gloss__faq-row">
                  <dt>{f.q}</dt>
                  <dd>{f.a}</dd>
                </div>
              ))}
            </dl>
          )}

          {entries.length > 0 && (
            <div className="bi-gloss__table-wrap">
              <table className="bi-gloss__table">
                <thead>
                  <tr>
                    <th scope="col">Acronimo</th>
                    <th scope="col">Descrizione</th>
                    {conCalcolo && <th scope="col">Modalità di calcolo</th>}
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.term}>
                      <th scope="row">{e.term}</th>
                      <td>{e.description}</td>
                      {conCalcolo && <td>{e.formula || '—'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}
