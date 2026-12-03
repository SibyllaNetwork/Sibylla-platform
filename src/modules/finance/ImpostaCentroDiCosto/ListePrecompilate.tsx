import React, { useEffect, useMemo, useState } from 'react'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import { SearchField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { ripartizioneFoglia, useMatriceCostiStore } from '../../../store/useMatriceCostiStore'
import { QUADRANTI, Quadrante, Quadranti } from '../BudgetCosti/costiModello'
import {
  type Livello, type Nodo, type Tipo, LIBERE, MAX_LIVELLO, NOME_LIBERE, aggiungiFiglio, spostaVoci, eliminaNodo, foglie, impostaTipo, isFoglia,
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

export default function ListePrecompilate({ selected, setSelected, onImporta, onApriMatrice }: {
  selected: Set<string>
  setSelected: React.Dispatch<React.SetStateAction<Set<string>>>
  onImporta: () => void
  onApriMatrice: () => void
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
  // nodo (L2 o L3) di cui si scelgono le voci della Matrice
  const [scegliIn, setScegliIn] = useState<{ nodo: Nodo; livello: Livello } | null>(null)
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
      const figli = (n.figli ?? []).map(walk).filter(Boolean) as Nodo[]
      // un gruppo ancora vuoto resta visibile, per poterlo riempire
      const vuoto = !(n.figli ?? []).length
      return figli.length || vuoto || recenti.has(n.id) ? { ...n, figli } : null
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
    // Qui si creano solo macro-categorie (L2) e centri (L3): le voci di costo
    // nascono in Matrice costi e si aggiungono ai rami con «Aggiungi o togli voci»
    const nome = livello === 2 ? 'Nuova macro-categoria' : 'Nuovo centro di costo'
    if (livello === 2) setAlbero(a => [...a, { id, nome, gruppo: true, figli: [] }])
    else if (padre) setAlbero(a => aggiungiFiglio(a, padre.id, { id, nome, gruppo: true, figli: [] }))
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
  /** Toglie una voce dal suo ramo: va in «Voci da assegnare», resta in Matrice. */
  function togli(n: Nodo) {
    setAlbero(a => spostaVoci(a, [n.id], LIBERE))
    setPercorso(p => p.filter(id => id !== n.id))
    toast.success(`${n.nome} è ora fra le «${NOME_LIBERE}»: resta in Matrice costi.`, 'Voce tolta dal ramo')
  }
  async function elimina(n: Nodo) {
    const voci = foglie(n).filter(id => id !== n.id)
    const ok = await confirm({
      title: isFoglia(n) ? 'Elimina voce di costo' : 'Elimina dalle liste',
      message: isFoglia(n)
        ? <>Eliminare la voce <strong>{n.nome}</strong>? Sparisce dalle liste e dalla Matrice costi. I centri già configurati non cambiano.</>
        : <>Eliminare <strong>{n.nome}</strong>?{voci.length ? <> Le sue {voci.length} voci di costo non si perdono: passano fra le «{NOME_LIBERE}».</> : null}</>,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setAlbero(a => eliminaNodo(spostaVoci(a, voci, LIBERE), n.id))
    if (isFoglia(n)) setSelected(prev => { const x = new Set(prev); x.delete(n.id); return x })
    setPercorso(p => { const i = p.indexOf(n.id); return i >= 0 ? p.slice(0, i) : p })
    toast.success(`${n.nome} eliminato.`, 'Liste precompilate')
  }

  /** Salva la scelta delle voci per un nodo: le spuntate vanno lì, le tolte fra le da assegnare. */
  function salvaVoci(nodo: Nodo, ids: string[]) {
    const prima = (nodo.figli ?? []).filter(isFoglia).map(f => f.id)
    const entra = ids.filter(id => !prima.includes(id))
    const esce = prima.filter(id => !ids.includes(id))
    setAlbero(a => spostaVoci(spostaVoci(a, entra, nodo.id), esce, LIBERE))
    setScegliIn(null)
    toast.success(`${nodo.nome}: ${entra.length} ${entra.length === 1 ? 'voce aggiunta' : 'voci aggiunte'}, ${esce.length} ${esce.length === 1 ? 'tolta' : 'tolte'}.`, 'Liste precompilate')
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
              onDoubleClick={() => setInModifica({ id: n.id, nome: n.nome })} aria-expanded={open}>
              <TruncatedText text={n.nome} className="icc-lp__txt" />
              {foglia
                ? <span className="icc-lp__imp">{fmtK(n.annuo ?? 0)}</span>
                : <span className="icc-lp__count">{n.figli!.length}</span>}
              {!(foglia && livello === MAX_LIVELLO) && <i className="fa-solid fa-chevron-right icc-lp__chev" aria-hidden="true" />}
            </button>
          )}
          {!editing && (
            <span className="icc-lp__acts">
              {n.id !== LIBERE && (
              <Tooltip text="Rinomina (o doppio clic sul nome)">
                <button type="button" className="sib-btn sib-btn--icon" aria-label={`Rinomina ${n.nome}`} onClick={() => setInModifica({ id: n.id, nome: n.nome })}>
                  <i className="fa-solid fa-pen" />
                </button>
              </Tooltip>
              )}
              {foglia && (
                <Tooltip text="Togli da questo ramo (resta in Matrice costi)">
                  <button type="button" className="sib-btn sib-btn--icon" aria-label={`Togli ${n.nome} dal ramo`} onClick={() => togli(n)}>
                    <i className="fa-solid fa-arrow-right-from-bracket" />
                  </button>
                </Tooltip>
              )}
              {n.id !== LIBERE && (
              <Tooltip text={foglia ? 'Elimina la voce' : 'Elimina (le voci restano, fra quelle da assegnare)'}>
                <button type="button" className="sib-btn sib-btn--icon icc-lp__del" aria-label={`Elimina ${n.nome}`} onClick={() => elimina(n)}>
                  <i className="fa-solid fa-trash" />
                </button>
              </Tooltip>
              )}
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
          {/* Switch Diretti | Indiretti: cursore che scorre, con importo e quota di ciascun lato */}
          <div className={`icc-lp__di icc-lp__di--${di}`} role="radiogroup" aria-label="Diretti o indiretti">
            <span className="icc-lp__di-thumb" aria-hidden="true" />
            {(['d', 'i'] as const).map(x => {
              const imp = datiGruppo(`v${x}` as Quadrante).imp + datiGruppo(`f${x}` as Quadrante).imp
              const tot = imp + datiGruppo(`v${x === 'd' ? 'i' : 'd'}` as Quadrante).imp + datiGruppo(`f${x === 'd' ? 'i' : 'd'}` as Quadrante).imp
              return (
                <button key={x} type="button" role="radio" aria-checked={di === x}
                  className={`icc-lp__di-btn ${di === x ? 'is-on' : ''}`} onClick={() => setDi(x)}>
                  <i className={`fa-solid ${x === 'd' ? 'fa-bullseye-arrow' : 'fa-diagram-project'} icc-lp__di-ico`} aria-hidden="true" />
                  <span className="icc-lp__di-txt">
                    <strong>{x === 'd' ? 'Diretti' : 'Indiretti'}</strong>
                    <em>{fmtK(imp)} · {tot ? Math.round((imp / tot) * 100) : 0}%</em>
                  </span>
                </button>
              )
            })}
          </div>
          <ul className="icc-lp__list icc-lp__list--l1" key={di}>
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
                {col && !scheda && livello < MAX_LIVELLO && (
                  <Tooltip text={col.padre ? `Nuovo centro di costo in ${col.padre.nome}` : 'Nuova macro-categoria'}>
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
                  quota={rip.get(col.padre!.id)?.[q] ?? 0}
                  nomeQ={nomeQ}
                  onTogli={() => togli(col.padre!)}
                  onApriMatrice={onApriMatrice}
                />
              ) : (
                <ul className="icc-lp__list">
                  {col.nodi.length
                    ? col.nodi.map(n => riga(n, livello))
                    : <li className="icc-lp__empty">{cerca ? 'Nessun risultato' : col.padre ? 'Ancora vuoto: aggiungi le voci della Matrice costi qui sotto' : 'Nessuna macro-categoria: usa «+»'}</li>}
                </ul>
              )}
              {col && !scheda && col.padre && (
                <button type="button" className="icc-lp__voci-btn" onClick={() => setScegliIn({ nodo: col.padre!, livello: (livello - 1) as Livello })}>
                  <i className="fa-solid fa-list-check" aria-hidden="true" />
                  <span>Aggiungi o togli voci <em>in {col.padre.nome}</em></span>
                </button>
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

      <VociPicker
        aperto={scegliIn}
        albero={albero}
        rip={rip}
        q={q}
        nomeQ={nomeQ}
        onClose={() => setScegliIn(null)}
        onSalva={salvaVoci}
        onApriMatrice={onApriMatrice}
      />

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
function SchedaVoce({ voce, rip, daMatrice, quota, nomeQ, onTogli, onApriMatrice }: {
  voce: Nodo
  quota: number
  nomeQ: string
  rip: Quadranti | null
  daMatrice: boolean
  onTogli: () => void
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
        <button type="button" className="sib-btn sib-btn--ghost sib-btn--sm" onClick={onTogli}>
          <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" /> Togli da questo ramo
        </button>
      </div>
    </div>
  )
}

/** Scelta delle voci di costo (dalla Matrice) da mettere sotto un nodo L2/L3:
 *  seguendo la gerarchia, sotto un L2 la voce diventa L3, sotto un L3 diventa L4.
 *  Si vedono le voci del quadrante scelto al livello 1. */
function VociPicker({ aperto, albero, rip, q, nomeQ, onClose, onSalva, onApriMatrice }: {
  aperto: { nodo: Nodo; livello: Livello } | null
  albero: Nodo[]
  rip: Map<string, Quadranti>
  q: Quadrante
  nomeQ: string
  onClose: () => void
  onSalva: (nodo: Nodo, ids: string[]) => void
  onApriMatrice: () => void
}) {
  const [scelte, setScelte] = useState<Set<string>>(new Set())
  const [cerca, setCerca] = useState('')
  useEffect(() => {
    if (!aperto) return
    setCerca('')
    setScelte(new Set((aperto.nodo.figli ?? []).filter(isFoglia).map(f => f.id)))
  }, [aperto])

  const voci = useMemo(() => percorsiFoglie(albero)
    .filter(p => (rip.get(p[p.length - 1].id)?.[q] ?? 0) > 0)
    .map(p => ({ nodo: p[p.length - 1], dove: p.slice(0, -1).map(n => n.nome).join(' › ') || '—', quota: rip.get(p[p.length - 1].id)![q] })),
  [albero, rip, q])

  if (!aperto) return null
  const ql = cerca.trim().toLowerCase()
  const lista = voci.filter(v => !ql || v.nodo.nome.toLowerCase().includes(ql) || v.dove.toLowerCase().includes(ql))
  const gruppi = lista.reduce<Record<string, typeof lista>>((acc, v) => { (acc[v.dove] ||= []).push(v); return acc }, {})
  const prima = new Set((aperto.nodo.figli ?? []).filter(isFoglia).map(f => f.id))
  const entra = Array.from(scelte).filter(id => !prima.has(id)).length
  const esce = Array.from(prima).filter(id => !scelte.has(id)).length
  const toggle = (id: string) => setScelte(s => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x })

  return (
    <Modal open onClose={onClose} title={`Voci di costo in ${aperto.nodo.nome}`} size="md">
      <div className="icc-lp-pick">
        <p className="icc-lp-pick__intro">
          Spunta le voci di costo della Matrice ({nomeQ.toLowerCase()}) da mettere in <strong>{aperto.nodo.nome}</strong>: diventano
          voci di livello {aperto.livello + 1}. Togliendo la spunta, la voce passa fra le «{NOME_LIBERE}» e resta in Matrice costi.
        </p>
        <SearchField name="icc-lp-pick-cerca" value={cerca} placeholder="Cerca una voce o un ramo"
          onChange={e => setCerca(e.target.value)} onClear={() => setCerca('')} />
        <div className="icc-lp-pick__lista">
          {Object.entries(gruppi).map(([dove, vs]) => (
            <div key={dove} className="icc-lp-pick__gruppo">
              <span className="icc-lp-pick__dove">{dove}</span>
              {vs.map(v => (
                <label key={v.nodo.id} className={`icc-lp-pick__voce ${scelte.has(v.nodo.id) ? 'is-on' : ''}`}>
                  <input type="checkbox" className="sib-checkbox" checked={scelte.has(v.nodo.id)} onChange={() => toggle(v.nodo.id)} />
                  <TruncatedText text={v.nodo.nome} className="icc-lp-pick__nome" />
                  <span className="icc-lp-pick__imp">{fmtK(v.nodo.annuo ?? 0)}</span>
                  <span className={`icc-lp-pick__q icc-lp__q--${q}`}>{v.quota}%</span>
                </label>
              ))}
            </div>
          ))}
          {!lista.length && (
            <p className="icc-lp-pick__vuoto">
              Nessuna voce. Le voci di costo si creano in{' '}
              <button type="button" className="icc-lp__link" onClick={() => { onClose(); onApriMatrice() }}>Matrice costi</button>.
            </p>
          )}
        </div>
        <div className="icc-lp-pick__azioni">
          <span className="icc-lp-pick__conto">
            {entra || esce ? <>{entra ? `+${entra} da aggiungere` : ''}{entra && esce ? ' · ' : ''}{esce ? `−${esce} da togliere` : ''}</> : 'Nessuna modifica'}
          </span>
          <button type="button" className="sib-btn sib-btn--ghost" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={!entra && !esce} onClick={() => onSalva(aperto.nodo, Array.from(scelte))}>Salva</button>
        </div>
      </div>
    </Modal>
  )
}
