import React, { useEffect, useMemo, useRef, useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import VistaSwitch, { VistaOpzione } from '../../../core/components/VistaSwitch'
import { RadioGroup, SelectField } from '../../../core/components/form'
import { exportElementToPdf } from '../../sales/booking/GrigliaDisponibilita/exportGriglia'
import { useStrutturaPagina } from '../../../hooks/useStrutturaCorrente'
import { useScenariBudgetStore } from '../../../store/useScenariBudgetStore'
import { useRipartizioni } from '../../../store/useMatriceCostiStore'
import { VOCI, Vista, mensile, occupancy, quota } from '../BudgetCosti/costiModello'
import { hashNome } from '../../../core/demo/struttureDemo'
import './BudgetComplessivo.sass'

/**
 * Budget complessivo — conto economico di budget per mese (12 mesi + Totale,
 * nella larghezza della pagina, senza scroll orizzontale).
 *   • Totale ricavi e Totale costi stanno in cima al loro gruppo con un
 *     baffetto: chiudendoli le voci «salgono» dentro il totale e il budget si
 *     legge su tre righe (Totale ricavi, Totale costi, MOL). Aperti di default.
 *   • Ogni voce ha il suo baffetto per il dettaglio: Ricavi delle vendite →
 *     segmenti di vendita (Budget dei ricavi); Ricavi e proventi diversi →
 *     servizi extra (Gestione dei servizi); costi → voci del Budget dei costi.
 *   • Tastino Cost behavior (fissi e variabili) | Cost allocation (diretti e indiretti) per lo split dei costi
 *     (ripartizione dalla Matrice costi).
 *   • Scarica PDF.
 */

const ANNI = ['2024', '2025', '2026', '2027']
const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
const SCENARI = ['Scenario base', 'Scenario ottimistico', 'Scenario prudenziale']
const MODI = [{ value: 'Diretto', label: 'Diretto' }, { value: 'Simulato', label: 'Simulato' }]
const DELTA_DEFAULT = [5, 4, 4, 4, 4, 4, 4, 5, 4, 4, 4, 4]

type Split = 'fv' | 'di'
const SPLIT: VistaOpzione<Split>[] = [
  { value: 'fv', label: 'Cost behavior', icon: 'fa-scale-balanced', hint: 'Fissi e variabili' },
  { value: 'di', label: 'Cost allocation', icon: 'fa-diagram-project', hint: 'Diretti e indiretti' },
]
const VISTE_SPLIT: Record<Split, [Vista, Vista]> = { fv: ['fissi', 'variabili'], di: ['diretti', 'indiretti'] }
const NOME_COSTO: Record<Vista, string> = {
  totali: 'Costi totali', fissi: 'Costi fissi', variabili: 'Costi variabili', diretti: 'Costi diretti', indiretti: 'Costi indiretti',
}

// Segmenti di vendita (come nel Budget dei ricavi) e servizi extra (Gestione dei servizi)
// Complimentary: camere omaggio, restano in elenco ma non portano ricavo
const SEGMENTI = [
  { id: 'b2c', nome: 'B2C', quota: 0.34 },
  { id: 'b2b', nome: 'B2B', quota: 0.24 },
  { id: 'corp', nome: 'Corporate', quota: 0.18 },
  { id: 'grp', nome: 'Gruppi', quota: 0.24 },
  { id: 'comp', nome: 'Complimentary', quota: 0 },
]
const SERVIZI = [
  { id: 'spa', nome: 'SPA e benessere', quota: 0.3 },
  { id: 'tra', nome: 'Transfer e navette', quota: 0.18 },
  { id: 'esc', nome: 'Escursioni ed esperienze', quota: 0.2 },
  { id: 'par', nome: 'Parcheggio e garage', quota: 0.14 },
  { id: 'lco', nome: 'Early check-in e late check-out', quota: 0.1 },
  { id: 'nol', nome: 'Noleggi (bici, auto)', quota: 0.08 },
]

const INT = new Intl.NumberFormat('it-IT', { useGrouping: 'always', maximumFractionDigits: 0 } as unknown as Intl.NumberFormatOptions)
const fmtInt = (v: number) => `${v < 0 ? '−' : ''}${INT.format(Math.abs(Math.round(v)))}`
const fmtK = (v: number) => (Math.abs(v) >= 1000 ? `${v < 0 ? '−' : ''}${INT.format(Math.round(Math.abs(v) / 1000))}k` : fmtInt(v))
const fmtEuro = (v: number) => `${fmtInt(v)} €`
const somma = (a: number[]) => a.reduce((s, v) => s + v, 0)
const per = (a: number[], f: (i: number) => number) => a.map((v, i) => v * f(i))

/** Importo che passa in migliaia quando la colonna è stretta (container query). */
function Importo({ v }: { v: number }) {
  return (
    <>
      <span className="bc__v-full">{fmtInt(v)}</span>
      <Tooltip text={fmtEuro(v)}><span className="bc__v-k">{fmtK(v)}</span></Tooltip>
    </>
  )
}

interface Riga { id: string; nome: string; mesi: number[]; full?: string }

export default function BudgetComplessivo({ navigate }: { navigate: (p: string) => void }) {
  const [anno, setAnno] = useState(String(new Date().getFullYear()))
  const [struttura, setStruttura, opzioniStrutture] = useStrutturaPagina()
  const [modo, setModo] = useState<'Diretto' | 'Simulato'>('Diretto')
  const [scenario, setScenario] = useState('')
  const [split, setSplit] = useState<Split>('fv')
  // Gruppi aperti di default; dettagli delle voci chiusi
  const [chiusi, setChiusi] = useState<string[]>([])
  const [aperti, setAperti] = useState<string[]>([])
  const rip = useRipartizioni()
  const tableRef = useRef<HTMLTableElement>(null)

  // Scenari portati da altre pagine (BEP analysis / Simulatore → "Usa come budget complessivo")
  const { scenari: scenariSalvati, daAprire, apri } = useScenariBudgetStore()
  const opzioniScenario = useMemo(() => [
    ...SCENARI.map(s => ({ value: s, label: s })),
    ...scenariSalvati.map(s => ({ value: s.id, label: `${s.nome} (${s.anno})` })),
  ], [scenariSalvati])
  const scenarioSalvato = modo === 'Simulato' ? scenariSalvati.find(s => s.id === scenario) : undefined

  useEffect(() => {
    const s = daAprire ? scenariSalvati.find(x => x.id === daAprire) : undefined
    if (!s) return
    setModo('Simulato')
    setAnno(String(s.anno))
    setScenario(s.id)
    apri(null)
  }, [daAprire, scenariSalvati, apri])

  const a = Number(anno)
  const now = new Date()
  const curMonth = a < now.getFullYear() ? 12 : a > now.getFullYear() ? -1 : now.getMonth()
  const isPast = (m: number) => m < curMonth

  // ── Dati: costi dal Budget dei costi, ricavi per segmento e servizi extra ──
  const dati = useMemo(() => {
    const [v1, v2] = VISTE_SPLIT[split]
    const vociDi = (v: Vista): Riga[] => VOCI
      .filter(x => quota(rip[x.id], v) > 0)
      .map(x => {
        const q = quota(rip[x.id], v)
        return { id: `${v}-${x.id}`, nome: x.nome, full: `${x.nome} · ${x.categoria}`, mesi: mensile(x, rip[x.id], struttura, a - 1).map((m, i) => m * q * (1 + DELTA_DEFAULT[i] / 100)) }
      })
    let c1 = vociDi(v1)
    let c2 = vociDi(v2)
    const costiTot = MESI.map((_, i) => somma(c1.map(r => r.mesi[i])) + somma(c2.map(r => r.mesi[i])))

    // Ricavi: margine tipo sui costi, stagionalità dell'occupazione
    const occ = occupancy(struttura, a)
    const sOcc = somma(occ)
    const margine = 1.18 + (hashNome(struttura) % 12) / 100
    const ricaviAnno = somma(costiTot) * margine
    let vendite = occ.map(o => ricaviAnno * 0.93 * o / sOcc)
    let proventi = occ.map(o => ricaviAnno * 0.07 * (0.5 / 12 + 0.5 * o / sOcc))

    // Scenario simulato: i totali dello scenario, il dettaglio in proporzione
    const s = scenarioSalvato
    if (s) {
      const fr = (x: number[], y: number[]) => (i: number) => (y[i] ? x[i] / y[i] : 0)
      vendite = s.mesi.vendite.slice()
      proventi = s.mesi.proventi.slice()
      if (split === 'fv') {
        const t1 = MESI.map((_, i) => somma(c1.map(r => r.mesi[i])))
        const t2 = MESI.map((_, i) => somma(c2.map(r => r.mesi[i])))
        c1 = c1.map(r => ({ ...r, mesi: per(r.mesi, fr(s.mesi.fisso, t1)) }))
        c2 = c2.map(r => ({ ...r, mesi: per(r.mesi, fr(s.mesi.variabile, t2)) }))
      } else {
        const tS = MESI.map((_, i) => s.mesi.fisso[i] + s.mesi.variabile[i])
        const f = fr(tS, costiTot)
        c1 = c1.map(r => ({ ...r, mesi: per(r.mesi, f) }))
        c2 = c2.map(r => ({ ...r, mesi: per(r.mesi, f) }))
      }
    }

    const segmenti: Riga[] = SEGMENTI.map(g => ({ id: `seg-${g.id}`, nome: g.nome, mesi: vendite.map(v => v * g.quota) }))
    const servizi: Riga[] = SERVIZI.map(g => ({ id: `srv-${g.id}`, nome: g.nome, mesi: proventi.map(v => v * g.quota) }))
    const tot = (rr: Riga[]) => MESI.map((_, i) => somma(rr.map(r => r.mesi[i])))
    const costi1 = tot(c1)
    const costi2 = tot(c2)
    const totRic = vendite.map((v, i) => v + proventi[i])
    const totCosti = costi1.map((v, i) => v + costi2[i])
    return {
      vendite, proventi, segmenti, servizi, c1, c2, costi1, costi2, totRic, totCosti,
      mol: totRic.map((v, i) => v - totCosti[i]), v1, v2,
    }
  }, [split, rip, struttura, a, scenarioSalvato])

  const alternaGruppo = (id: string) => setChiusi(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]))
  const alternaVoce = (id: string) => setAperti(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]))

  function exportPdf() {
    exportElementToPdf(tableRef.current, `budget-complessivo-${anno}.pdf`, `Budget complessivo ${anno} · ${struttura}${scenarioSalvato ? ` · ${scenarioSalvato.nome}` : ''}`)
  }

  // ── Righe ──────────────────────────────────────────────────────────
  const celle = (mesi: number[]) => (
    <>
      {mesi.map((v, m) => <td key={m} className={`bc__num bc__cell ${isPast(m) ? 'bc__cell--past' : ''}`}><Importo v={v} /></td>)}
      <td className="bc__num bc__tot"><Importo v={somma(mesi)} /></td>
    </>
  )

  const rigaTotale = (id: string, nome: string, mesi: number[], variant: 'ricavi' | 'costi' | 'margine', apribile = true) => {
    const chiuso = chiusi.includes(id)
    return (
      <tr key={id} className={`bc__row bc__row--totale bc__row--${variant}`}>
        <td className="bc__voce">
          <span className="bc__voce-cell">
            {apribile && (
              <Tooltip text={chiuso ? 'Mostra le voci' : 'Chiudi le voci nel totale'}>
                <button type="button" className="bc__baffo" aria-expanded={!chiuso} aria-label={`${nome}: ${chiuso ? 'mostra' : 'chiudi'} le voci`} onClick={() => alternaGruppo(id)}>
                  <i className={`fa-solid fa-chevron-${chiuso ? 'down' : 'up'}`} aria-hidden="true" />
                </button>
              </Tooltip>
            )}
            <TruncatedText text={nome} className="bc__voce-txt" />
          </span>
        </td>
        {celle(mesi)}
      </tr>
    )
  }

  const rigaVoce = (id: string, nome: string, mesi: number[], dettaglio: Riga[], extra?: React.ReactNode) => {
    const aperto = aperti.includes(id)
    return (
      <React.Fragment key={id}>
        <tr className={`bc__row bc__row--voce ${aperto ? 'bc__row--aperta' : ''}`}>
          <td className="bc__voce bc__voce--l1">
            <span className="bc__voce-cell">
              <Tooltip text={aperto ? 'Chiudi il dettaglio' : 'Apri il dettaglio'}>
                <button type="button" className="bc__baffo bc__baffo--voce" aria-expanded={aperto} aria-label={`${nome}: dettaglio`} onClick={() => alternaVoce(id)}>
                  <i className={`fa-solid fa-chevron-${aperto ? 'up' : 'down'}`} aria-hidden="true" />
                </button>
              </Tooltip>
              <TruncatedText text={nome} className="bc__voce-txt" />
            </span>
          </td>
          {celle(mesi)}
        </tr>
        {aperto && dettaglio.map(r => (
          <tr key={r.id} className="bc__row bc__row--dett">
            <td className="bc__voce bc__voce--l2"><TruncatedText text={r.nome} full={r.full ?? r.nome} className="bc__voce-txt" /></td>
            {celle(r.mesi)}
          </tr>
        ))}
        {aperto && extra}
      </React.Fragment>
    )
  }

  const rigaLink = (id: string, testo: string, page: string) => (
    <tr key={id} className="bc__row bc__row--link">
      <td colSpan={14} className="bc__link-cell">
        <button type="button" className="bc__link" onClick={() => navigate(page)}>
          {testo} <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </td>
    </tr>
  )

  const d = dati
  return (
    <div className="bc">
      <PageHead title="Budget complessivo" subtitle="Pianificazione strategica suddivisa per le diverse voci dei ricavi e dei costi" />

      <div className="bc__toolbar">
        <div className="bc__filters">
          <SelectField name="struttura" label="Struttura" value={struttura} onChange={e => setStruttura(e.target.value)} options={opzioniStrutture} className="bc__struttura" />
          <SelectField name="anno" label="Anno" value={anno} onChange={e => setAnno(e.target.value)} options={ANNI.map(x => ({ value: x, label: x }))} className="bc__anno" />
          <RadioGroup name="modo" label="Modalità" value={modo} onChange={v => setModo(v as 'Diretto' | 'Simulato')} options={MODI} />
          {modo === 'Simulato' && (
            <SelectField name="scenario" label="Scenario" value={scenario} onChange={e => setScenario(e.target.value)} placeholder="Seleziona scenario" options={opzioniScenario} className="bc__scenario" />
          )}
          <div className="bc__split">
            <span className="bc__lbl">Costi</span>
            <VistaSwitch value={split} options={SPLIT} onChange={setSplit} ariaLabel="Costi: Cost behavior o Cost allocation" />
          </div>
        </div>
        <div className="bc__actions">
          <Tooltip text="Scarica PDF">
            <button type="button" className="sib-btn sib-btn--icon" aria-label="Scarica PDF" onClick={exportPdf}><i className="fa-regular fa-file-pdf" /></button>
          </Tooltip>
        </div>
      </div>

      {scenarioSalvato && (
        <p className="bc__scen-nota">
          <i className="fa-solid fa-flask" aria-hidden="true" />
          {scenarioSalvato.origine === 'simulatore' ? 'Scenario dal Simulatore di scenari' : 'Scenario dalla Break-even point analysis'} ({scenarioSalvato.struttura}):{' '}
          {scenarioSalvato.origine === 'simulatore' ? 'ricavi' : 'ricavi obiettivo'} <strong>{fmtEuro(scenarioSalvato.ricaviObiettivo)}</strong>,{' '}
          {scenarioSalvato.origine === 'simulatore' ? 'profitto' : 'margine obiettivo'} <strong>{fmtEuro(scenarioSalvato.margineObiettivo)}</strong>,
          ripartiti sui mesi con la stagionalità dell'anno.
          <button type="button" className="bc__scen-link" onClick={() => navigate(scenarioSalvato.origine === 'simulatore' ? 'simulatore' : 'break-even')}>
            {scenarioSalvato.origine === 'simulatore' ? 'Apri Simulatore di scenari' : 'Apri Break-even point analysis'} <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </button>
        </p>
      )}

      <div className="bc__timeline">
        <div className="sib-table-wrap bc__wrap">
          <table className="sib-table bc__pl" ref={tableRef}>
            <colgroup>
              <col className="bc__col-voce" />
              {MESI.map(m => <col key={m} />)}
              <col className="bc__col-tot" />
            </colgroup>
            <thead>
              <tr>
                <th className="bc__voce bc__voce--head">{anno}<span className="bc__unit">Valori in €</span></th>
                {MESI.map((m, i) => <th key={m} className={`bc__num bc__colhead ${isPast(i) ? 'bc__colhead--past' : ''}`}>{m}</th>)}
                <th className="bc__num bc__colhead bc__tot bc__tot--head">Totale</th>
              </tr>
            </thead>
            <tbody>
              {rigaTotale('ricavi', 'Totale ricavi', d.totRic, 'ricavi')}
              {!chiusi.includes('ricavi') && (
                <>
                  {rigaVoce('vendite', 'Ricavi delle vendite e delle prestazioni', d.vendite, d.segmenti,
                    rigaLink('vendite-link', 'Budget dei ricavi', 'budget-ricavi'))}
                  {rigaVoce('proventi', 'Ricavi e proventi diversi', d.proventi, d.servizi,
                    rigaLink('proventi-link', 'Gestione dei servizi', 'i-miei-servizi'))}
                </>
              )}
              {rigaTotale('costi', 'Totale costi', d.totCosti, 'costi')}
              {!chiusi.includes('costi') && (
                <>
                  {rigaVoce(`c-${d.v1}`, NOME_COSTO[d.v1], d.costi1, d.c1, rigaLink(`c-${d.v1}-link`, 'Budget dei costi', 'budget-costi'))}
                  {rigaVoce(`c-${d.v2}`, NOME_COSTO[d.v2], d.costi2, d.c2, rigaLink(`c-${d.v2}-link`, 'Budget dei costi', 'budget-costi'))}
                </>
              )}
              {rigaTotale('mol', 'Margine Operativo Lordo', d.mol, 'margine', false)}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bc__piede">
        <p className="bc__fonte">
          <i className="fa-solid fa-circle-info" aria-hidden="true" />
          Ricavi per segmento dal Budget dei ricavi, servizi extra da Gestione dei servizi, costi dal Budget dei costi con lo
          split della matrice costi. Dati dimostrativi.
        </p>
        <button type="button" className="bc__link" onClick={() => navigate('cabina-controllo')}>
          Cabina di controllo <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
