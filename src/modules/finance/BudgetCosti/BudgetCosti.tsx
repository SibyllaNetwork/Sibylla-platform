import React, { useMemo, useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import { NumCell, RadioGroup, SelectField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useStrutturaPagina } from '../../../hooks/useStrutturaCorrente'
import { useRipartizioni } from '../../../store/useMatriceCostiStore'
import AlertBanner from '../../../core/components/AlertBanner'
import { percorsiFoglie, useListeCentriStore } from '../ImpostaCentroDiCosto/listeCentri'
import StimaCostiModal, { TipoStima } from './StimaCostiModal'
import {
  MESI, MESI_LUNGHI, NOME_VISTA, VOCI, Vista, consuntivo, fmtEur, fmtPct, meseChiuso, mensile, occupancy, occupate, quota,
} from './costiModello'
import './BudgetCosti.sass'

/**
 * Budget dei costi — piano mensile per vista di costo:
 *   • Costi: due radio, ognuna con la sua select — «Fissi e variabili»
 *     (Costi totali | fissi | variabili) e «Diretti e indiretti» (Costi
 *     totali | diretti | indiretti): sei scelte in tutto. Le intestazioni
 *     della tabella prendono il nome della vista scelta.
 *   • Colonne: Anno precedente · Variazione % (l'unico campo editabile) ·
 *     Budget · Anno corrente (consuntivo dalla contabilità, sola lettura) ·
 *     Scostamento vs budget.
 *   • Ogni mese si apre (baffetto accanto all'importo) sul dettaglio delle
 *     voci di costo, ognuna con la sua variazione %: l'ipotesi è dettagliata,
 *     non aggregata; la % del mese è la media pesata e, se la scrivi, vale
 *     per tutte le voci del mese.
 *   • Suggerimento budget per costi variabili e diretti (seguono
 *     l'occupazione): pop-up con stima mensile, «Modifica» per ritoccare i mesi e «Utilizza»
 *     per portarli nel budget.
 * La ripartizione delle voci nei quattro quadranti viene dalla Matrice costi
 * (Imposta centro di costo › Matrice costi).
 */

const ANNI = ['2024', '2025', '2026', '2027']
const DELTA_DEFAULT = [5, 4, 4, 4, 4, 4, 4, 5, 4, 4, 4, 4]

type Famiglia = 'fv' | 'di'
// Livello 1 dello standard: Cost behavior (fissi e variabili) oppure Cost
// allocation (diretti e indiretti); il dettaglio compare dopo la scelta
const FAMIGLIE: { value: Famiglia; label: string }[] = [
  { value: 'fv', label: 'Cost behavior' },
  { value: 'di', label: 'Cost allocation' },
]
const DETTAGLI: Record<Famiglia, { value: Vista; label: string }[]> = {
  fv: [{ value: 'totali', label: 'Costi totali' }, { value: 'fissi', label: 'Costi fissi' }, { value: 'variabili', label: 'Costi variabili' }],
  di: [{ value: 'totali', label: 'Costi totali' }, { value: 'diretti', label: 'Costi diretti' }, { value: 'indiretti', label: 'Costi indiretti' }],
}

type Deltas = Record<string, number[]>
const deltasIniziali = (): Record<Vista, Deltas> => {
  const una = () => Object.fromEntries(VOCI.map(v => [v.id, DELTA_DEFAULT.slice()]))
  return { totali: una(), fissi: una(), variabili: una(), diretti: una(), indiretti: una() }
}
const arrot = (n: number) => Math.round(n * 10) / 10

export default function BudgetCosti({ navigate }: { navigate: (p: string) => void }) {
  const [struttura, setStruttura, opzioniStrutture] = useStrutturaPagina()
  const [anno, setAnno] = useState(String(new Date().getFullYear()))
  const [famiglia, setFamiglia] = useState<Famiglia>('fv')
  const [dettaglio, setDettaglio] = useState<Record<Famiglia, Vista>>({ fv: 'totali', di: 'totali' })
  const [deltas, setDeltas] = useState(deltasIniziali)
  const [aperti, setAperti] = useState<number[]>([])
  const [showSugg, setShowSugg] = useState(true)
  const [showStima, setShowStima] = useState(false)
  const rip = useRipartizioni()
  // Il budget dei costi si compila solo con la Matrice costi compilata: ogni
  // voce deve avere la sua ripartizione nei quattro quadranti (somma 100)
  const albero = useListeCentriStore(s => s.albero)
  const matricePronta = percorsiFoglie(albero).length > 0
    && VOCI.every(v => { const r = rip[v.id]; return !!r && Math.round(r.vd + r.vi + r.fd + r.fi) === 100 })

  const vista: Vista = dettaglio[famiglia]
  const nome = NOME_VISTA[vista]
  const a = Number(anno)
  const tipoStima: TipoStima | null = vista === 'variabili' || vista === 'diretti' ? vista : null

  // ── Voci della vista: anno precedente, budget, consuntivo ──────────────────
  const voci = useMemo(() => VOCI
    .filter(v => quota(rip[v.id], vista) > 0)
    .map(v => {
      const qv = quota(rip[v.id], vista)
      const ly = mensile(v, rip[v.id], struttura, a - 1).map(x => x * qv)
      const act = consuntivo(v, rip[v.id], struttura, a).map((x, i) => (meseChiuso(a, i) ? x * qv : null))
      const d = deltas[vista][v.id]
      return { v, quota: qv, ly, act, delta: d, budget: ly.map((x, i) => x * (1 + d[i] / 100)) }
    }), [rip, vista, struttura, a, deltas])

  const mesi = MESI.map((m, i) => {
    const ly = voci.reduce((s, r) => s + r.ly[i], 0)
    const budget = voci.reduce((s, r) => s + r.budget[i], 0)
    const chiuso = meseChiuso(a, i)
    const act = chiuso ? voci.reduce((s, r) => s + (r.act[i] ?? 0), 0) : null
    return { m, i, ly, budget, act, chiuso, delta: ly ? (budget / ly - 1) * 100 : 0 }
  })
  const tot = {
    ly: mesi.reduce((s, x) => s + x.ly, 0),
    budget: mesi.reduce((s, x) => s + x.budget, 0),
    act: mesi.reduce((s, x) => s + (x.act ?? 0), 0),
    budgetChiusi: mesi.filter(x => x.chiuso).reduce((s, x) => s + x.budget, 0),
  }

  // ── Modifiche: % per voce o per mese (vale per tutte le voci del mese) ─────
  const setDeltaVoce = (voceId: string, i: number, val: number) => setDeltas(s => ({
    ...s, [vista]: { ...s[vista], [voceId]: s[vista][voceId].map((d, j) => (j === i ? val : d)) },
  }))
  const setDeltaMese = (i: number, val: number) => setDeltas(s => ({
    ...s, [vista]: Object.fromEntries(Object.entries(s[vista]).map(([k, arr]) => [k, arr.map((d, j) => (j === i ? val : d))])),
  }))
  const alterna = (i: number) => setAperti(x => (x.includes(i) ? x.filter(y => y !== i) : [...x, i]))
  function ripristina() {
    setDeltas(s => ({ ...s, [vista]: deltasIniziali()[vista] }))
    toast.success(`Variazioni dei ${nome.toLowerCase()} riportate a quelle iniziali.`, 'Budget ripristinato')
  }

  // ── Suggerimento: costi variabili e diretti seguono l'occupazione ──────────
  const occPrev = useMemo(() => occupancy(struttura, a - 1), [struttura, a])
  const occBdg = useMemo(() => occupancy(struttura, a), [struttura, a])
  const occupateLy = occPrev.reduce((s, o, i) => s + occupate(o, i), 0)
  const costPor = occupateLy ? tot.ly / occupateLy : 0
  const stimaTot = occBdg.reduce((s, o, i) => s + occupate(o, i) * costPor, 0)
  const occMedia = occBdg.reduce((x, y) => x + y, 0) / 12

  function applica(stima: number[]) {
    // Ogni mese: la stessa % su tutte le voci, così il budget del mese = stima
    setDeltas(s => {
      const nuovi = { ...s[vista] }
      voci.forEach(r => { nuovi[r.v.id] = mesi.map(x => (x.ly ? arrot((stima[x.i] / x.ly - 1) * 100) : 0)) })
      return { ...s, [vista]: nuovi }
    })
    setShowStima(false)
    toast.success(`Il budget dei ${nome.toLowerCase()} ora usa i valori della stima (${fmtEur(stima.reduce((x, y) => x + y, 0))}).`, 'Stima utilizzata nel budget')
  }

  const scost = (act: number | null, bdg: number) => (act === null || !bdg ? null : (act / bdg - 1) * 100)
  const clsScost = (s: number | null) => (s === null ? '' : s > 0 ? 'budget-costi__peggio' : 'budget-costi__meglio')

  return (
    <div className="budget-costi">
      <PageHead
        title="Budget dei costi"
        subtitle="Piano mensile dei costi: anno precedente, ipotesi di variazione, budget e consuntivo dell'anno corrente"
      />

      {!matricePronta && (
        <AlertBanner type="warning" className="budget-costi__gate">
          Per compilare il budget dei costi serve la Matrice costi: ogni voce di costo deve avere la sua ripartizione
          fra Cost behavior e Cost allocation.{' '}
          <button type="button" className="budget-costi__gate-link" onClick={() => navigate('centro-costo:matrice')}>Compila la Matrice costi</button>
        </AlertBanner>
      )}

      {/* ── Toolbar: filtri (sx) + azioni (dx) ────────────────────────── */}
      <div className="budget-costi__toolbar">
        <div className="budget-costi__filters">
          <SelectField name="struttura" label="Strutture" value={struttura} onChange={e => setStruttura(e.target.value)}
            options={[{ value: 'Tutte le strutture', label: 'Tutte le strutture' }, ...opzioniStrutture]} className="budget-costi__struttura" />
          <SelectField name="anno" label="Anno" value={anno} onChange={e => setAnno(e.target.value)}
            options={ANNI.map(x => ({ value: x, label: x }))} className="budget-costi__anno" />
          {/* Costi: Cost behavior o Cost allocation, poi il dettaglio della scelta */}
          <RadioGroup name="famiglia" label="Costi" options={FAMIGLIE} value={famiglia}
            onChange={v => setFamiglia(v as Famiglia)} className="budget-costi__famiglia" />
          <SelectField name={`dettaglio-${famiglia}`} label={famiglia === 'fv' ? 'Fissi e variabili' : 'Diretti e indiretti'}
            value={dettaglio[famiglia]} options={DETTAGLI[famiglia]}
            onChange={e => setDettaglio(d => ({ ...d, [famiglia]: e.target.value as Vista }))}
            className="budget-costi__dettaglio" />
        </div>

        <div className="budget-costi__actions">
          <Tooltip text={`Ripristina le variazioni dei ${nome.toLowerCase()}`}>
            <button type="button" className="sib-btn sib-btn--icon" aria-label="Ripristina le variazioni" onClick={ripristina}>
              <i className="fa-regular fa-eraser" />
            </button>
          </Tooltip>
          <Tooltip text={tipoStima ? 'Suggerimento budget' : 'Suggerimento disponibile per costi variabili e costi diretti'}>
            <button type="button" className={`sib-btn sib-btn--icon budget-costi__sugg-btn ${showSugg && tipoStima ? 'is-active' : ''}`}
              aria-label="Suggerimento budget" aria-pressed={showSugg} disabled={!tipoStima} onClick={() => setShowSugg(v => !v)}>
              <i className="fa-solid fa-lightbulb-on" />
            </button>
          </Tooltip>
          <Tooltip text="Visualizza matrice costi: fissi/variabili e diretti/indiretti">
            <button type="button" className="sib-btn sib-btn--icon" aria-label="Visualizza matrice costi" onClick={() => navigate('centro-costo:matrice')}>
              <i className="fa-regular fa-table-cells-large" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* ── Tabella piano mensile ─────────────────────────────────────── */}
      <div className="sib-table-wrap">
        <table className="sib-table budget-costi__table">
          <colgroup>
            <col className="budget-costi__c-mese" /><col /><col className="budget-costi__c-delta" /><col /><col /><col className="budget-costi__c-scost" />
          </colgroup>
          <thead>
            <tr className="budget-costi__super">
              <th rowSpan={2} className="budget-costi__mese-th">Mese</th>
              <th className="budget-costi__grp budget-costi__grp--prec budget-costi__gsep">Anno precedente · {a - 1}</th>
              <th className="budget-costi__grp budget-costi__grp--imp budget-costi__gsep">Ipotesi di variazione</th>
              <th className="budget-costi__grp budget-costi__grp--bdg budget-costi__gsep">Budget · {a}</th>
              <th colSpan={2} className="budget-costi__grp budget-costi__grp--corr budget-costi__gsep">Anno corrente · consuntivo</th>
            </tr>
            <tr className="budget-costi__leader">
              <th className="budget-costi__gsep">{nome}</th>
              <th className="budget-costi__gsep">% {nome.toLowerCase()}</th>
              <th className="budget-costi__gsep">{nome}</th>
              <th className="budget-costi__gsep">{nome}</th>
              <th><TruncatedText text="Scost. vs BDG" full="Scostamento del consuntivo rispetto al budget" /></th>
            </tr>
          </thead>
          <tbody>
            {mesi.map(x => {
              const aperto = aperti.includes(x.i)
              const s = scost(x.act, x.budget)
              return (
                <React.Fragment key={x.m}>
                  <tr className={`budget-costi__row ${x.chiuso ? 'budget-costi__row--past' : ''} ${aperto ? 'budget-costi__row--aperta' : ''}`}>
                    <td className="budget-costi__mese-cell">
                      <span className={`budget-costi__cal ${x.chiuso ? 'budget-costi__cal--past' : ''}`} aria-label={`${MESI_LUNGHI[x.i]} ${anno}`}>
                        <span className="budget-costi__cal-head">{anno}</span>
                        <span className="budget-costi__cal-day">{x.m}</span>
                      </span>
                    </td>
                    <td className="budget-costi__prev budget-costi__gsep">
                      <span className="budget-costi__importo">
                        {fmtEur(x.ly)}
                        <Tooltip text={aperto ? 'Chiudi il dettaglio' : `Dettaglio dei ${nome.toLowerCase()} di ${MESI_LUNGHI[x.i].toLowerCase()}`}>
                          <button type="button" className="budget-costi__baffo" aria-expanded={aperto}
                            aria-label={`Dettaglio di ${MESI_LUNGHI[x.i]}`} onClick={() => alterna(x.i)}>
                            <i className={`fa-solid fa-chevron-${aperto ? 'up' : 'down'}`} aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </span>
                    </td>
                    <td className="budget-costi__gsep budget-costi__edit">
                      <span className="budget-costi__delta-input">
                        <NumCell value={arrot(x.delta)} decimals={1} step={0.5} min={-100} max={500} disabled={!matricePronta}
                          onChange={val => setDeltaMese(x.i, val)} aria-label={`Variazione ${MESI_LUNGHI[x.i]}`} />
                        <em>%</em>
                      </span>
                    </td>
                    <td className="budget-costi__prevision budget-costi__gsep">{fmtEur(x.budget)}</td>
                    <td className="budget-costi__gsep budget-costi__act">{x.act === null ? <span className="sib-cell--muted">—</span> : fmtEur(x.act)}</td>
                    <td className={clsScost(s)}>{s === null ? <span className="sib-cell--muted">—</span> : fmtPct(s)}</td>
                  </tr>
                  {aperto && voci.map(r => {
                    const sv = scost(r.act[x.i], r.budget[x.i])
                    return (
                      <tr key={r.v.id} className="budget-costi__sub">
                        <td className="budget-costi__sub-nome">
                          <TruncatedText text={r.v.nome} full={`${r.v.nome} · ${r.v.categoria}${r.quota < 1 ? ` · ${Math.round(r.quota * 100)}% nei ${nome.toLowerCase()}` : ''}`} />
                        </td>
                        <td className="budget-costi__gsep">{fmtEur(r.ly[x.i])}</td>
                        <td className="budget-costi__gsep budget-costi__edit">
                          <span className="budget-costi__delta-input budget-costi__delta-input--sub">
                            <NumCell value={r.delta[x.i]} decimals={1} step={0.5} min={-100} max={500} disabled={!matricePronta}
                              onChange={val => setDeltaVoce(r.v.id, x.i, val)} aria-label={`Variazione ${r.v.nome} ${MESI_LUNGHI[x.i]}`} />
                            <em>%</em>
                          </span>
                        </td>
                        <td className="budget-costi__gsep">{fmtEur(r.budget[x.i])}</td>
                        <td className="budget-costi__gsep">{r.act[x.i] === null ? <span className="sib-cell--muted">—</span> : fmtEur(r.act[x.i]!)}</td>
                        <td className={clsScost(sv)}>{sv === null ? <span className="sib-cell--muted">—</span> : fmtPct(sv)}</td>
                      </tr>
                    )
                  })}
                </React.Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="budget-costi__total-row">
              <td>Totale</td>
              <td className="budget-costi__gsep">{fmtEur(tot.ly)}</td>
              <td className="budget-costi__gsep">{fmtPct(tot.ly ? (tot.budget / tot.ly - 1) * 100 : 0)}</td>
              <td className="budget-costi__gsep">{fmtEur(tot.budget)}</td>
              <td className="budget-costi__gsep">{tot.act ? fmtEur(tot.act) : '—'}</td>
              <td className={clsScost(tot.act ? scost(tot.act, tot.budgetChiusi) : null)}>
                {tot.act ? (
                  <Tooltip text="Consuntivo dei mesi chiusi rispetto al loro budget">
                    <span>{fmtPct(scost(tot.act, tot.budgetChiusi) ?? 0)}</span>
                  </Tooltip>
                ) : '—'}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="budget-costi__piede">
        <p className="budget-costi__fonte">
          <i className="fa-solid fa-circle-info" aria-hidden="true" />
          Il consuntivo dei mesi chiusi arriva dalla contabilità (Business Central) e non si modifica qui. Fissi/variabili e
          diretti/indiretti seguono la ripartizione della matrice costi.
        </p>
        <span className="budget-costi__vai">
          <button type="button" className="budget-costi__vai-link" onClick={() => navigate('cabina-controllo')}>
            Cabina di controllo <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </button>
          <button type="button" className="budget-costi__vai-link" onClick={() => navigate('budget-complessivo')}>
            Budget complessivo <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </button>
        </span>
      </div>

      {/* ── Toast "Suggerimento budget" (costi variabili e diretti) ───────── */}
      {showSugg && tipoStima && (
        <div className="budget-costi__sugg" role="status">
          <i className="fa-solid fa-lightbulb-on budget-costi__sugg-ico" aria-hidden="true" />
          <div className="budget-costi__sugg-body">
            <div className="budget-costi__sugg-title">Suggerimento budget</div>
            <p className="budget-costi__sugg-text">
              Con un'occupazione prevista del <strong>{occMedia.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%</strong> e
              un CostPor di <strong>{fmtEur(costPor)}</strong>, la stima dei {nome.toLowerCase()} è di <strong>{fmtEur(stimaTot)}</strong>.
            </p>
            <p className="budget-costi__sugg-note">I {nome.toLowerCase()} variano in funzione dell'occupazione.</p>
            <div className="budget-costi__sugg-actions">
              <button type="button" className="sib-btn sib-btn--secondary sib-btn--sm" onClick={() => setShowStima(true)}>
                <i className="fa-regular fa-chart-line" aria-hidden="true" /> Maggiori info
              </button>
            </div>
          </div>
          <button type="button" className="budget-costi__sugg-close" aria-label="Chiudi suggerimento" onClick={() => setShowSugg(false)}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      )}

      {tipoStima && (
        <StimaCostiModal open={showStima} onClose={() => setShowStima(false)} tipo={tipoStima} anno={anno} struttura={struttura}
          occupancy={occBdg} costPor={costPor} onApplica={applica} />
      )}
    </div>
  )
}
