import React, { useEffect, useMemo, useState } from 'react'
import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer,
  Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts'
import PageHead from '../../../core/components/PageHead'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import { InputField, SelectField } from '../../../core/components/form'
import {
  ANIM, CHART, ChartTooltip, cursorProps, fmtAxisNum, fmtEur, fmtEurK, fmtPct,
  gridProps, reducedMotion, series, xAxisProps, yAxisProps,
} from '../../../core/bi'
import { apiFetchSibylla } from '../../../services/api'
import { useStrutturaIdRevenue } from '../../../hooks/useStrutturaCorrente'
import { useScenariBudgetStore } from '../../../store/useScenariBudgetStore'
import { buildFinance, computeBep, type FinanceData } from '../_data/financeMock'
import SimulaBepModal from './SimulaBepModal'
import { Obiettivi, mesiScenario, simula } from './bepScenario'
import './BreakEvenPoint.sass'
import { BiGlossaryRail, type BiFaq } from '../../../core/bi'

// Legenda: i concetti della pagina in breve
const FAQ_BEP: BiFaq[] = [
  { q: "Cos'è il break-even point?", a: 'È il punto di pareggio: il numero di camere da vendere perché i ricavi coprano tutti i costi, fissi e variabili. Sotto si perde, sopra si guadagna.' },
  { q: "Cos'è Q*?", a: 'È la quantità di pareggio: Q* = costi fissi ÷ margine di contribuzione per camera. Nel grafico è la stella dove la retta dei ricavi incrocia quella dei costi totali.' },
  { q: "Cos'è il margine di contribuzione?", a: 'È quanto resta di ogni camera venduta dopo i suoi costi variabili (ricavo per camera − costo variabile per camera): è la parte che paga i costi fissi e poi diventa utile.' },
  { q: "Cos'è il margine di sicurezza?", a: 'È di quanto le vendite possono calare prima di arrivare al pareggio, in percentuale sulle camere vendute.' },
  { q: "Cos'è la leva operativa?", a: 'Dice quanto si muove il margine quando si muovono i ricavi: con leva 3×, un +1% di ricavi porta circa +3% di margine. Più costi fissi = leva più alta = più rischio e più opportunità.' },
]

/** Stella a 5 punte centrata in (0,0), raggio esterno 13: il punto di pareggio Q*. */
const STELLA = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 5.6 : 13
  const a = (Math.PI / 5) * i - Math.PI / 2
  return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
}).join(' ') + ' Z'

// ─── BEP ANALYSIS ───────────────────────────────────────────────────────────────
//  Pagina integrata (non più BI) dal disegno del CEO:
//    • "Simula" in alto a sinistra → pop-up Ricavi obiettivo / Margine obiettivo;
//    • a sinistra gli indicatori del pareggio, al centro i numeri da cui nasce,
//      a destra il grafico del break-even point (oggi e, se simulato, scenario);
//    • "Usa come budget complessivo" porta lo scenario nel Budget complessivo,
//      come il flusso del Simulatore di scenari.
//  Il pareggio è calcolato con `computeBep` sugli stessi dati di prima
//  (`finance/_data/financeMock` + conto economico dal BE): coincide con quello
//  della vecchia pagina BI.
//    camere di pareggio = costi fissi / (ricavo per camera − costo variabile per camera)

const ANNI = [2024, 2025, 2026]
// useGrouping 'always': in it-IT i numeri a 4 cifre (8.667) non avrebbero il punto
const INT = new Intl.NumberFormat('it-IT', { useGrouping: 'always', maximumFractionDigits: 0 } as unknown as Intl.NumberFormatOptions)
const fmtInt = (n: number) => INT.format(n)

export default function BreakEvenPoint({ navigate }: { navigate: (p: string) => void }) {
  const [strutturaId, setStrutturaId] = useStrutturaIdRevenue()
  const [anno, setAnno] = useState(2026)
  const [remoto, setRemoto] = useState<Partial<FinanceData> | null>(null)

  const mock = useMemo(() => buildFinance(anno, strutturaId), [anno, strutturaId])
  const data: FinanceData = useMemo(() => ({ ...mock, ...(remoto ?? {}) }), [mock, remoto])
  const bep = useMemo(() => computeBep(data.mesi), [data])

  useEffect(() => {
    let annullato = false
    apiFetchSibylla<Partial<FinanceData>>('finance/GetContoEconomico', { method: 'POST', body: { strutturaId, anno } })
      .then((d) => { if (!annullato && d) setRemoto(d) })
      .catch(() => { if (!annullato) setRemoto(null) })
    return () => { annullato = true }
  }, [strutturaId, anno])

  // ── Simulazione ─────────────────────────────────────────────────────────────
  const [obiettivi, setObiettivi] = useState<Obiettivi | null>(null)
  const [simOpen, setSimOpen] = useState(false)
  const [usaOpen, setUsaOpen] = useState(false)
  const [nomeScenario, setNomeScenario] = useState('')
  const aggiungiScenario = useScenariBudgetStore(st => st.aggiungi)
  const ricaviAttuali = useMemo(() => data.mesi.reduce((a, m) => a + m.ricaviTotali, 0), [data])
  const margineAttuale = bep.camereVendute * bep.mcu - bep.costiFissi
  const scenario = useMemo(() => (obiettivi ? simula(bep, obiettivi, ricaviAttuali, margineAttuale) : null), [bep, obiettivi, ricaviAttuali, margineAttuale])
  const nomeStruttura = data.strutture.find(s => s.id === strutturaId)?.nome ?? 'Tutte le strutture'
  useEffect(() => { setObiettivi(null) }, [strutturaId, anno])

  function usaComeBudget() {
    const nome = nomeScenario.trim()
    if (!scenario || !nome) return
    aggiungiScenario({
      id: `bep-${Date.now()}`,
      nome,
      origine: 'bep',
      struttura: nomeStruttura,
      anno: data.anno,
      creatoIl: new Date().toISOString(),
      ricaviObiettivo: scenario.ricavi,
      margineObiettivo: scenario.margine,
      mesi: mesiScenario(scenario, data.mesi),
    })
    apiFetchSibylla('budget/SaveSimulazioneScenari', {
      method: 'POST',
      body: { nome, origine: 'bep', strutturaId, anno: data.anno, obiettivi: scenario },
    }).catch(() => { /* resta lo scenario locale */ })
    setUsaOpen(false)
    navigate('budget-complessivo')
  }

  // ── Curva ricavi/costi al variare delle camere vendute ──────────────────────
  //  Il punto di pareggio è inserito fra i passi, così l'area del margine
  //  (fra ricavi e costi totali, oltre il pareggio) parte esattamente da Q*.
  const curva = useMemo(() => {
    const max = Math.max(bep.camereVendute, bep.camereBep, scenario?.camere ?? 0, scenario?.camereBep ?? 0) * 1.15
    const passi = 24
    const q = Math.round(bep.camereBep)
    const xs = Array.from({ length: passi + 1 }, (_, i) => Math.round((max / passi) * i))
    if (q > 0 && q < max && !xs.includes(q)) xs.push(q)
    return xs.sort((a, b) => a - b).map(camere => {
      const ricavi = camere * bep.ricavoPerCamera
      const costi = bep.costiFissi + camere * bep.cvu
      return {
        camere,
        ricavi,
        costi,
        fissi: bep.costiFissi,
        margine: camere >= q && ricavi >= costi ? [costi, ricavi] : null,
      }
    })
  }, [bep, scenario])
  const qStar = Math.round(bep.camereBep)
  // Pallino attivo del tooltip: sul pareggio niente pallino, resta visibile la stellina
  const puntoAttivo = (colore: string) => (p: any) => (p.payload?.camere === qStar
    ? <g key={`${colore}-q`} />
    : <circle key={`${colore}-${p.index}`} cx={p.cx} cy={p.cy} r={4} fill={colore} stroke={CHART.surface} strokeWidth={2} />)

  const still = reducedMotion()

  // Indicatori (colonna sinistra): il pareggio non cambia (stessi costi);
  // lo scenario sposta volumi, ricavi, margine e margine di sicurezza
  const indicatori = [
    { key: 'camere', icona: 'fa-scale-balanced', label: 'Camere di pareggio', oggi: fmtInt(Math.round(bep.camereBep)),
      scen: null, info: "Camere da vendere nell'anno perché il margine di contribuzione copra i costi fissi." },
    { key: 'ricavi', icona: 'fa-euro-sign', label: 'Ricavi di pareggio', oggi: fmtEurK(bep.ricaviBep),
      scen: null, info: 'Ricavo totale corrispondente alle camere di pareggio.' },
    { key: 'occ', icona: 'fa-door-open', label: 'Occupazione minima', oggi: fmtPct(bep.occBep),
      scen: null, info: 'Occupazione media annua sotto la quale la gestione è in perdita.' },
    { key: 'sic', icona: 'fa-shield-halved', label: 'Margine di sicurezza', oggi: fmtPct(bep.margineSicurezza),
      scen: scenario && fmtPct(scenario.sicurezza * 100),
      info: 'Di quanto possono scendere le vendite prima di tornare in perdita.' },
  ]
  const numeri = [
    { label: "Costi fissi dell'anno", oggi: fmtEurK(bep.costiFissi), scen: null },
    { label: 'Ricavo per camera venduta', oggi: fmtEur(bep.ricavoPerCamera, 0), scen: null },
    { label: 'Costo variabile per camera', oggi: fmtEur(bep.cvu, 0), scen: null },
    { label: 'Margine di contribuzione per camera', oggi: fmtEur(bep.mcu, 0), scen: null },
    { label: "Camere vendute nell'anno", oggi: fmtInt(bep.camereVendute), scen: scenario && fmtInt(Math.round(scenario.camere)) },
    { label: 'Ricavi', oggi: fmtEurK(ricaviAttuali), scen: scenario && fmtEurK(scenario.ricavi) },
    { label: 'Margine', oggi: fmtEurK(margineAttuale), scen: scenario && fmtEurK(scenario.margine) },
    { label: 'Leva operativa', oggi: `${bep.levaOperativa.toFixed(1).replace('.', ',')}×`, scen: null },
  ]

  return (
    <div className="bep">
      <PageHead
        title="Break-even point analysis"
        subtitle="Quante camere servono per coprire i costi, oggi e negli scenari simulati"
        actions={<BiGlossaryRail orientation="horizontal" keys={['costiFissi', 'costiVariabili', 'ADR', 'occupazione']} faq={FAQ_BEP} />}
      />

      <div className="bep__toolbar">
        <button type="button" className="sib-btn sib-btn--primary bep__simula" onClick={() => setSimOpen(true)}>
          <i className="fa-solid fa-flask" aria-hidden="true" /> Simula
        </button>
        <SelectField
          name="struttura" label="Struttura" value={strutturaId ?? ''}
          onChange={(e) => setStrutturaId(e.target.value ? Number(e.target.value) : null)}
          options={[{ value: '', label: 'Tutte le strutture' }, ...data.strutture.map((s) => ({ value: s.id, label: s.nome }))]}
          className="w-56"
        />
        <SelectField
          name="anno" label="Anno" value={anno} onChange={(e) => setAnno(Number(e.target.value))}
          options={ANNI.map((a) => ({ value: a, label: String(a) }))} className="w-24"
        />
        {scenario && (
          <span className="bep__scen-tag">
            <i className="fa-solid fa-flask" aria-hidden="true" />
            Scenario {scenario.parametro === 'ricavi' ? 'ricavi' : 'margine'} {fmtEurK(scenario.valore)}
          </span>
        )}
      </div>

      <div className="bep__layout">
        {/* ── Indicatori del pareggio ─────────────────────────────────── */}
        <div className="bep__kpis">
          {indicatori.map(k => (
            <section key={k.key} className="bep__kpi">
              <span className="bep__kpi-head">
                <i className={`fa-solid ${k.icona}`} aria-hidden="true" />
                {k.label}
                <Tooltip text={k.info}><i className="fa-regular fa-circle-info bep__info" aria-label="Informazioni" /></Tooltip>
              </span>
              <span className="bep__kpi-val">{k.oggi}</span>
              {k.scen && (
                <span className="bep__kpi-scen"><i className="fa-solid fa-arrow-right" aria-hidden="true" />{k.scen} <em>scenario</em></span>
              )}
            </section>
          ))}
        </div>

        {/* ── Composizione del pareggio ───────────────────────────────── */}
        <section className="bep__card bep__comp">
          <header className="bep__card-head">
            <h2>Composizione del pareggio</h2>
            <p>I numeri da cui nasce la soglia</p>
          </header>
          <table className="sib-table bep__table">
            <thead>
              <tr>
                <th>Voce</th>
                <th className="bep__num">Oggi</th>
                {scenario && <th className="bep__num bep__col-scen">Scenario</th>}
              </tr>
            </thead>
            <tbody>
              {numeri.map(n => (
                <tr key={n.label}>
                  <td>{n.label}</td>
                  <td className="bep__num">{n.oggi}</td>
                  {scenario && <td className="bep__num bep__col-scen">{n.scen ?? '='}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* ── Grafico del break-even point ────────────────────────────── */}
        <section className="bep__card bep__main">
          <header className="bep__card-head bep__card-head--row">
            <div>
              <h2>{scenario ? 'Break-even point · scenario simulato' : 'Break-even point'}</h2>
              <p>Ricavi e costi al variare delle camere vendute nell'anno</p>
            </div>
            {scenario && (
              <span className="bep__sim-actions">
                <Tooltip text="Modifica gli obiettivi">
                  <button type="button" className="sib-btn sib-btn--icon" aria-label="Modifica gli obiettivi" onClick={() => setSimOpen(true)}><i className="fa-solid fa-pen" /></button>
                </Tooltip>
                <Tooltip text="Togli lo scenario">
                  <button type="button" className="sib-btn sib-btn--icon" aria-label="Togli lo scenario" onClick={() => setObiettivi(null)}><i className="fa-solid fa-xmark" /></button>
                </Tooltip>
                <button type="button" className="sib-btn sib-btn--secondary bep__usa"
                  onClick={() => { setNomeScenario(`Break-even · ${scenario.parametro === 'ricavi' ? 'ricavi' : 'margine'} ${fmtEurK(scenario.valore)}`); setUsaOpen(true) }}>
                  <i className="fa-solid fa-file-import" aria-hidden="true" /> Usa come budget complessivo
                </button>
              </span>
            )}
          </header>

          <ul className="bep__legend" aria-label="Legenda">
            <li><i className="bep__sw bep__sw--ric" aria-hidden="true" />Ricavi</li>
            <li><i className="bep__sw bep__sw--cos" aria-hidden="true" />Costi totali</li>
            {scenario && <li><i className="bep__sw bep__sw--scen" aria-hidden="true" />Obiettivo dello scenario</li>}
            <li><i className="bep__sw bep__sw--cf" aria-hidden="true" />Costi fissi</li>
            <li><i className="bep__sw bep__sw--mrg" aria-hidden="true" />Margine</li>
            <li><i className="fa-solid fa-star bep__sw-stella" aria-hidden="true" />Q* · pareggio</li>
          </ul>

          <div className="bep__chart">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={curva} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  {/* Area del margine: onde che scorrono (ferme con riduzione del movimento) */}
                  <pattern id="bep-onde" width="28" height="10" patternUnits="userSpaceOnUse">
                    <rect width="28" height="10" fill={CHART.good} fillOpacity={0.1} />
                    <path d="M0 5 Q7 0 14 5 T28 5" fill="none" stroke={CHART.good} strokeOpacity={0.55} strokeWidth={1.4} />
                    {!still && <animateTransform attributeName="patternTransform" type="translate" from="0 0" to="28 0" dur="2.4s" repeatCount="indefinite" />}
                  </pattern>
                  <linearGradient id="bep-ric" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={series(0)} stopOpacity={0.18} />
                    <stop offset="100%" stopColor={series(0)} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="camere" {...xAxisProps} type="number" domain={['dataMin', 'dataMax']} tickFormatter={fmtAxisNum} />
                <YAxis {...yAxisProps} tickFormatter={fmtAxisNum} />
                <RTooltip
                  cursor={cursorProps}
                  content={(props: any) => (
                    <ChartTooltip
                      {...props}
                      title={Number(props.label) === qStar
                        ? `Q* · punto di pareggio · ${fmtInt(qStar)} camere`
                        : `${fmtInt(Number(props.label))} camere vendute`}
                      names={{ ricavi: 'Ricavi', costi: 'Costi totali', fissi: 'Costi fissi' }}
                      format={(v: number) => fmtEur(v, 0)}
                    />
                  )}
                />
                {/* Proiezioni del pareggio sugli assi */}
                <ReferenceLine segment={[{ x: qStar, y: 0 }, { x: qStar, y: bep.ricaviBep }]} stroke={CHART.forecast} strokeDasharray="4 3" />
                <ReferenceLine segment={[{ x: 0, y: bep.ricaviBep }, { x: qStar, y: bep.ricaviBep }]} stroke={CHART.forecast} strokeDasharray="4 3" />
                <Area type="linear" dataKey="margine" stroke="none" fill="url(#bep-onde)" tooltipType="none" activeDot={false}
                  isAnimationActive={!still} animationBegin={ANIM.begin(3)} animationDuration={ANIM.duration} animationEasing={ANIM.easing} />
                <Area type="monotone" dataKey="ricavi" stroke={series(0)} strokeWidth={2.4} fill="url(#bep-ric)" dot={false} activeDot={puntoAttivo(series(0))}
                  isAnimationActive={!still} animationBegin={ANIM.begin(0)} animationDuration={ANIM.duration} animationEasing={ANIM.easing} />
                <Line type="monotone" dataKey="costi" stroke={series(5)} strokeWidth={2.4} dot={false} activeDot={puntoAttivo(series(5))}
                  isAnimationActive={!still} animationBegin={ANIM.begin(1)} animationDuration={ANIM.duration} animationEasing={ANIM.easing} />
                <Line type="monotone" dataKey="fissi" stroke={CHART.ly} strokeWidth={1.5} strokeDasharray="5 3" dot={false} activeDot={puntoAttivo(CHART.ly)}
                  isAnimationActive={!still} animationBegin={ANIM.begin(2)} animationDuration={ANIM.duration} animationEasing={ANIM.easing} />
                {scenario && (
                  <>
                    <ReferenceLine
                      x={Math.round(scenario.camere)} stroke={series(2)} strokeDasharray="4 3"
                      label={{ value: `${fmtInt(Math.round(scenario.camere))} camere`, position: 'insideBottomRight', fill: series(2), fontSize: 11 }}
                    />
                    <ReferenceDot
                      x={Math.round(scenario.camere)} y={scenario.ricavi} r={5} fill={series(2)} stroke={CHART.surface} strokeWidth={2}
                      label={{ value: `obiettivo ${scenario.parametro === 'ricavi' ? 'ricavi' : 'margine'}`, position: 'top', fill: CHART.ink, fontSize: 11 }}
                    />
                    <ReferenceDot
                      x={Math.round(scenario.camere)} y={scenario.costiFissi + scenario.camere * scenario.cvu} r={4} fill={series(5)} stroke={CHART.surface} strokeWidth={2}
                    />
                  </>
                )}
                <ReferenceDot
                  x={qStar} y={bep.ricaviBep} ifOverflow="visible"
                  shape={(p: any) => (
                    <g className="bep__stella" transform={`translate(${p.cx}, ${p.cy})`}>
                      <circle r={17} className="bep__stella-alone" />
                      <path d={STELLA} className="bep__stella-forma" strokeWidth={1.4} strokeLinejoin="round" />
                    </g>
                  )}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <p className="bep__foot">
            {scenario ? (
              <>
                {scenario.parametro === 'ricavi'
                  ? <>Con ricavi di <strong>{fmtEurK(scenario.ricavi)}</strong> e i costi di oggi il margine è <strong>{fmtEurK(scenario.margine)}</strong></>
                  : <>Per un margine di <strong>{fmtEurK(scenario.margine)}</strong> con i costi di oggi servono ricavi per <strong>{fmtEurK(scenario.ricavi)}</strong></>}
                : <strong>{fmtInt(Math.round(scenario.camere))}</strong> camere vendute,{' '}
                {scenario.sicurezza >= 0
                  ? <><strong>{fmtInt(Math.round(scenario.camere - scenario.camereBep))}</strong> oltre il pareggio (margine di sicurezza {fmtPct(scenario.sicurezza * 100)}).</>
                  : <>ancora <strong>{fmtInt(Math.round(scenario.camereBep - scenario.camere))}</strong> sotto il pareggio.</>}
                {' '}La distanza fra le due rette, sulla linea tratteggiata, è il margine.
              </>
            ) : (
              <>
                Nel {data.anno} le camere vendute sono <strong>{fmtInt(bep.camereVendute)}</strong>,{' '}
                <strong>{fmtInt(Math.max(0, Math.round(bep.camereVendute - bep.camereBep)))}</strong> oltre la soglia di pareggio.
                Con <strong>Simula</strong> scegli un obiettivo di ricavi o di margine e vedi dove si colloca rispetto al pareggio.
              </>
            )}
          </p>
        </section>
      </div>

      <SimulaBepModal
        open={simOpen}
        onClose={() => setSimOpen(false)}
        bep={bep}
        ricaviAttuali={ricaviAttuali}
        margineAttuale={margineAttuale}
        iniziali={obiettivi}
        onSimula={o => { setObiettivi(o); setSimOpen(false) }}
      />

      <Modal open={usaOpen} onClose={() => setUsaOpen(false)} title="Usa come budget complessivo" size="sm">
        <div className="bep__usa-modal">
          <p>
            Lo scenario viene ripartito sui 12 mesi con la stagionalità del {data.anno} e si apre nel Budget complessivo
            in modalità <strong>Simulato</strong>.
          </p>
          <InputField name="nomeScenario" label="Nome dello scenario" value={nomeScenario} onChange={e => setNomeScenario(e.target.value)} />
          <div className="bep__usa-footer">
            <button type="button" className="sib-btn sib-btn--secondary" onClick={() => setUsaOpen(false)}>Annulla</button>
            <button type="button" className="sib-btn sib-btn--primary" disabled={!nomeScenario.trim()} onClick={usaComeBudget}>Salva e apri</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
