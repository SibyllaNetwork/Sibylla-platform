import React, { useState } from 'react'
import Modal from './Modal'
import Tooltip from './Tooltip'
import { ACRONIMI, AcronimoDef } from './acronimi'
import './AcronimiInfo.sass'

interface AcronimiInfoProps {
  /** Sigle presenti nella pagina, nell'ordine in cui elencarle (chiavi del glossario). */
  sigle: string[]
  /** Abbreviazioni locali alla pagina, non (ancora) nel glossario condiviso. */
  extra?: Record<string, AcronimoDef>
}

/**
 * Icona «i» che apre una piccola modale con tutte le sigle usate nella pagina:
 * scioglimento + una riga di spiegazione, presi dal glossario `acronimi.ts`.
 * Si monta dall'header standard con `<PageHead sigle={[...]} />`.
 */
export default function AcronimiInfo({ sigle, extra }: AcronimiInfoProps) {
  const [open, setOpen] = useState(false)
  const voci = sigle
    .map(s => [s, extra?.[s] ?? ACRONIMI[s]] as const)
    .filter((v): v is readonly [string, AcronimoDef] => !!v[1])
  if (!voci.length) return null

  return (
    <>
      <Tooltip text="Sigle usate in questa pagina">
        <button type="button" className="acrinfo__btn" aria-label="Sigle usate in questa pagina" onClick={() => setOpen(true)}>
          <i className="fa-solid fa-circle-info" aria-hidden="true" />
        </button>
      </Tooltip>
      <Modal open={open} onClose={() => setOpen(false)} title="Sigle della pagina" size="sm">
        <dl className="acrinfo__list">
          {voci.map(([sigla, d]) => (
            <div key={sigla} className="acrinfo__row">
              <dt className="acrinfo__sigla">{sigla}</dt>
              <dd className="acrinfo__def">
                <span className="acrinfo__esteso">{d.esteso}</span>
                <span className="acrinfo__spieg">{d.spiegazione}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Modal>
    </>
  )
}
