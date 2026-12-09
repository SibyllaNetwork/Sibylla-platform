import React, { useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts'
import Modal from '../../../core/components/Modal'
import ColFilters from '../../../core/components/ColFilters'
import { RadioGroup, SelectField } from '../../../core/components/form'
import {
  ANIM, CHART, ChartTooltip, fmtAxisNum, fmtEur, fmtPct, gridProps, reducedMotion, series, xAxisProps, yAxisProps,
} from '../../../core/bi'
import { buildFinanceStrutture } from '../_data/financeMock'
import { nodiAlLivello, ripartoCentri } from '../_data/centriCosto'
import { CAMERE, TIPO } from '../MarginWaterfall/mwfData'
import './CostoCameraModal.sass'

// ─── COSTO PER CAMERA · DETTAGLIO PER LIVELLI ──────────────────────────────────
//  Si apre dal clic su CostPOR / CostPAR: lo stesso costo per camera diviso per
//  i livelli 2-3-4 dello standard dei centri di costo (macro area, centro di
//  costo, voce di costo), ogni barra separata in Behavior (fisso / variabile) o
//  Allocation (diretto / indiretto). Il filtro delle strutture vive qui dentro.

export type Ripartizione = 'behavior' | 'allocation'
export type MetricaCamera = 'por' | 'par'

export const RIPARTIZIONI = [
  { value: 'behavior', label: 'Cost behavior' },
  { value: 'allocation', label: 'Cost allocation' },
]

/** Nomi delle due parti: la prima è sempre la serie 0, la seconda la serie 4. */
export const PARTI: Record<Ripartizione, [string, string]> = {
  behavior: ['Fisso', 'Variabile'],
  allocation: ['Diretto', 'Indiretto'],
}

const METRICHE = [
  { value: 'por', label: 'CostPOR · per camera occupata' },
  { value: 'par', label: 'CostPAR · per camera disponibile' },
]

const LIVELLI = [
  { value: 2, label: 'Livello 2 · Macro area' },
  { value: 3, label: 'Livello 3 · Centro di costo' },
  { value: 4, label: 'Livello 4 · Voce di costo' },
]

// Tipologie di camera: le voci variabili del reparto camere (personale ai
// piani, lavanderia, altri costi camere) seguono il costo variabile per notte
// della tipologia, le commissioni seguono l'ADR; il resto si ripartisce per
// camera e resta uguale. Media pesata sulle notti delle tipologie scelte.
const VOCI_CV = ['personale-camere', 'lavanderia', 'altri-camere']
const mediaPesata = (ids: string[], campo: 'cv' | 'adr') => {
  const q = ids.reduce((acc, id) => acc + TIPO[id].quota, 0)
  return q ? ids.reduce((acc, id) => acc + TIPO[id].quota * TIPO[id][campo], 0) / q : 0
}
const TUTTE_TIPOLOGIE = CAMERE.map((c) => c.id)

interface Props {
  open: boolean
  onClose: () => void
  anno: number
  strutture: { id: number; nome: string }[]
  /** Strutture scelte in pagina: il filtro della modale parte da qui. */
  struttureIniziali: number[]
  /** Peso di ogni voce nella selezione del grafico Costi per mese. */
  pesi: Record<string, number>
  metrica: MetricaCamera
  ripartizione: Ripartizione
  onRipartizione: (r: Ripartizione) => void
}

export default function CostoCameraModal({
  open, onClose, anno, strutture, struttureIniziali, pesi, metrica: metricaIniziale, ripartizione, onRipartizione,
}: Props) {
  const [metrica, setMetrica] = useState<MetricaCamera>(metricaIniziale)
  const [livello, setLivello] = useState<2 | 3 | 4>(2)
  const [strSel, setStrSel] = useState<number[]>(struttureIniziali)
  const [strOpen, setStrOpen] = useState<string | null>(null)
  // Tipologie di camera scelte (nessuna = tutte, default)
  const [tipSel, setTipSel] = useState<string[]>([])
  const [tipOpen, setTipOpen] = useState<string | null>(null)
  const pesiTip = useMemo(() => {
    if (!tipSel.length) return pesi
    const fCv = mediaPesata(tipSel, 'cv') / mediaPesata(TUTTE_TIPOLOGIE, 'cv')
    const fAdr = mediaPesata(tipSel, 'adr') / mediaPesata(TUTTE_TIPOLOGIE, 'adr')
    const out = { ...pesi }
    VOCI_CV.forEach((k) => { if (out[k]) out[k] *= fCv })
    if (out.commissioni) out.commissioni *= fAdr
    return out
  }, [pesi, tipSel])
  const still = reducedMotion()

  const data = useMemo(() => buildFinanceStrutture(anno, strSel), [anno, strSel])
  const camere = useMemo(
    () => data.mesi.reduce((acc, m) => acc + (metrica === 'por' ? m.camereVendute : m.camereDisponibili), 0),
    [data, metrica],
  )
  const [nomeA, nomeB] = PARTI[ripartizione]

  // Una riga per nodo del livello: costo per camera nelle due parti
  const righe = useMemo(() => {
    const rip = ripartoCentri(data, pesiTip)
    return nodiAlLivello(livello)
      .map((n) => {
        const r = rip[n.id] ?? { tot: 0, fisso: 0, diretto: 0 }
        const a = ripartizione === 'behavior' ? r.fisso : r.diretto
        return {
          id: n.id,
          nome: n.nome,
          a: camere ? a / camere : 0,
          b: camere ? (r.tot - a) / camere : 0,
          tot: camere ? r.tot / camere : 0,
        }
      })
      .filter((r) => r.tot > 0.005)
      .sort((x, y) => y.tot - x.tot)
  }, [data, pesiTip, livello, ripartizione, camere])

  const tot = righe.reduce((acc, r) => acc + r.tot, 0)
  const totA = righe.reduce((acc, r) => acc + r.a, 0)
  const sigla = metrica === 'por' ? 'CostPOR' : 'CostPAR'
  const nomeStr = strSel.length === 0
    ? 'Tutte le strutture'
    : strSel.length === 1 ? strutture.find((x) => x.id === strSel[0])?.nome : `${strSel.length} strutture`

  return (
    <Modal open={open} onClose={onClose} title={`${sigla} ${anno} · dettaglio per livelli`} size="xl" className="cacm-box">
      <div className="cacm">
        <div className="cacm__bar">
          <RadioGroup
            name="cacm-metrica" options={METRICHE} value={metrica}
            onChange={(v) => setMetrica(v as MetricaCamera)}
          />
          <RadioGroup
            name="cacm-riparto" options={RIPARTIZIONI} value={ripartizione}
            onChange={(v) => onRipartizione(v as Ripartizione)}
          />
        </div>
        <div className="cacm__bar">
          <SelectField
            name="cacm-livello" label="Livello" value={livello}
            onChange={(e) => setLivello(Number(e.target.value) as 2 | 3 | 4)}
            options={LIVELLI}
            className="cacm__livello"
          />
          {/* Strutture: imbuto a scelta multipla (nessuna scelta = tutto il gruppo) */}
          <div className="cacm__str">
            <span className="cacm__str-lbl">Strutture</span>
            <div className="cacm__str-box">
              <span className="cacm__str-val">{nomeStr}</span>
              <ColFilters
                colKey="cacmstr" label="strutture"
                cfg={{ options: strutture.map((x) => x.nome) }}
                text={{}} multi={{ cacmstr: strutture.filter((x) => strSel.includes(x.id)).map((x) => x.nome) }}
                sort={null} open={strOpen} onOpen={setStrOpen}
                onText={() => {}} onToggleSort={() => {}}
                onToggleMulti={(_, nome) => {
                  const id = strutture.find((x) => x.nome === nome)?.id
                  if (id == null) return
                  setStrSel((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
                }}
              />
            </div>
          </div>
          {/* Tipologie di camera: tutte di default */}
          <div className="cacm__str">
            <span className="cacm__str-lbl">Tipologie di camera</span>
            <div className="cacm__str-box">
              <span className="cacm__str-val">
                {tipSel.length === 0 || tipSel.length === CAMERE.length
                  ? 'Tutte le tipologie'
                  : tipSel.length === 1 ? CAMERE.find((c) => c.id === tipSel[0])?.nome : `${tipSel.length} tipologie`}
              </span>
              <ColFilters
                colKey="cacmtip" label="tipologie di camera"
                cfg={{ options: CAMERE.map((c) => c.nome) }}
                text={{}} multi={{ cacmtip: CAMERE.filter((c) => tipSel.includes(c.id)).map((c) => c.nome) }}
                sort={null} open={tipOpen} onOpen={setTipOpen}
                onText={() => {}} onToggleSort={() => {}}
                onToggleMulti={(_, nome) => {
                  const id = CAMERE.find((c) => c.nome === nome)?.id
                  if (!id) return
                  setTipSel((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
                }}
              />
            </div>
          </div>
          <p className="cacm__sintesi">
            <span>{sigla} <strong>{fmtEur(tot, 1)}</strong></span>
            <span className="cacm__parte">
              <i className="fa-solid fa-circle cacm__dot cacm__dot--a" aria-hidden="true" />
              {nomeA} <strong>{fmtEur(totA, 1)}</strong> · {fmtPct(tot ? (totA / tot) * 100 : 0, 0)}
            </span>
            <span className="cacm__parte">
              <i className="fa-solid fa-circle cacm__dot cacm__dot--b" aria-hidden="true" />
              {nomeB} <strong>{fmtEur(tot - totA, 1)}</strong> · {fmtPct(tot ? ((tot - totA) / tot) * 100 : 0, 0)}
            </span>
          </p>
        </div>

        <div className="cacm__chart">
          <ResponsiveContainer width="100%" height={Math.max(200, righe.length * 30 + 30)}>
            <BarChart data={righe} layout="vertical" margin={{ top: 4, right: 24, left: 4, bottom: 0 }} barCategoryGap="22%">
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...xAxisProps} tickFormatter={fmtAxisNum} />
              <YAxis
                type="category" dataKey="nome" {...yAxisProps} width={210} interval={0}
                tick={{ fontSize: 11, fill: CHART.ink }}
              />
              <RTooltip
                cursor={{ fill: 'transparent' }}
                content={({ active, payload, label }: any) => {
                  const r = payload?.[0]?.payload
                  if (!active || !r) return null
                  return (
                    <ChartTooltip
                      active
                      label={label}
                      payload={[
                        { dataKey: 'a', name: nomeA, value: r.a, color: series(0) },
                        { dataKey: 'b', name: nomeB, value: r.b, color: series(4) },
                      ]}
                      format={(v) => fmtEur(v, 2)}
                      footer={`${sigla} ${fmtEur(r.tot, 2)} · ${fmtPct(tot ? (r.tot / tot) * 100 : 0, 1)} del totale`}
                    />
                  )
                }}
              />
              <Bar
                dataKey="a" stackId="r" fill={series(0)} maxBarSize={18}
                isAnimationActive={!still} animationDuration={ANIM.duration} animationEasing={ANIM.easing}
              />
              <Bar
                dataKey="b" stackId="r" fill={series(4)} maxBarSize={18} radius={[0, 3, 3, 0]}
                isAnimationActive={!still} animationBegin={ANIM.begin(1)}
                animationDuration={ANIM.duration} animationEasing={ANIM.easing}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="cacm__nota">
          Costo per camera {metrica === 'por' ? 'occupata' : 'disponibile'} delle voci accese nel grafico Costi per mese{tipSel.length ? ', per le tipologie di camera scelte (pulizie, lavanderia e amenities seguono il costo della tipologia, le commissioni il suo prezzo)' : ''}.
          Il livello 1 è la ripartizione scelta ({ripartizione === 'behavior' ? 'Cost behavior' : 'Cost allocation'}).
        </p>
      </div>
    </Modal>
  )
}
