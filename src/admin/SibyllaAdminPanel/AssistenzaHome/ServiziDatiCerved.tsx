import React, { useEffect, useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import TruncatedText from '../../../core/components/TruncatedText'
import { InputField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { prezzoCliente, useCervedStore } from '../../../store/useCervedStore'
import './ServiziDatiCerved.sass'

/**
 * Amministrazione piattaforma › Servizi dati · Cerved.
 * Il markup % ribalta sul cliente il costo che Sibylla sostiene con Cerved per
 * i documenti del Benchmark finanziario; i clienti pagano col wallet aziendale
 * e gli importi arrivano qui, sul Wallet Sibylla.
 */

const LISTINO = [
  { nome: 'Visura camerale ordinaria', costo: 4.5 },
  { nome: "Bilancio d'esercizio", costo: 9 },
  { nome: 'Report di affidabilità', costo: 18 },
  { nome: 'Protesti e pregiudizievoli', costo: 6 },
  { nome: 'Soci e partecipazioni', costo: 7.5 },
  { nome: 'Cariche e partecipazioni (persona)', costo: 7.5 },
]
const eur = (n: number) => `${n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

export default function ServiziDatiCerved({ navigate: _navigate }: { navigate: (p: string) => void }) {
  const { markupPct, setMarkup, acquisti } = useCervedStore()
  const [valore, setValore] = useState(String(markupPct))
  useEffect(() => setValore(String(markupPct)), [markupPct])
  const n = Number(valore.replace(',', '.'))
  const ok = isFinite(n) && n >= 0 && n <= 500
  const incassato = acquisti.reduce((s, a) => s + a.prezzo, 0)
  const margine = acquisti.reduce((s, a) => s + a.prezzo - a.costoCerved, 0)

  return (
    <div className="pa-cerved">
      <PageHead title="Servizi dati · Cerved" subtitle="Ricarico sui documenti Cerved venduti nel Benchmark finanziario e incassi sul Wallet Sibylla" />

      <section className="pa-cerved__card">
        <h2 className="pa-cerved__tit">Markup sul costo Cerved</h2>
        <p className="pa-cerved__testo">
          Il cliente paga il costo del documento più questo ricarico, col proprio wallet aziendale. I documenti si consegnano
          rielaborati da Sibylla Platform su carta intestata.
        </p>
        <div className="pa-cerved__markup">
          <InputField name="markup" label="Markup (%)" type="number" min={0} max={500} step={1} value={valore}
            onChange={e => setValore(e.target.value)} error={ok ? undefined : 'Tra 0 e 500'} />
          <button type="button" className="sib-btn sib-btn--primary" disabled={!ok || n === markupPct}
            onClick={() => { setMarkup(n); toast.success(`Da ora i documenti Cerved costano ai clienti il ${n}% in più del costo.`, 'Markup salvato') }}>
            Salva
          </button>
        </div>

        <div className="sib-table-wrap">
          <table className="sib-table pa-cerved__tab">
            <thead><tr><th>Documento</th><th className="pa-cerved__num">Costo Cerved</th><th className="pa-cerved__num">Prezzo al cliente</th><th className="pa-cerved__num">Margine</th></tr></thead>
            <tbody>
              {LISTINO.map(l => {
                const p = prezzoCliente(l.costo, ok ? n : markupPct)
                return (
                  <tr key={l.nome}>
                    <td><TruncatedText text={l.nome} /></td>
                    <td className="pa-cerved__num">{eur(l.costo)}</td>
                    <td className="pa-cerved__num pa-cerved__forte">{eur(p)}</td>
                    <td className="pa-cerved__num">{eur(p - l.costo)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="pa-cerved__card">
        <h2 className="pa-cerved__tit">Incassi sul Wallet Sibylla</h2>
        <div className="sib-table-wrap">
          <table className="sib-table pa-cerved__tab">
            <colgroup><col className="pa-cerved__c-data" /><col /><col /><col /><col className="pa-cerved__c-imp" /><col className="pa-cerved__c-imp" /><col className="pa-cerved__c-imp" /></colgroup>
            <thead><tr>
              <th>Data</th><th>Cliente</th><th>Azienda</th><th>Documento</th>
              <th className="pa-cerved__num">Costo</th><th className="pa-cerved__num">Incassato</th><th className="pa-cerved__num">Margine</th>
            </tr></thead>
            <tbody>
              {acquisti.length === 0 && <tr><td colSpan={7} className="sib-empty">Nessun documento venduto per ora.</td></tr>}
              {acquisti.map(a => (
                <tr key={a.id}>
                  <td>{new Date(a.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td><TruncatedText text={a.cliente} /></td>
                  <td><TruncatedText text={a.azienda} /></td>
                  <td><TruncatedText text={a.documento} /></td>
                  <td className="pa-cerved__num">{eur(a.costoCerved)}</td>
                  <td className="pa-cerved__num pa-cerved__forte">{eur(a.prezzo)}</td>
                  <td className="pa-cerved__num">{eur(a.prezzo - a.costoCerved)} <span className="pa-cerved__pct">({a.markupPct}%)</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {acquisti.length > 0 && (
          <p className="pa-cerved__tot">Incassato <strong>{eur(incassato)}</strong> · margine Sibylla <strong>{eur(margine)}</strong></p>
        )}
      </section>
    </div>
  )
}
