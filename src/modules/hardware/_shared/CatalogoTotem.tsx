import React, { useState } from 'react'
import clsx from 'clsx'
import Modal from '../../../core/components/Modal'
import { InputField, SelectField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useTotemStore, CATALOGO_TOTEM, CITTA_RETE, eurT, type StatoOrdine } from '../../../store/useTotemStore'
import { useProfiloTotem } from './possesso'
import './CatalogoTotem.sass'

/**
 * Catalogo dei totem Sibylla: l'hotel sceglie modello e quantità, indica dove
 * installarli e invia l'ordine. Sibylla consegna, installa e collega il totem
 * alla rete; da lì compare in «I miei totem».
 */
export default function CatalogoTotem({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ordinaTotem = useTotemStore(s => s.ordinaTotem)
  const { chiave } = useProfiloTotem()
  const [modello, setModello] = useState(CATALOGO_TOTEM[0].id)
  const [quantita, setQuantita] = useState('1')
  const [struttura, setStruttura] = useState('')
  const [indirizzo, setIndirizzo] = useState('')
  const [citta, setCitta] = useState('Roma')
  const [posizione, setPosizione] = useState('Hall')
  const m = CATALOGO_TOTEM.find(x => x.id === modello)!
  const q = Number(quantita)
  const valido = struttura.trim() && indirizzo.trim()

  const invia = () => {
    ordinaTotem({ profilo: chiave, modelloId: modello, quantita: q, struttura: struttura.trim(), indirizzo: indirizzo.trim(), citta, posizione })
    toast.success(`Ordine inviato: ${q} × ${m.modello}. Un tecnico Sibylla ti contatterà per fissare l'installazione.`, 'Acquista un totem')
    setStruttura(''); setIndirizzo('')
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Acquista un totem Sibylla" size="lg">
      <div className="ctm">
        <div className="ctm__modelli" role="radiogroup" aria-label="Modello">
          {CATALOGO_TOTEM.map(x => (
            <button key={x.id} type="button" role="radio" aria-checked={modello === x.id} className={clsx('ctm__modello', modello === x.id && 'ctm__modello--on')} onClick={() => setModello(x.id)}>
              <span className="ctm__ico"><i className={`fa-solid fa-${x.icona}`} aria-hidden="true" /></span>
              <strong className="ctm__nome">{x.modello}</strong>
              <span className="ctm__desc">{x.descrizione}</span>
              <ul className="ctm__punti">{x.punti.map(p => <li key={p}><i className="fa-solid fa-check" aria-hidden="true" />{p}</li>)}</ul>
              <span className="ctm__prezzo"><strong>{eurT(x.prezzo)}</strong> + {eurT(x.canone)}/mese</span>
            </button>
          ))}
        </div>

        <div className="ctm__form">
          <InputField name="ord-struttura" label="Struttura" placeholder="Es. Hotel Archimede" value={struttura} onChange={e => setStruttura(e.target.value)} />
          <InputField name="ord-indirizzo" label="Indirizzo di installazione" placeholder="Via e numero civico" value={indirizzo} onChange={e => setIndirizzo(e.target.value)} />
          <SelectField name="ord-citta" label="Città" value={citta} onChange={e => setCitta(e.target.value)} options={CITTA_RETE.map(c => ({ value: c.nome, label: c.nome }))} />
          <SelectField name="ord-posizione" label="Dove va il totem" value={posizione} onChange={e => setPosizione(e.target.value)}
            options={['Hall', 'Reception', 'Ristorante', 'Bar', 'Area piscina', 'Ingresso', 'Spa'].map(v => ({ value: v, label: v }))} />
          <SelectField name="ord-quantita" label="Quantità" value={quantita} onChange={e => setQuantita(e.target.value)} options={[1, 2, 3, 4, 5].map(n => ({ value: String(n), label: String(n) }))} />
        </div>

        <div className="ctm__foot">
          <span className="ctm__tot">
            Totale <strong>{eurT(m.prezzo * q)}</strong> + canone {eurT(m.canone * q)}/mese
            <small>Consegna, installazione e collegamento alla rete inclusi · IVA esclusa</small>
          </span>
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={!valido} onClick={invia}><i className="fa-solid fa-paper-plane" aria-hidden="true" /> Invia l'ordine</button>
        </div>
      </div>
    </Modal>
  )
}

const PASSI_ORDINE: StatoOrdine[] = ['Ricevuto', 'In preparazione', 'In consegna', 'Installato']

/** Ordini di totem dell'utente collegato, con l'avanzamento. */
export function OrdiniTotem() {
  const ordini = useTotemStore(s => s.ordini)
  const { chiave } = useProfiloTotem()
  const miei = ordini.filter(o => o.profilo === chiave)
  if (!miei.length) return null
  return (
    <section className="ctm-ord">
      <h2 className="ctm-ord__title">Totem ordinati</h2>
      <ul className="ctm-ord__list">
        {miei.map(o => {
          const m = CATALOGO_TOTEM.find(x => x.id === o.modelloId)
          const i = PASSI_ORDINE.indexOf(o.stato)
          return (
            <li key={o.id} className="ctm-ord__row">
              <i className={`fa-solid fa-${m?.icona ?? 'display'} ctm-ord__ico`} aria-hidden="true" />
              <span className="ctm-ord__txt">
                <strong>{o.quantita} × {m?.modello}</strong>
                <span>{o.struttura} · {o.posizione} · {o.indirizzo}, {o.citta}</span>
              </span>
              <ol className="ctm-ord__passi">
                {PASSI_ORDINE.map((p, k) => <li key={p} className={clsx('ctm-ord__passo', k <= i && 'ctm-ord__passo--ok')}>{p}</li>)}
              </ol>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
