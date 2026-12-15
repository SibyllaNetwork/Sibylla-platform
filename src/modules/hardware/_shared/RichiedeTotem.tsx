import React, { useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import EmptyState from '../../../core/components/EmptyState'
import CatalogoTotem, { OrdiniTotem } from './CatalogoTotem'
import { useTotemMiei } from './possesso'
import './RichiedeTotem.sass'

/**
 * Pagine riservate a chi possiede totem (pianificazione, spazi in vendita,
 * gestione e diagnostica). Chi non ne ha vede le due strade possibili:
 * acquistare un totem da Sibylla o comprare spazi sui totem della rete.
 */
export default function RichiedeTotem({ navigate, titolo, children }: { navigate: (p: string) => void; titolo: string; children: React.ReactNode }) {
  const miei = useTotemMiei()
  if (miei.length) return <>{children}</>
  return <SenzaTotem navigate={navigate} titolo={titolo} />
}

export function SenzaTotem({ navigate, titolo }: { navigate: (p: string) => void; titolo: string }) {
  const [catalogo, setCatalogo] = useState(false)
  return (
    <div className="rqt">
      <PageHead title={titolo} subtitle="Questa funzione è per chi possiede totem Sibylla" />
      <section className="rqt__card">
        <EmptyState
          icon="display"
          title="Non hai ancora totem Sibylla"
          subtitle="Puoi comunque creare i tuoi spot nell'Editor palinsesti e mandarli in onda acquistando spazi sui totem degli altri membri della rete. Con un totem tuo li pianifichi quando vuoi e guadagni vendendo i tuoi spazi."
          action={
            <span className="rqt__acts">
              <button type="button" className="sib-btn sib-btn--secondary" onClick={() => setCatalogo(true)}><i className="fa-solid fa-display" aria-hidden="true" /> Acquista un totem</button>
              <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('totem-editor')}><i className="fa-solid fa-pen-ruler" aria-hidden="true" /> Crea uno spot</button>
              <button type="button" className="sib-btn sib-btn--primary" onClick={() => navigate('acquista-spazi')}><i className="fa-solid fa-cart-shopping" aria-hidden="true" /> Acquista spazi sulla rete</button>
            </span>
          }
        />
      </section>
      <OrdiniTotem />
      <CatalogoTotem open={catalogo} onClose={() => setCatalogo(false)} />
    </div>
  )
}
