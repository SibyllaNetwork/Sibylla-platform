import React, { useEffect, useState } from 'react'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import { NumCell, ToggleSwitch } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { ripartizione, useMatriceCostiStore } from '../../../store/useMatriceCostiStore'
import { QUADRANTI, Quadrante, Quadranti, VOCI, VoceCosto, fmtEur } from '../BudgetCosti/costiModello'
import './MatriceCosti.sass'

/**
 * Matrice costi — terza scheda di Imposta centro di costo. Lista piatta delle
 * voci di costo a sinistra, matrice al centro: Variabili/Fissi × Diretti/
 * Indiretti. Ogni voce si ripartisce nei quadranti con percentuali che sommano
 * 100 (le utenze sono in parte variabili e in parte fisse, la saponetta è
 * variabile e diretta).
 *   • Automatica: vale la proposta del sistema (sola lettura).
 *   • Manuale: trascini una voce in un quadrante (100% lì) oppure la apri e
 *     imposti le percentuali.
 * La ripartizione alimenta Budget dei costi (viste fissi/variabili e diretti/
 * indiretti) e, in prospettiva, Margin waterfall.
 */

const RIGHE: { id: 'v' | 'f'; nome: string }[] = [{ id: 'v', nome: 'Variabili' }, { id: 'f', nome: 'Fissi' }]
const COLONNE: { id: 'd' | 'i'; nome: string }[] = [{ id: 'd', nome: 'Diretti' }, { id: 'i', nome: 'Indiretti' }]
const VUOTA: Quadranti = { vd: 0, vi: 0, fd: 0, fi: 0 }

export default function MatriceCosti() {
  const automatica = useMatriceCostiStore(s => s.automatica)
  const manuale = useMatriceCostiStore(s => s.manuale)
  const setAutomatica = useMatriceCostiStore(s => s.setAutomatica)
  const imposta = useMatriceCostiStore(s => s.imposta)
  const ripristina = useMatriceCostiStore(s => s.ripristina)
  const confirm = useConfirmStore(s => s.confirm)
  const [aperta, setAperta] = useState<VoceCosto | null>(null)
  const [sopra, setSopra] = useState<Quadrante | null>(null)

  const rip = (v: VoceCosto) => ripartizione(v, automatica, manuale)
  const totQ = (q: Quadrante) => VOCI.reduce((s, v) => s + v.annuo * rip(v)[q] / 100, 0)
  const totale = VOCI.reduce((s, v) => s + v.annuo, 0)

  function lascia(q: Quadrante, voceId: string) {
    const v = VOCI.find(x => x.id === voceId)
    if (!v) return
    if (automatica) {
      toast.info('Passa alla ripartizione manuale per spostare le voci nella matrice.', 'Ripartizione automatica')
      return
    }
    imposta(v.id, { ...VUOTA, [q]: 100 })
    toast.success(`${v.nome}: 100% nei ${QUADRANTI.find(x => x.id === q)!.nome.toLowerCase()}. Aprila per ripartirla in più quadranti.`, 'Voce spostata')
  }

  return (
    <div className="icc-mat">
      <div className="icc-mat__bar">
        <p className="icc-mat__intro">
          Associa ogni voce di costo a fissi o variabili e a diretti o indiretti, con la quota di ciascuno. La matrice
          alimenta il Budget dei costi e l'analisi dei margini.
        </p>
        <div className="icc-mat__modo">
          <ToggleSwitch label={automatica ? 'Automatica' : 'Manuale'} checked={automatica} onChange={setAutomatica}
            description={automatica ? 'Ripartizione proposta dal sistema' : 'Trascina le voci o aprile per le percentuali'} />
          {!automatica && Object.keys(manuale).length > 0 && (
            <button type="button" className="sib-btn sib-btn--ghost sib-btn--sm" onClick={async () => {
              if (await confirm({ title: 'Ripristinare la proposta del sistema?', message: 'Le ripartizioni impostate a mano andranno perse.', confirmLabel: 'Ripristina' })) {
                ripristina()
                toast.success('Tutte le voci seguono di nuovo la proposta del sistema.', 'Matrice ripristinata')
              }
            }}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true" /> Ripristina proposta
            </button>
          )}
        </div>
      </div>

      <div className="icc-mat__layout">
        {/* ── Lista piatta delle voci ─────────────────────────────── */}
        <section className="icc-mat__lista" aria-label="Voci di costo">
          <h3 className="icc-mat__tit">Voci di costo <span>{VOCI.length}</span></h3>
          <ul className="icc-mat__voci">
            {VOCI.map(v => {
              const r = rip(v)
              return (
                <li key={v.id}>
                  <button type="button" className={`icc-mat__voce ${automatica ? '' : 'icc-mat__voce--mobile'}`} draggable={!automatica}
                    onDragStart={e => { e.dataTransfer.setData('text/plain', v.id); e.dataTransfer.effectAllowed = 'move' }}
                    onClick={() => setAperta(v)} aria-label={`${v.nome}: apri la ripartizione`}>
                    <span className="icc-mat__voce-top">
                      {!automatica && <i className="fa-solid fa-grip-vertical icc-mat__grip" aria-hidden="true" />}
                      <TruncatedText text={v.nome} className="icc-mat__voce-nome" />
                      <span className="icc-mat__voce-cat">{v.categoria}</span>
                    </span>
                    <span className="icc-mat__barra" aria-hidden="true">
                      {QUADRANTI.filter(q => r[q.id] > 0).map(q => (
                        <span key={q.id} className={`icc-mat__seg icc-mat__seg--${q.id} icc-mat__w${Math.round(r[q.id] / 5)}`} />
                      ))}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        {/* ── Matrice 2 × 2 ──────────────────────────────────────── */}
        <section className="icc-mat__griglia" aria-label="Matrice costi">
          <span />
          {COLONNE.map(c => <span key={c.id} className="icc-mat__asse">{c.nome}</span>)}
          {RIGHE.map(rg => (
            <React.Fragment key={rg.id}>
              <span className="icc-mat__asse icc-mat__asse--riga">{rg.nome}</span>
              {COLONNE.map(c => {
                const q = `${rg.id}${c.id}` as Quadrante
                const dentro = VOCI.filter(v => rip(v)[q] > 0)
                return (
                  <div key={q} className={`icc-mat__cella icc-mat__cella--${q} ${sopra === q ? 'icc-mat__cella--sopra' : ''}`}
                    onDragOver={e => { if (!automatica) { e.preventDefault(); setSopra(q) } }}
                    onDragLeave={() => setSopra(null)}
                    onDrop={e => { e.preventDefault(); setSopra(null); lascia(q, e.dataTransfer.getData('text/plain')) }}>
                    <header className="icc-mat__cella-head">
                      <strong>{QUADRANTI.find(x => x.id === q)!.nome}</strong>
                      <Tooltip text="Quota dei costi annui (struttura tipo)">
                        <span>{fmtEur(totQ(q))} · {Math.round((totQ(q) / totale) * 100)}%</span>
                      </Tooltip>
                    </header>
                    <ul className="icc-mat__chips">
                      {dentro.map(v => (
                        <li key={v.id}>
                          <button type="button" className="icc-mat__chip" onClick={() => setAperta(v)}>
                            <TruncatedText text={v.nome} className="icc-mat__chip-nome" />
                            <span className="icc-mat__chip-pct">{rip(v)[q]}%</span>
                          </button>
                        </li>
                      ))}
                      {!dentro.length && <li className="icc-mat__vuota">{automatica ? 'Nessuna voce' : 'Trascina qui una voce'}</li>}
                    </ul>
                  </div>
                )
              })}
            </React.Fragment>
          ))}
        </section>
      </div>

      <RipartizioneModal voce={aperta} valore={aperta ? rip(aperta) : VUOTA} solaLettura={automatica}
        onClose={() => setAperta(null)}
        onSalva={(id, q) => { imposta(id, q); setAperta(null); toast.success('Ripartizione salvata.', 'Matrice costi') }} />
    </div>
  )
}

function RipartizioneModal({ voce, valore, solaLettura, onClose, onSalva }: {
  voce: VoceCosto | null; valore: Quadranti; solaLettura: boolean; onClose: () => void; onSalva: (id: string, q: Quadranti) => void
}) {
  const [q, setQ] = useState<Quadranti>(valore)
  useEffect(() => { if (voce) setQ(valore) }, [voce]) // eslint-disable-line react-hooks/exhaustive-deps
  const somma = q.vd + q.vi + q.fd + q.fi
  if (!voce) return null
  return (
    <Modal open={!!voce} onClose={onClose} title={voce.nome} size="sm">
      <div className="icc-mat-mod">
        <p className="icc-mat-mod__intro">
          {voce.categoria} · {fmtEur(voce.annuo)} l'anno (struttura tipo). {solaLettura
            ? 'Ripartizione proposta dal sistema: passa a Manuale per modificarla.'
            : 'Ripartisci la voce nei quadranti: il totale deve fare 100%.'}
        </p>
        <div className="icc-mat-mod__griglia">
          <span />
          <span className="icc-mat__asse">Diretti</span>
          <span className="icc-mat__asse">Indiretti</span>
          {(['v', 'f'] as const).map(r => (
            <React.Fragment key={r}>
              <span className="icc-mat__asse icc-mat__asse--riga">{r === 'v' ? 'Variabili' : 'Fissi'}</span>
              {(['d', 'i'] as const).map(c => {
                const k = `${r}${c}` as Quadrante
                return (
                  <span key={k} className="icc-mat-mod__campo">
                    <NumCell value={q[k]} min={0} max={100} step={5} disabled={solaLettura}
                      onChange={n => setQ(x => ({ ...x, [k]: n }))} aria-label={QUADRANTI.find(x => x.id === k)!.nome} />
                    <em>%</em>
                  </span>
                )
              })}
            </React.Fragment>
          ))}
        </div>
        <p className={`icc-mat-mod__somma ${somma === 100 ? '' : 'icc-mat-mod__somma--ko'}`}>
          Fissi {q.fd + q.fi}% · Variabili {q.vd + q.vi}% · Diretti {q.fd + q.vd}% · Indiretti {q.fi + q.vi}% — totale {somma}%
        </p>
        <div className="icc-mat-mod__azioni">
          <button type="button" className="sib-btn sib-btn--ghost" onClick={onClose}>{solaLettura ? 'Chiudi' : 'Annulla'}</button>
          {!solaLettura && (
            <button type="button" className="sib-btn sib-btn--primary" disabled={somma !== 100} onClick={() => onSalva(voce.id, q)}>Salva</button>
          )}
        </div>
      </div>
    </Modal>
  )
}
