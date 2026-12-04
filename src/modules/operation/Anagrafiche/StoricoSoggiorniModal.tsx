// ─── StoricoSoggiorniModal ────────────────────────────────────────────────────
// Storico dei soggiorni di un'anagrafica (persona o azienda): timeline per
// anno, una scheda per soggiorno con stato, periodo, camera e conto; espansa
// mostra dati del soggiorno, ospiti, addebiti del conto e pagamenti con saldo.
// Ricerca libera, filtri struttura/anno, scorciatoie per stato con conteggi.
// Stesso linguaggio visivo del Log prenotazione del Planner.

import React, { useEffect, useMemo, useState } from 'react'
import { SearchField, SelectField } from '../../../core/components/form'
import TruncatedText from '../../../core/components/TruncatedText'
import {
  type Soggiorno, type StatoSoggiorno, STATI_SOGGIORNO, ICONA_STATO,
  storicoSoggiorni, totaleAddebiti, totalePagato, eur, dataIt, dataBreve, ora, iniziali,
} from './storicoSoggiorni'
import './StoricoSoggiorniModal.sass'

interface Props {
  name     : string
  azienda? : boolean
  strutture: string[]
  onClose  : () => void
}

const slug = (s: StatoSoggiorno) => s.toLowerCase().replace(/[^a-z]+/g, '-')
const MESE = (d: Date) => d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', '')

const Riga: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <div className="stsog__kv-row"><dt>{k}</dt><dd>{children}</dd></div>
)

const Scheda: React.FC<{ s: Soggiorno; aperta: boolean; onToggle: () => void }> = ({ s, aperta, onToggle }) => {
  const tot = totaleAddebiti(s)
  const pagato = totalePagato(s)
  const futuro = s.stato === 'In arrivo'
  // In arrivo il conto è vuoto: si ragiona sull'importo prenotato.
  const dovuto = futuro ? s.prenotato : tot
  const saldo = Math.round((dovuto - pagato) * 100) / 100
  const adulti = s.ospiti.filter(o => o.fascia === 'Adulto').length
  const altri = s.ospiti.length - adulti

  return (
    <li className={`stsog__item stsog__item--${slug(s.stato)}${aperta ? ' stsog__item--open' : ''}`}>
      <span className="stsog__date">
        <strong>{s.arrivo.getDate()}</strong>
        <span>{MESE(s.arrivo)}</span>
      </span>
      <span className="stsog__node" aria-hidden="true"><i className={`fa-solid ${ICONA_STATO[s.stato]}`} /></span>

      <div className="stsog__card">
        <button type="button" className="stsog__card-head" onClick={onToggle} aria-expanded={aperta}>
          <span className="stsog__main">
            <span className="stsog__title-row">
              <span className="stsog__kind">{s.stato}</span>
              <span className="stsog__num">N. {s.booking}</span>
              <TruncatedText text={s.struttura} className="stsog__title" />
            </span>
            <span className="stsog__meta">
              <span><i className="fa-solid fa-calendar" aria-hidden="true" />{dataBreve(s.arrivo)} → {dataIt(s.partenza)}</span>
              <span><i className="fa-solid fa-moon" aria-hidden="true" />{s.notti} {s.notti === 1 ? 'notte' : 'notti'}</span>
              <span><i className="fa-solid fa-door-open" aria-hidden="true" />Camera {s.camera}</span>
              <span className="stsog__meta-opt"><i className="fa-solid fa-user-group" aria-hidden="true" />{adulti} ad.{altri ? ` + ${altri}` : ''}</span>
            </span>
          </span>

          <span className="stsog__amount">
            <strong>{dovuto ? eur(dovuto) : '—'}</strong>
            {s.stato === 'Cancellato'
              ? <span className="stsog__saldo stsog__saldo--muted">Nessun addebito</span>
              : saldo > 0
                ? <span className="stsog__saldo stsog__saldo--due"><i className="fa-solid fa-circle" aria-hidden="true" />{futuro ? 'Da incassare' : 'Saldo'} {eur(saldo)}</span>
                : <span className="stsog__saldo stsog__saldo--ok"><i className="fa-solid fa-circle" aria-hidden="true" />Saldato</span>}
          </span>

          <i className="fa-solid fa-chevron-down stsog__chev" aria-hidden="true" />
        </button>

        <div className="stsog__body">
          <div className="stsog__body-in">
            <div className="stsog__grid">
              <section className="stsog__block">
                <h5><i className="fa-solid fa-bed" aria-hidden="true" />Soggiorno</h5>
                <dl className="stsog__kv">
                  <Riga k="Prenotato">{eur(s.prenotato)}</Riga>
                  <Riga k="Struttura">{s.struttura}</Riga>
                  <Riga k="Camera">{s.camera}<span className="stsog__muted"> · {s.tipologia}</span></Riga>
                  <Riga k="Periodo">{dataIt(s.arrivo)} – {dataIt(s.partenza)}</Riga>
                  <Riga k="Trattamento">{s.arrangiamento}</Riga>
                  <Riga k="Canale">{s.canale}</Riga>
                  <Riga k="Azienda">{s.azienda === '-' ? <span className="stsog__muted">—</span> : s.azienda}</Riga>
                  <Riga k="Politica">{s.politica}</Riga>
                  <Riga k="Prenotata il">{dataIt(s.creata)} {ora(s.creata)}<span className="stsog__muted"> · {s.operatore}</span></Riga>
                </dl>
              </section>

              <section className="stsog__block">
                <h5><i className="fa-solid fa-users" aria-hidden="true" />Ospiti <span className="stsog__count">{s.ospiti.length}</span></h5>
                <ul className="stsog__guests">
                  {s.ospiti.map(o => (
                    <li key={o.nome}>
                      <span className="stsog__avatar">{iniziali(o.nome)}</span>
                      <TruncatedText text={o.nome} className="stsog__guest-name" />
                      <span className="stsog__guest-tag">{o.intestatario ? 'Intestatario' : o.fascia}</span>
                    </li>
                  ))}
                </ul>
                {s.note && (
                  <p className="stsog__note"><i className="fa-solid fa-note-sticky" aria-hidden="true" />{s.note}</p>
                )}
              </section>
            </div>

            <section className="stsog__block stsog__block--conto">
              <h5><i className="fa-solid fa-receipt" aria-hidden="true" />Conto <span className="stsog__count">{s.addebiti.length} addebiti</span></h5>
              {s.addebiti.length === 0 ? (
                <p className="stsog__empty-line">
                  {futuro
                    ? <>Conto non ancora aperto · prenotato <strong>{eur(s.prenotato)}</strong>{pagato > 0 && <>, già incassati <strong>{eur(pagato)}</strong> ({s.pagamenti.map(p => p.metodo).join(', ')})</>}.</>
                    : 'Nessun addebito registrato.'}
                </p>
              ) : (
                <div className="stsog__ledger">
                  <div className="stsog__ledger-row stsog__ledger-row--head">
                    <span>Data</span><span>Voce</span><span>Reparto</span><span className="stsog__r">Q.tà</span><span className="stsog__r">Importo</span>
                  </div>
                  {s.addebiti.map((a, i) => (
                    <div key={i} className="stsog__ledger-row">
                      <span className="stsog__tnum">{dataIt(a.data)} <span className="stsog__muted">{ora(a.data)}</span></span>
                      <TruncatedText text={a.voce} />
                      <span className="stsog__muted">{a.reparto}</span>
                      <span className="stsog__r stsog__tnum">{a.qta}</span>
                      <span className="stsog__r stsog__tnum">{eur(a.importo)}</span>
                    </div>
                  ))}
                  {s.pagamenti.map((p, i) => (
                    <div key={`p${i}`} className="stsog__ledger-row stsog__ledger-row--pay">
                      <span className="stsog__tnum">{dataIt(p.data)}</span>
                      <TruncatedText text={`${p.metodo} · ${p.rif}`} />
                      <span className="stsog__muted">Pagamento</span>
                      <span />
                      <span className="stsog__r stsog__tnum">− {eur(p.importo)}</span>
                    </div>
                  ))}
                  <div className="stsog__ledger-tot">
                    <span>Totale <strong>{eur(tot)}</strong></span>
                    <span>Pagato <strong>{eur(pagato)}</strong></span>
                    <span className={saldo > 0 ? 'stsog__due' : 'stsog__ok'}>Saldo <strong>{eur(Math.max(0, saldo))}</strong></span>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </li>
  )
}

export default function StoricoSoggiorniModal({ name, azienda = false, strutture, onClose }: Props) {
  const storico = useMemo(() => storicoSoggiorni(name, strutture, azienda), [name, strutture, azienda])
  const [q, setQ] = useState('')
  const [stati, setStati] = useState<StatoSoggiorno[]>([])
  const [struttura, setStruttura] = useState('')
  const [anno, setAnno] = useState('')
  const [aperte, setAperte] = useState<Set<string>>(() => new Set(storico.slice(0, 1).map(s => s.id)))

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const righe = useMemo(() => {
    const ql = q.trim().toLowerCase()
    return storico.filter(s =>
      (!stati.length || stati.includes(s.stato)) &&
      (!struttura || s.struttura === struttura) &&
      (!anno || String(s.arrivo.getFullYear()) === anno) &&
      (!ql || [s.booking, s.struttura, s.camera, s.tipologia, s.canale, s.azienda, s.intestatario, s.arrangiamento, s.note,
        ...s.ospiti.map(o => o.nome), ...s.addebiti.map(a => a.voce)].join(' ').toLowerCase().includes(ql)),
    )
  }, [storico, q, stati, struttura, anno])

  const anni = useMemo(() => {
    const m = new Map<number, Soggiorno[]>()
    righe.forEach(s => { const y = s.arrivo.getFullYear(); if (!m.has(y)) m.set(y, []); m.get(y)!.push(s) })
    return Array.from(m.entries())
  }, [righe])

  const effettivi = storico.filter(s => s.stato !== 'Cancellato' && s.stato !== 'No show')
  const notti = effettivi.reduce((a, s) => a + s.notti, 0)
  const speso = storico.reduce((a, s) => a + totaleAddebiti(s), 0)
  const strutture_ = Array.from(new Set(storico.map(s => s.struttura)))
  const anniTutti = Array.from(new Set(storico.map(s => String(s.arrivo.getFullYear()))))
  const primo = storico[storico.length - 1]
  const filtriAttivi = !!(q || stati.length || struttura || anno)
  const tutteAperte = righe.length > 0 && righe.every(s => aperte.has(s.id))

  const toggleStato = (s: StatoSoggiorno) => setStati(x => (x.includes(s) ? x.filter(y => y !== s) : [...x, s]))
  const toggle = (id: string) => setAperte(x => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n })
  const azzera = () => { setQ(''); setStati([]); setStruttura(''); setAnno('') }

  return (
    <div className="stsog__overlay" onClick={onClose}>
      <div className="stsog" role="dialog" aria-modal="true" aria-labelledby="stsog-title" onClick={e => e.stopPropagation()}>
        {/* ── Testata ── */}
        <div className="stsog__head">
          <span className="stsog__head-ico" aria-hidden="true">
            {azienda ? <i className="fa-solid fa-building" /> : iniziali(name)}
          </span>
          <div className="stsog__head-txt">
            <h3 id="stsog-title">Storico soggiorni <span className="stsog__head-name">{name}</span></h3>
            <p className="stsog__sub">
              <span><i className="fa-solid fa-suitcase-rolling" aria-hidden="true" />{effettivi.length} soggiorni · {notti} notti</span>
              <span><i className="fa-solid fa-hotel" aria-hidden="true" />{strutture_.length} {strutture_.length === 1 ? 'struttura' : 'strutture'}</span>
              <span><i className="fa-solid fa-euro-sign" aria-hidden="true" />{eur(speso)} spesi</span>
              {primo && <span><i className="fa-solid fa-star" aria-hidden="true" />{azienda ? 'Cliente' : 'Ospite'} dal {primo.arrivo.getFullYear()}</span>}
            </p>
          </div>
          <button type="button" className="stsog__close" aria-label="Chiudi" onClick={onClose}>
            <i className="fa-light fa-xmark" />
          </button>
        </div>

        {/* ── Strumenti ── */}
        <div className="stsog__tools">
          <div className="stsog__toolbar">
            <SearchField
              className="stsog__search" value={q} placeholder="Cerca per numero, camera, ospite, addebito…"
              onChange={e => setQ(e.target.value)} onClear={() => setQ('')}
            />
            <SelectField
              name="stsog-struttura" ariaLabel="Struttura" className="stsog__select"
              value={struttura} onChange={e => setStruttura(e.target.value)}
              options={[{ value: '', label: 'Tutte le strutture' }, ...strutture_.map(s => ({ value: s, label: s }))]}
            />
            <SelectField
              name="stsog-anno" ariaLabel="Anno" className="stsog__select stsog__select--anno"
              value={anno} onChange={e => setAnno(e.target.value)}
              options={[{ value: '', label: 'Tutti gli anni' }, ...anniTutti.map(a => ({ value: a, label: a }))]}
            />
          </div>
          <div className="stsog__stati" role="group" aria-label="Filtra per stato">
            {STATI_SOGGIORNO.filter(s => storico.some(x => x.stato === s)).map(s => {
              const on = stati.includes(s)
              return (
                <button
                  key={s} type="button" aria-pressed={on}
                  className={`stsog__stato stsog__stato--${slug(s)}${on ? ' stsog__stato--on' : ''}`}
                  onClick={() => toggleStato(s)}
                >
                  <i className={`fa-solid ${ICONA_STATO[s]}`} aria-hidden="true" />
                  {s}<span className="stsog__stato-n">{storico.filter(x => x.stato === s).length}</span>
                </button>
              )
            })}
            {filtriAttivi && (
              <button type="button" className="stsog__reset" onClick={azzera}>
                <i className="fa-solid fa-filter-circle-xmark" aria-hidden="true" /> Azzera filtri
              </button>
            )}
          </div>
        </div>

        {/* ── Timeline ── */}
        <div className="stsog__scroll">
          {anni.length === 0 ? (
            <div className="stsog__empty">
              <i className="fa-light fa-magnifying-glass" aria-hidden="true" />
              <p>{storico.length ? 'Nessun soggiorno corrisponde ai filtri.' : 'Nessun soggiorno registrato.'}</p>
              {filtriAttivi && <button type="button" className="sib-btn sib-btn--secondary" onClick={azzera}>Azzera filtri</button>}
            </div>
          ) : anni.map(([y, lista]) => (
            <section key={y} className="stsog__year">
              <h4 className="stsog__year-head">
                <span>{y}</span>
                <span className="stsog__year-n">
                  {lista.length} {lista.length === 1 ? 'soggiorno' : 'soggiorni'} · {eur(lista.reduce((a, s) => a + totaleAddebiti(s), 0))}
                </span>
              </h4>
              <ol className="stsog__list">
                {lista.map(s => <Scheda key={s.id} s={s} aperta={aperte.has(s.id)} onToggle={() => toggle(s.id)} />)}
              </ol>
            </section>
          ))}
        </div>

        {/* ── Piede ── */}
        <div className="stsog__foot">
          <span>
            {filtriAttivi
              ? <><strong>{righe.length}</strong> di {storico.length} soggiorni</>
              : <><strong>{storico.length}</strong> soggiorni registrati</>}
          </span>
          <div className="stsog__foot-act">
            {righe.length > 0 && (
              <button
                type="button" className="sib-btn sib-btn--secondary sib-btn--sm"
                onClick={() => setAperte(tutteAperte ? new Set() : new Set(righe.map(s => s.id)))}
              >
                <i className={`fa-solid ${tutteAperte ? 'fa-angles-up' : 'fa-angles-down'}`} aria-hidden="true" />
                {tutteAperte ? 'Comprimi tutto' : 'Espandi tutto'}
              </button>
            )}
            <button type="button" className="sib-btn sib-btn--secondary sib-btn--sm" onClick={onClose}>Chiudi</button>
          </div>
        </div>
      </div>
    </div>
  )
}
