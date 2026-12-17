import React, { useEffect, useState } from 'react'
import { DatePickerField, InputField, SelectField } from '../../../core/components/form'
import type { KitCortesia, PersonalizzazioneCamera, TipologiaCamera } from '../../../store/useTipologieCamereStore'
import { PERSONALIZZAZIONE_DEFAULT, kitDelSoggiorno } from './personalizzazione'
import { ospiti as ospitiTxt } from './catalogo'
import './KitCortesiaTipologia.sass'

// ─── Kit di cortesia della tipologia ──────────────────────────────────────────
//  Blocco del pannello Personalizza: un kit per ospite al check-in (nessuno in
//  permanenza né al check-out). Descrizione e costo si modificano in bozza e si
//  salvano col pulsante del blocco; il soggiorno simulato non viene salvato.

const MAX_NOTTI_SIM = 14
const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const isoOggi = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const daIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : new Date()
}
const piuGiorni = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const breve = (d: Date) => d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
const cifra = (n: number) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const kit = (n: number) => `${n} kit`

interface Props {
  t: TipologiaCamera
  pers: PersonalizzazioneCamera
  disabled: boolean
  /** Registra subito il kit della tipologia. */
  onSalva: (k: KitCortesia) => void
}

export default function KitCortesiaTipologia({ t, pers, disabled, onSalva }: Props) {
  const salvato = pers.kitCortesia ?? PERSONALIZZAZIONE_DEFAULT.kitCortesia!
  const [bozza, setBozza] = useState(salvato)
  // Costo come testo, per scriverlo all'italiana (2,50) senza perdere la virgola mentre si digita.
  const [costoTxt, setCostoTxt] = useState(cifra(salvato.costo))
  const ripristina = () => { setBozza(salvato); setCostoTxt(cifra(salvato.costo)) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(ripristina, [salvato.descrizione, salvato.costo])
  const modificato = bozza.descrizione !== salvato.descrizione || bozza.costo !== salvato.costo
  const valido = bozza.descrizione.trim() !== '' && bozza.costo >= 0

  // Soggiorno simulato
  const maxOspiti = Math.max(1, t.capacita + t.lettiExtra)
  const [checkIn, setCheckIn] = useState(isoOggi)
  const [ospiti, setOspiti] = useState(Math.min(2, maxOspiti))
  const [notti, setNotti] = useState(4)
  useEffect(() => { if (ospiti > maxOspiti) setOspiti(maxOspiti) }, [maxOspiti, ospiti])

  const arrivo = daIso(checkIn)
  const partenza = piuGiorni(arrivo, notti)
  const sim = kitDelSoggiorno(bozza, ospiti)
  const permanenza = notti > 1 ? `${breve(piuGiorni(arrivo, 1))} – ${breve(piuGiorni(partenza, -1))}` : 'Nessuna notte intermedia'
  const competenza = arrivo.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })

  const fasi = [
    { id: 'in', label: 'Check-in', ico: 'fa-solid fa-circle', data: breve(arrivo), n: sim.checkIn },
    { id: 'perm', label: 'Permanenza', ico: 'fa-solid fa-circle-small', data: permanenza, n: sim.permanenza },
    { id: 'out', label: 'Check-out', ico: 'fa-regular fa-circle', data: breve(partenza), n: sim.checkOut },
  ]

  return (
    <section className="pcam__block kitc">
      <header className="pcam__block-head">
        <span className="pcam__block-ico"><i className="fa-solid fa-gift" /></span>
        <span className="pcam__block-titles">
          <h4>Kit cortesia</h4>
          <span>Un kit per ospite al check-in</span>
        </span>
      </header>

      <div className="kitc__fields">
        <InputField name={`kitc-desc-${t.id}`} label="Descrizione del kit" placeholder="Es. Kit Classic · Sapone e docciaschiuma"
          value={bozza.descrizione} disabled={disabled} error={bozza.descrizione.trim() ? undefined : 'Obbligatoria'}
          onChange={(e) => setBozza({ ...bozza, descrizione: e.target.value })} />
        <InputField name={`kitc-costo-${t.id}`} label="Costo per kit" iconRight="fa-solid fa-euro-sign"
          className="kitc__costo" value={costoTxt} disabled={disabled}
          onBlur={() => setCostoTxt(cifra(bozza.costo))}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d,.]/g, '')
            setCostoTxt(v)
            setBozza({ ...bozza, costo: Math.max(0, Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v) || 0) })
          }} />
      </div>

      <div className="kitc__sim">
        <span className="kitc__sim-title"><i className="fa-light fa-calendar" /> Simula un soggiorno</span>
        <div className="kitc__sim-fields">
          <DatePickerField name={`kitc-in-${t.id}`} label="Check-in" value={checkIn} onChange={(e) => e.target.value && setCheckIn(e.target.value)} />
          <SelectField name={`kitc-osp-${t.id}`} label="Ospiti al check-in" value={ospiti}
            options={Array.from({ length: maxOspiti }, (_, i) => ({ value: i + 1, label: ospitiTxt(i + 1) }))}
            onChange={(e) => setOspiti(Number(e.target.value))} />
          <SelectField name={`kitc-notti-${t.id}`} label="Durata" value={notti}
            options={Array.from({ length: MAX_NOTTI_SIM }, (_, i) => ({ value: i + 1, label: i === 0 ? '1 notte' : `${i + 1} notti` }))}
            onChange={(e) => setNotti(Number(e.target.value))} />
        </div>

        <div className="kitc__fasi">
          {fasi.map((f) => (
            <div key={f.id} className={'kitc__fase' + (f.n > 0 ? ' is-on' : '')}>
              <span className="kitc__fase-lbl"><i className={f.ico} /> {f.label}</span>
              <span className="kitc__fase-data">{f.data}</span>
              <strong className="kitc__fase-n">{kit(f.n)}</strong>
            </div>
          ))}
        </div>

        <div className="kitc__tot">
          <span className="kitc__tot-txt">
            <strong>Costo dei kit per il soggiorno</strong>
            <span>Mese di competenza · {competenza}</span>
          </span>
          <span className="kitc__tot-val">{euro(sim.costo)}</span>
        </div>
      </div>

      <footer className="kitc__foot">
        <span className="kitc__note"><i className="fa-light fa-flask" /> Il soggiorno è solo una simulazione e non viene salvato</span>
        <span className="kitc__acts">
          <button type="button" className="sib-btn sib-btn--secondary" disabled={disabled || !modificato} onClick={ripristina}>
            Annulla modifiche
          </button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={disabled || !modificato || !valido}
            onClick={() => onSalva({ descrizione: bozza.descrizione.trim(), costo: Math.round(bozza.costo * 100) / 100 })}>
            Salva kit cortesia
          </button>
        </span>
      </footer>
    </section>
  )
}
