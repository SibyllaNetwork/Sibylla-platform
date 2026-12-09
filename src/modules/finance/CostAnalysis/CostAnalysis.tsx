import React, { useEffect, useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart,
  ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts'
import { RadioGroup, SelectField } from '../../../core/components/form'
import Pagination from '../../../core/components/Pagination'
import ColFilters from '../../../core/components/ColFilters'
import TruncatedText from '../../../core/components/TruncatedText'
import {
  ANIM, useBiPrint, BiPage, BiTreeFilter, DeltaBadge, BiVerticalTabs, ChartCard, ChartTooltip, KpiTile, barEndLabel,
  CHART, cursorProps, fmtAxisNum, fmtEur, fmtEurK, fmtPct, gridProps,
  reducedMotion, series, useFitRows, xAxisProps, yAxisProps,
} from '../../../core/bi'
import Tooltip from '../../../core/components/Tooltip'
import { apiFetchSibylla } from '../../../services/api'
import {
  FAMIGLIE_COSTO, buildFinance, buildFinanceStrutture, computeCosti, type FamigliaCosto, type FinanceData,
} from '../_data/financeMock'
import {
  GERARCHIA_CENTRI, foglieCentro, pesiVociDaFoglie, valoriCentri, type NodoCentro,
} from '../_data/centriCosto'
import CostoCameraModal, { PARTI, RIPARTIZIONI, type MetricaCamera, type Ripartizione } from './CostoCameraModal'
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

// Indicatori delle card in testa calcolati sulla selezione del grafico: ogni
// voce del conto economico pesa per la quota selezionata (1 = tutta, 0 = esclusa).
function indicatoriSelezione(d: FinanceData, pesi: Record<string, number>) {
  const personale = new Set(FAMIGLIE_COSTO[0].voci)
  const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0)
  const mesi = d.mesi.map((m) => {
    let costi = 0; let fissi = 0; let diretti = 0; let food = 0; let pers = 0
    for (const c of m.costi) {
      const w = pesi[c.key] ?? 0
      if (!w) continue
      costi += c.valore * w
      fissi += c.fisso * w
      if (c.reparto) diretti += c.valore * w
      if (c.key === 'food-cost') food += c.valore * w
      if (personale.has(c.key)) pers += c.valore * w
    }
    return { costi, fissi, diretti, food, pers, camere: m.camereVendute, disp: m.camereDisponibili, ricaviFb: m.ricaviFb, ricavi: m.ricaviTotali }
  })
  const tot = (k: keyof (typeof mesi)[number]) => mesi.reduce((acc, m) => acc + m[k], 0)
  const costi = tot('costi')
  const fissi = tot('fissi')
  const diretti = tot('diretti')
  return {
    costi,
    fissi,
    variabili: costi - fissi,
    fissiPct: pct(fissi, costi),
    diretti,
    indiretti: costi - diretti,
    direttiPct: pct(diretti, costi),
    perCamera: tot('camere') ? costi / tot('camere') : 0,
    perCameraFissi: tot('camere') ? fissi / tot('camere') : 0,
    perCameraDiretti: tot('camere') ? diretti / tot('camere') : 0,
    /** Costo per camera DISPONIBILE (CostPAR): pesa anche le camere rimaste vuote. */
    perDisp: tot('disp') ? costi / tot('disp') : 0,
    perDispFissi: tot('disp') ? fissi / tot('disp') : 0,
    perDispDiretti: tot('disp') ? diretti / tot('disp') : 0,
    foodPct: pct(tot('food'), tot('ricaviFb')),
    personalePct: pct(tot('pers'), tot('ricavi')),
    spark: {
      costi: mesi.map((m) => m.costi),
      fissi: mesi.map((m) => m.fissi),
      variabili: mesi.map((m) => m.costi - m.fissi),
      diretti: mesi.map((m) => m.diretti),
      indiretti: mesi.map((m) => m.costi - m.diretti),
      perCamera: mesi.map((m) => (m.camere ? m.costi / m.camere : 0)),
      foodPct: mesi.map((m) => pct(m.food, m.ricaviFb)),
      personalePct: mesi.map((m) => pct(m.pers, m.ricavi)),
    },
  }
}

export default function CostAnalysis({ navigate: _navigate }: { navigate: (p: string) => void }) {
  // Parte dalla struttura selezionata in alto e la segue.
  const [strutturaId, setStrutturaId] = useStrutturaIdRevenue()
  const [anno, setAnno] = useState(2026)
  const [vista, setVista] = useState<Vista>('composizione')
  const [spente, setSpente] = useState<string[]>([])
  const [pagina, setPagina] = useState(1)
  const [loading, setLoading] = useState(false)
  const [remoto, setRemoto] = useState<Partial<FinanceData> | null>(null)
  // CostPOR / CostPAR: livello 1 dello standard (Behavior o Allocation) e
  // dettaglio per livelli aperto al clic su un anello
  const [ripartizione, setRipartizione] = useState<Ripartizione>('behavior')
  const [zoomCamera, setZoomCamera] = useState<MetricaCamera | null>(null)

  // Strutture scelte con l'imbuto (nessuna = tutto il gruppo). Parte dalla
  // struttura selezionata in alto; con una sola scelta la tiene allineata.
  const [strSel, setStrSel] = useState<number[]>(() => (strutturaId != null ? [strutturaId] : []))
  const [strOpen, setStrOpen] = useState<string | null>(null)
  useEffect(() => {
    setStrSel((cur) => (cur.length <= 1 ? (strutturaId != null ? [strutturaId] : []) : cur))
  }, [strutturaId])
  const scegliStrutture = (ids: number[]) => {
    setStrSel(ids)
    if (ids.length === 1) setStrutturaId(ids[0])
    else if (ids.length === 0) setStrutturaId(null)
  }
  const mock = useMemo(() => buildFinanceStrutture(anno, strSel), [anno, strSel])
  const data: FinanceData = useMemo(() => ({ ...mock, ...(remoto ?? {}) }), [mock, remoto])
  const kpi = useMemo(() => computeCosti(data), [data])
  const mesiSpark = useMemo(() => data.mesi.map((m) => `${m.label} ${data.anno}`), [data])
  const varPct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0)

  useEffect(() => {
    let annullato = false
    setLoading(true)
    apiFetchSibylla<Partial<FinanceData>>('finance/GetContoEconomico', {
      method: 'POST',
      body: { strutturaId, strutturaIds: strSel, anno },
    })
      .then((d) => { if (!annullato && d && strSel.length <= 1) setRemoto(d) })
      .catch(() => { if (!annullato) setRemoto(null) })
      .finally(() => { if (!annullato) setLoading(false) })
    return () => { annullato = true }
  }, [strutturaId, anno, strSel]) // eslint-disable-line react-hooks/exhaustive-deps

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
      // Foglie che la serie rappresenta davvero (senza quelle dei figli scelti)
      const escluse = new Set(sotto.flatMap((c) => foglieCentro(nodi.get(c)!)))
      const foglie = foglieCentro(n).filter((f) => !escluse.has(f))
      return { key: `cc_${id}`, label: sotto.length ? `${n.nome} · altro` : n.nome, valori: v, foglie }
    }).filter((x) => x.valori.some((v) => Math.abs(v) > 0.5))
  }, [centri, valCentri])
  const datiCentri = useMemo(() => kpi.perMese.map((m, i) => serieCentri.reduce<Record<string, any>>((acc, sr) => {
    acc[sr.key] = sr.valori[i]
    return acc
  }, { label: m.label })), [kpi, serieCentri])
  const conCentri = serieCentri.length > 0
  // ── Selezione del grafico → card in testa ──────────────────────────────────
  // Peso di ogni voce del conto economico nella selezione attuale: classi accese
  // in legenda, oppure centri di costo scelti con l'imbuto (e accesi).
  const pesiSel = useMemo<Record<string, number>>(() => {
    if (conCentri) {
      const foglie = serieCentri.filter((sr) => !spente.includes(sr.key)).flatMap((sr) => sr.foglie)
      return pesiVociDaFoglie(foglie)
    }
    const out: Record<string, number> = {}
    FAMIGLIE_COSTO.filter((f) => !spente.includes(f.key)).forEach((f) => f.voci.forEach((v) => { out[v] = 1 }))
    return out
  }, [conCentri, serieCentri, spente])
  const selParziale = conCentri || spente.length > 0

  // ── Efficienza rispetto al budget: imbuto sui centri di costo ───────────────
  // Stessi filtri dell'imbuto di Costi per mese. Quello di Costi per mese
  // comanda entrambe le card (la scelta si copia qui); questo agisce solo qui.
  const [effCentri, setEffCentri] = useState<string[]>([])
  useEffect(() => { setEffCentri(centri) }, [centri])
  const effAllineato = effCentri.length === centri.length && effCentri.every((c) => centri.includes(c))
  const pesiEff = useMemo<Record<string, number> | null>(() => {
    // Allineato a Costi per mese: vale la sua selezione (anche le classi spente)
    if (effAllineato) return selParziale ? pesiSel : null
    if (!effCentri.length) return null
    const nodi = new Map<string, NodoCentro>()
    const visita = (n: NodoCentro) => { nodi.set(n.id, n); n.figli?.forEach(visita) }
    GERARCHIA_CENTRI.forEach(visita)
    return pesiVociDaFoglie(effCentri.flatMap((id) => (nodi.get(id) ? foglieCentro(nodi.get(id)!) : [])))
  }, [effAllineato, selParziale, pesiSel, effCentri])
  // Classi ricalcolate sulle sole voci scelte (peso della voce nella scelta)
  const famiglieEff = useMemo(() => {
    if (!pesiEff) return kpi.perFamiglia
    return kpi.perFamiglia.map((f) => {
      const voci = kpi.voci.filter((v) => v.famiglia === f.key && (pesiEff[v.key] ?? 0) > 0)
      const somma = (campo: 'valore' | 'budget' | 'budgetFlex') => voci.reduce((acc, v) => acc + v[campo] * (pesiEff[v.key] ?? 0), 0)
      const valore = somma('valore')
      const bud = somma('budget')
      const flex = somma('budgetFlex')
      return {
        ...f,
        valore,
        budget: bud,
        budgetFlex: flex,
        scostamento: valore - bud,
        effettoVolume: flex - bud,
        effettoEfficienza: valore - flex,
        n: voci.length,
      }
    }).filter((f) => f.n > 0)
  }, [kpi, pesiEff])
  const effParziale = famiglieEff.length < kpi.perFamiglia.length
  const effTot = useMemo(() => famiglieEff.reduce(
    (acc, f) => ({
      efficienza: acc.efficienza + f.effettoEfficienza,
      volume: acc.volume + f.effettoVolume,
      scost: acc.scost + f.scostamento,
    }),
    { efficienza: 0, volume: 0, scost: 0 },
  ), [famiglieEff])
  // Scala simmetrica intorno allo zero: sopra e sotto budget pesano visivamente
  // uguale, e il margine in più lascia spazio alle etichette agli estremi.
  const scalaEfficienza = useMemo(() => {
    const valori = famiglieEff.map((f) => f.effettoEfficienza)
    const estremo = Math.max(...valori.map((v) => Math.abs(v)), 1) * 1.55
    return [-estremo, estremo] as [number, number]
  }, [famiglieEff])
  const dataLY = useMemo(() => buildFinanceStrutture(anno - 1, strSel), [anno, strSel])
  const sel = useMemo(() => indicatoriSelezione(data, pesiSel), [data, pesiSel])
  // LY: stessa selezione sull'anno precedente, riportata sui costi LY del conto
  // economico (gli stessi di Finance overview), così i due confronti coincidono
  const selLY = useMemo(() => {
    const tutte: Record<string, number> = {}
    FAMIGLIE_COSTO.forEach((f) => f.voci.forEach((v) => { tutte[v] = 1 }))
    const pieno = indicatoriSelezione(dataLY, tutte)
    const k = pieno.costi ? kpi.costiLY / pieno.costi : 1
    const r = indicatoriSelezione(dataLY, pesiSel)
    return {
      ...r,
      costi: r.costi * k,
      perCamera: r.perCamera * k,
      perCameraFissi: r.perCameraFissi * k,
      perDisp: r.perDisp * k,
      perDispFissi: r.perDispFissi * k,
      perCameraDiretti: r.perCameraDiretti * k,
      perDispDiretti: r.perDispDiretti * k,
    }
  }, [dataLY, pesiSel, kpi])

  // Card Costo per camera Hotel: istogramma del costo camera per struttura
  // Imbuto della card: strutture da mettere a confronto (vuoto = quelle
  // scelte in alto, o tutte)
  const [camStr, setCamStr] = useState<string[]>([])
  const [camStrOpen, setCamStrOpen] = useState<string | null>(null)
  const costiStrutture = useMemo(() => {
    const tutte: Record<string, number> = {}
    FAMIGLIE_COSTO.forEach((f) => f.voci.forEach((v) => { tutte[v] = 1 }))
    const daCard = data.strutture.filter((x) => camStr.includes(x.nome)).map((x) => x.id)
    const ids = daCard.length ? daCard : strSel.length >= 2 ? strSel : data.strutture.map((x) => x.id)
    return ids.map((id) => {
      const ty = buildFinance(anno, id)
      const ly = buildFinance(anno - 1, id)
      const tyVal = indicatoriSelezione(ty, pesiSel).costi
      // LY sui costi LY del conto economico, per la quota della selezione
      const quotaLY = indicatoriSelezione(ly, tutte).costi
      const lyVal = computeCosti(ty).costiLY * (quotaLY ? indicatoriSelezione(ly, pesiSel).costi / quotaLY : 0)
      // Costo per camera, voce per voce, contro l'anno precedente (stessa scala LY)
      const k = quotaLY ? computeCosti(ty).costiLY / quotaLY : 1
      const camTY = ty.mesi.reduce((acc, m) => acc + m.camereVendute, 0)
      const camLY = ly.mesi.reduce((acc, m) => acc + m.camereVendute, 0)
      const vociMap = new Map<string, { key: string; label: string; ty: number; ly: number }>()
      const somma = (d: FinanceData, campo: 'ty' | 'ly', fattore: number, camere: number) => {
        for (const m of d.mesi) {
          for (const c of m.costi) {
            const w = pesiSel[c.key] ?? 0
            if (!w || !camere) continue
            const cur = vociMap.get(c.key) ?? { key: c.key, label: c.label, ty: 0, ly: 0 }
            cur[campo] += (c.valore * w * fattore) / camere
            vociMap.set(c.key, cur)
          }
        }
      }
      somma(ty, 'ty', 1, camTY)
      somma(ly, 'ly', k, camLY)
      const voci = Array.from(vociMap.values())
        .map((v) => ({ ...v, diff: v.ty - v.ly }))
        .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff))
      const cameraTY = voci.reduce((acc, v) => acc + v.ty, 0)
      const cameraLY = voci.reduce((acc, v) => acc + v.ly, 0)
      return {
        id,
        nome: data.strutture.find((x) => x.id === id)?.nome ?? String(id),
        ty: tyVal,
        ly: lyVal,
        delta: lyVal ? ((tyVal - lyVal) / lyVal) * 100 : 0,
        cameraTY,
        cameraLY,
        voci,
      }
    })
  }, [strSel, camStr, data.strutture, anno, pesiSel])
  // Struttura aperta nel dettaglio (clic sulla sua barra); default la prima
  const [strDett, setStrDett] = useState<number | null>(null)
  const dettaglio = costiStrutture.find((x) => x.id === strDett) ?? costiStrutture[0]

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
      faq={[
        { q: "Cos'è Cost behavior?", a: 'Divide i costi secondo come si comportano: fissi (restano uguali anche con meno camere vendute) e variabili (crescono e calano con le camere e i ricavi).' },
        { q: "Cos'è Cost allocation?", a: "Divide i costi secondo a chi si attribuiscono: diretti (li genera un reparto, es. personale ai piani) e indiretti (dell'intera struttura, es. amministrazione, affitti)." },
        { q: 'CostPOR e CostPAR: che differenza c\'è?', a: 'CostPOR è il costo per camera occupata (quanto costa servire una camera venduta); CostPAR è il costo per camera disponibile (pesa anche le camere rimaste vuote).' },
      ]}
      glossary={['costBehavior', 'costAllocation', 'costiFissi', 'costiVariabili', 'incidenzaPersonale', 'foodCost', 'costoPerCamera', 'scostamento', 'GOP', 'TY', 'LY', 'delta']}
      dataAt={data.aggiornatoAl}
      loading={loading}
      onRefresh={() => setRemoto(null)}
      gridClassName="ca__grid"
      toolbar={(
        <>
          {/* Strutture: imbuto a scelta multipla (nessuna scelta = tutto il gruppo) */}
          <div className="ca__str">
            <span className="ca__str-lbl">Strutture</span>
            <div className="ca__str-box">
              <span className="ca__str-val">
                {strSel.length === 0
                  ? 'Tutte le strutture'
                  : strSel.length === 1
                    ? data.strutture.find((x) => x.id === strSel[0])?.nome
                    : `${strSel.length} strutture`}
              </span>
              <ColFilters
                colKey="str" label="strutture"
                cfg={{ options: data.strutture.map((x) => x.nome) }}
                text={{}} multi={{ str: data.strutture.filter((x) => strSel.includes(x.id)).map((x) => x.nome) }}
                sort={null} open={strOpen} onOpen={setStrOpen}
                onText={() => {}} onToggleSort={() => {}}
                onToggleMulti={(_, nome) => {
                  const id = data.strutture.find((x) => x.nome === nome)?.id
                  if (id == null) return
                  scegliStrutture(strSel.includes(id) ? strSel.filter((x) => x !== id) : [...strSel, id])
                }}
              />
            </div>
          </div>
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
        <KpiTile bare
          label="Costi totali" icon="fa-scissors" slot={5} index={0}
          value={sel.costi} format={(n) => fmtEurK(n)}
          delta={varPct(sel.costi, selLY.costi)} invertDelta
          spark={sel.spark.costi} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.costi }}
          info={`Costi ${selParziale ? 'delle voci accese nel grafico Costi per mese' : 'operativi dell\'anno (diretti di reparto, indistribuiti, affitti e ammortamenti)'}, a confronto con il ${data.anno - 1} (LY); un aumento è segnato in rosso. Passa col mouse sulla curva per il valore di ogni mese.`}
        />
        <KpiTile bare
          label="Costo camera" icon="fa-bed" slot={6} index={1}
          value={sel.perCamera} format={(n) => fmtEur(n, 0)}
          delta={varPct(sel.perCamera, selLY.perCamera)} invertDelta
          spark={sel.spark.perCamera} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.perCamera }}
          info={`Costi ${selParziale ? 'selezionati nel grafico' : 'totali'} diviso camere occupate: quanto costa servire una camera, comprese le quote fisse. A confronto con il ${data.anno - 1} (LY).`}
        />
        <KpiTile bare
          label="Diretti / indiretti" icon="fa-sitemap" slot={2} index={2}
          value={sel.direttiPct} format={(n) => `${fmtPct(n, 0)} diretti`}
          split={[
            { label: 'Diretti', value: fmtEurK(sel.diretti), share: fmtPct(sel.direttiPct, 0), spark: sel.spark.diretti, sparkFormat: (n) => fmtEurK(n) },
            { label: 'Indiretti', value: fmtEurK(sel.indiretti), share: fmtPct(100 - sel.direttiPct, 0), spark: sel.spark.indiretti, sparkFormat: (n) => fmtEurK(n) },
          ]}
          delta={sel.direttiPct - selLY.direttiPct} deltaSuffix=" pt"
          sparkLabels={mesiSpark}
          compare={{ label: 'LY', value: selLY.direttiPct }}
          info={`Quota diretta (attribuita a un reparto) · quota indiretta (indistribuiti, affitti e ammortamenti) dei costi ${selParziale ? 'selezionati nel grafico' : 'dell\'anno'}: diretti ${fmtEurK(sel.diretti)}, indiretti ${fmtEurK(sel.indiretti)}. Variazione in punti sulla quota diretta del ${data.anno - 1}.`}
        />
        <KpiTile bare
          label="Fissi / variabili" icon="fa-lock" slot={1} index={3}
          value={sel.fissiPct} format={(n) => `${fmtPct(n, 0)} fissi`}
          split={[
            { label: 'Fissi', value: fmtEurK(sel.fissi), share: fmtPct(sel.fissiPct, 0), spark: sel.spark.fissi, sparkFormat: (n) => fmtEurK(n) },
            { label: 'Variabili', value: fmtEurK(sel.variabili), share: fmtPct(100 - sel.fissiPct, 0), spark: sel.spark.variabili, sparkFormat: (n) => fmtEurK(n) },
          ]}
          delta={sel.fissiPct - selLY.fissiPct} deltaSuffix=" pt" invertDelta
          sparkLabels={mesiSpark}
          compare={{ label: 'LY', value: selLY.fissiPct }}
          info={`Quota fissa · quota variabile dei costi ${selParziale ? 'selezionati nel grafico' : 'dell\'anno'}: fissi ${fmtEurK(sel.fissi)}, variabili ${fmtEurK(sel.variabili)}. La variazione è in punti sulla quota fissa del ${data.anno - 1} (più costi fissi = gestione più rigida).`}
        />
        <KpiTile bare
          label="Food cost" icon="fa-utensils" slot={3} index={4}
          value={sel.foodPct} format={(n) => fmtPct(n)}
          delta={sel.foodPct - selLY.foodPct} deltaSuffix=" pt" invertDelta
          spark={sel.spark.foodPct} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.foodPct }}
          info={`Materie prime food & beverage sui ricavi F&B (non sui ricavi totali)${selParziale ? ', per la parte compresa nella selezione del grafico' : ''}. Variazione in punti sul ${data.anno - 1} (LY).`}
        />
        <KpiTile bare
          label="Costo del personale" icon="fa-users" slot={4} index={5}
          value={sel.personalePct} format={(n) => fmtPct(n)}
          delta={sel.personalePct - selLY.personalePct} deltaSuffix=" pt" invertDelta
          spark={sel.spark.personalePct} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.personalePct }}
          info={`Costo del personale (reparti e amministrazione) sui ricavi totali${selParziale ? ', per la parte compresa nella selezione del grafico' : ''}: nell'hotellerie è la prima voce di costo. Variazione in punti sul ${data.anno - 1} (LY).`}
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
        // Totale di ciò che il grafico mostra: nella vista Classi solo le classi
        // (o i centri di costo) accese, come il totale delle righe filtrate
        badge={(
          <Tooltip text={vista === 'composizione' && selParziale
            ? `Somma delle voci accese nel grafico, su ${fmtEur(kpi.costi, 0)} di costi totali`
            : `Costi totali ${data.anno}`}
          >
            <span>Totale {fmtEurK(vista === 'composizione' ? sel.costi : kpi.costi)}</span>
          </Tooltip>
        )}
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

      {/* ── Costo per camera Hotel: istogramma per struttura ──────────────── */}
      <ChartCard
        className="ca__cam"
        index={1}
        title={`Costo per camera Hotel · ${data.anno}`}
        subtitle={`Costo per camera occupata di ogni struttura, contro il ${data.anno - 1}${selParziale ? ' · voci accese nel grafico Costi per mese' : ''}`}
        legend={[
          { key: 'ty', name: String(data.anno), color: series(0) },
          { key: 'ly', name: `LY ${data.anno - 1}`, color: CHART.ly },
        ]}
        actions={(
          <span className="bi-print__skip">
            <ColFilters
              colKey="camstr" label="strutture"
              cfg={{ options: data.strutture.map((x) => x.nome) }}
              text={{}} multi={{ camstr: camStr }}
              sort={null} open={camStrOpen} onOpen={setCamStrOpen}
              onText={() => {}} onToggleSort={() => {}}
              onToggleMulti={(_, nome) => setCamStr((v) => (v.includes(nome) ? v.filter((x) => x !== nome) : [...v, nome]))}
            />
          </span>
        )}
        footer={dettaglio
          ? `Clic su una struttura per il dettaglio del costo camera. Media ${fmtEur(costiStrutture.reduce((acc, x) => acc + x.cameraTY, 0) / Math.max(1, costiStrutture.length), 0)} per camera.`
          : undefined}
      >
        <div className="ca__str-body">
          <div className="ca__chart">
            <ResponsiveContainer width="100%" height="100%">
              {/* Barre = costo camera dell'anno (valore dentro), linea = LY */}
              <ComposedChart
                data={costiStrutture} margin={{ top: 16, right: 12, left: -8, bottom: 0 }} barCategoryGap="30%"
                accessibilityLayer={false}
              >
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="nome" {...xAxisProps} interval={0} />
                <YAxis {...yAxisProps} tickFormatter={fmtAxisNum} width={40} />
                <RTooltip
                  cursor={{ fill: 'transparent' }}
                  content={({ active, payload, label }: any) => {
                    const m = payload?.[0]?.payload
                    if (!active || !m) return null
                    const pct = m.cameraLY ? ((m.cameraTY - m.cameraLY) / m.cameraLY) * 100 : 0
                    return (
                      <ChartTooltip
                        active
                        label={label}
                        payload={[
                          { dataKey: 'cameraTY', name: `Costo camera ${data.anno}`, value: m.cameraTY, color: series(0) },
                          { dataKey: 'cameraLY', name: `Costo camera ${data.anno - 1}`, value: m.cameraLY, color: CHART.ly },
                        ]}
                        format={(v) => fmtEur(v, 0)}
                        footer={`${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct).toLocaleString('it-IT', { maximumFractionDigits: 1 })}% sul ${data.anno - 1}`}
                      />
                    )
                  }}
                />
                <Bar
                  dataKey="cameraTY" fill={series(0)} radius={[3, 3, 0, 0]} maxBarSize={44} cursor="pointer"
                  onClick={(_: unknown, i: number) => { const r = costiStrutture[i]; if (r) setStrDett(r.id) }}
                  isAnimationActive={!still}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                >
                  {costiStrutture.map((x) => (
                    <Cell key={x.id} fillOpacity={dettaglio && x.id !== dettaglio.id ? 0.45 : 1} />
                  ))}
                  <LabelList
                    dataKey="cameraTY"
                    content={({ x, y, width, height, value, index }: any) => (Number(height) > 18 ? (
                      <text
                        x={Number(x) + Number(width) / 2} y={Number(y) + Number(height) / 2 + 4}
                        textAnchor="middle" fontSize={11} fontWeight={700} pointerEvents="none"
                        fill={dettaglio && costiStrutture[index]?.id !== dettaglio.id ? CHART.ink : CHART.surface}
                      >
                        {fmtEur(value, 0)}
                      </text>
                    ) : null)}
                  />
                </Bar>
                <Line
                  type="linear" dataKey="cameraLY" stroke={CHART.ly} strokeWidth={2}
                  dot={{ r: 3.5, fill: CHART.ly, stroke: CHART.surface, strokeWidth: 1.5 }}
                  activeDot={{ r: 4.5 }}
                  isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {dettaglio && (
            // Dettaglio della struttura: voci del costo camera e variazione % sul LY
            <div className="ca__dett" aria-live="polite">
              <div className="ca__dett-head">
                <span className="ca__dett-nome">{dettaglio.nome}</span>
                <span className="ca__dett-cam">
                  Costo camera <strong>{fmtEur(dettaglio.cameraTY, 0)}</strong>
                  <DeltaBadge value={dettaglio.cameraLY ? ((dettaglio.cameraTY - dettaglio.cameraLY) / dettaglio.cameraLY) * 100 : 0} invert size="sm" />
                  <span className="ca__dett-ly">LY {fmtEur(dettaglio.cameraLY, 0)}</span>
                </span>
              </div>
              <ul className="ca__dett-list">
                {dettaglio.voci.map((v) => {
                  const pct = v.ly ? ((v.ty - v.ly) / v.ly) * 100 : 0
                  return (
                    <li key={v.key} className="ca__dett-row">
                      <TruncatedText text={v.label} className="ca__dett-lbl" />
                      <span className="ca__dett-val">{fmtEur(v.ty, 1)}</span>
                      <span className={`ca__dett-diff ${pct > 0.05 ? 'ca__dett-diff--up' : pct < -0.05 ? 'ca__dett-diff--down' : ''}`}>
                        <i className={`fa-solid ${pct > 0.05 ? 'fa-arrow-up' : pct < -0.05 ? 'fa-arrow-down' : 'fa-minus'}`} aria-hidden="true" />
                        {`${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </ChartCard>

      {/* ── Scostamento dal budget ───────────────────────────────────────── */}
      <ChartCard
        className="ca__scost"
        index={2}
        title="Efficienza rispetto al budget"
        subtitle={`Scostamento a parità di volumi venduti, classe per classe${effParziale ? ` · ${famiglieEff.length} classi su ${kpi.perFamiglia.length}` : ''}`}
        badge={fmtEurK(effTot.efficienza)}
        actions={(
          <span className="bi-print__skip">
            <BiTreeFilter
              nodes={alberoFiltro}
              selected={effCentri}
              onChange={setEffCentri}
              title="Centri di costo"
              levels={4}
            />
          </span>
        )}
        footer={`Scostamento ${pesiEff ? 'delle voci scelte' : 'totale'} ${fmtEurK(effTot.scost)}: ${fmtEurK(effTot.volume)} da volumi, ${fmtEurK(effTot.efficienza)} da efficienza.`}
      >
        <div className="ca__chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={famiglieEff} layout="vertical"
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
                {famiglieEff.map((f) => (
                  <Cell key={f.key} fill={f.effettoEfficienza > 0 ? CHART.bad : CHART.good} />
                ))}
                <LabelList dataKey="effettoEfficienza" content={barEndLabel()} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* ── CostPOR e CostPAR ────────────────────────────────────────────── */}
      <ChartCard
        className="ca__centri"
        index={3}
        title="CostPOR e CostPAR"
        subtitle={`Per camera occupata (POR) e disponibile (PAR), contro il LY${selParziale ? ' · voci accese' : ''} · clic per i livelli`}
        legend={[
          { key: 'a', name: PARTI[ripartizione][0], color: series(0) },
          { key: 'b', name: PARTI[ripartizione][1], color: series(4) },
        ]}
      >
        {/* Livello 1 dello standard: Cost behavior o Cost allocation */}
        <div className="bi-print__skip ca__riparto">
          <RadioGroup
            name="ca-riparto" options={RIPARTIZIONI} value={ripartizione}
            onChange={(v) => setRipartizione(v as Ripartizione)}
          />
        </div>
        {/* CostPOR e CostPAR: costo per camera occupata e per camera disponibile,
            ciascuno diviso in fisso/variabile (Behavior) o diretto/indiretto
            (Allocation), con il valore LY. Il clic apre il dettaglio per livelli. */}
          <div className="ca__ring-pair">
            {[
              { key: 'por' as const, sigla: 'CostPOR', nome: 'per camera occupata', tot: sel.perCamera, a: ripartizione === 'behavior' ? sel.perCameraFissi : sel.perCameraDiretti, ly: selLY.perCamera },
              { key: 'par' as const, sigla: 'CostPAR', nome: 'per camera disponibile', tot: sel.perDisp, a: ripartizione === 'behavior' ? sel.perDispFissi : sel.perDispDiretti, ly: selLY.perDisp },
            ].map((r) => (
              <button
                type="button" className="ca__ring" key={r.key}
                onClick={() => setZoomCamera(r.key)}
                aria-label={`${r.sigla}, costo ${r.nome}: apri il dettaglio per livelli`}
              >
                <span className="ca__ring-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart accessibilityLayer={false}>
                      <Pie
                        data={[
                          { k: PARTI[ripartizione][0], v: Math.max(0, r.a) },
                          { k: PARTI[ripartizione][1], v: Math.max(0, r.tot - r.a) },
                        ]}
                        dataKey="v" nameKey="k" innerRadius="74%" outerRadius="97%"
                        startAngle={90} endAngle={-270} paddingAngle={2}
                        stroke={CHART.surface} strokeWidth={2}
                        isAnimationActive={!still}
                        animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                      >
                        <Cell fill={series(0)} />
                        <Cell fill={series(4)} />
                      </Pie>
                      <RTooltip
                        content={({ active, payload }: any) => (active && payload?.length ? (
                          <ChartTooltip
                            active
                            label={`${r.sigla} · ${payload[0].name}`}
                            payload={[{ dataKey: 'v', name: payload[0].name, value: payload[0].value, color: payload[0].payload.fill }]}
                            format={(v) => fmtEur(v, 1)}
                            footer={`${fmtPct(r.tot ? (payload[0].value / r.tot) * 100 : 0, 0)} del ${r.sigla}`}
                          />
                        ) : null)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <span className="ca__ring-center">
                    <strong>{fmtEur(r.tot, 0)}</strong>
                  </span>
                </span>
                {/* Accanto all'anello: sigla, variazione e LY (l'altezza va all'anello) */}
                <span className="ca__ring-info">
                  <span className="ca__ring-sigla">{r.sigla}</span>
                  <DeltaBadge value={r.ly ? ((r.tot - r.ly) / r.ly) * 100 : 0} invert size="sm" />
                  <span className="ca__ring-ly">LY {fmtEur(r.ly, 0)}</span>
                </span>
              </button>
            ))}
          </div>
      </ChartCard>
      {zoomCamera && (
        <CostoCameraModal
          open
          onClose={() => setZoomCamera(null)}
          anno={anno}
          strutture={data.strutture}
          struttureIniziali={strSel}
          pesi={pesiSel}
          metrica={zoomCamera}
          ripartizione={ripartizione}
        />
      )}
    </BiPage>
  )
}
