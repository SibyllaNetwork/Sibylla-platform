import React, { useState } from 'react'
import { InputField, SelectField } from '../../../core/components/form'
import type { PersonalizzazioneCamera, TipologiaCamera } from '../../../store/useTipologieCamereStore'
import { PERSONALIZZAZIONE_DEFAULT, minutiPulizia } from './personalizzazione'
import './TempiPuliziaTipologia.sass'

// ─── Tempi di pulizia della tipologia ─────────────────────────────────────────
//  Blocco del pannello Personalizza: minuti per pulizia in permanenza (rassetto)
//  e alla partenza, con la simulazione del carico di un soggiorno.

const MAX_PULIZIE_SIM = 14
const MAX_MINUTI = 240
const minuti = (n: number) => `${n} min`

interface Props {
  t: TipologiaCamera
  pers: PersonalizzazioneCamera
  disabled: boolean
  onChange: (p: PersonalizzazioneCamera) => void
}

export default function TempiPuliziaTipologia({ t, pers, disabled, onChange }: Props) {
  const tempi = pers.tempiPulizia ?? PERSONALIZZAZIONE_DEFAULT.tempiPulizia!
  const [pulizie, setPulizie] = useState(6)
  const tot = minutiPulizia(tempi, pulizie)
  const set = (k: 'permanenza' | 'partenza', v: string) =>
    onChange({ ...pers, tempiPulizia: { ...tempi, [k]: Math.min(MAX_MINUTI, Math.max(0, Math.round(Number(v) || 0))) } })

  return (
    <section className="pcam__block tpul">
      <header className="pcam__block-head">
        <span className="pcam__block-ico"><i className="fa-solid fa-stopwatch" /></span>
        <span className="pcam__block-titles">
          <h4>Tempi di pulizia</h4>
          <span>Minuti necessari per pulire una camera della tipologia, durante il soggiorno e alla partenza</span>
        </span>
      </header>

      <div className="tpul__fields">
        <InputField name={`tpul-perm-${t.id}`} label="Permanenza · min per pulizia" type="number" min={0} max={MAX_MINUTI}
          value={tempi.permanenza} disabled={disabled} onChange={(e) => set('permanenza', e.target.value)} />
        <InputField name={`tpul-part-${t.id}`} label="Partenza · min per pulizia" type="number" min={0} max={MAX_MINUTI}
          value={tempi.partenza} disabled={disabled} onChange={(e) => set('partenza', e.target.value)} />
      </div>

      <div className="tpul__sim">
        <span className="tpul__sim-lbl">Simulazione · pulizie in permanenza</span>
        <SelectField name={`tpul-sim-${t.id}`} ariaLabel="Pulizie in permanenza" className="tpul__sim-sel" value={pulizie}
          options={Array.from({ length: MAX_PULIZIE_SIM + 1 }, (_, i) => ({ value: i, label: String(i) }))}
          onChange={(e) => setPulizie(Number(e.target.value))} />
        <span className="tpul__sim-note"><i className="fa-solid fa-lock" /> 1 pulizia alla partenza</span>
      </div>

      <dl className="tpul__tot">
        <div><dt>Permanenza</dt><dd>{minuti(tot.permanenza)}</dd></div>
        <div><dt>Partenza</dt><dd>{minuti(tot.partenza)}</dd></div>
        <div className="tpul__tot-all"><dt>Totale · {pulizie + 1} {pulizie + 1 === 1 ? 'pulizia' : 'pulizie'}</dt><dd>{minuti(tot.totale)}</dd></div>
      </dl>
    </section>
  )
}
