import React, { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import PageHead from '../../../core/components/PageHead'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import { SelectField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { CHART, ChartTooltip } from '../../../core/bi'
import { useStrutturaPagina } from '../../../hooks/useStrutturaCorrente'
import { useConfirmStore } from '../../../store/useConfirmStore'
import {
  Attivita, NOME_TIPO, TipoRisorsa, costoMese, testoDriver, totaleMese, useActivityCostStore,
} from '../../../store/useActivityCostStore'
import { hashNome } from '../../../core/demo/struttureDemo'
import MappingAttivitaModal from './MappingAttivitaModal'
import './ActivityBasedCost.sass'

/**
 * Activity based cost — quanto costa ogni attività della struttura (fatturare,
 * fare un check-in, un meeting, portare la colazione al tavolo…).
 *   • In alto le attività (precompilate + «Nuova attività»).
 *   • L'attività scelta: processi/risorse coinvolte, ognuna col suo activity
 *     driver (tempo, quota della risorsa, costo per unità) → costo al mese e
 *     costo per unità prodotta, composizione, andamento e suggerimento.
 *   • Creare un'attività apre prima il mapping (processi e activity driver):
 *     senza mapping l'attività non si genera.
 *   • In fondo tutte le attività: dove c'è margine e dove il costo è all'osso.
 * Disegno e spiegazione del CEO (video lavagna, 30/11/2026).
 */

const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
const TIPI: TipoRisorsa[] = ['personale', 'utenze', 'software', 'materiali', 'servizi']

const eur = (n: number, dec = 0) => `${n.toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions)} €`
const eurU = (n: number) => eur(n, n < 10 ? 2 : 0)
const pct = (n: number) => `${Math.round(n)}%`

/** Fattore della struttura (stessa attività, strutture diverse → costi diversi). */
const fattore = (s: string) => 0.85 + (hashNome(s) % 30) / 100

/**
 * Costo per unità "obiettivo" (benchmark di settore, demo): sotto c'è poco da
 * limare (all'osso), sopra l'attività è ottimizzabile.
 */
const OBIETTIVO: Record<string, number> = { fatt: 1.6, checkin: 2.6, meeting: 140, booking: 1.6, tel: 0.7, colaz: 4.6 }

export default function ActivityBasedCost({ navigate: _navigate }: { navigate: (p: string) => void }) {
  const [struttura, setStruttura, opzioni] = useStrutturaPagina()
  const { attivita, salva, elimina } = useActivityCostStore()
  const confirm = useConfirmStore(s => s.confirm)
  const [selId, setSelId] = useState(attivita[0]?.id ?? '')
  const [mapping, setMapping] = useState<{ open: boolean; attivita: Attivita | null }>({ open: false, attivita: null })
  const f = fattore(struttura)

  const righe = useMemo(() => attivita.map(a => {
    const mese = totaleMese(a) * f
    const unit = a.volume ? mese / a.volume : 0
    const obiettivo = OBIETTIVO[a.id] ?? unit * 0.85
    const margine = unit > 0 ? Math.max(0, (unit - obiettivo) / unit) : 0
    return { a, mese, unit, margine, ottimizzabile: margine >= 0.1 }
  }), [attivita, f])
  const sel = righe.find(x => x.a.id === selId) ?? righe[0]

  // Composizione per tipo di risorsa
  const comp = useMemo(() => {
    if (!sel) return []
    return TIPI.map(t => ({ t, v: sel.a.risorse.filter(x => x.tipo === t).reduce((s, x) => s + costoMese(x, sel.a.volume) * f, 0) }))
      .filter(x => x.v > 0)
  }, [sel, f])

  // Andamento del costo unitario negli ultimi 12 mesi (stagionalità del volume)
  const trend = useMemo(() => {
    if (!sel) return []
    const s = hashNome(sel.a.id + struttura)
    return MESI.map((m, i) => {
      const vol = 0.75 + 0.5 * Math.abs(Math.sin((i + (s % 5)) / 2.2))
      const fissa = sel.mese * 0.7
      const variabile = sel.mese * 0.3
      return { mese: m, unit: Math.round(((fissa + variabile * vol) / (sel.a.volume * vol)) * 100) / 100 }
    })
  }, [sel, struttura])

  if (!sel) {
    return (
      <div className="abcost">
        <PageHead title="Activity based cost" subtitle="Quanto costa ogni attività che svolgi nella struttura" />
        <button type="button" className="sib-btn sib-btn--primary" onClick={() => setMapping({ open: true, attivita: null })}>Nuova attività</button>
      </div>
    )
  }

  const a = sel.a
  const pesoPersonale = sel.mese ? (comp.find(x => x.t === 'personale')?.v ?? 0) / sel.mese : 0
  const suggerimento = !sel.ottimizzabile
    ? `${a.nome}: ${eurU(sel.unit)} per ${a.unita} è vicino all'obiettivo di settore. Il costo è all'osso: poco margine da recuperare.`
    : pesoPersonale > 0.6
      ? `Il personale pesa il ${pct(pesoPersonale * 100)} del costo di ${a.nome.toLowerCase()}: automatizzare i passaggi ripetitivi o accorparli in fasce orarie dedicate può portare il costo per ${a.unita} verso ${eurU(OBIETTIVO[a.id] ?? sel.unit * 0.85)} (−${pct(sel.margine * 100)}).`
      : `Margine di miglioramento del ${pct(sel.margine * 100)}: rinegoziare software e servizi esterni o aumentare il volume a parità di risorse abbassa il costo per ${a.unita}.`

  async function eliminaAttivita() {
    if (!(await confirm({ title: `Eliminare l'attività «${a.nome}»?`, message: 'Il mapping di processi e activity driver andrà perso.', confirmLabel: 'Elimina' }))) return
    elimina(a.id)
    setSelId(attivita.find(x => x.id !== a.id)?.id ?? '')
    toast.success(`L'attività «${a.nome}» è stata eliminata.`, 'Attività eliminata')
  }

  return (
    <div className="abcost">
      <PageHead title="Activity based cost" subtitle="Quanto costa ogni attività che svolgi nella struttura: processi, activity driver e costo per unità" />

      <div className="abcost__toolbar">
        <SelectField name="abc-struttura" label="Struttura" value={struttura} options={opzioni} onChange={e => setStruttura(e.target.value)} className="abcost__struttura" />
      </div>

      {/* ── Attività ─────────────────────────────────────────────── */}
      <section className="abcost__attivita" aria-label="Attività">
        <span className="abcost__lbl">Attività</span>
        <div className="abcost__chips">
          {righe.map(x => (
            <button key={x.a.id} type="button" className={`abcost__chip ${x.a.id === a.id ? 'abcost__chip--on' : ''}`}
              aria-pressed={x.a.id === a.id} onClick={() => setSelId(x.a.id)}>
              <i className={`fa-solid ${x.a.icona}`} aria-hidden="true" />
              <span className="abcost__chip-nome">{x.a.nome}</span>
              <span className="abcost__chip-val">{eurU(x.unit)}</span>
            </button>
          ))}
          <button type="button" className="abcost__chip abcost__chip--nuova" onClick={() => setMapping({ open: true, attivita: null })}>
            <i className="fa-solid fa-plus" aria-hidden="true" /> Nuova attività
          </button>
        </div>
      </section>

      {/* ── Attività scelta ──────────────────────────────────────── */}
      <div className="abcost__griglia">
        <section className="abcost__card abcost__dett">
          <header className="abcost__dett-head">
            <h2><i className={`fa-solid ${a.icona}`} aria-hidden="true" />{a.nome}</h2>
            <span className="abcost__dett-azioni">
              <button type="button" className="sib-btn sib-btn--secondary sib-btn--sm" onClick={() => setMapping({ open: true, attivita: a })}>
                <i className="fa-solid fa-diagram-project" aria-hidden="true" /> Mapping processi
              </button>
              <Tooltip text="Elimina attività">
                <button type="button" className="sib-btn sib-btn--icon" aria-label="Elimina attività" onClick={eliminaAttivita}><i className="fa-solid fa-trash" /></button>
              </Tooltip>
            </span>
          </header>

          <div className="abcost__numeri">
            <span><strong>{a.volume.toLocaleString('it-IT')}</strong> {a.unita === 'fattura' ? 'fatture' : `${a.unita}`} al mese</span>
            <span>Costo al mese <strong>{eur(sel.mese)}</strong></span>
            <span className="abcost__unit">Costo per {a.unita} <strong>{eurU(sel.unit)}</strong></span>
          </div>

          <div className="sib-table-wrap">
            <table className="sib-table abcost__tab">
              <colgroup><col className="abcost__c-nome" /><col className="abcost__c-tipo" /><col /><col className="abcost__c-imp" /><col className="abcost__c-pct" /></colgroup>
              <thead><tr>
                <th>Processo / risorsa</th><th>Tipo</th><th>Activity driver</th>
                <th className="abcost__num">Costo al mese</th><th className="abcost__num">Peso</th>
              </tr></thead>
              <tbody>
                {a.risorse.map(x => {
                  const v = costoMese(x, a.volume) * f
                  return (
                    <tr key={x.id}>
                      <td><TruncatedText text={x.nome} className="abcost__forte" /></td>
                      <td><span className={`abcost__tipo abcost__tipo--${x.tipo}`}>{NOME_TIPO[x.tipo]}</span></td>
                      <td><TruncatedText text={`${testoDriver(x)} · ${eurU(x.costo * f)}${x.driver === 'tempo' ? '/h' : x.driver === 'unita' ? `/${a.unita}` : '/mese'}`} /></td>
                      <td className="abcost__num">{eur(v)}</td>
                      <td className="abcost__num">{pct(sel.mese ? (v / sel.mese) * 100 : 0)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot><tr className="abcost__tot">
                <td colSpan={3}>Totale {a.nome.toLowerCase()} · {eurU(sel.unit)} per {a.unita}</td>
                <td className="abcost__num">{eur(sel.mese)}</td><td className="abcost__num">100%</td>
              </tr></tfoot>
            </table>
          </div>
        </section>

        <section className="abcost__card abcost__lato">
          <h3 className="abcost__tit">Composizione del costo</h3>
          <svg className="abcost__barra" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
            {comp.reduce<{ x: number; els: React.ReactNode[] }>((acc, c) => {
              const w = sel.mese ? (c.v / sel.mese) * 100 : 0
              acc.els.push(<rect key={c.t} x={acc.x} y={0} width={w} height={10} className={`abcost__seg abcost__seg--${c.t}`} />)
              acc.x += w
              return acc
            }, { x: 0, els: [] }).els}
          </svg>
          <ul className="abcost__legenda">
            {comp.map(c => (
              <li key={c.t}><span className={`abcost__dot abcost__dot--${c.t}`} aria-hidden="true" />{NOME_TIPO[c.t]}<strong>{pct(sel.mese ? (c.v / sel.mese) * 100 : 0)}</strong></li>
            ))}
          </ul>

          <h3 className="abcost__tit">Costo per {a.unita} · ultimi 12 mesi</h3>
          <div className="abcost__trend">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="mese" tick={{ fontSize: 11, fill: CHART.inkMuted }} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                <YAxis tick={{ fontSize: 11, fill: CHART.inkMuted }} tickLine={false} axisLine={false} width={40} />
                <RTooltip content={<ChartTooltip names={{ unit: `Costo per ${a.unita}` }} format={(v: number) => eurU(v)} />} />
                <Line dataKey="unit" stroke="var(--chart-1)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <p className={`abcost__sugg ${sel.ottimizzabile ? 'abcost__sugg--ottim' : 'abcost__sugg--osso'}`}>
            <i className="fa-solid fa-lightbulb" aria-hidden="true" />
            <span>{suggerimento}</span>
          </p>
        </section>
      </div>

      {/* ── Tutte le attività ────────────────────────────────────── */}
      <section className="abcost__card">
        <h3 className="abcost__tit">Tutte le attività · dove c'è margine</h3>
        <div className="sib-table-wrap">
          <table className="sib-table abcost__tab abcost__tab--tutte">
            <colgroup><col /><col className="abcost__c-imp" /><col className="abcost__c-imp" /><col className="abcost__c-imp" /><col className="abcost__c-imp" /><col className="abcost__c-stato" /></colgroup>
            <thead><tr>
              <th>Attività</th><th className="abcost__num">Volume al mese</th><th className="abcost__num">Costo al mese</th>
              <th className="abcost__num">Costo unitario</th><th className="abcost__num">Margine</th><th>Stato</th>
            </tr></thead>
            <tbody>
              {[...righe].sort((x, y) => y.margine - x.margine).map(x => (
                <tr key={x.a.id} className={`abcost__riga ${x.a.id === a.id ? 'abcost__riga--sel' : ''}`} onClick={() => setSelId(x.a.id)}>
                  <td><span className="abcost__att"><i className={`fa-solid ${x.a.icona}`} aria-hidden="true" /><TruncatedText text={x.a.nome} /></span></td>
                  <td className="abcost__num">{x.a.volume.toLocaleString('it-IT')}</td>
                  <td className="abcost__num">{eur(x.mese)}</td>
                  <td className="abcost__num abcost__forte">{eurU(x.unit)} <span className="abcost__per">/ {x.a.unita}</span></td>
                  <td className="abcost__num">{x.margine > 0 ? `−${pct(x.margine * 100)}` : '—'}</td>
                  <td>
                    <span className={`abcost__stato abcost__stato--${x.ottimizzabile ? 'ottim' : 'osso'}`}>
                      {x.ottimizzabile ? 'Ottimizzabile' : "All'osso"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <MappingAttivitaModal open={mapping.open} iniziale={mapping.attivita} onClose={() => setMapping({ open: false, attivita: null })}
        onSalva={x => {
          salva(x)
          setSelId(x.id)
          setMapping({ open: false, attivita: null })
          toast.success(`«${x.nome}»: processi e activity driver salvati.`, mapping.attivita ? 'Mapping aggiornato' : 'Attività creata')
        }} />
    </div>
  )
}
