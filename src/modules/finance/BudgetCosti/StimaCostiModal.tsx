import React, { useEffect, useState } from 'react'
import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Modal from '../../../core/components/Modal'
import { InputField, NumCell } from '../../../core/components/form'
import { CHART } from '../../../core/bi'
import { MESI, fmtEur, occupate } from './costiModello'

/**
 * Pop-up «Stima dei costi variabili / diretti»: i costi seguono l'occupazione,
 * quindi la stima è il CostPor (costo per camera occupata) applicato alle
 * camere occupate di ogni mese. Il CostPor si può ritoccare qui; «Modifica»
 * rende editabili i singoli mesi della stima (per correggere alcuni
 * suggerimenti) e «Utilizza» porta i valori mese per mese nel budget.
 */

export type TipoStima = 'variabili' | 'diretti'

interface Props {
  open: boolean
  onClose: () => void
  tipo: TipoStima
  anno: string
  struttura: string
  /** Occupazione (%) prevista mese per mese. */
  occupancy: number[]
  /** CostPor proposto: costi dell'anno precedente / camere occupate. */
  costPor: number
  onApplica: (stima: number[]) => void
}

const pct = (n: number) => `${n.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const eurK = (n: number) => `${Math.round(n / 1000).toLocaleString('it-IT')}k`

export default function StimaCostiModal({ open, onClose, tipo, anno, struttura, occupancy, costPor, onApplica }: Props) {
  const [cp, setCp] = useState(String(costPor))
  // Mesi ritoccati a mano (Modifica): prevalgono sulla stima del CostPor
  const [ritocchi, setRitocchi] = useState<Record<number, number>>({})
  const [modifica, setModifica] = useState(false)
  useEffect(() => {
    if (open) { setCp(String(Math.round(costPor * 100) / 100)); setRitocchi({}); setModifica(false) }
  }, [open, costPor])
  const n = Number(cp.replace(',', '.'))
  const ok = isFinite(n) && n > 0
  const mesi = MESI.map((m, i) => {
    const occ = occupate(occupancy[i], i)
    const calcolata = ok ? Math.round(occ * n) : 0
    return { mese: m, i, occupancy: occupancy[i], occupate: occ, calcolata, stima: ritocchi[i] ?? calcolata, ritoccato: i in ritocchi }
  })
  const nRitocchi = Object.keys(ritocchi).length
  const totale = mesi.reduce((s, m) => s + m.stima, 0)
  const occMedia = occupancy.reduce((a, b) => a + b, 0) / 12
  const nome = tipo === 'variabili' ? 'costi variabili' : 'costi diretti'

  return (
    <Modal open={open} onClose={onClose} title={`Stima dei ${nome}`} size="xl" className="stima-cv">
      <div className="stima-cv__body">
        <p className="stima-cv__copy">
          <i className="fa-solid fa-lightbulb-on stima-cv__copy-ico" aria-hidden="true" />
          Con un'occupazione media prevista del <strong>{pct(occMedia)}</strong> e un CostPor di <strong>{ok ? fmtEur(n) : '—'}</strong> per
          camera occupata, la stima dei {nome} per il {anno} è di <strong>{fmtEur(totale)}</strong>. I {nome} seguono
          l'occupazione: il CostPor si applica alle camere occupate di ogni mese.
          <span className="stima-cv__copy-sub">{struttura} · {anno}</span>
        </p>

        <div className="stima-cv__content">
          <div className="stima-cv__chart">
            <div className="stima-cv__chart-title">Andamento della stima dei {nome}</div>
            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={mesi} margin={{ top: 10, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid stroke={CHART.grid} />
                <XAxis dataKey="mese" tickLine={false} axisLine={{ stroke: CHART.axis }} tick={{ fontSize: 12, fill: CHART.inkMuted }} />
                <YAxis yAxisId="costi" tickLine={false} axisLine={false} width={52} tick={{ fontSize: 12, fill: CHART.inkMuted }} tickFormatter={eurK} />
                <YAxis yAxisId="occ" orientation="right" domain={[0, 100]} width={42} tickLine={false} axisLine={false}
                  tick={{ fontSize: 12, fill: CHART.inkMuted }} tickFormatter={(v: number) => `${v}%`} />
                <Tooltip formatter={(v: any, k: any) => (k === 'Occupazione' ? [pct(Number(v)), k] : [fmtEur(Number(v)), k])} labelFormatter={(l: any) => `${l} ${anno}`} />
                <Legend verticalAlign="bottom" height={28} iconType="plainline" />
                {/* niente animazione: nella modale il contenitore parte a larghezza 0 */}
                <Line yAxisId="costi" type="monotone" dataKey="stima" name={`Stima ${nome}`} stroke="var(--chart-1)" strokeWidth={2.5}
                  dot={{ r: 3 }} isAnimationActive={false} />
                <Line yAxisId="occ" type="monotone" dataKey="occupancy" name="Occupazione" stroke="var(--chart-2)" strokeWidth={2}
                  strokeDasharray="5 4" dot={{ r: 2 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="stima-cv__aside">
            <InputField name="costpor" label="CostPor (€ per camera occupata)" type="number" min={0} step={0.5} value={cp}
              onChange={e => setCp(e.target.value)} error={ok ? undefined : 'Inserisci un importo maggiore di zero'} />
            <table className="sib-table stima-cv__table">
              <thead><tr><th>Mese</th><th>Occ.</th><th>Stima</th></tr></thead>
              <tbody>
                {mesi.map(m => (
                  <tr key={m.mese} className={m.ritoccato ? 'stima-cv__row--ritocco' : ''}>
                    <td>{m.mese}</td>
                    <td>{pct(m.occupancy)}</td>
                    <td>
                      {modifica ? (
                        <span className="stima-cv__campo">
                          <NumCell value={m.stima} min={0} step={1000} aria-label={`Stima ${m.mese}`}
                            onChange={v => setRitocchi(r => {
                              const x = { ...r }
                              if (v === m.calcolata) delete x[m.i]; else x[m.i] = v
                              return x
                            })} />
                          <em>€</em>
                        </span>
                      ) : fmtEur(m.stima)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="stima-cv__tot"><td>Totale</td><td>{pct(occMedia)}</td><td>{fmtEur(totale)}</td></tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="stima-cv__azioni">
          {nRitocchi > 0 && (
            <span className="stima-cv__ritocchi">
              <i className="fa-solid fa-pen" aria-hidden="true" />
              {nRitocchi === 1 ? '1 mese modificato' : `${nRitocchi} mesi modificati`} rispetto al suggerimento
              <button type="button" className="sib-btn sib-btn--ghost sib-btn--sm" onClick={() => setRitocchi({})}>
                <i className="fa-solid fa-rotate-left" aria-hidden="true" /> Torna al suggerimento
              </button>
            </span>
          )}
          <button type="button" className="sib-btn sib-btn--ghost" onClick={onClose}>Chiudi</button>
          <button type="button" className={`sib-btn ${modifica ? 'sib-btn--secondary is-active' : 'sib-btn--secondary'}`} aria-pressed={modifica}
            onClick={() => setModifica(v => !v)}>
            <i className={`fa-solid ${modifica ? 'fa-check' : 'fa-pen'}`} aria-hidden="true" /> {modifica ? 'Fine modifica' : 'Modifica'}
          </button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={!ok} onClick={() => onApplica(mesi.map(m => m.stima))}>
            <i className="fa-solid fa-file-import" aria-hidden="true" /> Utilizza
          </button>
        </div>
      </div>
    </Modal>
  )
}
