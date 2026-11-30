import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import VistaSwitch, { VistaOpzione } from '../../../core/components/VistaSwitch'
import { SelectField } from '../../../core/components/form'
import { exportTableToXls, exportElementToPdf } from '../../sales/booking/GrigliaDisponibilita/exportGriglia'
import './CabinaControllo.sass'
import { useStrutturaPagina } from '../../../hooks/useStrutturaCorrente'

/**
 * Cabina di controllo — conto economico di gestione. Per ogni periodo (mese o
 * trimestre/anno totale) si vedono 4 colonne affiancate: LY (anno precedente),
 * Budget, Actual e Scostamento (intestazione su due livelli: periodo → metrica). Consultabile a trimestri (3 mesi) o per l'intero anno
 * (12 mesi con slider). La prima colonna (voci) resta sempre fissa.
 */

const ANNI = ['2024', '2025', '2026', '2027']
const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']

const INTERVALLI = [
  { id: 'Q1', label: 'Quarter 1', months: [0, 1, 2] },
  { id: 'Q2', label: 'Quarter 2', months: [3, 4, 5] },
  { id: 'Q3', label: 'Quarter 3', months: [6, 7, 8] },
  { id: 'Q4', label: 'Quarter 4', months: [9, 10, 11] },
  { id: 'Y',  label: 'Year',      months: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
]

// Stagionalità tipica di una struttura ricettiva (bassa d'inverno, alta d'estate)
const SEASON = [0.58, 0.60, 0.74, 0.90, 1.06, 1.28, 1.50, 1.55, 1.16, 0.94, 0.68, 0.82]

type Serie = { ly: number[]; budget: number[]; actual: number[] }
type Dataset = Record<string, Serie>

const round100 = (n: number) => Math.round(n / 100) * 100

function buildData(anno: string): Dataset {
  const yf = 1 + (Number(anno) - 2025) * 0.04
  const mk = (budget: number[]): Serie => ({
    budget,
    ly:     budget.map((b, m) => round100(b * (0.90 + ((m * 5) % 7) / 100))),
    actual: budget.map((b, m) => round100(b * (1 + (((m * 7 + 3) % 11) - 5) / 100))),
  })
  const venditeB  = SEASON.map(s => round100(90000 * s * yf))
  const proventiB = venditeB.map(v => round100(v * 0.06))
  const cvB       = venditeB.map(v => round100(v * 0.32))
  const cfB       = SEASON.map(() => round100(38000 * yf))

  const vendite = mk(venditeB), proventi = mk(proventiB), cv = mk(cvB), cf = mk(cfB)
  const comb = (a: Serie, b: Serie, op: (x: number, y: number) => number): Serie => ({
    ly:     a.ly.map((x, i) => op(x, b.ly[i])),
    budget: a.budget.map((x, i) => op(x, b.budget[i])),
    actual: a.actual.map((x, i) => op(x, b.actual[i])),
  })
  const totRic   = comb(vendite, proventi, (x, y) => x + y)
  const totCosti = comb(cv, cf, (x, y) => x + y)
  const mol      = comb(totRic, totCosti, (x, y) => x - y)
  return { vendite, proventi, totRic, cv, cf, totCosti, mol }
}

type Polarity = 'pos' | 'neg'
interface RowCfg { key: string; label: string; totale?: boolean; polarity: Polarity }
interface SectionCfg { title: string; variant: 'ricavi' | 'costi' | 'margine'; rows: RowCfg[] }

const SEZIONI: SectionCfg[] = [
  { title: 'Valore della produzione', variant: 'ricavi', rows: [
    { key: 'vendite',  label: 'Ricavi delle vendite e delle prestazioni', polarity: 'pos' },
    { key: 'proventi', label: 'Ricavi e proventi diversi',                polarity: 'pos' },
    { key: 'totRic',   label: 'Totale Ricavi', totale: true,              polarity: 'pos' },
  ] },
  { title: 'Costi della produzione', variant: 'costi', rows: [
    { key: 'cv',       label: 'Costi Variabili', polarity: 'neg' },
    { key: 'cf',       label: 'Costi Fissi',     polarity: 'neg' },
    { key: 'totCosti', label: 'Totale Costi', totale: true, polarity: 'neg' },
  ] },
  { title: 'Margine operativo', variant: 'margine', rows: [
    { key: 'mol', label: 'MOL — Margine operativo lordo', totale: true, polarity: 'pos' },
  ] },
]

// Valori in euro senza simbolo: l'unità è dichiarata nell'intestazione
// ("Valori in €") per tenere le 4 colonne per periodo compatte.
// useGrouping 'always': in it-IT i numeri a 4 cifre (es. 3.000) non avrebbero
// il punto delle migliaia e la colonna risulterebbe disomogenea.
const NUM_FMT = new Intl.NumberFormat('it-IT', { useGrouping: 'always' } as unknown as Intl.NumberFormatOptions)
function fmtNum(v: number): string {
  const sign = v < 0 ? '-' : ''
  return `${sign}${NUM_FMT.format(Math.abs(v))}`
}

const METRICHE = [
  { key: 'ly',     label: 'LY',     full: 'LY — anno precedente' },
  { key: 'budget', label: 'Budget', full: 'Budget' },
  { key: 'actual', label: 'Actual', full: 'Actual' },
  { key: 'scost',  label: 'Scost.', full: 'Scostamento (Actual − Budget)' },
] as const

interface Col { label: string; months: number[]; totale?: boolean }

function colonne(ivId: string): Col[] {
  if (ivId === 'Y') {
    return [
      ...MESI.map((_, m) => ({ label: MESI[m], months: [m] })),
      // Colonna "Totale" dopo i mesi, come nel Budget complessivo
      { label: 'Totale', months: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], totale: true },
    ]
  }
  const iv = INTERVALLI.find(i => i.id === ivId) ?? INTERVALLI[0]
  return [
    ...iv.months.map(m => ({ label: MESI[m], months: [m] })),
    { label: 'Totale', months: iv.months, totale: true },
  ]
}

type Confronto = 'budget' | 'ly'
const CONFRONTI: VistaOpzione<Confronto>[] = [
  { value: 'budget', label: 'vs Budget', icon: 'fa-bullseye',      hint: 'Actual − Budget' },
  { value: 'ly',     label: 'vs LY',     icon: 'fa-clock-rotate-left', hint: 'Actual − anno prec.' },
]

const SEZ_ICON: Record<SectionCfg['variant'], string> = {
  ricavi:  'fa-arrow-trend-up',
  costi:   'fa-receipt',
  margine: 'fa-sack-dollar',
}

type Tone = 'pos' | 'neg' | 'neutral'
const pct = (v: number, base: number) => (base ? (v / base) * 100 : 0)
const fmtPct = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toLocaleString('it-IT', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`
// Intensità della tinta dello scostamento: 1 = lieve (<2%), 2 = moderato (<5%), 3 = forte
const heatLevel = (p: number) => (Math.abs(p) < 2 ? 1 : Math.abs(p) < 5 ? 2 : 3)

export default function CabinaControllo({ navigate }: { navigate: (p: string) => void }) {
  const [anno, setAnno] = useState('2026')
  // Parte dalla struttura selezionata in alto (strutture del cliente corrente).
  const [struttura, setStruttura, opzioniStrutture] = useStrutturaPagina()
  const [intervallo, setIntervallo] = useState('Q1')
  const [confronto, setConfronto] = useState<Confronto>('budget')
  // Sezioni comprimibili: da chiuse resta visibile solo la riga di totale
  const [chiuse, setChiuse] = useState<Record<string, boolean>>({})

  const data = useMemo(() => buildData(anno), [anno])
  const cols = useMemo(() => colonne(intervallo), [intervallo])

  const agg = useCallback((key: string, months: number[]) => {
    const s = data[key]
    const ly     = months.reduce((a, m) => a + s.ly[m], 0)
    const budget = months.reduce((a, m) => a + s.budget[m], 0)
    const actual = months.reduce((a, m) => a + s.actual[m], 0)
    const ref    = confronto === 'budget' ? budget : ly
    return { ly, budget, actual, ref, scost: actual - ref, pct: pct(actual - ref, ref) }
  }, [data, confronto])

  const toneOf = (polarity: Polarity, scost: number): Tone =>
    scost === 0 ? 'neutral' : (polarity === 'pos' ? scost > 0 : scost < 0) ? 'pos' : 'neg'

  const periodoLabel = INTERVALLI.find(i => i.id === intervallo)?.label ?? ''
  const rispettoA = confronto === 'budget' ? 'rispetto al budget' : "rispetto all'anno precedente"
  const refBreve = confronto === 'budget' ? 'Budget' : 'LY'

  // ── Letture automatiche del periodo (riga sotto la tabella) ──────────────
  const insights = useMemo(() => {
    const tot = cols.find(c => c.totale)!
    const mesi = cols.filter(c => !c.totale)
    const mol = agg('mol', tot.months)
    const molTone = toneOf('pos', mol.scost)
    // Voce di dettaglio (non totale) con lo scostamento più sfavorevole in %
    const voci = SEZIONI.flatMap(s => s.rows.filter(r => !r.totale))
    const peggiore = voci
      .map(r => ({ r, a: agg(r.key, tot.months) }))
      .map(x => ({ ...x, sfav: x.r.polarity === 'pos' ? -x.a.pct : x.a.pct }))
      .sort((x, y) => y.sfav - x.sfav)[0]
    // Mese con la marginalità (MOL / ricavi) più alta
    const migliore = mesi
      .map(c => ({ c, m: agg('mol', c.months).actual / (agg('totRic', c.months).actual || 1) }))
      .sort((x, y) => y.m - x.m)[0]
    return { mol, molTone, peggiore, migliore }
  }, [cols, agg])

  // ── Export PDF / Excel ───────────────────────────────────────────────
  const tableRef = useRef<HTMLTableElement>(null)
  function buildExport() {
    const sc = confronto === 'budget' ? 'Scost. vs Budget' : 'Scost. vs LY'
    const header = ['Voce']
    cols.forEach(c => header.push(`${c.label} LY`, `${c.label} Budget`, `${c.label} Actual`, `${c.label} ${sc}`))
    const rows: (string | number)[][] = []
    SEZIONI.forEach(sez => {
      rows.push([sez.title.toUpperCase()])
      sez.rows.forEach(r => {
        const row: (string | number)[] = [r.label]
        cols.forEach(c => {
          const a = agg(r.key, c.months)
          row.push(a.ly, a.budget, a.actual, a.scost)
        })
        rows.push(row)
      })
    })
    return { header, rows }
  }
  function exportXls() {
    const { header, rows } = buildExport()
    exportTableToXls(`cabina-controllo-${anno}-${intervallo}.xls`, header, rows, `Cabina di controllo — ${periodoLabel} ${anno} · ${struttura}`)
  }
  function exportPdf() {
    exportElementToPdf(tableRef.current, `cabina-controllo-${anno}-${intervallo}.pdf`, `Cabina di controllo — ${periodoLabel} ${anno} · ${struttura}`)
  }

  // ── Slider orizzontale (per l'anno): prima colonna sempre fissa ──────────
  const wrapRef = useRef<HTMLDivElement>(null)
  const [nav, setNav] = useState({ prev: false, next: false })
  const updateNav = useCallback(() => {
    const el = wrapRef.current
    if (!el) return
    setNav({ prev: el.scrollLeft > 4, next: el.scrollLeft < el.scrollWidth - el.clientWidth - 4 })
  }, [])
  useEffect(() => {
    updateNav()
    window.addEventListener('resize', updateNav)
    return () => window.removeEventListener('resize', updateNav)
  }, [cols, updateNav])
  const scrollX = (dir: number) => {
    const el = wrapRef.current
    if (el) el.scrollBy({ left: dir * Math.max(360, el.clientWidth * 0.7), behavior: 'smooth' })
  }

  const { mol, molTone, peggiore, migliore } = insights

  return (
    <div className="cabina">
      <PageHead title="Cabina di controllo" subtitle="Panoramica di gestione sulle diverse voci di ricavi e costi" />

      {/* Toolbar */}
      <div className="cabina__toolbar">
        <div className="cabina__filters">
          <SelectField name="anno" label="Anno" value={anno} onChange={e => setAnno(e.target.value)} options={ANNI.map(a => ({ value: a, label: a }))} className="w-24" />
          <SelectField name="intervallo" label="Periodo" value={intervallo} onChange={e => setIntervallo(e.target.value)} options={INTERVALLI.map(i => ({ value: i.id, label: i.label }))} className="w-36" />
          <SelectField name="struttura" label="Struttura" value={struttura} onChange={e => setStruttura(e.target.value)} options={opzioniStrutture} className="w-56" />
        </div>
        <div className="cabina__actions">
          <VistaSwitch value={confronto} options={CONFRONTI} onChange={setConfronto} ariaLabel="Scostamento calcolato rispetto a" />
          <Tooltip text="Esporta PDF"><button className="sib-btn sib-btn--icon" aria-label="Esporta PDF" onClick={exportPdf}><i className="fa-regular fa-file-pdf" /></button></Tooltip>
          <Tooltip text="Esporta Excel"><button className="sib-btn sib-btn--icon" aria-label="Esporta Excel" onClick={exportXls}><i className="fa-regular fa-file-xls" /></button></Tooltip>
        </div>
      </div>

      {/* Conto economico — per ogni periodo 4 colonne: LY | Budget | Actual | Scost.
          Prima colonna (voci) sempre fissa; mesi scorrevoli con lo slider. */}
      <div className="cabina__timeline">
        {nav.prev && (
          <button type="button" className="cabina__nav cabina__nav--prev" onClick={() => scrollX(-1)} aria-label="Mesi precedenti"><i className="fa-solid fa-chevron-left" /></button>
        )}
        {nav.next && (
          <button type="button" className="cabina__nav cabina__nav--next" onClick={() => scrollX(1)} aria-label="Mesi successivi"><i className="fa-solid fa-chevron-right" /></button>
        )}
        <div className="sib-table-wrap cabina__wrap" ref={wrapRef} onScroll={updateNav}>
          <table className="sib-table cabina__pl" ref={tableRef}>
            <thead>
              <tr>
                <th rowSpan={2} className="cabina__pl-voce cabina__pl-voce--head">
                  Anno {anno}
                  <span className="cabina__unit">Valori in € · scost. {confronto === 'budget' ? 'vs Budget' : 'vs LY'}</span>
                </th>
                {cols.map(c => (
                  <th key={c.label} colSpan={METRICHE.length} className={`cabina__colhead ${c.totale ? 'cabina__col-tot' : ''}`}>
                    {c.totale && <i className="fa-solid fa-sigma cabina__colhead-ico" aria-hidden="true" />}
                    {c.label}
                  </th>
                ))}
              </tr>
              <tr>
                {cols.map(c => METRICHE.map((m, i) => {
                  const attivo = (m.key === 'budget' && confronto === 'budget') || (m.key === 'ly' && confronto === 'ly')
                  return (
                    <th key={`${c.label}-${m.key}`} className={`cabina__subhead ${i === 0 ? 'cabina__grp-start' : ''} ${attivo ? 'cabina__subhead--ref' : ''} ${c.totale ? 'cabina__col-tot' : ''}`}>
                      <TruncatedText text={m.label} full={m.key === 'scost' ? `Scostamento (Actual − ${confronto === 'budget' ? 'Budget' : 'LY'})` : m.full} />
                    </th>
                  )
                }))}
              </tr>
            </thead>
            <tbody>
              {SEZIONI.map(sez => {
                const chiusa = !!chiuse[sez.variant]
                const comprimibile = sez.rows.length > 1
                return (
                  <React.Fragment key={sez.variant}>
                    <tr className="cabina__section">
                      <td className={`cabina__pl-voce cabina__section-cell cabina__section-cell--${sez.variant}`}>
                        {comprimibile ? (
                          <button type="button" className="cabina__sec-toggle" aria-expanded={!chiusa}
                            onClick={() => setChiuse(s => ({ ...s, [sez.variant]: !chiusa }))}>
                            <i className={`fa-solid fa-chevron-${chiusa ? 'right' : 'down'} cabina__sec-chev`} aria-hidden="true" />
                            <i className={`fa-solid ${SEZ_ICON[sez.variant]}`} aria-hidden="true" />
                            {sez.title}
                          </button>
                        ) : (
                          <span className="cabina__sec-toggle cabina__sec-toggle--static">
                            <i className={`fa-solid ${SEZ_ICON[sez.variant]}`} aria-hidden="true" />
                            {sez.title}
                          </span>
                        )}
                      </td>
                      <td colSpan={cols.length * METRICHE.length} className={`cabina__section-cell cabina__section-cell--${sez.variant}`} />
                    </tr>
                    {sez.rows.filter(r => !chiusa || r.totale).map(r => (
                      <tr key={r.key} className={`cabina__row cabina__row--${sez.variant} ${r.totale ? 'cabina__row--totale' : ''}`}>
                        <td className="cabina__pl-voce"><TruncatedText text={r.label} className="cabina__voce-txt" /></td>
                        {cols.map(c => {
                          const a = agg(r.key, c.months)
                          const tone = toneOf(r.polarity, a.scost)
                          const tot = c.totale ? 'cabina__col-tot' : ''
                          // Barra di avanzamento Actual / riferimento (scala fino al 120%, tacca al 100%)
                          const ratio = a.ref ? Math.min(a.actual / a.ref, 1.2) / 1.2 : 0
                          return (
                            <React.Fragment key={c.label}>
                              <td className={`cabina__num cabina__num--ly cabina__grp-start ${tot}`}>{fmtNum(a.ly)}</td>
                              <td className={`cabina__num ${tot}`}>{fmtNum(a.budget)}</td>
                              <td className={`cabina__num cabina__num--actual ${tot}`}>
                                <span className="cabina__actual">
                                  {fmtNum(a.actual)}
                                  <span className={`cabina__bar cabina__bar--${tone}`} aria-hidden="true">
                                    <span className={`cabina__bar-fill cabina__bar-fill--w${Math.round(ratio * 20)}`} />
                                  </span>
                                </span>
                              </td>
                              <td className={`cabina__num cabina__scost-cell cabina__heat--${tone}-${heatLevel(a.pct)} ${tot}`}>
                                <Tooltip text={`${fmtPct(a.pct)} vs ${refBreve} (${fmtNum(a.ref)} €)`}>
                                  <span className={`cabina__scost cabina__scost--${tone}`}>
                                    {tone !== 'neutral' && <i className={`fa-solid fa-caret-${a.scost >= 0 ? 'up' : 'down'}`} />}
                                    {fmtNum(a.scost)}
                                  </span>
                                </Tooltip>
                              </td>
                            </React.Fragment>
                          )
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="cabina__vai">
        <button type="button" className="cabina__vai-link" onClick={() => navigate('budget-costi')}>
          Budget dei costi <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </div>

      {/* Letture del periodo — calcolate dai dati della tabella */}
      <div className="cabina__insights" aria-label="Letture del periodo">
        <div className="cabina__insight">
          <i className={`fa-solid fa-sack-dollar cabina__insight-ico cabina__insight-ico--${molTone}`} aria-hidden="true" />
          <span>
            MOL {periodoLabel.toLowerCase()} <strong>{fmtNum(mol.actual)} €</strong>,{' '}
            <strong className={`cabina__scost--${molTone}`}>{fmtPct(mol.pct)}</strong> {rispettoA}
          </span>
        </div>
        {peggiore && (
          <div className="cabina__insight">
            <i className={`fa-solid fa-triangle-exclamation cabina__insight-ico cabina__insight-ico--${peggiore.sfav > 0 ? 'neg' : 'neutral'}`} aria-hidden="true" />
            <span>
              Da tenere d'occhio: <strong>{peggiore.r.label}</strong>{' '}
              <strong className={`cabina__scost--${peggiore.sfav > 0 ? 'neg' : 'pos'}`}>{fmtPct(peggiore.a.pct)}</strong>
            </span>
          </div>
        )}
        {migliore && (
          <div className="cabina__insight">
            <i className="fa-solid fa-trophy cabina__insight-ico cabina__insight-ico--pos" aria-hidden="true" />
            <span>
              Mese più redditizio: <strong>{migliore.c.label}</strong>, marginalità{' '}
              <strong>{(migliore.m * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
