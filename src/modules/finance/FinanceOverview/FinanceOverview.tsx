import React, { useEffect, useMemo, useRef, useState } from 'react'
import html2canvas from 'html2canvas'
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart,
  ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts'
import { CheckboxField, SelectField } from '../../../core/components/form'
import VistaSwitch, { type VistaOpzione } from '../../../core/components/VistaSwitch'
import Tooltip from '../../../core/components/Tooltip'
import Pagination from '../../../core/components/Pagination'
import ColFilters from '../../../core/components/ColFilters'
import {
  ANIM, BiBarTree, BiLegend, BiPage, foglieDi, type BiBarTreeRoot, BiVerticalTabs, ChartCard, ChartTooltip, DeltaBadge, KpiTile, barEndLabel,
  CHART, cursorProps, fmtAxisNum, fmtDelta, fmtEur, fmtEurK, fmtPct, gridProps,
  reducedMotion, series, useFitRows, xAxisProps, yAxisProps,
} from '../../../core/bi'
import { apiFetchSibylla } from '../../../services/api'
import {
  buildFinance, computeBep, computeFinanceKpi, type FinanceData,
} from '../_data/financeMock'
import { exportElementToPdf } from '../../sales/booking/GrigliaDisponibilita/exportGriglia'
import './FinanceOverview.sass'
import { useStrutturaIdRevenue } from '../../../hooks/useStrutturaCorrente'

// ─── FINANCE OVERVIEW ───────────────────────────────────────────────────────────
//  Il conto economico della gestione, in una schermata:
//    • fascia indicatori: ricavi e costi (con confronto anno precedente), MOL, marginalità, GOPPAR
//    • ricavi, costi e margine mese per mese (+ vista Dettaglio tabellare)
//    • margine per reparto in impostazione USALI: dove si guadagna davvero
//    • costi per natura: dove va il denaro
//    • struttura dei costi fissa/variabile: quanto la gestione è rigida
//  Le pagine di approfondimento (pareggio, cassa, simulazioni) sono raggiungibili
//  dai pulsanti in testata.

const COLLEGAMENTI: { page: string; label: string; icon: string }[] = [
  { page: 'break-even', label: 'Punto di pareggio', icon: 'fa-scale-balanced' },
  { page: 'cashflow', label: 'Flussi di cassa', icon: 'fa-money-bill-transfer' },
  { page: 'wif-analysis', label: 'Simulazione scenari', icon: 'fa-sliders' },
  { page: 'cost-analysis', label: 'Analisi dei costi', icon: 'fa-scissors' },
]

export default function FinanceOverview({ navigate }: { navigate: (p: string) => void }) {
  // Parte dalla struttura selezionata in alto e la segue.
  const [strutturaId, setStrutturaId] = useStrutturaIdRevenue()
  const [anno, setAnno] = useState(2026)
  const [vista, setVista] = useState<'trend' | 'dettaglio'>('trend')
  const [pagina, setPagina] = useState(1)
  const [loading, setLoading] = useState(false)
  const [remoto, setRemoto] = useState<Partial<FinanceData> | null>(null)

  const mock = useMemo(() => buildFinance(anno, strutturaId), [anno, strutturaId])
  const data: FinanceData = useMemo(() => ({ ...mock, ...(remoto ?? {}) }), [mock, remoto])
  const kpi = useMemo(() => computeFinanceKpi(data), [data])
  // Mesi delle curve nelle card (con l'anno, per il valore sotto il mouse)
  const mesiSpark = useMemo(() => kpi.sparkMesi.map((m) => `${m} ${data.anno}`), [kpi, data.anno])
  const bep = useMemo(() => computeBep(data.mesi), [data])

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

  // Grafico mensile: anno selezionato o anno precedente (interruttore come in
  // Cabina di controllo). Le serie LY hanno gli stessi nomi, così barre, linea e
  // tooltip restano identici e cambia solo il dato.
  const [periodo, setPeriodo] = useState<'ty' | 'ly'>('ty')
  const annoGrafico = periodo === 'ly' ? data.anno - 1 : data.anno
  const periodi: VistaOpzione<'ty' | 'ly'>[] = [
    { value: 'ty', label: String(data.anno), icon: 'fa-calendar' },
    { value: 'ly', label: String(data.anno - 1), icon: 'fa-clock-rotate-left' },
  ]
  // Voci di ricavo e di costo scelte nel box «Margine per reparto»: il grafico
  // principale somma SOLO quelle. Albero (costi sopra, ricavi sotto): Costi → reparto
  // (o indistribuiti) → singole voci di costo; Ricavi → reparti.
  const albero = useMemo<BiBarTreeRoot[]>(() => {
    const somma = (f: (m: (typeof data.mesi)[number]) => number) => data.mesi.reduce((acc, m) => acc + f(m), 0)
    const voci = data.mesi[0]?.costi ?? []
    const gruppi: { key: string; label: string }[] = [
      { key: 'camere', label: 'Camere' },
      { key: 'fb', label: 'Food & Beverage' },
      { key: 'altri', label: 'Altri servizi' },
      { key: 'ind', label: 'Indistribuiti' },
    ]
    return [
      {
        id: 'costi', label: 'Costi', color: series(5), icon: 'fa-scissors',
        children: gruppi
          .map((g) => ({
            id: `g:${g.key}`,
            label: g.label,
            children: voci
              .filter((v) => (v.reparto ?? 'ind') === g.key)
              .map((v) => ({
                id: `c:${v.key}`,
                label: v.label,
                value: somma((m) => m.costi.find((c) => c.key === v.key)?.valore ?? 0),
              })),
          }))
          .filter((g) => g.children.length),
      },
      {
        id: 'ricavi', label: 'Ricavi', color: series(0), icon: 'fa-sack-dollar',
        children: [
          { id: 'r:camere', label: 'Camere', value: somma((m) => m.ricaviCamere) },
          { id: 'r:fb', label: 'Food & Beverage', value: somma((m) => m.ricaviFb) },
          { id: 'r:altri', label: 'Altri ricavi', value: somma((m) => m.ricaviAltri) },
        ],
      },
    ]
  }, [data])
  const tutteLeVoci = useMemo(() => albero.flatMap(foglieDi), [albero])
  const [voci, setVoci] = useState<Set<string>>(() => new Set<string>())
  // All'avvio (e se cambia l'insieme delle voci) tutto acceso
  const firmaVoci = tutteLeVoci.join('|')
  useEffect(() => { setVoci(new Set(tutteLeVoci)) }, [firmaVoci]) // eslint-disable-line react-hooks/exhaustive-deps
  const selezioneParziale = voci.size > 0 && tutteLeVoci.some((id) => !voci.has(id))

  const mesiGrafico = useMemo(() => data.mesi.map((m) => {
    const ricSel = (voci.has('r:camere') ? m.ricaviCamere : 0)
      + (voci.has('r:fb') ? m.ricaviFb : 0)
      + (voci.has('r:altri') ? m.ricaviAltri : 0)
    const cosSel = m.costi.reduce((acc, c) => acc + (voci.has(`c:${c.key}`) ? c.valore : 0), 0)
    // L'anno precedente non ha il dettaglio per voce: si applica la stessa quota
    const qR = m.ricaviTotali ? ricSel / m.ricaviTotali : 0
    const qC = m.costiTotali ? cosSel / m.costiTotali : 0
    const ricLY = m.ricaviLY * qR
    const cosLY = (m.ricaviLY - m.gopLY) * qC
    return periodo === 'ty'
      ? {
        ...m,
        ricaviTotali: ricSel,
        costiTotali: cosSel,
        gop: ricSel - cosSel,
        // Andamento dell'anno precedente, tratteggiato sopra le barre
        ricaviLYT: ricLY,
        costiLYT: cosLY,
        gopLYT: ricLY - cosLY,
      }
      : { ...m, ricaviTotali: ricLY, costiTotali: cosLY, gop: ricLY - cosLY }
  }), [data, periodo, voci])
  const molGrafico = mesiGrafico.reduce((acc, m) => acc + m.gop, 0)
  const ricGrafico = mesiGrafico.reduce((acc, m) => acc + m.ricaviTotali, 0)

  // Serie accese nel grafico principale (caselle sopra il grafico)
  const [serie, setSerie] = useState({ ric: true, cos: true, gop: true, ly: true })
  const flip = (k: keyof typeof serie) => setSerie((s) => ({ ...s, [k]: !s[k] }))
  const trendLY = serie.ly && periodo === 'ty'

  // Costi per struttura: il totale dei costi dell'anno di ogni struttura, dal
  // più alto. La struttura scelta in alto resta evidenziata, le altre sfumano.
  const costiStrutture = useMemo(
    () => data.strutture
      .map((st) => ({
        id: st.id,
        label: st.nome,
        valore: buildFinance(anno, st.id).mesi.reduce((acc, m) => acc + m.costiTotali, 0),
      }))
      .sort((x, y) => y.valore - x.valore),
    [data.strutture, anno],
  )
  // Filtro a imbuto: strutture scelte (nessuna scelta = tutte)
  const [filtroStr, setFiltroStr] = useState<string[]>([])
  const [filtroOpen, setFiltroOpen] = useState<string | null>(null)
  const costiStruttureVis = filtroStr.length
    ? costiStrutture.filter((c) => filtroStr.includes(c.label))
    : costiStrutture
  const costiStruttureTot = costiStruttureVis.reduce((acc, c) => acc + c.valore, 0)

  // Menu del tasto destro sul grafico principale: stampa o PDF della card
  const mainRef = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => {
    if (!menu) return
    const chiudi = () => setMenu(null)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') chiudi() }
    window.addEventListener('click', chiudi)
    window.addEventListener('scroll', chiudi, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('click', chiudi)
      window.removeEventListener('scroll', chiudi, true)
      window.removeEventListener('keydown', esc)
    }
  }, [menu])
  const titoloStampa = `Ricavi, costi e margine ${annoGrafico}`
  async function stampaGrafico() {
    setMenu(null)
    const el = mainRef.current
    if (!el) return
    const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' })
    const frame = document.createElement('iframe')
    frame.className = 'fo__print-frame'
    document.body.appendChild(frame)
    const doc = frame.contentDocument
    if (!doc) { frame.remove(); return }
    doc.open()
    doc.write(`<!DOCTYPE html><html><head><title>${titoloStampa}</title><style>@page{size:A4 landscape;margin:12mm}body{margin:0}img{width:100%;height:auto}</style></head><body><img src="${canvas.toDataURL('image/png')}"/></body></html>`)
    doc.close()
    const img = doc.querySelector('img')
    const vai = () => {
      frame.contentWindow?.focus()
      frame.contentWindow?.print()
      setTimeout(() => frame.remove(), 1000)
    }
    if (img && !img.complete) img.onload = vai
    else vai()
  }
  function pdfGrafico() {
    setMenu(null)
    exportElementToPdf(mainRef.current, `finance-overview-ricavi-costi-${annoGrafico}.pdf`, titoloStampa)
  }

  // Card MOL: quota del MOL sui ricavi, anno selezionato e anno precedente
  const molPctLY = kpi.ricaviLY ? (kpi.gopLY / kpi.ricaviLY) * 100 : 0
  // L'anello esterno divide i ricavi in MOL + due famiglie di costo, scelte con
  // le etichette: fissi/variabili oppure diretti/indiretti.
  const [vistaCosti, setVistaCosti] = useState<'fv' | 'di'>('fv')
  const vistaCostiOpz: VistaOpzione<'fv' | 'di'>[] = [
    { value: 'fv', label: 'Fissi / Var.', icon: 'fa-lock' },
    { value: 'di', label: 'Dir. / Ind.', icon: 'fa-sitemap' },
  ]
  const costiDiretti = data.mesi.reduce((acc, m) => acc + m.costiDiretti, 0)
  const molTY = useMemo(() => (vistaCosti === 'fv'
    ? [
      { label: 'MOL', valore: Math.max(0, kpi.gop), color: series(4) },
      { label: 'Costi fissi', valore: kpi.costiFissi, color: series(0) },
      { label: 'Costi variabili', valore: kpi.costiVariabili, color: series(2) },
    ]
    : [
      { label: 'MOL', valore: Math.max(0, kpi.gop), color: series(4) },
      { label: 'Costi diretti', valore: costiDiretti, color: series(0) },
      { label: 'Costi indiretti', valore: Math.max(0, kpi.costi - costiDiretti), color: series(2) },
    ]), [kpi, vistaCosti, costiDiretti])

  const { rows: righePerPagina, ref: tabellaRef } = useFitRows({
    rowHeight: 30, headerHeight: 32, min: 4, max: 14,
  })
  const totPagine = Math.max(1, Math.ceil(data.mesi.length / righePerPagina))
  const paginaCorrente = Math.min(pagina, totPagine)
  const righe = data.mesi.slice((paginaCorrente - 1) * righePerPagina, paginaCorrente * righePerPagina)

  return (
    <BiPage
      title="Finance overview"
      subtitle={`Conto economico ${data.anno}: ricavi, costi, margine per reparto e struttura dei costi`}
      glossary={['MOL', 'GOPPAR', 'TRevPAR', 'TY', 'LY', 'delta', 'ADR', 'RevPAR', 'occupazione']}
      dataAt={data.aggiornatoAl}
      loading={loading}
      onRefresh={() => setRemoto(null)}
      gridClassName="fo__grid"
      actions={(
        <span className="fo__links">
          {COLLEGAMENTI.map((c) => (
            <Tooltip key={c.page} text={c.label}>
              <button
                type="button"
                className="sib-btn sib-btn--icon fo__link"
                onClick={() => navigate(c.page)}
                aria-label={c.label}
              >
                <i className={`fa-regular ${c.icon}`} aria-hidden="true" />
              </button>
            </Tooltip>
          ))}
        </span>
      )}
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
            className="fo__filter fo__filter--wide"
          />
          <SelectField
            name="anno" label="Anno" value={anno}
            onChange={(e) => setAnno(Number(e.target.value))}
            options={[2024, 2025, 2026].map((a) => ({ value: a, label: String(a) }))}
            className="fo__filter"
          />
          <span className="fo__note">
            <i className="fa-solid fa-scale-balanced" aria-hidden="true" />
            Pareggio a {fmtPct(bep.occBep, 0)} di occupazione · margine di sicurezza {fmtPct(bep.margineSicurezza, 0)}
          </span>
        </>
      )}
    >
      {/* ── Indicatori ────────────────────────────────────────────────────── */}
      <div className="fo__kpis">
        <KpiTile
          label="Ricavi totali" icon="fa-sack-dollar" slot={0} index={0}
          value={kpi.ricavi} format={(n) => fmtEurK(n)}
          delta={kpi.deltaRicavi} spark={kpi.sparkRicavi} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpi.ricaviLY }}
          onClick={() => navigate('sales-overview')} clickHint="Sales overview"
          info={`Ricavi di tutti i reparti (camere, food & beverage, altri servizi) nell'anno selezionato, a confronto con il ${data.anno - 1}: LY è il totale dell'anno precedente e la variazione è calcolata su quello. La curva è l'andamento mese per mese: passaci sopra col mouse per leggere il valore di ogni mese. Clic sul riquadro per aprire Sales overview.`}
        />
        <KpiTile
          label="Costi totali" icon="fa-scissors" slot={5} index={1}
          value={kpi.costi} format={(n) => fmtEurK(n)}
          delta={kpi.deltaCosti} invertDelta spark={kpi.sparkCosti} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpi.costiLY }}
          onClick={() => navigate('cost-analysis')} clickHint="Cost analysis"
          info={`Costi diretti di reparto più i costi indistribuiti (amministrazione, marketing, energia, struttura), a confronto con il ${data.anno - 1}: LY è il totale dell'anno precedente; un aumento dei costi è segnato in rosso. Passa col mouse sulla curva per il valore di ogni mese. Clic sul riquadro per aprire Cost analysis.`}
        />
        <KpiTile
          label="MOL" icon="fa-chart-pie" slot={4} index={2}
          value={kpi.gop} format={(n) => fmtEurK(n)}
          delta={kpi.deltaGop} spark={kpi.sparkGop} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpi.gopLY }}
          info={`Margine operativo lordo: ricavi totali meno tutti i costi operativi, a confronto con il ${data.anno - 1} (LY). Passa col mouse sulla curva per il valore di ogni mese.`}
        />
        <KpiTile
          label="Marginalità" icon="fa-percent" slot={3} index={3}
          value={kpi.gopPct} format={(n) => fmtPct(n)}
          delta={kpi.deltaGopPct} deltaSuffix=" pt" spark={kpi.sparkGopPct} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpi.gopPctLY }}
          info={`MOL diviso ricavi totali: quanta parte del ricavo resta dopo i costi operativi. La variazione è in punti percentuali sul ${data.anno - 1} (LY). Passa col mouse sulla curva per la marginalità di ogni mese.`}
        />
        <KpiTile
          label="GOPPAR" icon="fa-bed" slot={6} index={4}
          value={kpi.goppar} format={(n) => fmtEur(n, 0)}
          delta={kpi.deltaGoppar} spark={kpi.sparkGoppar} sparkLabels={mesiSpark}
          sparkVariant="background"
          compare={{ label: 'LY', value: kpi.gopparLY }}
          info={`MOL per camera disponibile: il margine misurato sulla capacità della struttura, a confronto con il ${data.anno - 1} (LY, a parità di camere). Passa col mouse sulla curva per il valore di ogni mese.`}
        />
      </div>

      {/* ── Ricavi, costi e margine per mese ──────────────────────────────── */}
      {/* Tasto destro sulla card: Stampa / Salva PDF del grafico */}
      <div
        className="fo__main"
        ref={mainRef}
        onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }) }}
      >
      <ChartCard
        className="fo__main-card"
        index={0}
        title={`Ricavi, costi e margine · ${annoGrafico}`}
        subtitle={`${periodo === 'ly' ? 'Anno precedente, mese per mese' : 'Mese per mese, con il margine operativo lordo'}${selezioneParziale ? ' · voci scelte' : ''}`}
        badge={fmtEurK(molGrafico)}
        actions={vista === 'trend' ? (
          <VistaSwitch
            value={periodo}
            options={periodi}
            onChange={setPeriodo}
            ariaLabel="Anno mostrato nel grafico"
          />
        ) : undefined}
        legend={[
          { key: 'cos', name: 'Costi', color: series(5), off: !serie.cos },
          { key: 'ric', name: 'Ricavi', color: series(0), off: !serie.ric },
          { key: 'gop', name: 'MOL', color: series(4), off: !serie.gop },
          ...(trendLY ? [{ key: 'ly', name: `${data.anno - 1}`, color: CHART.inkMuted, dashed: true }] : []),
        ]}
        rail={(
          <BiVerticalTabs
            tabs={[
              { id: 'trend', label: 'Andamento' },
              { id: 'dettaglio', label: 'Dettaglio' },
            ]}
            active={vista}
            onChange={(id) => setVista(id as 'trend' | 'dettaglio')}
          />
        )}
      >
        {vista === 'trend' ? (
          <div className="fo__trend">
          <div className="fo__serie" role="group" aria-label="Serie mostrate nel grafico">
            <CheckboxField name="fo-cos" label="Costi" checked={serie.cos} onChange={() => flip('cos')} />
            <CheckboxField name="fo-ric" label="Ricavi" checked={serie.ric} onChange={() => flip('ric')} />
            <CheckboxField name="fo-gop" label="MOL" checked={serie.gop} onChange={() => flip('gop')} />
            <CheckboxField
              name="fo-ly" label={`Trend ${data.anno - 1}`}
              checked={trendLY} disabled={periodo === 'ly'} onChange={() => flip('ly')}
            />
          </div>
          <div className="fo__chart">
            <ResponsiveContainer width="100%" height="100%">
              {/* Un solo asse dei valori: ricavi, costi e MOL sono tutti in € */}
              <ComposedChart data={mesiGrafico} margin={{ top: 6, right: 8, left: -4, bottom: 0 }} barGap={2}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...xAxisProps} interval={0} />
                <YAxis {...yAxisProps} tickFormatter={fmtAxisNum} />
                <RTooltip
                  cursor={cursorProps}
                  content={(
                    <ChartTooltip
                      names={{ ricaviTotali: 'Ricavi', costiTotali: 'Costi', gop: 'MOL', ricaviLYT: `Ricavi ${data.anno - 1}`, costiLYT: `Costi ${data.anno - 1}`, gopLYT: `MOL ${data.anno - 1}` }}
                      format={(v) => fmtEur(v, 0)}
                    />
                  )}
                />
                {serie.ric && <Bar
                  dataKey="ricaviTotali" fill={series(0)} radius={[4, 4, 0, 0]} maxBarSize={18}
                  isAnimationActive={!still} animationBegin={ANIM.begin(0)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />}
                {serie.cos && <Bar
                  dataKey="costiTotali" fill={series(5)} radius={[4, 4, 0, 0]} maxBarSize={18}
                  isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />}
                {serie.gop && <Line
                  type="monotone" dataKey="gop" stroke={series(4)} strokeWidth={2.4}
                  dot={{ r: 2.5, strokeWidth: 0 }}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: CHART.surface }}
                  isAnimationActive={!still} animationBegin={ANIM.begin(2)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />}
                {/* Trend dell'anno precedente: stessa tinta della serie, tratteggiato */}
                {trendLY && serie.ric && (
                  <Line type="monotone" dataKey="ricaviLYT" stroke={series(0)} strokeWidth={1.6}
                    strokeDasharray="5 4" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
                )}
                {trendLY && serie.cos && (
                  <Line type="monotone" dataKey="costiLYT" stroke={series(5)} strokeWidth={1.6}
                    strokeDasharray="5 4" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
                )}
                {trendLY && serie.gop && (
                  <Line type="monotone" dataKey="gopLYT" stroke={series(4)} strokeWidth={1.6}
                    strokeDasharray="5 4" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          </div>
        ) : (
          <div className="fo__detail">
            <div className="sib-table-wrap fo__detail-table" ref={tabellaRef}>
              <table className="sib-table">
                <thead>
                  <tr>
                    <th>Mese</th>
                    <th className="fo__num">Ricavi</th>
                    <th className="fo__num">Costi</th>
                    <th className="fo__num">MOL</th>
                    <th className="fo__num">Marginalità</th>
                    <th className="fo__num">GOPPAR</th>
                    <th className="fo__num">Cassa</th>
                    <th className="fo__num">vs LY</th>
                  </tr>
                </thead>
                <tbody>
                  {righe.map((m) => (
                    <tr key={m.mese}>
                      <td>
                        {m.label}
                        {!m.consuntivo && <span className="fo__tag">previsione</span>}
                      </td>
                      <td className="fo__num">{fmtEur(m.ricaviTotali, 0)}</td>
                      <td className="fo__num">{fmtEur(m.costiTotali, 0)}</td>
                      <td className="fo__num">{fmtEur(m.gop, 0)}</td>
                      <td className="fo__num">{fmtPct(m.gopPct)}</td>
                      <td className="fo__num">{fmtEur(m.goppar, 0)}</td>
                      <td className="fo__num">{fmtEur(m.cassa, 0)}</td>
                      <td className="fo__num">
                        <DeltaBadge value={m.ricaviLY ? ((m.ricaviTotali - m.ricaviLY) / m.ricaviLY) * 100 : 0} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="fo__pager">
              <Pagination page={paginaCorrente} totalPages={totPagine} onPageChange={setPagina} />
            </div>
          </div>
        )}
      </ChartCard>
      </div>

      {menu && (
        <div
          className="fo__menu" role="menu" aria-label="Grafico"
          /* --mx/--my = posizione del clic destro (valori runtime) */
          style={{ ['--mx' as any]: `${menu.x}px`, ['--my' as any]: `${menu.y}px` }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" role="menuitem" className="fo__menu-item" onClick={stampaGrafico}>
            <i className="fa-solid fa-print" aria-hidden="true" />Stampa grafico
          </button>
          <button type="button" role="menuitem" className="fo__menu-item" onClick={pdfGrafico}>
            <i className="fa-regular fa-file-pdf" aria-hidden="true" />Salva come PDF
          </button>
        </div>
      )}

      {/* ── Margine per reparto: voci del grafico principale ─────────────── */}
      <ChartCard
        className="fo__rep"
        index={1}
        title="Margine per reparto"
        subtitle="Clic su una voce per includerla o escluderla dal grafico"
        actions={selezioneParziale ? (
          <button type="button" className="sib-btn sib-btn--ghost fo__rep-reset" onClick={() => setVoci(new Set(tutteLeVoci))}>
            <i className="fa-solid fa-rotate-left" aria-hidden="true" />Tutto
          </button>
        ) : undefined}
        footer={`MOL ${selezioneParziale ? 'della selezione' : periodo === 'ly' ? String(data.anno - 1) : String(data.anno)}: ${fmtEurK(molGrafico)} · ${fmtPct(ricGrafico ? (molGrafico / ricGrafico) * 100 : 0, 0)} dei ricavi`}
      >
        <div className="fo__rep-tree">
          <BiBarTree
            roots={albero}
            selected={voci}
            onChange={setVoci}
            format={fmtEurK}
          />
        </div>
      </ChartCard>

      {/* ── Costi per struttura ───────────────────────────────────────────── */}
      <ChartCard
        className="fo__cos"
        index={2}
        title="Costi per struttura"
        subtitle={`Costi totali ${data.anno} di ogni struttura`}
        actions={(
          <ColFilters
            colKey="str" label="struttura"
            cfg={{ options: costiStrutture.map((c) => c.label) }}
            text={{}} multi={{ str: filtroStr }} sort={null}
            open={filtroOpen} onOpen={setFiltroOpen}
            onText={() => {}} onToggleSort={() => {}}
            onToggleMulti={(_, v) => setFiltroStr((f) => (f.includes(v) ? f.filter((x) => x !== v) : [...f, v]))}
          />
        )}
        footer={`${filtroStr.length ? `Totale delle ${costiStruttureVis.length} strutture scelte` : 'Totale di tutte le strutture'}: ${fmtEurK(costiStruttureTot)}${strutturaId != null ? ' · in evidenza la struttura selezionata' : ''}`}
      >
        <div className="fo__bars">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={costiStruttureVis} layout="vertical" margin={{ top: 2, right: 74, left: 0, bottom: 0 }} barCategoryGap="18%">
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="label" {...yAxisProps} width={172} interval={0} tick={{ fontSize: 11, fill: CHART.ink }} />
              <RTooltip
                cursor={{ fill: 'transparent' }}
                content={<ChartTooltip names={{ valore: 'Costi' }} format={(v) => fmtEur(v, 0)} />}
              />
              <Bar
                dataKey="valore" fill={series(5)} radius={[0, 4, 4, 0]} maxBarSize={14}
                isAnimationActive={!still} animationDuration={ANIM.duration} animationEasing={ANIM.easing}
              >
                {costiStruttureVis.map((c) => (
                  <Cell
                    key={c.id}
                    fill={series(5)}
                    fillOpacity={strutturaId == null || strutturaId === c.id ? 1 : 0.35}
                  />
                ))}
                <LabelList dataKey="valore" content={barEndLabel()} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* ── MOL (margine operativo lordo) sui ricavi, con l'anno precedente ─── */}
      <ChartCard
        className="fo__str"
        index={3}
        title="MOL (Margine operativo lordo)"
        subtitle="Quota dei ricavi che resta dopo i costi operativi"
        footer={`Percentuali sui ricavi ${data.anno} (${fmtEurK(kpi.ricavi)}) · MOL ${data.anno - 1}: ${fmtEurK(kpi.gopLY)}`}
        actions={(
          <Tooltip text="Ripartizione dei costi: fissi / variabili oppure diretti / indiretti">
            <div className="fo__mol-tabs">
              <VistaSwitch value={vistaCosti} options={vistaCostiOpz} onChange={setVistaCosti} ariaLabel="Ripartizione dei costi: fissi / variabili oppure diretti / indiretti" />
            </div>
          </Tooltip>
        )}
      >
        <div className="fo__mol-body">
        <div className="fo__donut">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={molTY} dataKey="valore" nameKey="label"
                innerRadius="74%" outerRadius="97%" paddingAngle={2}
                startAngle={90} endAngle={-270}
                stroke={CHART.surface} strokeWidth={2}
                isAnimationActive={!still}
                animationDuration={ANIM.duration} animationEasing={ANIM.easing}
              >
                {molTY.map((d) => <Cell key={d.label} fill={d.color} />)}
              </Pie>
              <RTooltip content={<ChartTooltip format={(v) => fmtEur(v, 0)} />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="fo__donut-center">
            <span className="fo__donut-val">{fmtPct(kpi.gopPct, 1)}</span>
            <DeltaBadge value={kpi.gopPct - molPctLY} suffix=" pt" size="sm" />
            <span className="fo__donut-ly">LY {fmtPct(molPctLY, 1)}</span>
          </div>
        </div>
        <BiLegend
          className="fo__mol-legend"
          layout="column"
          items={[
            ...molTY.map((d) => ({ key: d.label, name: d.label, color: d.color, value: fmtPct((d.valore / (kpi.ricavi || 1)) * 100, 0) })),
            
          ]}
        />
        </div>
      </ChartCard>
    </BiPage>
  )
}
