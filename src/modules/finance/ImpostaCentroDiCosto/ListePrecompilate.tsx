import React, { useEffect, useMemo, useState } from 'react'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import { SearchField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { ripartizioneFoglia, useMatriceCostiStore } from '../../../store/useMatriceCostiStore'
import { QUADRANTI, Quadranti } from '../BudgetCosti/costiModello'
import {
  type Livello, type Nodo, type Tipo, MAX_LIVELLO, aggiungiFiglio, eliminaNodo, foglie, impostaTipo, isFoglia,
  percorsiFoglie, quotaFissa, rinominaNodo, useListeCentriStore,
} from './listeCentri'
import './ListePrecompilate.sass'

/**
 * Liste precompilate — un box per livello (L1 → L2 → L3 → L4), collegati a
 * radice: clic su un elemento e i suoi figli si aprono nel box accanto.
 *   • «+» nella testata del box aggiunge un elemento a quel livello; matita
 *     rinomina, cestino elimina (con conferma).
 *   • Solo l'ultimo livello del ramo (la voce di costo) è Fisso o Variabile.
 *   • La ripartizione in % della Matrice costi si legge qui in sola lettura,
 *     sulla stessa voce: le percentuali si impostano solo in Matrice costi.
 *   • Aprendo una voce, il box successivo ne mostra la scheda.
 *   • Le caselle scelgono cosa importare nei Centri configurati.
 */

const fmtK = (v: number) => (!v ? '—' : v >= 1_000_000
  ? `${(v / 1_000_000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} M€`
  : `${Math.round(v / 1000).toLocaleString('it-IT')}k €`)

function filtra(nodi: Nodo[], q: string): Nodo[] {
  if (!q) return nodi
  const ql = q.toLowerCase()
  const walk = (n: Nodo): Nodo | null => {
    const self = n.nome.toLowerCase().includes(ql)
    const figli = n.figli?.map(walk).filter(Boolean) as Nodo[] | undefined
    if (self || (figli && figli.length)) return { ...n, figli: self ? n.figli : figli }
    return null
  }
  return nodi.map(walk).filter(Boolean) as Nodo[]
}

const sommaAnnuo = (n: Nodo): number => (isFoglia(n) ? n.annuo ?? 0 : n.figli!.reduce((s, f) => s + sommaAnnuo(f), 0))

export default function ListePrecompilate({ selected, setSelected, onImporta, onApriMatrice, navigate }: {
  selected: Set<string>
  setSelected: React.Dispatch<React.SetStateAction<Set<string>>>
  onImporta: () => void
  onApriMatrice: () => void
  navigate: (p: string) => void
}) {
  const albero = useListeCentriStore(s => s.albero)
  const setAlbero = useListeCentriStore(s => s.setAlbero)
  const matAuto = useMatriceCostiStore(s => s.automatica)
  const matManuale = useMatriceCostiStore(s => s.manuale)
  const confirm = useConfirmStore(s => s.confirm)

  const [cerca, setCerca] = useState('')
  const [percorso, setPercorso] = useState<string[]>(['n-mn', 'n-cam', 'n-arredi'])
  const [inModifica, setInModifica] = useState<{ id: string; nome: string } | null>(null)

  // Ripartizione della Matrice per ogni foglia (sola lettura)
  const rip = useMemo(() => {
    const m = new Map<string, Quadranti>()
    for (const p of percorsiFoglie(albero)) m.set(p[p.length - 1].id, ripartizioneFoglia(p, matAuto, matManuale))
    return m
  }, [albero, matAuto, matManuale])

  const visibili = useMemo(() => filtra(albero, cerca.trim()), [albero, cerca])

  // Durante la ricerca si apre da solo il ramo del primo risultato
  useEffect(() => {
    const q = cerca.trim().toLowerCase()
    if (!q) return
    const trova = (nodi: Nodo[], su: string[]): string[] | null => {
      for (const n of nodi) {
        if (n.nome.toLowerCase().includes(q)) return [...su, n.id]
        const r = trova(n.figli ?? [], [...su, n.id])
        if (r) return r
      }
      return null
    }
    const r = trova(albero, [])
    if (r) setPercorso(r.slice(0, -1).length ? r.slice(0, -1) : r)
  }, [cerca, albero])

  // Box per livello: L1 = radici; ogni box successivo mostra i figli del nodo
  // aperto nel precedente. Se il nodo aperto è una foglia, il box dopo ne
  // mostra la scheda (e permette di scendere di un livello).
  const colonne: { livello: Livello; padre?: Nodo; nodi: Nodo[] }[] = [{ livello: 1, nodi: visibili }]
  for (let l = 1; l < MAX_LIVELLO; l++) {
    const col = colonne[l - 1]
    const padre = col.nodi.find(n => n.id === percorso[l - 1])
    if (!padre) break
    colonne.push({ livello: (l + 1) as Livello, padre, nodi: padre.figli ?? [] })
    if (isFoglia(padre)) break
  }
  const apri = (livello: Livello, id: string) => setPercorso(p => [...p.slice(0, livello - 1), id])
  const aperto = (livello: Livello, n: Nodo) => colonne[livello]?.padre?.id === n.id
  const briciole = colonne.slice(1).map(c => c.padre!).filter(Boolean)
  const nFoglie = useMemo(() => percorsiFoglie(albero).length, [albero])

  const toggleSel = (n: Nodo) => setSelected(prev => {
    const next = new Set(prev)
    const ids = foglie(n)
    const tutte = ids.every(id => next.has(id))
    ids.forEach(id => (tutte ? next.delete(id) : next.add(id)))
    return next
  })

  function aggiungi(livello: Livello, padre?: Nodo) {
    const id = `u${livello}-${Date.now().toString(36)}`
    const nome = livello === 1 ? 'Nuova radice' : 'Nuovo elemento'
    if (livello === 1) setAlbero(a => [...a, { id, nome, tipo: 'fisso' }])
    else if (padre) setAlbero(a => aggiungiFiglio(a, padre.id, { id, nome }))
    else return
    setInModifica({ id, nome })
    apri(livello, id)
  }
  function confermaNome() {
    if (!inModifica) return
    const nome = inModifica.nome.trim()
    if (nome) setAlbero(a => rinominaNodo(a, inModifica.id, nome))
    setInModifica(null)
  }
  async function elimina(n: Nodo) {
    const sotto = foglie(n).length
    const ok = await confirm({
      title: 'Elimina dalle liste',
      message: <>Eliminare <strong>{n.nome}</strong>{n.figli?.length ? <> e le sue {sotto} voci di costo</> : null}? I centri di costo già configurati non cambiano.</>,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setAlbero(a => eliminaNodo(a, n.id))
    setSelected(prev => { const x = new Set(prev); foglie(n).forEach(id => x.delete(id)); return x })
    toast.success(`${n.nome} eliminato dalle liste.`, 'Liste precompilate')
  }

  const riga = (n: Nodo, livello: Livello) => {
    const ids = foglie(n)
    const nSel = ids.filter(id => selected.has(id)).length
    const foglia = isFoglia(n)
    const editing = inModifica?.id === n.id
    const open = aperto(livello, n)
    const r = foglia ? rip.get(n.id) ?? null : null
    const daMatrice = foglia && !matAuto && !!matManuale[n.id]
    const tipo: Tipo | undefined = daMatrice && r ? (quotaFissa(r) >= 50 ? 'fisso' : 'variabile') : n.tipo
    return (
      <li key={n.id} className={`icc-lp__row ${open ? 'icc-lp__row--open' : ''} ${foglia ? 'icc-lp__row--foglia' : ''}`}>
        <div className="icc-lp__row-top">
          <input
            type="checkbox" className="sib-checkbox"
            checked={nSel > 0 && nSel === ids.length}
            ref={el => { if (el) el.indeterminate = nSel > 0 && nSel < ids.length }}
            onChange={() => toggleSel(n)} aria-label={`Seleziona ${n.nome}`}
          />
          {editing ? (
            <input
              className="sib-input icc-lp__edit" autoFocus value={inModifica!.nome} onFocus={e => e.target.select()}
              onChange={e => setInModifica({ id: n.id, nome: e.target.value })}
              onBlur={confermaNome}
              onKeyDown={e => { if (e.key === 'Enter') confermaNome(); if (e.key === 'Escape') setInModifica(null) }}
              aria-label="Nome"
            />
          ) : (
            <button type="button" className="icc-lp__name" onClick={() => { if (!(foglia && livello === MAX_LIVELLO)) apri(livello, n.id) }}
              aria-expanded={open}>
              <TruncatedText text={n.nome} className="icc-lp__txt" />
              {foglia
                ? <span className="icc-lp__imp">{fmtK(n.annuo ?? 0)}</span>
                : <span className="icc-lp__count">{n.figli!.length}</span>}
              {!(foglia && livello === MAX_LIVELLO) && <i className="fa-solid fa-chevron-right icc-lp__chev" aria-hidden="true" />}
            </button>
          )}
          {!editing && (
            <span className="icc-lp__acts">
              <Tooltip text="Rinomina">
                <button type="button" className="sib-btn sib-btn--icon" aria-label={`Rinomina ${n.nome}`} onClick={() => setInModifica({ id: n.id, nome: n.nome })}>
                  <i className="fa-solid fa-pen" />
                </button>
              </Tooltip>
              <Tooltip text="Elimina">
                <button type="button" className="sib-btn sib-btn--icon icc-lp__del" aria-label={`Elimina ${n.nome}`} onClick={() => elimina(n)}>
                  <i className="fa-solid fa-trash" />
                </button>
              </Tooltip>
            </span>
          )}
        </div>
        {foglia && !editing && (
          <div className="icc-lp__leaf">
            <Tooltip text={daMatrice ? 'Segue la ripartizione impostata in Matrice costi' : 'Classifica la voce come fissa o variabile'}>
              <span className="icc-lp__fv" role="group" aria-label={`${n.nome}: fisso o variabile`}>
                {(['fisso', 'variabile'] as Tipo[]).map(t => (
                  <button key={t} type="button" className={`icc-lp__fv-btn icc-lp__fv-btn--${t} ${tipo === t ? 'is-on' : ''}`}
                    aria-pressed={tipo === t} disabled={daMatrice}
                    onClick={() => setAlbero(a => impostaTipo(a, n.id, t))}>
                    {t === 'fisso' ? 'Fisso' : 'Variabile'}
                  </button>
                ))}
              </span>
            </Tooltip>
            {r && <Ripartizione rip={r} daMatrice={daMatrice} onApri={onApriMatrice} />}
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="icc-lp">
      <div className="icc-lp__bar">
        <SearchField name="icc-lp-cerca" value={cerca} placeholder="Cerca nelle liste, es. Materassi" className="icc-lp__cerca"
          onChange={e => setCerca(e.target.value)} onClear={() => setCerca('')} />
        <span className="icc-lp__bar-spazio" />
        <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('configuratore:costi-mapping')}>
          <i className="fa-solid fa-sitemap" aria-hidden="true" /> Mapping costi
        </button>
        <button type="button" className="sib-btn sib-btn--primary" disabled={selected.size === 0} onClick={onImporta}>
          <i className="fa-solid fa-file-import" aria-hidden="true" /> Importa selezionati ({selected.size})
        </button>
      </div>

      {/* Percorso aperto: radice › … › ultimo livello aperto */}
      <nav className="icc-lp__path" aria-label="Percorso">
        <span className="icc-lp__path-lbl"><i className="fa-solid fa-route" aria-hidden="true" /> Percorso</span>
        {briciole.length ? briciole.map((n, i) => (
          <React.Fragment key={n.id}>
            {i > 0 && <i className="fa-solid fa-chevron-right icc-lp__path-sep" aria-hidden="true" />}
            <button type="button" className={`icc-lp__path-item icc-lp__path-item--l${i + 1}`} onClick={() => setPercorso(p => p.slice(0, i + 1))}>
              <span className="icc-lp__path-lv">L{i + 1}</span>{n.nome}
            </button>
          </React.Fragment>
        )) : <span className="icc-lp__path-vuoto">Scegli una radice nel livello 1</span>}
      </nav>

      <div className="icc-lp__cols">
        {Array.from({ length: MAX_LIVELLO }, (_, i) => (i + 1) as Livello).map(livello => {
          const col = colonne[livello - 1]
          const scheda = !!col?.padre && isFoglia(col.padre)
          return (
            <section key={`${livello}-${col?.padre?.id ?? 'root'}`} className={`icc-lp__col icc-lp__col--l${livello} ${col ? '' : 'icc-lp__col--vuota'}`}
              aria-label={`Livello ${livello}`}>
              <header className="icc-lp__head">
                <span className="icc-lp__lv">L{livello}</span>
                <span className="icc-lp__tit">
                  <strong>Livello {livello}</strong>
                  <span>
                    {!col ? 'Apri un elemento del livello precedente'
                      : col.padre ? <>in <em>{col.padre.nome}</em></> : 'Radici, es. Utenze, Manutenzioni'}
                  </span>
                </span>
                {col && !scheda && (
                  <Tooltip text={col.padre ? `Aggiungi in ${col.padre.nome}` : 'Aggiungi una radice'}>
                    <button type="button" className="icc-lp__add" aria-label={`Aggiungi al livello ${livello}`}
                      onClick={() => aggiungi(livello, col.padre)}>
                      <i className="fa-solid fa-plus" aria-hidden="true" />
                    </button>
                  </Tooltip>
                )}
              </header>

              {!col ? (
                <div className="icc-lp__placeholder">
                  <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                  <span>Qui compaiono i figli dell'elemento aperto</span>
                </div>
              ) : scheda ? (
                <SchedaVoce
                  voce={col.padre!}
                  rip={rip.get(col.padre!.id) ?? null}
                  daMatrice={!matAuto && !!matManuale[col.padre!.id]}
                  puoScendere={livello <= MAX_LIVELLO}
                  onScendi={() => aggiungi(livello, col.padre)}
                  onApriMatrice={onApriMatrice}
                />
              ) : (
                <ul className="icc-lp__list">
                  {col.nodi.length
                    ? col.nodi.map(n => riga(n, livello))
                    : <li className="icc-lp__empty">{cerca ? 'Nessun risultato' : 'Nessun elemento: usa «+» per aggiungerne uno'}</li>}
                </ul>
              )}
              {col && !scheda && (
                <footer className="icc-lp__foot">
                  {col.nodi.length} {col.nodi.length === 1 ? 'elemento' : 'elementi'}
                  {col.nodi.length > 0 && <> · {fmtK(col.nodi.reduce((s, n) => s + sommaAnnuo(n), 0))}</>}
                </footer>
              )}
            </section>
          )
        })}
      </div>

      <p className="icc-lp__piede">
        {albero.length} radici · {nFoglie} voci di costo. Solo l'ultimo livello di ogni ramo è fisso o variabile; le percentuali si
        impostano in <button type="button" className="icc-lp__link" onClick={onApriMatrice}>Matrice costi</button> e qui si leggono.
      </p>
    </div>
  )
}

/** Barra a quattro colori + quote, in sola lettura. */
function Ripartizione({ rip, daMatrice, onApri }: { rip: Quadranti; daMatrice: boolean; onApri: () => void }) {
  const quote = QUADRANTI.filter(q => rip[q.id] > 0).sort((a, b) => rip[b.id] - rip[a.id])
  const testo = quote.map(q => `${q.nome} ${rip[q.id]}%`).join(' · ')
  return (
    <Tooltip text={`${testo}${daMatrice ? ' — impostata in Matrice costi' : ' — proposta del sistema'}. Le percentuali si modificano solo in Matrice costi.`}>
      <button type="button" className="icc-lp__rip" onClick={onApri} aria-label={`${testo}: apri la Matrice costi`}>
        <span className="icc-lp__rip-bar" aria-hidden="true">
          {QUADRANTI.filter(q => rip[q.id] > 0).map(q => (
            // --w = quota del quadrante (valore runtime)
            <span key={q.id} className={`icc-lp__seg icc-lp__q--${q.id}`} style={{ ['--w' as any]: `${rip[q.id]}%` }} />
          ))}
        </span>
        <span className="icc-lp__rip-txt">
          {quote.map(q => (
            <span key={q.id} className={`icc-lp__rip-q icc-lp__q--${q.id}`}>{q.breve} {rip[q.id]}%</span>
          ))}
        </span>
      </button>
    </Tooltip>
  )
}

/** Scheda della voce aperta (ultimo livello del ramo). */
function SchedaVoce({ voce, rip, daMatrice, puoScendere, onScendi, onApriMatrice }: {
  voce: Nodo
  rip: Quadranti | null
  daMatrice: boolean
  puoScendere: boolean
  onScendi: () => void
  onApriMatrice: () => void
}) {
  return (
    <div className="icc-lp__scheda">
      <span className="icc-lp__scheda-kicker">Voce di costo · ultimo livello</span>
      <strong className="icc-lp__scheda-nome">{voce.nome}</strong>
      <span className="icc-lp__scheda-imp">{fmtK(voce.annuo ?? 0)} <em>l'anno, struttura tipo</em></span>
      {rip && (
        <ul className="icc-lp__scheda-quote">
          {QUADRANTI.map(q => (
            <li key={q.id} className={`icc-lp__q--${q.id} ${rip[q.id] ? '' : 'is-zero'}`}>
              <span className="icc-lp__scheda-qn">{q.nome}</span>
              <span className="icc-lp__scheda-qbar">
                {/* --w = quota del quadrante (valore runtime) */}
                <span style={{ ['--w' as any]: `${rip[q.id]}%` }} />
              </span>
              <span className="icc-lp__scheda-qv">{rip[q.id]}%</span>
            </li>
          ))}
        </ul>
      )}
      <span className="icc-lp__scheda-nota">
        {daMatrice ? 'Ripartizione impostata in Matrice costi.' : 'Ripartizione proposta dal sistema.'}
      </span>
      <div className="icc-lp__scheda-az">
        <button type="button" className="sib-btn sib-btn--primary sib-btn--sm" onClick={onApriMatrice}>
          <i className="fa-solid fa-table-cells-large" aria-hidden="true" /> Modifica in Matrice costi
        </button>
        {puoScendere && (
          <button type="button" className="sib-btn sib-btn--ghost sib-btn--sm" onClick={onScendi}>
            <i className="fa-solid fa-plus" aria-hidden="true" /> Aggiungi sottolivello
          </button>
        )}
      </div>
    </div>
  )
}
