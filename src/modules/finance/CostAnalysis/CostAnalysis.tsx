import React, { useEffect, useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line,
  ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts'
import { SelectField } from '../../../core/components/form'
import Pagination from '../../../core/components/Pagination'
import VistaSwitch from '../../../core/components/VistaSwitch'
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
    /** Costo per camera DISPONIBILE (CostPAR): pesa anche le camere rimaste vuote. */
    perDisp: tot('disp') ? costi / tot('disp') : 0,
    perDispFissi: tot('disp') ? fissi / tot('disp') : 0,
    foodPct: pct(tot('food'), tot('ricaviFb')),
    personalePct: pct(tot('pers'), tot('ricavi')),
    spark: {
      costi: mesi.map((m) => m.costi),
      fissiPct: mesi.map((m) => pct(m.fissi, m.costi)),
      direttiPct: mesi.map((m) => pct(m.diretti, m.costi)),
      perCamera: mesi.map((m) => (m.camere ? m.costi / m.camere : 0)),
      foodPct: mesi.map((m) => pct(m.food, m.ricaviFb)),
      personalePct: mesi.map((m) => pct(m.pers, m.ricavi)),
    },
  }
}

// Costo per camera (occupata = CostPOR, disponibile = CostPAR) sulla selezione
// del grafico: mese per mese e voce per voce, contro l'anno precedente. `k`
// riporta l'anno precedente sui costi LY del conto economico.
function costoCamera(ty: FinanceData, ly: FinanceData, pesi: Record<string, number>, k: number, base: 'occ' | 'disp') {
  const camere = (m: FinanceData['mesi'][number]) => (base === 'occ' ? m.camereVendute : m.camereDisponibili)
  const costiMese = (m: FinanceData['mesi'][number], f: number) => m.costi.reduce((acc, c) => acc + c.valore * (pesi[c.key] ?? 0) * f, 0)
  const mesi = ty.mesi.map((m, i) => {
    const l = ly.mesi[i]
    const vTY = camere(m) ? costiMese(m, 1) / camere(m) : 0
    const vLY = l && camere(l) ? costiMese(l, k) / camere(l) : 0
    return { label: m.label, ty: vTY, ly: vLY, pct: vLY ? ((vTY - vLY) / vLY) * 100 : 0 }
  })
  const camTY = ty.mesi.reduce((acc, m) => acc + camere(m), 0)
  const camLY = ly.mesi.reduce((acc, m) => acc + camere(m), 0)
  const voci = new Map<string, { key: string; label: string; ty: number; ly: number }>()
  const somma = (d: FinanceData, campo: 'ty' | 'ly', f: number, cam: number) => {
    if (!cam) return
    for (const m of d.mesi) {
      for (const c of m.costi) {
        const w = pesi[c.key] ?? 0
        if (!w) continue
        const cur = voci.get(c.key) ?? { key: c.key, label: c.label, ty: 0, ly: 0 }
        cur[campo] += (c.valore * w * f) / cam
        voci.set(c.key, cur)
      }
    }
  }
  somma(ty, 'ty', 1, camTY)
  somma(ly, 'ly', k, camLY)
  const elenco = Array.from(voci.values())
    .map((v) => ({ ...v, diff: v.ty - v.ly, pct: v.ly ? ((v.ty - v.ly) / v.ly) * 100 : 0 }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
  const totTY = elenco.reduce((acc, v) => acc + v.ty, 0)
  const totLY = elenco.reduce((acc, v) => acc + v.ly, 0)
  return { mesi, voci: elenco, totTY, totLY, pct: totLY ? ((totTY - totLY) / totLY) * 100 : 0 }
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
    }
  }, [dataLY, pesiSel, kpi])

  // Tab Camera: CostPOR (per camera occupata) o CostPAR (per camera disponibile)
  const [baseCamera, setBaseCamera] = useState<'occ' | 'disp'>('occ')
  const camera = useMemo(() => {
    const tutte: Record<string, number> = {}
    FAMIGLIE_COSTO.forEach((f) => f.voci.forEach((v) => { tutte[v] = 1 }))
    const pieno = indicatoriSelezione(dataLY, tutte).costi
    const k = pieno ? kpi.costiLY / pieno : 1
    return costoCamera(data, dataLY, pesiSel, k, baseCamera)
  }, [data, dataLY, pesiSel, kpi, baseCamera])
  const siglaCamera = baseCamera === 'occ' ? 'CostPOR' : 'CostPAR'

  // Card in basso a sinistra: costo per camera oppure istogramma delle
  // strutture (si apre da solo quando con l'imbuto se ne scelgono due o più)
  const [camVista, setCamVista] = useState<'camera' | 'strutture'>('camera')
  useEffect(() => { if (strSel.length >= 2) setCamVista('strutture') }, [strSel.length])
  const costiStrutture = useMemo(() => {
    const tutte: Record<string, number> = {}
    FAMIGLIE_COSTO.forEach((f) => f.voci.forEach((v) => { tutte[v] = 1 }))
    const ids = strSel.length ? strSel : data.strutture.map((x) => x.id)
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
  }, [strSel, data.strutture, anno, pesiSel])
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
      glossary={['costiFissi', 'costiVariabili', 'incidenzaPersonale', 'foodCost', 'costoPerCamera', 'scostamento', 'GOP', 'TY', 'LY', 'delta']}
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
        <KpiTile
          label="Costi totali" icon="fa-scissors" slot={5} index={0}
          value={sel.costi} format={(n) => fmtEurK(n)}
          delta={varPct(sel.costi, selLY.costi)} invertDelta
          spark={sel.spark.costi} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.costi }}
          info={`Costi ${selParziale ? 'delle voci accese nel grafico Costi per mese' : 'operativi dell\'anno (diretti di reparto, indistribuiti, affitti e ammortamenti)'}, a confronto con il ${data.anno - 1} (LY); un aumento è segnato in rosso. Passa col mouse sulla curva per il valore di ogni mese.`}
        />
        <KpiTile
          label="Fissi / variabili" icon="fa-lock" slot={1} index={1}
          value={sel.fissiPct} format={(n) => `${fmtPct(n, 0)} fissi`}
          split={[
            { label: 'Fissi', value: fmtEurK(sel.fissi), share: fmtPct(sel.fissiPct, 0) },
            { label: 'Variabili', value: fmtEurK(sel.variabili), share: fmtPct(100 - sel.fissiPct, 0) },
          ]}
          delta={sel.fissiPct - selLY.fissiPct} deltaSuffix=" pt" invertDelta
          spark={sel.spark.fissiPct} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.fissiPct }}
          info={`Quota fissa · quota variabile dei costi ${selParziale ? 'selezionati nel grafico' : 'dell\'anno'}: fissi ${fmtEurK(sel.fissi)}, variabili ${fmtEurK(sel.variabili)}. La variazione è in punti sulla quota fissa del ${data.anno - 1} (più costi fissi = gestione più rigida).`}
        />
        <KpiTile
          label="Diretti / indiretti" icon="fa-sitemap" slot={2} index={2}
          value={sel.direttiPct} format={(n) => `${fmtPct(n, 0)} diretti`}
          split={[
            { label: 'Diretti', value: fmtEurK(sel.diretti), share: fmtPct(sel.direttiPct, 0) },
            { label: 'Indiretti', value: fmtEurK(sel.indiretti), share: fmtPct(100 - sel.direttiPct, 0) },
          ]}
          delta={sel.direttiPct - selLY.direttiPct} deltaSuffix=" pt"
          spark={sel.spark.direttiPct} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.direttiPct }}
          info={`Quota diretta (attribuita a un reparto) · quota indiretta (indistribuiti, affitti e ammortamenti) dei costi ${selParziale ? 'selezionati nel grafico' : 'dell\'anno'}: diretti ${fmtEurK(sel.diretti)}, indiretti ${fmtEurK(sel.indiretti)}. Variazione in punti sulla quota diretta del ${data.anno - 1}.`}
        />
        <KpiTile
          label="Costo camera" icon="fa-bed" slot={6} index={3}
          value={sel.perCamera} format={(n) => fmtEur(n, 0)}
          delta={varPct(sel.perCamera, selLY.perCamera)} invertDelta
          spark={sel.spark.perCamera} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.perCamera }}
          info={`Costi ${selParziale ? 'selezionati nel grafico' : 'totali'} diviso camere occupate: quanto costa servire una camera, comprese le quote fisse. A confronto con il ${data.anno - 1} (LY).`}
        />
        <KpiTile
          label="Food cost" icon="fa-utensils" slot={3} index={4}
          value={sel.foodPct} format={(n) => fmtPct(n)}
          delta={sel.foodPct - selLY.foodPct} deltaSuffix=" pt" invertDelta
          spark={sel.spark.foodPct} sparkLabels={mesiSpark} sparkVariant="background"
          compare={{ label: 'LY', value: selLY.foodPct }}
          info={`Materie prime food & beverage sui ricavi F&B (non sui ricavi totali)${selParziale ? ', per la parte compresa nella selezione del grafico' : ''}. Variazione in punti sul ${data.anno - 1} (LY).`}
        />
        <KpiTile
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

      {/* ── Costo per camera Hotel / Costi per struttura ──────────────────── */}
      <ChartCard
        className="ca__cam"
        index={1}
        title={camVista === 'strutture' ? `Costi per struttura · ${data.anno} e ${data.anno - 1}` : `Costo per camera Hotel · andamento ${siglaCamera}`}
        subtitle={camVista === 'strutture'
          ? `${strSel.length ? 'Strutture scelte con l\'imbuto' : 'Tutte le strutture'}${selParziale ? ', voci accese nel grafico Costi per mese' : ''}`
          : baseCamera === 'occ'
            ? 'CostPOR: costi diviso camere occupate, mese per mese contro il LY'
            : 'CostPAR: costi diviso camere disponibili, mese per mese contro il LY'}
        legend={camVista === 'strutture' ? [
          { key: 'ty', name: String(data.anno), color: series(5) },
          { key: 'ly', name: `LY ${data.anno - 1}`, color: CHART.ly },
        ] : [
          { key: 'ty', name: String(data.anno), color: series(0) },
          { key: 'ly', name: `LY ${data.anno - 1}`, color: CHART.ly },
        ]}
        actions={camVista === 'camera' ? (
          <VistaSwitch
            value={baseCamera}
            onChange={setBaseCamera}
            ariaLabel="Costo per camera occupata o disponibile"
            options={[
              { value: 'occ', label: 'CostPOR', icon: 'fa-bed' },
              { value: 'disp', label: 'CostPAR', icon: 'fa-building' },
            ]}
          />
        ) : undefined}
        rail={(
          <BiVerticalTabs
            tabs={[
              { id: 'camera', label: 'Camera' },
              { id: 'strutture', label: 'Strutture' },
            ]}
            active={camVista}
            onChange={(id) => setCamVista(id as 'camera' | 'strutture')}
          />
        )}
        footer={camVista === 'strutture'
          ? `Totale ${fmtEurK(costiStrutture.reduce((acc, x) => acc + x.ty, 0))} contro ${fmtEurK(costiStrutture.reduce((acc, x) => acc + x.ly, 0))} del ${data.anno - 1}. Clic su una struttura per il dettaglio del costo camera.`
          : `${siglaCamera} dell'anno ${fmtEur(camera.totTY, 0)} contro ${fmtEur(camera.totLY, 0)} del ${data.anno - 1}. La linea è il ${data.anno - 1}; la variazione di ogni mese è nel tooltip.`}
      >
        {camVista === 'strutture' ? (
          <div className="ca__str-body">
          <div className="ca__chart">
            <ResponsiveContainer width="100%" height="100%">
              {/* Istogramma: per ogni struttura il costo dell'anno accanto a quello LY */}
              <BarChart
                data={costiStrutture} margin={{ top: 18, right: 8, left: -4, bottom: 0 }} barGap={3} barCategoryGap="28%"
                onClick={(st: any) => {
                  const i = st?.activeTooltipIndex
                  const r = typeof i === 'number' || typeof i === 'string' ? costiStrutture[Number(i)] : undefined
                  if (r) setStrDett(r.id)
                }}
              >
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="nome" {...xAxisProps} interval={0} />
                <YAxis {...yAxisProps} tickFormatter={fmtAxisNum} />
                <RTooltip
                  cursor={{ fill: 'transparent' }}
                  content={(
                    <ChartTooltip
                      names={{ ty: `Costi ${data.anno}`, ly: `Costi ${data.anno - 1}` }}
                      format={(v) => fmtEur(v, 0)}
                    />
                  )}
                />
                <Bar
                  dataKey="ty" fill={series(5)} radius={[3, 3, 0, 0]} maxBarSize={34} cursor="pointer"
                  isAnimationActive={!still}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                >
                  {costiStrutture.map((x) => (
                    <Cell key={x.id} fillOpacity={dettaglio && x.id !== dettaglio.id ? 0.45 : 1} />
                  ))}
                  <LabelList
                    dataKey="delta"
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
                </Bar>
                <Bar
                  dataKey="ly" fill={CHART.ly} radius={[3, 3, 0, 0]} maxBarSize={34}
                  isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                  animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {dettaglio && (
            // Dettaglio della struttura: costo per camera e voci che lo spostano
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
                {dettaglio.voci.map((v) => (
                  <li key={v.key} className="ca__dett-row">
                    <TruncatedText text={v.label} className="ca__dett-lbl" />
                    <span className="ca__dett-val">{fmtEur(v.ty, 1)}</span>
                    <span className={`ca__dett-diff ${v.diff > 0.05 ? 'ca__dett-diff--up' : v.diff < -0.05 ? 'ca__dett-diff--down' : ''}`}>
                      <i className={`fa-solid ${v.diff > 0.05 ? 'fa-arrow-up' : v.diff < -0.05 ? 'fa-arrow-down' : 'fa-minus'}`} aria-hidden="true" />
                      {`${v.diff > 0 ? '+' : v.diff < 0 ? '−' : ''}${fmtEur(Math.abs(v.diff), 1)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          </div>
        ) : (
          <div className="ca__cam-body">
            {/* Andamento: istogramma mese per mese dell'anno in corso, con la
                linea del LY sopra (come nello schizzo) */}
            <div className="ca__chart">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={camera.mesi} margin={{ top: 16, right: 8, left: -8, bottom: 0 }} barCategoryGap="22%">
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...xAxisProps} interval={0} />
                  <YAxis {...yAxisProps} tickFormatter={fmtAxisNum} width={40} />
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
                            { dataKey: 'ty', name: `${siglaCamera} ${data.anno}`, value: m.ty, color: series(0) },
                            { dataKey: 'ly', name: `${siglaCamera} ${data.anno - 1}`, value: m.ly, color: CHART.ly },
                          ]}
                          format={(v) => fmtEur(v, 0)}
                          footer={`${m.pct > 0 ? '+' : m.pct < 0 ? '−' : ''}${Math.abs(m.pct).toLocaleString('it-IT', { maximumFractionDigits: 1 })}% sul ${data.anno - 1}`}
                        />
                      )
                    }}
                  />
                  {/* Barre = anno in corso, col valore scritto dentro */}
                  <Bar
                    dataKey="ty" fill={series(0)} radius={[3, 3, 0, 0]} maxBarSize={30}
                    isAnimationActive={!still}
                    animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                  >
                    <LabelList
                      dataKey="ty"
                      position="insideTop"
                      content={({ x, y, width, height, value }: any) => (Number(height) > 18 ? (
                        <text
                          x={Number(x) + Number(width) / 2} y={Number(y) + Number(height) / 2 + 3}
                          textAnchor="middle" fontSize={9} fontWeight={700} fill="#fff"
                        >
                          {Math.round(value)}
                        </text>
                      ) : null)}
                    />
                  </Bar>
                  {/* Linea = LY, coi punti sopra ogni mese */}
                  <Line
                    type="monotone" dataKey="ly" stroke={CHART.ly} strokeWidth={2}
                    dot={{ r: 3, fill: CHART.ly, stroke: CHART.surface, strokeWidth: 1.5 }}
                    activeDot={{ r: 4 }}
                    isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                    animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            {/* Dettaglio: voce per voce, quanto vale per camera e come è cambiata */}
            <div className="ca__dett">
              <div className="ca__dett-head">
                <span className="ca__dett-nome">Dettaglio {siglaCamera}</span>
                <span className="ca__dett-cam">
                  <strong>{fmtEur(camera.totTY, 0)}</strong>
                  <DeltaBadge value={camera.pct} invert size="sm" />
                  <span className="ca__dett-ly">LY {fmtEur(camera.totLY, 0)}</span>
                </span>
              </div>
              <ul className="ca__dett-list">
                {camera.voci.map((v) => (
                  <li key={v.key} className="ca__dett-row">
                    <TruncatedText text={v.label} className="ca__dett-lbl" />
                    <span className="ca__dett-val">{fmtEur(v.ty, 1)}</span>
                    <span className={`ca__dett-diff ${v.pct > 0.05 ? 'ca__dett-diff--up' : v.pct < -0.05 ? 'ca__dett-diff--down' : ''}`}>
                      <i className={`fa-solid ${v.pct > 0.05 ? 'fa-arrow-up' : v.pct < -0.05 ? 'fa-arrow-down' : 'fa-minus'}`} aria-hidden="true" />
                      {`${v.pct > 0 ? '+' : v.pct < 0 ? '−' : ''}${Math.abs(v.pct).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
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
