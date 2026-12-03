import React, { useEffect, useMemo, useState } from 'react'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import { SearchField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { ripartizioneFoglia, useMatriceCostiStore } from '../../../store/useMatriceCostiStore'
import { QUADRANTI, Quadrante, Quadranti } from '../BudgetCosti/costiModello'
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
  // L1: Variabili / Fissi + switch Diretti / Indiretti = quadrante della Matrice
  const [fv, setFv] = useState<'v' | 'f'>('v')
  const [di, setDi] = useState<'d' | 'i'>('d')
  const q = `${fv}${di}` as Quadrante
  // percorso aperto nei livelli reali: [L2, L3, L4]
  const [percorso, setPercorso] = useState<string[]>(['n-op', 'n-rist'])
  // elementi appena creati: restano visibili anche prima di avere una quota qui
  const [recenti, setRecenti] = useState<Set<string>>(new Set())
  const [inModifica, setInModifica] = useState<{ id: string; nome: string } | null>(null)

  // Ripartizione della Matrice per ogni foglia (sola lettura)
  const rip = useMemo(() => {
    const m = new Map<string, Quadranti>()
    for (const p of percorsiFoglie(albero)) m.set(p[p.length - 1].id, ripartizioneFoglia(p, matAuto, matManuale))
    return m
  }, [albero, matAuto, matManuale])

  // Albero ristretto alle voci che hanno una quota nel quadrante scelto
  const nelQuadrante = useMemo(() => {
    const walk = (n: Nodo): Nodo | null => {
      if (isFoglia(n)) return (rip.get(n.id)?.[q] ?? 0) > 0 || recenti.has(n.id) ? n : null
      const figli = n.figli!.map(walk).filter(Boolean) as Nodo[]
      return figli.length || recenti.has(n.id) ? { ...n, figli: figli.length ? figli : undefined } : null
    }
    return albero.map(walk).filter(Boolean) as Nodo[]
  }, [albero, rip, q, recenti])
  const visibili = useMemo(() => filtra(nelQuadrante, cerca.trim()), [nelQuadrante, cerca])

  /** Voci e importo (quota del quadrante) di un gruppo di L1. */
  const datiGruppo = (qq: Quadrante) => {
    let n = 0; let imp = 0
    for (const f of percorsiFoglie(albero)) {
      const leaf = f[f.length - 1]
      const quota = rip.get(leaf.id)?.[qq] ?? 0
      if (quota > 0) { n++; imp += (leaf.annuo ?? 0) * quota / 100 }
    }
    return { n, imp }
  }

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
    const r = trova(nelQuadrante, [])
    if (r) setPercorso(r.slice(0, -1).length ? r.slice(0, -1) : r)
  }, [cerca, nelQuadrante])

  // Box per livello: L1 = Variabili / Fissi; L2 = macro-categorie del
  // quadrante; ogni box successivo mostra i figli del nodo aperto nel
  // precedente. Se il nodo aperto è una foglia, il box dopo ne mostra la scheda.
  const colonne: { livello: Livello; padre?: Nodo; nodi: Nodo[] }[] = [{ livello: 2, nodi: visibili }]
  for (let l = 2; l < MAX_LIVELLO; l++) {
    const col = colonne[l - 2]
    const padre = col.nodi.find(n => n.id === percorso[l - 2])
    if (!padre) break
    colonne.push({ livello: (l + 1) as Livello, padre, nodi: padre.figli ?? [] })
    if (isFoglia(padre)) break
  }
  const apri = (livello: Livello, id: string) => setPercorso(p => [...p.slice(0, livello - 2), id])
  const aperto = (livello: Livello, n: Nodo) => colonne.find(c => c.livello === livello + 1)?.padre?.id === n.id
  const briciole = colonne.slice(1).map(c => c.padre!).filter(Boolean)
  const nomeGruppo = (g: 'v' | 'f') => (g === 'v' ? 'Variabili' : 'Fissi')
  const nomeQ = `${nomeGruppo(fv)} ${di === 'd' ? 'diretti' : 'indiretti'}`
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
    const nome = livello === 2 ? 'Nuova macro-categoria' : 'Nuovo elemento'
    const tipo: Tipo = fv === 'f' ? 'fisso' : 'variabile'
    if (livello === 2) setAlbero(a => [...a, { id, nome, tipo }])
    else if (padre) setAlbero(a => aggiungiFiglio(a, padre.id, { id, nome, tipo }))
    else return
    setRecenti(x => new Set(x).add(id))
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
                    onClick={() => {
                      if (tipo === t) return
                      setAlbero(a => impostaTipo(a, n.id, t))
                      if ((t === 'fisso') !== (fv === 'f')) toast.info(`${n.nome} passa fra i costi ${t === 'fisso' ? 'fissi' : 'variabili'}: la trovi lì, nel livello 1.`, 'Liste precompilate')
                    }}>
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
        <button type="button" className="icc-lp__path-item icc-lp__path-item--l1" onClick={() => setPercorso([])}>
          <span className="icc-lp__path-lv">L1</span>{nomeQ}
        </button>
        {briciole.map((n, i) => (
          <React.Fragment key={n.id}>
            <i className="fa-solid fa-chevron-right icc-lp__path-sep" aria-hidden="true" />
            <button type="button" className={`icc-lp__path-item icc-lp__path-item--l${i + 2}`} onClick={() => setPercorso(p => p.slice(0, i + 1))}>
              <span className="icc-lp__path-lv">L{i + 2}</span>{n.nome}
            </button>
          </React.Fragment>
        ))}
      </nav>

      <div className="icc-lp__cols">
        {/* L1: natura del costo — Variabili / Fissi, con lo switch Diretti / Indiretti */}
        <section className="icc-lp__col icc-lp__col--l1" aria-label="Livello 1">
          <header className="icc-lp__head">
            <span className="icc-lp__lv">L1</span>
            <span className="icc-lp__tit">
              <strong>Livello 1</strong>
              <span>Natura del costo</span>
            </span>
          </header>
          <div className="icc-lp__di" role="radiogroup" aria-label="Diretti o indiretti">
            {(['d', 'i'] as const).map(x => (
              <button key={x} type="button" role="radio" aria-checked={di === x}
                className={`icc-lp__di-btn ${di === x ? 'is-on' : ''}`} onClick={() => setDi(x)}>
                {x === 'd' ? 'Diretti' : 'Indiretti'}
              </button>
            ))}
          </div>
          <ul className="icc-lp__list icc-lp__list--l1">
            {(['v', 'f'] as const).map(g => {
              const qq = `${g}${di}` as Quadrante
              const d = datiGruppo(qq)
              return (
                <li key={g} className={`icc-lp__row icc-lp__row--gruppo ${fv === g ? 'icc-lp__row--open' : ''}`}>
                  <button type="button" className={`icc-lp__gruppo icc-lp__q--${qq}`} onClick={() => setFv(g)} aria-pressed={fv === g}>
                    <span className="icc-lp__gruppo-dot" aria-hidden="true" />
                    <span className="icc-lp__gruppo-txt">
                      <strong>{nomeGruppo(g)}</strong>
                      <span>{QUADRANTI.find(x => x.id === qq)!.nome}</span>
                    </span>
                    <span className="icc-lp__gruppo-num">
                      <strong>{fmtK(d.imp)}</strong>
                      <span>{d.n} voci</span>
                    </span>
                    <i className="fa-solid fa-chevron-right icc-lp__chev" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
          <footer className="icc-lp__foot">
            {(() => {
              const dd = datiGruppo(`v${di}` as Quadrante).imp + datiGruppo(`f${di}` as Quadrante).imp
              const altro = datiGruppo(`v${di === 'd' ? 'i' : 'd'}` as Quadrante).imp + datiGruppo(`f${di === 'd' ? 'i' : 'd'}` as Quadrante).imp
              const tot = dd + altro
              return <>Costi {di === 'd' ? 'diretti' : 'indiretti'}: {fmtK(dd)} · {tot ? Math.round((dd / tot) * 100) : 0}% del totale</>
            })()}
          </footer>
        </section>

        {([2, 3, 4] as Livello[]).map(livello => {
          const col = colonne.find(c => c.livello === livello)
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
                      : col.padre ? <>in <em>{col.padre.nome}</em></> : <>Macro-categorie · <em>{nomeQ}</em></>}
                  </span>
                </span>
                {col && !scheda && (
                  <Tooltip text={col.padre ? `Aggiungi in ${col.padre.nome}` : `Aggiungi una macro-categoria ai ${nomeQ.toLowerCase()}`}>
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
                  quota={rip.get(col.padre!.id)?.[q] ?? 0}
                  nomeQ={nomeQ}
                  onScendi={() => aggiungi(livello, col.padre)}
                  onApriMatrice={onApriMatrice}
                />
              ) : (
                <ul className="icc-lp__list">
                  {col.nodi.length
                    ? col.nodi.map(n => riga(n, livello))
                    : <li className="icc-lp__empty">{cerca ? 'Nessun risultato' : `Nessuna voce nei ${nomeQ.toLowerCase()}: usa «+» per aggiungerne una`}</li>}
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
        {albero.length} macro-categorie · {nFoglie} voci di costo. Il livello 1 divide i costi in variabili e fissi, diretti o indiretti;
        una voce divisa fra più quadranti compare in ognuno con la sua quota. Le percentuali si impostano in <button type="button" className="icc-lp__link" onClick={onApriMatrice}>Matrice costi</button> e qui si leggono.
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
function SchedaVoce({ voce, rip, daMatrice, puoScendere, quota, nomeQ, onScendi, onApriMatrice }: {
  voce: Nodo
  quota: number
  nomeQ: string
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
      {quota > 0 && quota < 100 && (
        <span className="icc-lp__scheda-nota">Nei {nomeQ.toLowerCase()} pesa il {quota}%: {fmtK((voce.annuo ?? 0) * quota / 100)}.</span>
      )}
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
