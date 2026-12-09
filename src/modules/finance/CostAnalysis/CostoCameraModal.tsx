import React, { useMemo, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import Modal from '../../../core/components/Modal'
import { CheckboxField, SelectField } from '../../../core/components/form'
import { ANIM, CHART, fmtEur, fmtPct, reducedMotion, series } from '../../../core/bi'
import { buildFinanceStrutture } from '../_data/financeMock'
import { GERARCHIA_CENTRI, NodoCentro, ripartoCentri } from '../_data/centriCosto'
import { CAMERE, TIPO } from '../MarginWaterfall/mwfData'
import './CostoCameraModal.sass'

// ─── COSTO PER CAMERA · DETTAGLIO PER LIVELLI ──────────────────────────────────
//  Si apre dal clic su CostPOR / CostPAR: lo stesso costo per camera in un
//  grafico ad anelli concentrici, un anello per livello dello standard dei
//  centri di costo. Al centro il livello 1 (Behavior: fisso / variabile, o
//  Allocation: diretto / indiretto), poi macro area, centro di costo e voce di
//  costo: ogni spicchio sta dentro quello del suo livello superiore. A destra
//  l'imbuto dei livelli da mostrare; tipologie di camera e strutture in testa.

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

type Livello = 1 | 2 | 3 | 4
const LIVELLI: { value: Livello; nome: string }[] = [
  { value: 1, nome: 'Behavior / Allocation' },
  { value: 2, nome: 'Macro area' },
  { value: 3, nome: 'Centro di costo' },
  { value: 4, nome: 'Voce di costo' },
]

/** Intensità del colore per livello: dal centro (pieno) verso l'esterno. */
const OPACITA: Record<Livello, number> = { 1: 1, 2: 0.82, 3: 0.62, 4: 0.44 }

interface Spicchio {
  id: string
  nome: string
  percorso: string
  parte: 0 | 1
  livello: Livello
  v: number
}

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
  /** Livello 1 scelto nella card (Cost behavior o Cost allocation). */
  ripartizione: Ripartizione
}

export default function CostoCameraModal({
  open, onClose, anno, strutture, struttureIniziali, pesi, metrica, ripartizione,
}: Props) {
  const [livelli, setLivelli] = useState<Livello[]>([1, 2, 3, 4])
  const [strSel, setStrSel] = useState<number[]>(struttureIniziali.length === 1 ? struttureIniziali : [])
  // Tipologie di camera scelte (nessuna = tutte, default)
  const [tipSel, setTipSel] = useState<string[]>([])
  const [attivo, setAttivo] = useState<Spicchio | null>(null)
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

  // Un anello per livello. Gli spicchi vanno in ordine parte → albero (figli
  // dal più grande), così ognuno cade dentro l'arco del suo livello superiore.
  const anelli = useMemo(() => {
    const rip = ripartoCentri(data, pesiTip)
    const quota = (id: string, parte: 0 | 1) => {
      const r = rip[id] ?? { tot: 0, fisso: 0, diretto: 0 }
      const a = ripartizione === 'behavior' ? r.fisso : r.diretto
      const v = parte === 0 ? a : r.tot - a
      return camere ? Math.max(0, v) / camere : 0
    }
    const totNodo = (n: NodoCentro) => rip[n.id]?.tot ?? 0
    const ordina = (nodi: NodoCentro[]) => [...nodi].sort((x, y) => totNodo(y) - totNodo(x))
    const out: Record<Livello, Spicchio[]> = { 1: [], 2: [], 3: [], 4: [] }
    ;([0, 1] as const).forEach((parte) => {
      const nomeParte = PARTI[ripartizione][parte]
      const totParte = ordina(GERARCHIA_CENTRI).reduce((acc, n) => acc + quota(n.id, parte), 0)
      out[1].push({ id: `p${parte}`, nome: nomeParte, percorso: nomeParte, parte, livello: 1, v: totParte })
      // Un ramo che finisce prima del livello 4 si ripete con la sua ultima voce
      const scendi = (n: NodoCentro, liv: 2 | 3 | 4, percorso: string) => {
        const p = `${percorso} › ${n.nome}`
        const figli = n.figli?.length ? ordina(n.figli) : null
        for (let l = liv; l <= 4; l++) {
          if (l > liv && figli) break
          out[l as Livello].push({ id: `${parte}-${n.id}-${l}`, nome: n.nome, percorso: p, parte, livello: l as Livello, v: quota(n.id, parte) })
        }
        if (figli && liv < 4) figli.forEach((f) => scendi(f, (liv + 1) as 3 | 4, p))
      }
      ordina(GERARCHIA_CENTRI).forEach((n) => scendi(n, 2, nomeParte))
    })
    ;([1, 2, 3, 4] as Livello[]).forEach((l) => { out[l] = out[l].filter((x) => x.v > 0.0005) })
    return out
  }, [data, pesiTip, ripartizione, camere])

  const tot = anelli[1].reduce((acc, r) => acc + r.v, 0)
  const totA = anelli[1].find((r) => r.parte === 0)?.v ?? 0
  const sigla = metrica === 'por' ? 'CostPOR' : 'CostPAR'

  // Raggi: foro centrale fisso, anelli di pari spessore fino al bordo
  const mostrati = LIVELLI.map((l) => l.value).filter((l) => livelli.includes(l))
  const R_IN = 42
  const R_OUT = 98
  const passo = (R_OUT - R_IN) / mostrati.length
  const coloreParte = (parte: 0 | 1) => series(parte === 0 ? 0 : 4)

  const toggleLivello = (l: Livello) => setLivelli((v) => {
    if (v.includes(l)) return v.length > 1 ? v.filter((x) => x !== l) : v
    return [...v, l]
  })

  return (
    <Modal open={open} onClose={onClose} title={`${sigla} ${anno} · dettaglio per livelli`} size="xl" className="cacm-box">
      <div className="cacm">
        <div className="cacm__bar">
          {/* Tipologie di camera e strutture: select classiche, tutte di default */}
          <SelectField
            name="cacm-tipologia" label="Tipologie di camera" className="cacm__select"
            value={tipSel[0] ?? ''}
            onChange={(e) => setTipSel(e.target.value ? [e.target.value] : [])}
            options={[{ value: '', label: 'Tutte' }, ...CAMERE.map((c) => ({ value: c.id, label: c.nome }))]}
          />
          <SelectField
            name="cacm-struttura" label="Strutture" className="cacm__select"
            value={strSel.length === 1 ? strSel[0] : ''}
            onChange={(e) => setStrSel(e.target.value ? [Number(e.target.value)] : [])}
            options={[{ value: '', label: 'Tutte le strutture' }, ...strutture.map((x) => ({ value: x.id, label: x.nome }))]}
          />
        </div>

        <div className="cacm__corpo">
          <div className="cacm__chart" onMouseLeave={() => setAttivo(null)}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart accessibilityLayer={false}>
                {mostrati.map((l, i) => (
                  <Pie
                    key={l}
                    data={anelli[l]} dataKey="v" nameKey="nome"
                    cx="50%" cy="50%"
                    innerRadius={`${R_IN + passo * i}%`} outerRadius={`${R_IN + passo * (i + 1)}%`}
                    startAngle={90} endAngle={-270} paddingAngle={0}
                    stroke={CHART.surface} strokeWidth={1.5}
                    isAnimationActive={!still} animationBegin={ANIM.begin(i)}
                    animationDuration={ANIM.duration} animationEasing={ANIM.easing}
                    onMouseEnter={(_: unknown, idx: number) => setAttivo(anelli[l][idx])}
                  >
                    {anelli[l].map((s) => (
                      <Cell
                        key={s.id}
                        fill={coloreParte(s.parte)}
                        fillOpacity={attivo && attivo.id !== s.id ? OPACITA[l] * 0.55 : OPACITA[l]}
                      />
                    ))}
                  </Pie>
                ))}
              </PieChart>
            </ResponsiveContainer>
            <div className="cacm__centro">
              <span className="cacm__centro-sigla">{attivo ? attivo.nome : sigla}</span>
              <strong>{fmtEur(attivo ? attivo.v : tot, 1)}</strong>
              <span className="cacm__centro-quota">
                {attivo ? `${fmtPct(tot ? (attivo.v / tot) * 100 : 0, 1)} del ${sigla}` : `per camera ${metrica === 'por' ? 'occupata' : 'disponibile'}`}
              </span>
            </div>
          </div>

          <aside className="cacm__lato">
            {/* Imbuto dei livelli: quali anelli mostrare (almeno uno) */}
            <div className="cacm__livelli">
              <span className="cacm__livelli-head">
                <i className="fa-solid fa-filter" aria-hidden="true" />
                Livelli
              </span>
              {LIVELLI.map((l) => (
                <CheckboxField
                  key={l.value}
                  name={`cacm-liv-${l.value}`}
                  label={`Livello ${l.value} · ${l.value === 1 ? RIPARTIZIONI.find((x) => x.value === ripartizione)?.label : l.nome}`}
                  checked={livelli.includes(l.value)}
                  disabled={livelli.length === 1 && livelli.includes(l.value)}
                  onChange={() => toggleLivello(l.value)}
                />
              ))}
            </div>

            <div className="cacm__sintesi">
              <span className="cacm__parte">
                <i className="fa-solid fa-circle cacm__dot cacm__dot--a" aria-hidden="true" />
                {nomeA} <strong>{fmtEur(totA, 1)}</strong> · {fmtPct(tot ? (totA / tot) * 100 : 0, 0)}
              </span>
              <span className="cacm__parte">
                <i className="fa-solid fa-circle cacm__dot cacm__dot--b" aria-hidden="true" />
                {nomeB} <strong>{fmtEur(tot - totA, 1)}</strong> · {fmtPct(tot ? ((tot - totA) / tot) * 100 : 0, 0)}
              </span>
            </div>

            <div className="cacm__dett">
              {attivo ? (
                <>
                  <span className="cacm__dett-liv">Livello {attivo.livello} · {attivo.livello === 1 ? RIPARTIZIONI.find((x) => x.value === ripartizione)?.label : LIVELLI[attivo.livello - 1].nome}</span>
                  <span className="cacm__dett-percorso">{attivo.percorso}</span>
                </>
              ) : (
                <span className="cacm__dett-vuoto">Passa sugli spicchi per leggere voce, percorso e importo.</span>
              )}
            </div>
          </aside>
        </div>
        <p className="cacm__nota">
          Costo per camera {metrica === 'por' ? 'occupata' : 'disponibile'} delle voci accese nel grafico Costi per mese{tipSel.length ? ', per le tipologie di camera scelte (pulizie, lavanderia e amenities seguono il costo della tipologia, le commissioni il suo prezzo)' : ''}.
          Dal centro verso l'esterno: livello 1 ({ripartizione === 'behavior' ? 'Cost behavior' : 'Cost allocation'}), macro area, centro di costo, voce di costo.
        </p>
      </div>
    </Modal>
  )
}
