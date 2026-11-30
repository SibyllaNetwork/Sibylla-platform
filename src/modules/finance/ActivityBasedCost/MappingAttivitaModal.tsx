import React, { useEffect, useState } from 'react'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import { InputField, NumCell, SelectField } from '../../../core/components/form'
import {
  Attivita, Driver, NOME_TIPO, Risorsa, TipoRisorsa, costoMese, totaleMese,
} from '../../../store/useActivityCostStore'

/**
 * Mapping di un'attività: prima di generarla si dichiarano i processi e le
 * risorse coinvolte (chi partecipa, cosa usa) e per ognuna l'activity driver —
 * quanto tempo, che quota della risorsa o quanto costa per unità prodotta.
 * Senza almeno un processo l'attività non si crea.
 */

const ICONE = [
  { value: 'fa-list-check', label: 'Generica' }, { value: 'fa-file-invoice', label: 'Documento' },
  { value: 'fa-key', label: 'Chiave' }, { value: 'fa-people-group', label: 'Persone' },
  { value: 'fa-phone', label: 'Telefono' }, { value: 'fa-broom', label: 'Pulizia' },
  { value: 'fa-mug-saucer', label: 'Ristorazione' }, { value: 'fa-screwdriver-wrench', label: 'Manutenzione' },
  { value: 'fa-calendar-check', label: 'Prenotazione' },
]
const TIPI = (Object.keys(NOME_TIPO) as TipoRisorsa[]).map(t => ({ value: t, label: NOME_TIPO[t] }))
// Etichette corte per la select in tabella; per esteso in NOME_DRIVER
const DRIVER: { value: Driver; label: string }[] = [
  { value: 'tempo', label: 'Tempo' }, { value: 'quota', label: 'Quota risorsa' }, { value: 'unita', label: 'Per unità' },
]
const nuovaRisorsa = (): Risorsa => ({ id: `r${Date.now().toString(36)}${Math.floor(Math.random() * 99)}`, nome: '', tipo: 'personale', driver: 'tempo', costo: 0, oreGiorno: 8, pct: 10, giorni: 22 })
const vuota = (): Attivita => ({ id: '', nome: '', icona: 'fa-list-check', unita: '', volume: 0, risorse: [nuovaRisorsa()] })
const eur = (n: number) => `${n.toLocaleString('it-IT', { minimumFractionDigits: n < 10 ? 2 : 0, maximumFractionDigits: n < 10 ? 2 : 0, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions)} €`

export default function MappingAttivitaModal({ open, iniziale, onClose, onSalva }: {
  open: boolean; iniziale: Attivita | null; onClose: () => void; onSalva: (a: Attivita) => void
}) {
  const [a, setA] = useState<Attivita>(vuota)
  useEffect(() => { if (open) setA(iniziale ? { ...iniziale, risorse: iniziale.risorse.map(r => ({ ...r })) } : vuota()) }, [open, iniziale])

  const set = (p: Partial<Attivita>) => setA(x => ({ ...x, ...p }))
  const setR = (id: string, p: Partial<Risorsa>) => setA(x => ({ ...x, risorse: x.risorse.map(r => (r.id === id ? { ...r, ...p } : r)) }))
  const valide = a.risorse.filter(r => r.nome.trim() && r.costo > 0)
  const ok = a.nome.trim() && a.unita.trim() && a.volume > 0 && valide.length > 0
  const mese = totaleMese({ ...a, risorse: valide })

  function salva() {
    if (!ok) return
    onSalva({ ...a, id: a.id || `att-${Date.now().toString(36)}`, nome: a.nome.trim(), unita: a.unita.trim(), risorse: valide })
  }

  return (
    <Modal open={open} onClose={onClose} title={iniziale ? `Mapping · ${iniziale.nome}` : 'Nuova attività · mapping di processi e activity driver'} size="xl" className="abcost-map__box">
      <div className="abcost-map">
        <p className="abcost-map__intro">
          Prima di generare l'attività indica i processi e le risorse che la compongono e, per ognuna, l'activity driver:
          quanto tempo dedica (personale), che quota della risorsa usa o quanto costa per ogni unità prodotta.
        </p>

        <div className="abcost-map__testa">
          <InputField name="abc-nome" label="Attività" placeholder="Es. Check-in" value={a.nome} onChange={e => set({ nome: e.target.value })} />
          <SelectField name="abc-icona" label="Icona" value={a.icona} options={ICONE} onChange={e => set({ icona: e.target.value })} />
          <InputField name="abc-unita" label="Unità prodotta" placeholder="Es. check-in, fattura" value={a.unita} onChange={e => set({ unita: e.target.value })} />
          <InputField name="abc-volume" label="Volume al mese" type="number" min={0} value={a.volume || ''} onChange={e => set({ volume: Number(e.target.value) || 0 })} />
        </div>

        <h3 className="abcost-map__tit">Processi e activity driver</h3>
        <div className="sib-table-wrap">
          <table className="sib-table abcost-map__tab">
            <colgroup>
              <col className="abcost-map__c-nome" /><col className="abcost-map__c-sel" /><col className="abcost-map__c-sel" />
              <col className="abcost-map__c-num" /><col className="abcost-map__c-num" /><col className="abcost-map__c-num" /><col className="abcost-map__c-num" />
              <col className="abcost-map__c-imp" /><col className="abcost-map__c-az" />
            </colgroup>
            <thead><tr>
              <th>Processo / risorsa</th><th>Tipo</th><th>Activity driver</th>
              <th>Costo</th><th>Ore/giorno</th><th>% dedicata</th><th>Giorni</th>
              <th className="abcost-map__num">Al mese</th><th />
            </tr></thead>
            <tbody>
              {a.risorse.map(r => (
                <tr key={r.id}>
                  <td><InputField name={`n-${r.id}`} ariaLabel="Processo o risorsa" dense placeholder="Es. Receptionist" value={r.nome} onChange={e => setR(r.id, { nome: e.target.value })} /></td>
                  <td><SelectField name={`t-${r.id}`} ariaLabel="Tipo" value={r.tipo} options={TIPI} onChange={e => setR(r.id, { tipo: e.target.value as TipoRisorsa })} /></td>
                  <td><SelectField name={`d-${r.id}`} ariaLabel="Activity driver" value={r.driver} options={DRIVER} onChange={e => setR(r.id, { driver: e.target.value as Driver })} /></td>
                  <td>
                    <Tooltip text={r.driver === 'tempo' ? '€ all\'ora' : r.driver === 'quota' ? '€ al mese della risorsa' : '€ per unità prodotta'}>
                      <span className="abcost-map__campo"><NumCell value={r.costo} min={0} decimals={2} step={1} aria-label="Costo" onChange={n => setR(r.id, { costo: n })} /><em>€</em></span>
                    </Tooltip>
                  </td>
                  <td>{r.driver === 'tempo' ? <span className="abcost-map__campo"><NumCell value={r.oreGiorno ?? 8} min={0} max={24} decimals={1} aria-label="Ore al giorno" onChange={n => setR(r.id, { oreGiorno: n })} /><em>h</em></span> : <span className="sib-cell--muted">—</span>}</td>
                  <td>{r.driver !== 'unita' ? <span className="abcost-map__campo"><NumCell value={r.pct ?? 0} min={0} max={100} decimals={1} aria-label="Percentuale dedicata" onChange={n => setR(r.id, { pct: n })} /><em>%</em></span> : <span className="sib-cell--muted">—</span>}</td>
                  <td>{r.driver === 'tempo' ? <span className="abcost-map__campo"><NumCell value={r.giorni ?? 22} min={0} max={31} aria-label="Giorni al mese" onChange={n => setR(r.id, { giorni: n })} /><em>gg</em></span> : <span className="sib-cell--muted">—</span>}</td>
                  <td className="abcost-map__num">{eur(costoMese(r, a.volume))}</td>
                  <td>
                    <Tooltip text="Togli processo">
                      <button type="button" className="sib-btn sib-btn--icon" aria-label="Togli processo" disabled={a.risorse.length === 1}
                        onClick={() => setA(x => ({ ...x, risorse: x.risorse.filter(y => y.id !== r.id) }))}><i className="fa-solid fa-xmark" /></button>
                    </Tooltip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className="sib-btn sib-btn--ghost sib-btn--sm abcost-map__add" onClick={() => setA(x => ({ ...x, risorse: [...x.risorse, nuovaRisorsa()] }))}>
          <i className="fa-solid fa-plus" aria-hidden="true" /> Aggiungi processo
        </button>

        <div className="abcost-map__piede">
          <span className="abcost-map__anteprima">
            Costo al mese <strong>{eur(mese)}</strong>
            {a.volume > 0 && a.unita.trim() && <> · per {a.unita.trim()} <strong>{eur(mese / a.volume)}</strong></>}
          </span>
          <button type="button" className="sib-btn sib-btn--ghost" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={!ok} onClick={salva}>
            {iniziale ? 'Salva mapping' : 'Genera attività'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
