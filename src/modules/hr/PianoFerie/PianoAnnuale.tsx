import React, { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import Pagination from '../../../core/components/Pagination'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import {
  DIPENDENTI_HR, REPARTI_HR, fmtDataHr, giorniLavorativi, inAttesaRichiesta, todayIsoHr, type RichiestaAssenza,
} from '../../../store/useHrGestioneStore'
import type { PianoFerie } from '../../../store/usePianiFerieStore'
import { MESI_LUNGHI, repartoIcon } from '../_presenze/presenze.model'
import { assentiConsentiti } from './regolePiano'
import './PianoAnnuale.sass'

/**
 * Piano ferie — vista Anno: fino a 12 mesi in una schermata. Una riga per
 * OGNI dipendente (anche chi non ha ancora indicato le ferie), raggruppati
 * per reparto: in ogni mese una striscia dei giorni con le ferie (piene se
 * approvate, tratteggiate se in attesa). A destra i giorni pianificati
 * rispetto a quelli spettanti e lo stato della compilazione, con il sollecito
 * nell'App Op! a chi manca.
 */

export type StatoCompilazione = 'completo' | 'parziale' | 'da-compilare'

interface Props {
  richieste: RichiestaAssenza[]
  piano?: PianoFerie
  reparto: string
  solleciti: Record<number, string>
  onSollecita: (ids: number[]) => void
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Mesi del piano (al massimo 12), oppure dell'anno in corso. */
function mesiDi(piano?: PianoFerie) {
  const oggi = new Date()
  const da = piano ? new Date(`${piano.dal}T12:00:00`) : new Date(oggi.getFullYear(), 0, 1, 12)
  const a = piano ? new Date(`${piano.al}T12:00:00`) : new Date(oggi.getFullYear(), 11, 31, 12)
  const out: { anno: number; mese: number; giorni: string[] }[] = []
  for (let d = new Date(da.getFullYear(), da.getMonth(), 1, 12); d <= a && out.length < 12; d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)) {
    const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    out.push({ anno: d.getFullYear(), mese: d.getMonth(), giorni: Array.from({ length: n }, (_, i) => iso(new Date(d.getFullYear(), d.getMonth(), i + 1, 12))) })
  }
  return out
}

const PER_PAGINA = 10

export default function PianoAnnuale({ richieste, piano, reparto, solleciti, onSollecita }: Props) {
  const mesi = useMemo(() => mesiDi(piano), [piano])
  const oggi = todayIsoHr()
  const dal = piano?.dal ?? mesi[0].giorni[0]
  const al = piano?.al ?? mesi[mesi.length - 1].giorni.slice(-1)[0]
  const ferie = richieste.filter(r => r.tipo === 'Ferie')
  // Obiettivo: nei piani di almeno 10 mesi le ferie spettanti dell'anno; nei piani festivi basta averle indicate.
  const annuale = mesi.length >= 10

  const gruppi = REPARTI_HR
    .filter(r => !reparto || r === reparto)
    .map(r => ({ reparto: r, dipendenti: DIPENDENTI_HR.filter(d => d.reparto === r) }))
    .filter(g => g.dipendenti.length)

  // Paginazione: 10 dipendenti per pagina; l'intestazione di reparto compare se ne ha nella pagina
  // (l'allerta sulla presenza minima resta calcolata su tutto il reparto).
  const [pagina, setPagina] = useState(1)
  useEffect(() => { setPagina(1) }, [reparto, piano?.id])
  const tutti = gruppi.flatMap(g => g.dipendenti)
  const pagine = Math.max(1, Math.ceil(tutti.length / PER_PAGINA))
  const paginaCorr = Math.min(pagina, pagine)
  const inPagina = new Set(tutti.slice((paginaCorr - 1) * PER_PAGINA, paginaCorr * PER_PAGINA).map(d => d.id))
  const gruppiPagina = gruppi
    .map(g => ({ ...g, visibili: g.dipendenti.filter(d => inPagina.has(d.id)) }))
    .filter(g => g.visibili.length)

  const righe = useMemo(() => new Map(DIPENDENTI_HR.map(d => {
    const sue = ferie.filter(r => r.dipendenteId === d.id && r.dal <= al && r.al >= dal)
    const tagliate = sue.map(r => ({ r, da: r.dal < dal ? dal : r.dal, a: r.al > al ? al : r.al }))
    const giorni = tagliate.reduce((s, x) => s + giorniLavorativi(x.da, x.a), 0)
    const approvati = tagliate.filter(x => x.r.stato === 'Approvata').reduce((s, x) => s + giorniLavorativi(x.da, x.a), 0)
    const obiettivo = annuale ? d.ferieAnnue : null
    const stato: StatoCompilazione = !giorni ? 'da-compilare' : obiettivo && giorni < obiettivo ? 'parziale' : 'completo'
    return [d.id, { sue, giorni, approvati, obiettivo, stato }] as const
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [richieste, dal, al, annuale])

  const visibili = gruppi.flatMap(g => g.dipendenti)
  const mancanti = visibili.filter(d => righe.get(d.id)!.stato !== 'completo')
  const daSollecitare = mancanti.filter(d => !solleciti[d.id])
  const compilati = visibili.length - visibili.filter(d => righe.get(d.id)!.stato === 'da-compilare').length

  const statoGiorno = (id: number, g: string) => {
    const r = ferie.find(x => x.dipendenteId === id && x.dal <= g && x.al >= g)
    return r ? (r.stato === 'Approvata' ? 'ok' : inAttesaRichiesta(r.stato) ? 'attesa' : null) : null
  }
  /** Giorni del mese in cui il reparto supera gli assenti consentiti dal piano. */
  const giorniSottoPresenza = (ids: number[], giorni: string[]) => {
    const pres = piano?.regole.presenzaMinimaReparto
    if (pres == null) return 0
    const max = assentiConsentiti(ids.length, pres)
    return giorni.filter(g => g >= dal && g <= al && ids.filter(id => statoGiorno(id, g) === 'ok').length > max).length
  }

  return (
    <div className="pfa">
      <div className="pfa__head">
        <span className="pfa__sum">
          <strong>{visibili.length}</strong> dipendenti · <strong>{compilati}</strong> hanno indicato le ferie
          {mancanti.length > 0 && <> · <span className="pfa__sum-ko">{visibili.length - compilati} da compilare{annuale && mancanti.length > visibili.length - compilati ? `, ${mancanti.length - (visibili.length - compilati)} incompleti` : ''}</span></>}
        </span>
        <span className="pfa__legend">
          <span><span className="pfa__sw pfa__sw--ok" />Approvate</span>
          <span><span className="pfa__sw pfa__sw--attesa" />In attesa</span>
        </span>
        {daSollecitare.length > 0 && piano?.stato !== 'Archiviato' && (
          <button type="button" className="sib-btn sib-btn--secondary sib-btn--sm pfa__soll-all" onClick={() => onSollecita(daSollecitare.map(d => d.id))}>
            <i className="fa-solid fa-bell" aria-hidden="true" /> Sollecita {daSollecitare.length === 1 ? 'chi manca' : `i ${daSollecitare.length} che mancano`}
          </button>
        )}
      </div>

      <div className="pfa__wrap">
        <table className="pfa__grid">
          <colgroup>
            <col className="pfa__c-dip" />
            {mesi.map(m => <col key={`${m.anno}-${m.mese}`} />)}
            <col className="pfa__c-gg" />
            <col className="pfa__c-st" />
          </colgroup>
          <thead>
            <tr>
              <th className="pfa__dip-h">Dipendente</th>
              {mesi.map(m => {
                const corrente = oggi.startsWith(`${m.anno}-${String(m.mese + 1).padStart(2, '0')}`)
                return (
                  <th key={`${m.anno}-${m.mese}`} className={clsx('pfa__mese-h', corrente && 'pfa__mese-h--now')}>
                    <span>{MESI_LUNGHI[m.mese].slice(0, 3)}</span>
                    {(m.mese === 0 || m === mesi[0]) && <span className="pfa__anno">{m.anno}</span>}
                  </th>
                )
              })}
              <th className="pfa__r">{annuale ? 'Pianificate' : 'Giorni'}</th>
              <th>Stato</th>
            </tr>
          </thead>
          <tbody>
            {gruppiPagina.map(g => (
              <React.Fragment key={g.reparto}>
                <tr className="pfa__group">
                  <th><span className="pfa__group-name"><i className={`fa-solid ${repartoIcon(g.reparto)}`} aria-hidden="true" />{g.reparto}</span></th>
                  {mesi.map(m => {
                    const n = giorniSottoPresenza(g.dipendenti.map(d => d.id), m.giorni)
                    return (
                      <td key={`${m.anno}-${m.mese}`}>
                        {n > 0 && (
                          <Tooltip text={`${n} ${n === 1 ? 'giorno' : 'giorni'} con il reparto sotto il ${piano!.regole.presenzaMinimaReparto}% di presenza`}>
                            <span className="pfa__allerta"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />{n}</span>
                          </Tooltip>
                        )}
                      </td>
                    )
                  })}
                  <td /><td />
                </tr>
                {g.visibili.map((d, i) => {
                  const x = righe.get(d.id)!
                  const sollecitato = solleciti[d.id]
                  return (
                    <tr key={d.id} className={clsx('pfa__row', x.stato === 'da-compilare' && 'pfa__row--vuota')} style={{ '--i': i } as React.CSSProperties}>
                      <th className="pfa__dip">
                        <span className="pfa__avatar">{d.nome.charAt(0)}{d.cognome.charAt(0)}</span>
                        <TruncatedText text={`${d.nome} ${d.cognome}`} className="pfa__nome" />
                      </th>
                      {mesi.map(m => {
                        const delMese = x.sue.filter(r => r.al >= m.giorni[0] && r.dal <= m.giorni[m.giorni.length - 1])
                        const strip = (
                          <span className="pfa__strip">
                            {m.giorni.map(gg => {
                              const s = statoGiorno(d.id, gg)
                              return <span key={gg} className={clsx('pfa__d', s && `pfa__d--${s}`, (gg < dal || gg > al) && 'pfa__d--fuori', gg === oggi && 'pfa__d--oggi')} />
                            })}
                          </span>
                        )
                        return (
                          <td key={`${m.anno}-${m.mese}`} className="pfa__mese">
                            {delMese.length ? (
                              <Tooltip content={
                                <span className="pfa__tip">
                                  <strong>{MESI_LUNGHI[m.mese]} {m.anno}</strong>
                                  {delMese.map(r => <span key={r.id}>{fmtDataHr(r.dal)} → {fmtDataHr(r.al)} · {r.stato}</span>)}
                                </span>
                              }>{strip}</Tooltip>
                            ) : strip}
                          </td>
                        )
                      })}
                      <td className="pfa__r">
                        {x.obiettivo ? (
                          <Tooltip text={`${x.approvati} gg approvati, ${x.giorni - x.approvati} in attesa, su ${x.obiettivo} gg spettanti`}>
                            <span className="pfa__gg">
                              <span className="pfa__gg-n">{x.giorni}<em>/{x.obiettivo}</em></span>
                              <span className="pfa__bar">
                                <span className="pfa__bar-ok" style={{ '--p': `${Math.min(100, (x.approvati / x.obiettivo) * 100)}%` } as React.CSSProperties} />
                                <span className="pfa__bar-at" style={{ '--p': `${Math.min(100, (x.giorni / x.obiettivo) * 100)}%` } as React.CSSProperties} />
                              </span>
                            </span>
                          </Tooltip>
                        ) : <span className="pfa__gg-n">{x.giorni ? `${x.giorni} gg` : '—'}</span>}
                      </td>
                      <td>
                        <span className="pfa__stato-cell">
                          <span className={`pfa__stato pfa__stato--${x.stato}`}>
                            <i className={`fa-solid ${x.stato === 'completo' ? 'fa-circle-check' : x.stato === 'parziale' ? 'fa-circle-half-stroke' : 'fa-circle-exclamation'}`} aria-hidden="true" />
                            {x.stato === 'completo' ? (annuale ? 'Completo' : 'Compilato') : x.stato === 'parziale' ? 'Incompleto' : 'Da compilare'}
                          </span>
                          {x.stato !== 'completo' && piano?.stato !== 'Archiviato' && (sollecitato ? (
                            <Tooltip text={`Promemoria inviato nell'App Op! il ${new Date(sollecitato).toLocaleDateString('it-IT')}. Clic per inviarlo di nuovo`}>
                              <button type="button" className="pfa__soll pfa__soll--done" onClick={() => onSollecita([d.id])} aria-label={`Sollecita di nuovo ${d.nome} ${d.cognome}`}>
                                <i className="fa-solid fa-bell-on" aria-hidden="true" />
                              </button>
                            </Tooltip>
                          ) : (
                            <Tooltip text="Sollecita nell'App Op!">
                              <button type="button" className="pfa__soll" onClick={() => onSollecita([d.id])} aria-label={`Sollecita ${d.nome} ${d.cognome}`}>
                                <i className="fa-solid fa-bell" aria-hidden="true" />
                              </button>
                            </Tooltip>
                          ))}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {pagine > 1 && <Pagination className="pfa__pagination" page={paginaCorr} totalPages={pagine} onPageChange={setPagina} />}
    </div>
  )
}
