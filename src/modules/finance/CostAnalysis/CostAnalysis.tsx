import React, { useEffect, useMemo, useState } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line,
  ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts'
import { SelectField } from '../../../core/components/form'
import Pagination from '../../../core/components/Pagination'
import TruncatedText from '../../../core/components/TruncatedText'
import {
  ANIM, useBiPrint, BiPage, BiTreeFilter, DeltaBadge, BiVerticalTabs, ChartCard, ChartTooltip, KpiTile, barEndLabel,
  CHART, cursorProps, fmtAxisNum, fmtEur, fmtEurK, fmtPct, gridProps,
  reducedMotion, series, useFitRows, xAxisProps, yAxisProps,
} from '../../../core/bi'
import Tooltip from '../../../core/components/Tooltip'
import { apiFetchSibylla } from '../../../services/api'
import {
  FAMIGLIE_COSTO, buildFinance, computeCosti, type FamigliaCosto, type FinanceData,
} from '../_data/financeMock'
import { GERARCHIA_CENTRI, valoriCentri, type NodoCentro } from '../_data/centriCosto'
import './CostAnalysis.sass'
import { useStrutturaIdRevenue } from '../../../hooks/useStrutturaCorrente'

// ─── COST ANALYSIS ──────────────────────────────────────────────────────────────
//  Dove va il denaro e dove si può intervenire.
//    • fascia indicatori: costi totali, incidenza sui ricavi, costo del personale,
//      food cost, costo per camera occupata
//    • costi per mese per famiglia di spesa, con la vista "vs budget" e il dettaglio
//      voce per voce dietro i tab verticali
//    • costo per camera occupata separato in variabile e fisso: è la lettura che
//      spiega i mesi in perdita (i fissi si spalmano su poche camere)
//    • scostamento dal budget per famiglia: da quale voce nasce lo sforamento
//    • costi per centro di costo: quanto pesano sui ricavi del reparto che li genera
//  Modello condiviso in `finance/_data/financeMock` (le stesse voci del conto
//  economico di Finance overview: le due pagine non possono contraddirsi).

type Vista = 'composizione' | 'budget' | 'dettaglio'

export default function CostAnalysis({ navigate: _navigate }: { navigate: (p: string) => void }) {
  // Parte dalla struttura selezionata in alto e la segue.
  const [strutturaId, setStrutturaId] = useStrutturaIdRevenue()
  const [anno, setAnno] = useState(2026)
  const [vista, setVista] = useState<Vista>('composizione')
  const [spente, setSpente] = useState<string[]>([])
  const [pagina, setPagina] = useState(1)
  const [loading, setLoading] = useState(false)
  const [remoto, setRemoto] = useState<Partial<FinanceData> | null>(null)

  const mock = useMemo(() => buildFinance(anno, strutturaId), [anno, strutturaId])
  const data: FinanceData = useMemo(() => ({ ...mock, ...(remoto ?? {}) }), [mock, remoto])
  const kpi = useMemo(() => computeCosti(data), [data])
  // Anno precedente per il confronto LY delle card in testa (personale, food
  // cost, costo per camera non hanno una serie LY propria nel conto economico)
  const kpiLY = useMemo(() => computeCosti(buildFinance(anno - 1, strutturaId)), [anno, strutturaId])
  const mesiSpark = useMemo(() => data.mesi.map((m) => `${m.label} ${data.anno}`), [data])
  const varPct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0)

  useEffect(() => {
    let annullato = false
    setLoading(true)
    apiFetchSibylla<Partial<FinanceData>>('finance/GetContoEconomico', {
      method: 'POST',
      body: { strutturaId, anno },
    })
      .then((d) => { if (!annullato && d) setRemoto(d) })
      .catch(() => { if (!annullato) setRemoto(null) })
      .finally(() => { if (!annullato) setLoading(false) })
    return () => { annullato = true }
  }, [strutturaId, anno])

  useEffect(() => { setPagina(1) }, [strutturaId, anno])

  const still = reducedMotion()

  // Le famiglie spente restano nella legenda (in grigio): si tolgono dalle barre per
  // leggere meglio le altre, non si perde l'informazione che esistono.
  const accesa = (k: FamigliaCosto) => !spente.includes(k)
  const toggle = (k: string) => setSpente((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]))

  const legendaFamiglie = FAMIGLIE_COSTO.map((f, i) => ({
    key: f.key,
    name: f.breve,
    color: series(i),
    off: !accesa(f.key),
  }))

  const { rows: righePerPagina, ref: tabellaRef } = useFitRows({
    rowHeight: 28, headerHeight: 30, min: 3, max: 13,
  })
  const totPagine = Math.max(1, Math.ceil(kpi.voci.length / righePerPagina))
  const paginaCorrente = Math.min(pagina, totPagine)
  const righe = kpi.voci.slice((paginaCorrente - 1) * righePerPagina, paginaCorrente * righePerPagina)

  // Scala simmetrica intorno allo zero: sopra e sotto budget pesano visivamente
  // uguale, e il margine in più lascia spazio alle etichette agli estremi.
  const scalaEfficienza = useMemo(() => {
    const valori = kpi.perFamiglia.map((f) => f.effettoEfficienza)
    const estremo = Math.max(...valori.map((v) => Math.abs(v)), 1) * 1.55
    return [-estremo, estremo] as [number, number]
  }, [kpi])

  // ── Filtro a imbuto sui centri di costo (4 livelli, come Imposta centro di
  // costo). Senza scelta il grafico mostra le classi di spesa; con una o più
  // voci scelte, una serie per voce. Se si sceglie un gruppo E un suo
  // discendente, il gruppo mostra solo la parte non già mostrata dal figlio
  // («· altro»), così la pila resta il totale reale senza doppi conteggi.
  const [centri, setCentri] = useState<string[]>([])
  const alberoFiltro = useMemo(() => {
    const conv = (n: NodoCentro): { id: string; label: string; children?: any[] } => ({
      id: n.id, label: n.nome, children: n.figli?.map(conv),
    })
    return GERARCHIA_CENTRI.map(conv)
  }, [])
  const valCentri = useMemo(() => valoriCentri(data), [data])
  const serieCentri = useMemo(() => {
    if (!centri.length) return []
    const sel = new Set(centri)
    const nodi = new Map<string, NodoCentro>()
    const visita = (n: NodoCentro) => { nodi.set(n.id, n); n.figli?.forEach(visita) }
    GERARCHIA_CENTRI.forEach(visita)
    // Discendenti scelti più vicini (senza un altro scelto in mezzo)
    const coperti = (n: NodoCentro): string[] => (n.figli ?? []).flatMap((f) => (sel.has(f.id) ? [f.id] : coperti(f)))
    // Ordine dell'albero, non dell'ordine di clic
    const ordine: string[] = []
    const ord = (n: NodoCentro) => { ordine.push(n.id); n.figli?.forEach(ord) }
    GERARCHIA_CENTRI.forEach(ord)
    return ordine.filter((id) => sel.has(id)).map((id) => {
      const n = nodi.get(id)!
      const sotto = coperti(n)
      const v = (valCentri[id] ?? []).map((x, i) => x - sotto.reduce((acc, c) => acc + (valCentri[c]?.[i] ?? 0), 0))
      return { key: `cc_${id}`, label: sotto.length ? `${n.nome} · altro` : n.nome, valori: v }
    }).filter((x) => x.valori.some((v) => Math.abs(v) > 0.5))
  }, [centri, valCentri])
  const datiCentri = useMemo(() => kpi.perMese.map((m, i) => serieCentri.reduce<Record<string, any>>((acc, sr) => {
    acc[sr.key] = sr.valori[i]
    return acc
  }, { label: m.label })), [kpi, serieCentri])
  const conCentri = serieCentri.length > 0
  const nomiCentri = serieCentri.reduce<Record<string, string>>((acc, sr) => {
    acc[sr.key] = sr.label
    return acc
  }, {})
  const coloreCentro = (i: number) => series(i % 8)
  const legendaCentri = serieCentri.map((sr, i) => ({
    key: sr.key, name: sr.label, color: coloreCentro(i), off: spente.includes(sr.key),
  }))

  // Vista Budget: ogni mese diviso in parte entro budget, sforamento e
  // margine ancora disponibile (uno dei due è sempre zero)
  const budgetMesi = useMemo(() => kpi.perMese.map((m) => ({
    label: m.label,
    totale: m.totale,
    budget: m.budget,
    entro: Math.min(m.totale, m.budget),
    sforo: Math.max(0, m.totale - m.budget),
    margine: Math.max(0, m.budget - m.totale),
    scostPct: m.budget ? ((m.totale - m.budget) / m.budget) * 100 : 0,
  })), [kpi])
  const mesiSforati = budgetMesi.filter((m) => m.sforo > 0).length

  const nomeVista = vista === 'budget' ? 'contro budget' : vista === 'dettaglio' ? 'dettaglio' : 'per classe'
  const stampa = useBiPrint({
    title: `Costi per mese ${data.anno} · ${nomeVista}`,
    file: `cost-analysis-costi-${vista}-${data.anno}`,
  })

  const nomiFamiglie = FAMIGLIE_COSTO.reduce<Record<string, string>>((acc, f) => {
    acc[f.key] = f.label
    return acc
  }, {})

  return (
    <BiPage
      title="Cost analysis"
      subtitle={`Costi ${data.anno}: per natura della spesa, per camera occupata e contro il budget`}
      glossary={['costiFissi', 'costiVariabili', 'incidenzaPersonale', 'foodCost', 'costoPerCamera', 'scostamento', 'GOP', 'TY', 'LY', 'delta']}
      dataAt={data.aggiornatoAl}
      loading={loading}
      onRefresh={() => setRemoto(null)}
      gridClassName="ca__grid"
      toolbar={(
        <>
          <SelectField
            name="struttura" label="Struttura"
            value={strutturaId ?? ''}
            onChange={(e) => setStrutturaId(e.target.value ? Number(e.target.value) : null)}
            options={[
              { value: '', label: 'Tutte le strutture' },
              ...data.strutture.map((s) => ({ value: s.id, label: s.nome })),
            ]}
            className="ca__filter ca__filter--wide"
          />
          <SelectField
            name="anno" label="Anno" value={anno}
            onChange={(e) => setAnno(Number(e.target.value))}
            options={[2024, 2025, 2026].map((a) => ({ value: a, label: String(a) }))}
            className="ca__filter"
          />
          <span className="ca__note">
            <i className="fa-solid fa-scissors" aria-hidden="true" />
            Voce meno efficiente: {kpi.vocePeggiore?.label ?? '—'}
            {kpi.vocePeggiore && ` (${fmtEurK(kpi.vocePeggiore.effettoEfficienza)} a parità di volumi)`}
          </span>
        </>
      )}
    >
      {/* ── Indicatori ────────────────────────────────────────────────────── */}
      <div className="ca__kpis">
        <KpiTile
          label="Costi totali" icon="fa-scissors" slot={5} index={0}
          value={kpi.costi} format={(n) => fmtEurK(n)}
          delta={kpi.deltaCosti} invertDelta spark={kpi.sparkCosti} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpi.costiLY }}
          info={`Costi operativi dell'anno (diretti di reparto, indistribuiti, affitti e ammortamenti), a confronto con il ${data.anno - 1} (LY); un aumento è segnato in rosso. Passa col mouse sulla curva per il valore di ogni mese.`}
        />
        <KpiTile
          label="Incidenza sui ricavi" icon="fa-percent" slot={1} index={1}
          value={kpi.incidenza} format={(n) => fmtPct(n)}
          delta={kpi.incidenza - kpi.incidenzaLY} deltaSuffix=" pt"
          invertDelta spark={kpi.sparkIncidenza} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpi.incidenzaLY }}
          info={`Costi totali diviso ricavi totali: quanta parte del ricavo viene assorbita dalla gestione. La variazione è in punti percentuali sul ${data.anno - 1} (LY). Passa col mouse sulla curva per il valore di ogni mese.`}
        />
        <KpiTile
          label="Costo del personale" icon="fa-users" slot={2} index={2}
          value={kpi.incidenzaPersonale} format={(n) => fmtPct(n)}
          delta={kpi.incidenzaPersonale - kpiLY.incidenzaPersonale} deltaSuffix=" pt"
          invertDelta spark={kpi.sparkPersonale} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpiLY.incidenzaPersonale }}
          info={`Costo del personale di reparto e di amministrazione sui ricavi totali: nell'hotellerie è la prima voce di costo. Variazione in punti sul ${data.anno - 1} (LY). Passa col mouse sulla curva per il valore di ogni mese.`}
        />
        <KpiTile
          label="Food cost" icon="fa-utensils" slot={3} index={3}
          value={kpi.foodCostPct} format={(n) => fmtPct(n)}
          delta={kpi.foodCostPct - kpiLY.foodCostPct} deltaSuffix=" pt"
          invertDelta spark={kpi.sparkFood} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpiLY.foodCostPct }}
          info={`Materie prime food & beverage sui ricavi F&B (non sui ricavi totali): è l'indicatore con cui si giudica la marginalità della cucina. Variazione in punti sul ${data.anno - 1} (LY). Passa col mouse sulla curva per il valore di ogni mese.`}
        />
        <KpiTile
          label="Costo per camera" icon="fa-bed" slot={6} index={4}
          value={kpi.costoPerCamera} format={(n) => fmtEur(n, 0)}
          delta={varPct(kpi.costoPerCamera, kpiLY.costoPerCamera)}
          invertDelta spark={kpi.sparkPerCamera} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpiLY.costoPerCamera }}
          info={`Costi totali diviso camere occupate: quanto costa servire una camera, comprese le quote fisse. A confronto con il ${data.anno - 1} (LY). Passa col mouse sulla curva per il valore di ogni mese.`}
        />
      </div>

      {/* ── Costi per mese ───────────────────────────────────────────────── */}
      {/* Stampabile in tutte e tre le viste: pulsanti Stampa / PDF e tasto destro */}
      <div className="ca__main" ref={stampa.ref} onContextMenu={stampa.onContextMenu}>
      <ChartCard
        className="ca__main-card"
        index={0}
        title={`Costi per mese · ${data.anno}`}
        subtitle={vista === 'budget'
          ? 'Consuntivo contro budget, mese per mese'
          : conCentri && vista === 'composizione'
            ? 'Composizione per centro di costo scelto'
            : 'Composizione per classe di spesa'}
        badge={fmtEurK(kpi.costi)}
        actions={(
          <>
            {vista === 'composizione' && (
              <span className="bi-print__skip">
                <BiTreeFilter
                  nodes={alberoFiltro}
                  selected={centri}
                  onChange={(v) => { setCentri(v); setSpente([]) }}
                  title="Centri di costo"
                  levels={4}
                />
              </span>
            )}
            {stampa.buttons}
          </>
        )}
        legend={vista === 'composizione' ? (conCentri ? legendaCentri : legendaFamiglie) : vista === 'budget' ? [
          { key: 'totale', name: `Costo totale ${fmtEurK(kpi.costi)}`, color: series(0) },
          { key: 'sforo', name: 'Sforamento', color: CHART.bad },
          ...(budgetMesi.some((m) => m.margine > 0) ? [{ key: 'margine', name: 'Sotto budget', color: CHART.good }] : []),
          { key: 'budget', name: `Budget ${fmtEurK(kpi.budget)}`, color: CHART.forecast, dashed: true },
        ] : undefined}
        onLegendToggle={vista === 'composizione' ? toggle : undefined}
        // In vista Dettaglio niente piede: lo spazio serve alle righe della tabella
        rail={(
          <BiVerticalTabs
            tabs={[
              { id: 'composizione', label: 'Classi' },
              { id: 'budget', label: 'Budget' },
              { id: 'dettaglio', label: 'Dettaglio' },
            ]}
            active={vista}
            onChange={(id) => setVista(id as Vista)}
          />
        )}
        footer={vista === 'budget'
          ? (
            // Stato rispetto al budget: rosso se i costi lo sforano, verde se restano sotto
            <span className="ca__budget-foot">
          <Tooltip text={kpi.scostamento > 0
            ? `I costi superano il budget di ${fmtEur(kpi.scostamento, 0)} (${fmtPct(kpi.scostamentoPct, 1)}): consuntivo ${fmtEurK(kpi.costi)} contro ${fmtEurK(kpi.budget)}.`
            : `I costi sono sotto il budget di ${fmtEur(-kpi.scostamento, 0)} (${fmtPct(-kpi.scostamentoPct, 1)}): consuntivo ${fmtEurK(kpi.costi)} contro ${fmtEurK(kpi.budget)}.`}
          >
            <span className="ca__budget-stato">
              <DeltaBadge
                value={kpi.scostamentoPct}
                invert
                label={kpi.scostamento > 0
                  ? `Sforamento ${fmtEurK(kpi.scostamento)} · ${fmtPct(kpi.scostamentoPct, 1)}`
                  : `Sotto budget ${fmtEurK(-kpi.scostamento)} · ${fmtPct(-kpi.scostamentoPct, 1)}`}
              />
            </span>
          </Tooltip>
              <span>Budget sforato in {mesiSforati} mesi su {budgetMesi.length}, in gran parte per volumi venduti sopra il previsto.</span>
            </span>
          )
          : undefined}
      >
        {vista === 'composizione' && (
          <div className="ca__chart">
            <ResponsiveContainer width="100%" height="100%">
              {/* Barre impilate: l'altezza totale è il costo del mese, i segmenti
                  sono le famiglie di spesa nell'ordine fisso degli slot. */}
              <BarChart data={conCentri ? datiCentri : kpi.perMese} margin={{ top: 6, right: 8, left: -4, bottom: 0 }} barCategoryGap="18%">
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...xAxisProps} interval={0} />
                <YAxis {...yAxisProps} tickFormatter={fmtAxisNum} />
                <RTooltip
                  cursor={{ fill: 'transparent' }}
                  content={<ChartTooltip names={conCentri ? nomiCentri : nomiFamiglie} format={(v) => fmtEur(v, 0)} />}
                />
                {conCentri && serieCentri.map((sr, i) => (
                  !spente.includes(sr.key) ? (
                    <Bar
                      key={sr.key} dataKey={sr.key} stackId="centri" fill={coloreCentro(i)} maxBarSize={34}
                      isAnimationActive={!still} animationBegin={ANIM.begin(i)}
                      animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                    />
                  ) : null
                ))}
                {!conCentri && FAMIGLIE_COSTO.map((f, i) => (
                  accesa(f.key) ? (
                    <Bar
                      key={f.key} dataKey={f.key} stackId="costi" fill={series(i)} maxBarSize={34}
                      isAnimationActive={!still} animationBegin={ANIM.begin(i)}
                      animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                    />
                  ) : null
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {vista === 'budget' && (
          <div className="ca__chart">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={budgetMesi} margin={{ top: 18, right: 8, left: -4, bottom: 0 }} barCategoryGap="24%">
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...xAxisProps} interval={0} />
                <YAxis {...yAxisProps} tickFormatter={fmtAxisNum} />
                <RTooltip
                  cursor={{ fill: 'transparent' }}
                  content={({ active, payload, label }: any) => {
                    const m = payload?.[0]?.payload
                    if (!active || !m) return null
                    return (
                      <ChartTooltip
                        active
                        label={label}
                        payload={[
                          { dataKey: 'totale', name: 'Costo totale', value: m.totale, color: series(0) },
                          { dataKey: 'budget', name: 'Budget', value: m.budget, color: CHART.forecast },
                        ]}
                        format={(v) => fmtEur(v, 0)}
                        footer={m.sforo > 0
                          ? `Sforamento ${fmtEur(m.sforo, 0)} (${fmtPct(m.scostPct, 1)})`
                          : `Sotto budget di ${fmtEur(m.margine, 0)} (${fmtPct(-m.scostPct, 1)})`}
                      />
                    )
                  }}
                />
                {/* Barra = costo del mese. Fino al budget nel colore della serie,
                    la parte che lo sfora in rosso; se il mese resta sotto, lo
                    spazio ancora disponibile fino al budget è verde tenue. In
                    cima, lo scostamento del mese in % (rosso / verde). */}
                <Bar
                  dataKey="entro" stackId="b" fill={series(0)} maxBarSize={30}
                  isAnimationActive={!still}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />
                <Bar
                  dataKey="sforo" stackId="b" fill={CHART.bad} maxBarSize={30}
                  isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />
                <Bar
                  dataKey="margine" stackId="b" fill={CHART.good} fillOpacity={0.28}
                  stroke={CHART.good} strokeOpacity={0.6} strokeDasharray="3 2" maxBarSize={30}
                  isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />
                {/* Linea invisibile in cima alle barre: porta solo lo scostamento % */}
                <Line
                  dataKey="totale" stroke="none" dot={false} activeDot={false}
                  isAnimationActive={false} legendType="none"
                >
                    <LabelList
                    dataKey="scostPct"
                    position="top"
                    content={({ x, y, width, value }: any) => (
                      <text
                        x={Number(x) + Number(width) / 2} y={Number(y) - 5}
                        textAnchor="middle" fontSize={10} fontWeight={700}
                        fill={value > 0 ? CHART.bad : CHART.good}
                      >
                        {`${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`}
                      </text>
                    )}
                  />
                </Line>
                <Line
                  type="monotone" dataKey="budget" stroke={CHART.forecast} strokeWidth={2}
                  strokeDasharray="5 3" dot={false}
                  isAnimationActive={!still} animationBegin={ANIM.begin(2)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        {vista === 'dettaglio' && (
          <div className="ca__detail">
            <div className="sib-table-wrap ca__detail-table" ref={tabellaRef}>
              <table className="sib-table">
                {/* Larghezze in percentuale: la tabella non scrolla mai in orizzontale */}
                <colgroup>
                  <col className="ca__col-voce" />
                  <col className="ca__col-fam" />
                  <col className="ca__col-num" />
                  <col className="ca__col-num" />
                  <col className="ca__col-num" />
                  <col className="ca__col-num" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Voce di costo</th>
                    <th>Classe</th>
                    <th className="ca__num">Consuntivo</th>
                    <th className="ca__num">Budget</th>
                    <th className="ca__num">Efficienza</th>
                    <th className="ca__num">Su ricavi</th>
                  </tr>
                </thead>
                <tbody>
                  {righe.map((v) => (
                    <tr key={v.key}>
                      <td><TruncatedText text={v.label} /></td>
                      <td>
                        <TruncatedText text={FAMIGLIE_COSTO.find((f) => f.key === v.famiglia)?.breve ?? '—'} />
                      </td>
                      <td className="ca__num">{fmtEur(v.valore, 0)}</td>
                      <td className="ca__num">{fmtEur(v.budget, 0)}</td>
                      {/* L'efficienza è la parte governabile: qui il colore di stato
                          ha un significato, sullo scostamento lordo no. */}
                      <td className={`ca__num ${v.effettoEfficienza > 0 ? 'ca__over' : 'ca__under'}`}>
                        {fmtEur(v.effettoEfficienza, 0)}
                      </td>
                      <td className="ca__num">{fmtPct(v.incidenza)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ca__pager">
              <Pagination page={paginaCorrente} totalPages={totPagine} onPageChange={setPagina} />
            </div>
          </div>
        )}
      </ChartCard>
      </div>
      {stampa.menu}

      {/* ── Costo per camera occupata ────────────────────────────────────── */}
      <ChartCard
        className="ca__cam"
        index={1}
        title="Costo per camera occupata"
        subtitle="Quanto pesa la parte fissa nei mesi vuoti"
        legend={[
          { key: 'var', name: 'Variabile', color: series(4) },
          { key: 'fis', name: 'Fisso', color: series(0) },
        ]}
        footer={`Costi fissi ${fmtPct(kpi.fissiPct, 0)} del totale: nei mesi vuoti si spalmano su meno camere. Media dell'anno ${fmtEur(kpi.costoPerCamera, 0)}.`}
      >
        <div className="ca__chart">
          <ResponsiveContainer width="100%" height="100%">
            {/* Aree impilate: la somma è il costo pieno di una camera occupata */}
            <AreaChart data={kpi.perMese} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...xAxisProps} interval={0} />
              <YAxis
                {...yAxisProps} tickFormatter={fmtAxisNum} width={40}
                domain={[0, 'auto']} tickCount={5}
              />
              <RTooltip
                cursor={cursorProps}
                content={(
                  <ChartTooltip
                    names={{ perCameraVariabile: 'Variabile', perCameraFisso: 'Fisso' }}
                    format={(v) => fmtEur(v, 0)}
                  />
                )}
              />
              <Area
                type="monotone" dataKey="perCameraVariabile" stackId="cam"
                stroke={series(4)} strokeWidth={1.8} fill={series(4)} fillOpacity={0.24}
                isAnimationActive={!still}
                animationDuration={ANIM.duration} animationEasing={ANIM.easing}
              />
              <Area
                type="monotone" dataKey="perCameraFisso" stackId="cam"
                stroke={series(0)} strokeWidth={1.8} fill={series(0)} fillOpacity={0.24}
                isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                animationDuration={ANIM.duration} animationEasing={ANIM.easing}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* ── Scostamento dal budget ───────────────────────────────────────── */}
      <ChartCard
        className="ca__scost"
        index={2}
        title="Efficienza rispetto al budget"
        subtitle="Scostamento a parità di volumi venduti, classe per classe"
        badge={fmtEurK(kpi.effettoEfficienza)}
        footer={`Scostamento totale ${fmtEurK(kpi.scostamento)}: ${fmtEurK(kpi.effettoVolume)} da volumi, ${fmtEurK(kpi.effettoEfficienza)} da efficienza.`}
      >
        <div className="ca__chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={kpi.perFamiglia} layout="vertical"
              margin={{ top: 2, right: 4, left: 0, bottom: 0 }} barCategoryGap="26%"
            >
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" hide domain={scalaEfficienza} />
              <YAxis
                type="category" dataKey="sigla" {...yAxisProps} width={88} interval={0}
                tick={{ fontSize: 10, fill: CHART.ink }}
              />
              <RTooltip
                cursor={{ fill: 'transparent' }}
                content={<ChartTooltip names={{ effettoEfficienza: 'Efficienza' }} format={(v) => fmtEur(v, 0)} />}
              />
              {/* Lo zero è il budget riparametrato sui volumi effettivi: la barra
                  dice se, a parità di camere vendute, si è speso più o meno. */}
              <ReferenceLine x={0} stroke={CHART.axis} />
              <Bar
                dataKey="effettoEfficienza" radius={[0, 3, 3, 0]} maxBarSize={16}
                isAnimationActive={!still}
                animationDuration={ANIM.duration} animationEasing={ANIM.easing}
              >
                {kpi.perFamiglia.map((f) => (
                  <Cell key={f.key} fill={f.effettoEfficienza > 0 ? CHART.bad : CHART.good} />
                ))}
                <LabelList dataKey="effettoEfficienza" content={barEndLabel()} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* ── Centri di costo ──────────────────────────────────────────────── */}
      <ChartCard
        className="ca__centri"
        index={3}
        title="Per centro di costo"
        subtitle="Quanto pesano sui ricavi che il reparto genera"
      >
        <ul className="ca__reparti">
          {kpi.centri.map((c) => (
            <li className="ca__reparto" key={c.key}>
              <span className="ca__reparto-top">
                <TruncatedText text={c.label} className="ca__reparto-lbl" />
                <span className="ca__reparto-val">{fmtEurK(c.valore)}</span>
                <span className="ca__reparto-pct">{fmtPct(c.incidenza, 0)}</span>
              </span>
              {/* Barra = incidenza del costo sui ricavi del centro: oltre il 100%
                  il reparto costa più di quanto porta. */}
              <span className="ca__reparto-bar">
                <span
                  className="ca__reparto-fill"
                  /* --w = incidenza sui ricavi del centro (valore runtime) */
                  style={{ ['--w' as any]: `${Math.max(0, Math.min(100, c.incidenza))}%` }}
                />
              </span>
              <span className="ca__reparto-meta">
                ricavi {fmtEurK(c.ricavi)} · {fmtPct(c.quota, 0)} dei costi totali
              </span>
            </li>
          ))}
        </ul>
      </ChartCard>
    </BiPage>
  )
}
