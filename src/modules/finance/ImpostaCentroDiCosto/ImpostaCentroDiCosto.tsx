import React, { useEffect, useMemo, useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import Pagination from '../../../core/components/Pagination'
import AlertBanner from '../../../core/components/AlertBanner'
import FilterToolbar from '../../../core/components/FilterToolbar'
import StatusBadge from '../../../core/components/StatusBadge'
import Tabs from '../../../core/components/Tabs'
import Tooltip from '../../../core/components/Tooltip'
import Modal from '../../../core/components/Modal'
import FormGrid from '../../../core/components/FormGrid'
import FormActions from '../../../core/components/FormActions'
import { InputField, SelectField, ToggleSwitch } from '../../../core/components/form'
import Potenziometro from '../../../core/components/Potenziometro'
import { useConfirmStore } from '../../../store/useConfirmStore'
import MatriceCosti from './MatriceCosti'
import './ImpostaCentroDiCosto.sass'

/**
 * Imposta centro di costo — gestione dei centri di costo per strutture
 * ricettive (hotel / turismo). Classificazione su 4 livelli:
 *   L1 Macro (Fisso / Variabile) → L2 Macro-categoria →
 *   L3 Centro di costo (area operativa) → L4 Voci di costo (analitico).
 * CRUD locale (crea / modifica / elimina) + liste precompilate importabili.
 *
 * Liste precompilate = suggerimenti su TUTTI e 4 i livelli, in quattro colonne
 * collegate (L1 → L2 → L3 → L4): ogni lista si gestisce (aggiungi, rinomina,
 * elimina; L1 è fisso: costi fissi / variabili). Le stesse liste alimentano i
 * suggerimenti della modale del centro di costo. Le voci di costo (L4) sono
 * definite e gestite nel Configuratore › Mapping costi.
 */

type Tipo = 'fisso' | 'variabile'

interface CentroCosto {
  id: number
  codice: string
  denominazione: string      // L3 — nome del centro di costo
  area: string               // area operativa della struttura
  macroCategoria: string     // L2
  tipo: Tipo                 // L1
  voci: string[]             // L4 — voci di costo analitiche
  budget_mensile: number
  utilizzo_percentuale: number
  attivo: boolean
}

// Aree operative tipiche di una struttura ricettiva (L3)
const AREE = [
  'Camere / Housekeeping', 'Ristorante & Bar', 'Reception / Front Office', 'Cucina',
  'SPA & Wellness', 'Piscina', 'Manutenzione tecnica', 'Lavanderia',
  'Amministrazione', 'Direzione', 'Marketing & Vendite',
]

// Macro-categorie di costo (L2)
const MACRO_CATEGORIE = [
  'Costi del personale', 'Spese operative', 'Manutenzioni',
  'Utenze', 'Commerciale & Marketing', 'Amministrazione & generali',
]

const FALLBACK: CentroCosto[] = [
  { id: 1, codice: 'CC-0122', denominazione: 'Ristorante & Bar', area: 'Ristorante & Bar', macroCategoria: 'Spese operative', tipo: 'variabile', voci: ['Materie prime alimentari', 'Bevande', 'Stoviglie e monouso'], budget_mensile: 12000, utilizzo_percentuale: 64, attivo: true },
  { id: 2, codice: 'CC-0123', denominazione: 'Camere / Housekeeping', area: 'Camere / Housekeeping', macroCategoria: 'Spese operative', tipo: 'variabile', voci: ['Prodotti per la pulizia', 'Biancheria', 'Cortesia camera (amenities)'], budget_mensile: 6000, utilizzo_percentuale: 48, attivo: true },
  { id: 3, codice: 'CC-0124', denominazione: 'Reception / Front Office', area: 'Reception / Front Office', macroCategoria: 'Costi del personale', tipo: 'fisso', voci: ['Stipendi receptionist', 'Contributi', 'Formazione'], budget_mensile: 9000, utilizzo_percentuale: 90, attivo: true },
  { id: 4, codice: 'CC-0125', denominazione: 'Utenze struttura', area: 'Manutenzione tecnica', macroCategoria: 'Utenze', tipo: 'fisso', voci: ['Energia elettrica', 'Acqua', 'Gas / Riscaldamento', 'Connettività'], budget_mensile: 8000, utilizzo_percentuale: 72, attivo: true },
  { id: 5, codice: 'CC-0126', denominazione: 'SPA & Wellness', area: 'SPA & Wellness', macroCategoria: 'Spese operative', tipo: 'variabile', voci: ['Prodotti per trattamenti', 'Teli e accappatoi'], budget_mensile: 3000, utilizzo_percentuale: 35, attivo: false },
]

// ─── Liste precompilate: albero dinamico da 1 a 4 livelli ──────────────
// Struttura a radice: ogni livello è concatenato al precedente (padre) e al
// successivo (figli). Un ramo può fermarsi a qualsiasi livello fra L1 e L4:
// SOLO l'ultimo livello del ramo (la foglia) è classificato fisso/variabile.
type Livello = 1 | 2 | 3 | 4
const MAX_LIVELLO = 4
interface Nodo {
  id: string
  nome: string
  /** Solo sulle foglie (ultimo livello del ramo): quota fissa in % (il resto è variabile). */
  fisso?: number
  figli?: Nodo[]
}

const LIV_META: Record<Livello, { label: string; variant: 'neutral' | 'info' | 'success' | 'warning' }> = {
  1: { label: 'L1', variant: 'neutral' },
  2: { label: 'L2', variant: 'info' },
  3: { label: 'L3', variant: 'success' },
  4: { label: 'L4', variant: 'warning' },
}

const F = (id: string, nome: string, fisso: number): Nodo => ({ id, nome, fisso })
const N = (id: string, nome: string, figli: Nodo[]): Nodo => ({ id, nome, figli })

const GERARCHIA: Nodo[] = [
  N('n-pers', 'Costi del personale', [
    N('n-rec', 'Reception / Front Office', [
      F('n-stip-rec', 'Stipendi receptionist', 100),
      F('n-contr', 'Contributi e oneri', 100),
      F('n-form', 'Formazione del personale', 80),
    ]),
    N('n-hk-p', 'Housekeeping', [F('n-stip-hk', 'Stipendi cameriere ai piani', 85)]),
    N('n-stag', 'Personale extra & stagionale', [
      F('n-stag-p', 'Personale stagionale', 10),
      F('n-extra', 'Straordinari', 0),
    ]),
  ]),
  N('n-ut', 'Utenze', [
    N('n-str', 'Struttura', [
      N('n-en', 'Energia', [
        F('n-en-quota', 'Quota fissa e potenza impegnata', 100),
        F('n-en-cons', 'Consumi elettrici', 20),
      ]),
      F('n-acq', 'Acqua', 30),
      F('n-gas', 'Gas / Riscaldamento', 40),
      F('n-net', 'Connettività / Internet', 100),
    ]),
  ]),
  N('n-mn', 'Manutenzioni', [
    N('n-cam', 'Camere', [
      N('n-arredi', 'Arredi', [
        F('n-mat', 'Materassi', 20),
        F('n-tende', 'Tende e tessili', 30),
      ]),
      F('n-lamp', 'Lampadine', 15),
    ]),
    N('n-aree', 'Aree comuni', [
      F('n-asc', 'Ascensore (contratto)', 100),
      F('n-clima', 'Impianto di climatizzazione', 70),
      F('n-pisc', 'Piscina e giardino', 60),
    ]),
  ]),
  N('n-op', 'Spese operative', [
    N('n-rist', 'Ristorante & Bar', [
      F('n-mp', 'Materie prime alimentari', 0),
      F('n-bev', 'Bevande', 0),
      F('n-stov', 'Stoviglie e monouso', 10),
    ]),
    N('n-hk-v', 'Housekeeping', [
      F('n-pul', 'Prodotti per la pulizia', 10),
      F('n-bianc', 'Biancheria', 20),
      F('n-amen', 'Cortesia camera (amenities)', 0),
    ]),
    N('n-spa', 'SPA & Wellness', [
      F('n-tratt', 'Prodotti per trattamenti', 0),
      F('n-teli', 'Teli e accappatoi', 25),
    ]),
  ]),
  N('n-comm', 'Commerciale & Marketing', [
    N('n-dist', 'Distribuzione', [
      F('n-ota', 'Commissioni OTA', 0),
      F('n-cc', 'Commissioni carte di credito', 0),
    ]),
    F('n-mkt', 'Marketing e advertising', 60),
  ]),
  N('n-amm', 'Amministrazione & generali', [
    F('n-assic', 'Assicurazioni', 100),
    F('n-commerc', 'Commercialista', 100),
    F('n-pms', 'Software gestionale (PMS)', 90),
  ]),
  F('n-ammort', 'Ammortamenti', 100),
]

const isFoglia = (n: Nodo) => !n.figli?.length
function foglie(n: Nodo): string[] {
  if (isFoglia(n)) return [n.id]
  return n.figli!.flatMap(foglie)
}
/** Percorsi radice → foglia (per l'import nei centri configurati). */
function percorsiFoglie(nodi: Nodo[], su: Nodo[] = []): Nodo[][] {
  return nodi.flatMap(n => (isFoglia(n) ? [[...su, n]] : percorsiFoglie(n.figli!, [...su, n])))
}
/** Tutti i nodi a una data profondità (1 = radici). */
function diLivello(nodi: Nodo[], livello: number, d = 1): Nodo[] {
  return nodi.flatMap(n => (d === livello ? [n] : diLivello(n.figli ?? [], livello, d + 1)))
}
const tuttiFoglie = (nodi: Nodo[]): Nodo[] => nodi.flatMap(n => (isFoglia(n) ? [n] : tuttiFoglie(n.figli!)))

function filtraNodi(nodi: Nodo[], q: string): Nodo[] {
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

// ── Operazioni sull'albero dei suggerimenti (immutabili) ─────────────────
function mappa(nodi: Nodo[], f: (n: Nodo) => Nodo | null): Nodo[] {
  return nodi.map(f).filter(Boolean).map(n => (n!.figli ? { ...n!, figli: mappa(n!.figli, f) } : n!)) as Nodo[]
}
const rinominaNodo = (nodi: Nodo[], id: string, nome: string) => mappa(nodi, n => (n.id === id ? { ...n, nome } : n))
const impostaFisso = (nodi: Nodo[], id: string, fisso: number) => mappa(nodi, n => (n.id === id ? { ...n, fisso } : n))
/** Classificazione prevalente dell'ultimo livello (per i centri configurati). */
const prevalente = (n: Nodo): Tipo => ((n.fisso ?? 100) >= 50 ? 'fisso' : 'variabile')
const testoQuota = (f: number) => `${f}% fisso · ${100 - f}% variabile`
/** Elimina il nodo; se il padre resta senza figli torna foglia (eredita la quota dell'eliminato). */
function eliminaNodo(nodi: Nodo[], id: string): Nodo[] {
  const via = (lista: Nodo[]): Nodo[] => lista.filter(n => n.id !== id).map(n => {
    if (!n.figli) return n
    const rimosso = n.figli.find(x => x.id === id)
    const figli = via(n.figli)
    if (figli.length) return { ...n, figli }
    return { id: n.id, nome: n.nome, fisso: rimosso?.fisso ?? n.fisso ?? 100 }
  })
  return via(nodi)
}
/** Aggiunge un figlio: il padre smette di essere foglia e la sua quota fisso/variabile passa al figlio. */
function aggiungiFiglio(nodi: Nodo[], parentId: string, figlio: Nodo): Nodo[] {
  return mappa(nodi, n => (n.id === parentId
    ? { id: n.id, nome: n.nome, figli: [...(n.figli ?? []), { ...figlio, fisso: figlio.fisso ?? n.fisso ?? 100 }] }
    : n))
}
const unici = (a: string[]) => Array.from(new Set(a))

function fmtEuro(v: number): string {
  return '€ ' + v.toLocaleString('it-IT')
}

export type SchedaCentroCosto = 'centri' | 'liste' | 'matrice'

export default function ImpostaCentroDiCosto({ navigate, scheda = 'centri' }: { navigate: (p: string) => void; scheda?: SchedaCentroCosto }) {
  const [items, setItems] = useState<CentroCosto[]>(FALLBACK)
  const [tab, setTab] = useState<SchedaCentroCosto>(scheda)
  const [search, setSearch] = useState('')
  const [area, setArea] = useState('Tutte le aree')
  const [infoOpen, setInfoOpen] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<CentroCosto | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CentroCosto | null>(null)

  // Liste precompilate (suggerimenti, modificabili) e percorso aperto nelle colonne
  const [albero, setAlbero] = useState<Nodo[]>(GERARCHIA)
  const [listSearch, setListSearch] = useState('')
  const [percorso, setPercorso] = useState<string[]>(['n-mn', 'n-cam', 'n-arredi'])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [importate, setImportate] = useState(0)
  const confirm = useConfirmStore(st => st.confirm)
  const [inModifica, setInModifica] = useState<{ id: string; nome: string } | null>(null)

  const nextCodice = useMemo(() => {
    const nums = items.map(c => Number(c.codice.replace(/\D/g, ''))).filter(n => !Number.isNaN(n))
    const max = nums.length ? Math.max(...nums) : 121
    return `CC-${String(max + 1).padStart(4, '0')}`
  }, [items])

  const filtered = items.filter((c) => {
    const matchSearch = !search || `${c.codice} ${c.denominazione} ${c.macroCategoria}`.toLowerCase().includes(search.toLowerCase())
    const matchArea = area === 'Tutte le aree' || c.area === area
    return matchSearch && matchArea
  })

  // Paginazione (10 per pagina) — standard piattaforma
  const PAGE_SIZE = 10
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => { setPage(1) }, [search, area, items.length])
  useEffect(() => { if (page > totalPages) setPage(totalPages) }, [page, totalPages])
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, (page - 1) * PAGE_SIZE + PAGE_SIZE)

  function utilizzoTone(perc: number): 'success' | 'warning' | 'error' {
    if (perc >= 90) return 'error'
    if (perc >= 60) return 'warning'
    return 'success'
  }

  // ── CRUD ──────────────────────────────────────────────────────────
  function apriNuovo() { setEditTarget(null); setModalOpen(true) }
  function apriModifica(c: CentroCosto) { setEditTarget(c); setModalOpen(true) }
  function salvaCentro(c: Omit<CentroCosto, 'id'>) {
    setItems(prev =>
      editTarget
        ? prev.map(x => (x.id === editTarget.id ? { ...c, id: editTarget.id } : x))
        : [{ ...c, id: Date.now() }, ...prev],
    )
    setModalOpen(false)
  }
  function eliminaCentro() {
    if (!deleteTarget) return
    setItems(prev => prev.filter(x => x.id !== deleteTarget.id))
    setDeleteTarget(null)
  }

  // ── Liste precompilate ────────────────────────────────────────────
  const alberoVisibile = useMemo(() => filtraNodi(albero, listSearch), [albero, listSearch])
  const toggleNodo = (nodo: Nodo) =>
    setSelected(prev => {
      const next = new Set(prev)
      const leaves = foglie(nodo)
      const allSel = leaves.every(id => next.has(id))
      leaves.forEach(id => (allSel ? next.delete(id) : next.add(id)))
      return next
    })

  // Colonne a radice: L1 sono le radici; ogni colonna successiva mostra i figli
  // del nodo aperto nella precedente. Se il nodo aperto è una foglia, la colonna
  // dopo offre di aggiungere un sottolivello (fino a L4) e l'albero si ferma lì.
  const colonne: { livello: Livello; padre?: Nodo; nodi: Nodo[] }[] = [{ livello: 1, nodi: alberoVisibile }]
  for (let l = 1; l < MAX_LIVELLO; l++) {
    const col = colonne[l - 1]
    const padre = col.nodi.find(n => n.id === percorso[l - 1]) ?? col.nodi.find(n => !isFoglia(n))
    if (!padre) break
    colonne.push({ livello: (l + 1) as Livello, padre, nodi: padre.figli ?? [] })
    if (isFoglia(padre)) break
  }
  const apri = (livello: Livello, id: string) => setPercorso(p => [...p.slice(0, livello - 1), id])
  const aperto = (livello: Livello, n: Nodo) => colonne[livello]?.padre?.id === n.id
  const percorsoVisibile = colonne.slice(1).map(c => c.padre!).filter(Boolean)

  function aggiungi(livello: Livello, padre?: Nodo) {
    const id = `u${livello}-${Date.now()}`
    const nome = livello === 1 ? 'Nuova macro-categoria' : 'Nuovo elemento'
    if (livello === 1) setAlbero(a => [...a, { id, nome, fisso: 100 }])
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
      title: 'Elimina suggerimento',
      message: <>Eliminare <strong>{n.nome}</strong> dalle liste precompilate{n.figli?.length ? <> e i suoi {sotto} elementi collegati</> : null}? I centri di costo già configurati non cambiano.</>,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setAlbero(a => eliminaNodo(a, n.id))
    setSelected(prev => { const x = new Set(prev); foglie(n).forEach(id => x.delete(id)); return x })
  }

  function importaSelezionati() {
    if (selected.size === 0) return
    const updated = [...items]
    let max = (() => {
      const nums = items.map(c => Number(c.codice.replace(/\D/g, ''))).filter(n => !Number.isNaN(n))
      return nums.length ? Math.max(...nums) : 121
    })()
    let importedVoci = 0
    // Ogni foglia selezionata: macro-categoria = radice, centro di costo = il
    // suo padre (o la foglia stessa se il ramo ha un solo livello), voce = la
    // foglia (dal secondo livello in giù), fisso/variabile = la quota prevalente della foglia.
    for (const path of percorsiFoglie(albero)) {
      const foglia = path[path.length - 1]
      if (!selected.has(foglia.id)) continue
      importedVoci += 1
      const macro = path[0].nome
      const centro = path.length >= 2 ? path[path.length - 2].nome : foglia.nome
      const voce = path.length >= 2 ? [foglia.nome] : []
      const tipo = prevalente(foglia)
      const existing = updated.find(c => c.denominazione === centro && c.macroCategoria === macro && c.tipo === tipo)
      if (existing) {
        const idx = updated.indexOf(existing)
        updated[idx] = { ...existing, voci: unici([...existing.voci, ...voce]) }
      } else {
        max += 1
        updated.unshift({
          id: Date.now() + max, codice: `CC-${String(max).padStart(4, '0')}`,
          denominazione: centro, area: centro, macroCategoria: macro, tipo, voci: voce,
          budget_mensile: 0, utilizzo_percentuale: 0, attivo: true,
        })
      }
    }
    setItems(updated)
    setSelected(new Set())
    setImportate(importedVoci)
    setTab('centri')
  }

  const rigaNodo = (n: Nodo, livello: Livello) => {
    const leaves = foglie(n)
    const selCount = leaves.filter(id => selected.has(id)).length
    const checked = selCount > 0 && selCount === leaves.length
    const indeterminate = selCount > 0 && selCount < leaves.length
    const foglia = isFoglia(n)
    const apribile = livello < MAX_LIVELLO
    const editing = inModifica?.id === n.id
    return (
      <li key={n.id} className={`icc-col__row ${aperto(livello, n) ? 'icc-col__row--open' : ''}`}>
        <input
          type="checkbox" className="sib-checkbox" checked={checked}
          ref={el => { if (el) el.indeterminate = indeterminate }}
          onChange={() => toggleNodo(n)} aria-label={`Seleziona ${n.nome}`}
        />
        {editing ? (
          <input
            className="sib-input icc-col__edit" autoFocus value={inModifica!.nome} onFocus={e => e.target.select()}
            onChange={e => setInModifica({ id: n.id, nome: e.target.value })}
            onBlur={confermaNome}
            onKeyDown={e => { if (e.key === 'Enter') confermaNome(); if (e.key === 'Escape') setInModifica(null) }}
            aria-label="Nome"
          />
        ) : (
          <button type="button" className="icc-col__name" onClick={() => apribile && apri(livello, n.id)} disabled={!apribile}>
            <span className="icc-col__txt">{n.nome}</span>
            {!foglia && <span className="icc-col__count">{n.figli!.length}</span>}
            {apribile && <i className="fa-solid fa-chevron-right icc-col__chev" aria-hidden="true" />}
          </button>
        )}
        {foglia && !editing && (
          // Potenziometro: lancetta tutta a sinistra = 100% fisso, tutta a destra = 100% variabile
          <Potenziometro value={n.fisso ?? 100} titolo={n.nome}
            sinistra={{ breve: 'F', nome: 'Fisso' }} destra={{ breve: 'V', nome: 'Variabile' }}
            onChange={v => setAlbero(a => impostaFisso(a, n.id, v))} />
        )}
        {!editing && (
          <span className="icc-col__acts">
            <Tooltip text="Rinomina">
              <button type="button" className="sib-btn sib-btn--icon" aria-label={`Rinomina ${n.nome}`} onClick={() => setInModifica({ id: n.id, nome: n.nome })}>
                <i className="fa-solid fa-pen" />
              </button>
            </Tooltip>
            <Tooltip text="Elimina">
              <button type="button" className="sib-btn sib-btn--icon icc-actions__del" aria-label={`Elimina ${n.nome}`} onClick={() => elimina(n)}>
                <i className="fa-solid fa-trash" />
              </button>
            </Tooltip>
          </span>
        )}
      </li>
    )
  }

  return (
    <div>
      <PageHead title="Imposta centro di costo" subtitle="Crea e gestisci i centri di costo della struttura ricettiva, da 1 a 4 livelli, dal macro all'analitico" />

      {/* Box esplicativo */}
      <div className="icc-info">
        <button type="button" className="icc-info__head" onClick={() => setInfoOpen(o => !o)} aria-expanded={infoOpen}>
          <i className="fa-light fa-circle-info" />
          <span>Cos'è un centro di costo?</span>
          <i className={`fa-light fa-chevron-${infoOpen ? 'up' : 'down'} icc-info__arrow`} />
        </button>
        {infoOpen && (
          <div className="icc-info__body">
            <p>Un <strong>centro di costo</strong> è un'area o unità della struttura a cui attribuire le spese, per capire dove vengono generati i costi e tenerli sotto controllo. I centri sono <strong>dinamici</strong>: da <strong>1 fino a 4 livelli</strong>, strutturati a radice (ogni livello è collegato al precedente e al successivo).</p>
            <ul>
              <li><StatusBadge variant="neutral">L1</StatusBadge> Radice, es. Utenze, Manutenzioni, Costi del personale.</li>
              <li><StatusBadge variant="info">L2 · L3 · L4</StatusBadge> Dettagli successivi, es. Manutenzioni › Camere › Arredi › Materassi. Un ramo può fermarsi a qualsiasi livello.</li>
              <li><StatusBadge variant="warning">Ultimo livello</StatusBadge> Solo l'ultimo livello di ogni ramo ha la quota <strong>fisso / variabile</strong> in percentuale (es. utenze 40% fisso · 60% variabile).</li>
            </ul>
          </div>
        )}
      </div>

      <Tabs
        tabs={[
          { id: 'centri', label: 'Centri configurati' },
          { id: 'liste',  label: 'Liste precompilate' },
          { id: 'matrice', label: 'Matrice costi' },
        ]}
        active={tab}
        onChange={(id) => setTab(id as typeof tab)}
      />

      {tab === 'centri' && (
        <>
          {importate > 0 && (
            <AlertBanner type="success">{importate} {importate === 1 ? 'voce importata' : 'voci importate'} dalle liste precompilate nei centri configurati.</AlertBanner>
          )}
          <FilterToolbar>
            <InputField name="search" label="Ricerca" placeholder="Codice, nome o categoria" value={search} onChange={(e) => setSearch(e.target.value)} />
            <SelectField name="area" label="Area" value={area} onChange={(e) => setArea(e.target.value)} options={['Tutte le aree', ...AREE].map((r) => ({ value: r, label: r }))} />
            <button className="sib-btn sib-btn--primary" onClick={apriNuovo}>
              <i className="fa-duotone fa-plus" /> Nuovo centro
            </button>
          </FilterToolbar>

          <div className="sib-table-wrap">
            <table className="sib-table">
              <thead>
                <tr>
                  <th>Codice</th>
                  <th>Centro di costo</th>
                  <th>Macro-categoria</th>
                  <th>Tipo</th>
                  <th>Voci</th>
                  <th>Budget mensile</th>
                  <th>Utilizzo</th>
                  <th>Stato</th>
                  <th>Azioni</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((c) => (
                  <tr key={c.id}>
                    <td><code>{c.codice}</code></td>
                    <td>
                      <strong>{c.denominazione}</strong>
                      <span className="icc-cell__area">{c.area}</span>
                    </td>
                    <td>{c.macroCategoria}</td>
                    <td><span className={`icc-tag icc-tag--${c.tipo}`}>{c.tipo === 'fisso' ? 'Fisso' : 'Variabile'}</span></td>
                    <td>
                      <Tooltip content={<span>{c.voci.length ? c.voci.join(', ') : 'Nessuna voce'}</span>} variant="light">
                        <span className="icc-voci-count">{c.voci.length}</span>
                      </Tooltip>
                    </td>
                    <td>{fmtEuro(c.budget_mensile)}</td>
                    <td>
                      <div className="sib-progress">
                        <div className={`sib-progress__bar sib-progress__bar--${utilizzoTone(c.utilizzo_percentuale)} icc__bar`} style={{ '--bar-w': `${c.utilizzo_percentuale}%` } as React.CSSProperties} />
                      </div>
                      <span className="sib-cell--muted">{c.utilizzo_percentuale}% utilizzato</span>
                    </td>
                    <td>{c.attivo ? <StatusBadge variant="success">Attivo</StatusBadge> : <StatusBadge variant="neutral">Disattivo</StatusBadge>}</td>
                    <td>
                      <span className="icc-actions">
                        <Tooltip text="Modifica">
                          <button className="sib-btn sib-btn--icon" aria-label="Modifica" onClick={() => apriModifica(c)}>
                            <i className="fa-solid fa-pen" />
                          </button>
                        </Tooltip>
                        <Tooltip text="Elimina">
                          <button className="sib-btn sib-btn--icon icc-actions__del" aria-label="Elimina" onClick={() => setDeleteTarget(c)}>
                            <i className="fa-solid fa-trash" />
                          </button>
                        </Tooltip>
                      </span>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={9} className="sib-empty">Nessun centro di costo configurato.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination className="icc-pager" page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}

      {tab === 'matrice' && <MatriceCosti />}

      {tab === 'liste' && (
        <div className="icc-liste">
          <p className="icc-liste__intro">
            Suggerimenti di classificazione per le strutture ricettive, da 1 a 4 livelli collegati a radice: clicca un elemento per
            vederne i figli nella colonna accanto. Solo l'ultimo livello di ogni ramo ha la quota fisso/variabile, regolabile in percentuale. Seleziona con la casella
            ciò che vuoi importare nei centri configurati; ogni lista si può arricchire, rinominare o ripulire.
          </p>

          <div className="icc-liste__bar">
            <InputField
              name="listSearch" label="Cerca nelle liste" placeholder="Es. Materassi, Ristorante…"
              value={listSearch} onChange={(e) => setListSearch(e.target.value)}
            />
            <span className="icc-liste__acts">
              <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('configuratore:costi-mapping')}>
                <i className="fa-solid fa-sitemap" /> Mapping costi
              </button>
              <button type="button" className="sib-btn sib-btn--primary" disabled={selected.size === 0} onClick={importaSelezionati}>
                <i className="fa-duotone fa-file-import" /> Importa selezionati ({selected.size})
              </button>
            </span>
          </div>

          {/* Percorso aperto: radice › … › ultimo livello aperto */}
          {percorsoVisibile.length > 0 && (
            <nav className="icc-path" aria-label="Percorso">
              {percorsoVisibile.map((n, i) => (
                <React.Fragment key={n.id}>
                  {i > 0 && <i className="fa-solid fa-chevron-right icc-path__sep" aria-hidden="true" />}
                  <button type="button" className="icc-path__item" onClick={() => setPercorso(p => p.slice(0, i + 1))}>
                    <span className="icc-path__lv">L{i + 1}</span>{n.nome}
                  </button>
                </React.Fragment>
              ))}
            </nav>
          )}

          <div className="icc-cols">
            {colonne.map(col => {
              const meta = LIV_META[col.livello]
              const ultimo = !!col.padre && isFoglia(col.padre)
              return (
                <section key={col.livello} className={`icc-col icc-col--l${col.livello}`} aria-label={`Livello ${col.livello}`}>
                  <header className="icc-col__head">
                    <span className="icc-col__lv">{meta.label}</span>
                    <span className="icc-col__tit">
                      <strong>Livello {col.livello}</strong>
                      <span>{col.padre ? <>in <em>{col.padre.nome}</em></> : 'Radici, es. Utenze, Manutenzioni'}</span>
                    </span>
                    {!ultimo && (
                      <Tooltip text={col.padre ? `Aggiungi a ${col.padre.nome}` : 'Aggiungi una radice'}>
                        <button type="button" className="sib-btn sib-btn--icon icc-col__add" aria-label={`Aggiungi al livello ${col.livello}`}
                          onClick={() => aggiungi(col.livello, col.padre)}>
                          <i className="fa-solid fa-plus" />
                        </button>
                      </Tooltip>
                    )}
                  </header>
                  {ultimo ? (
                    <div className="icc-col__foglia">
                      <p><strong>{col.padre!.nome}</strong> è l'ultimo livello del ramo: <strong>{testoQuota(col.padre!.fisso ?? 100)}</strong>.</p>
                      <button type="button" className="sib-btn sib-btn--secondary sib-btn--sm" onClick={() => aggiungi(col.livello, col.padre)}>
                        <i className="fa-solid fa-plus" aria-hidden="true" /> Aggiungi sottolivello
                      </button>
                      <span className="icc-col__foglia-nota">Il sottolivello diventa l'ultimo livello ed eredita la quota fisso/variabile.</span>
                    </div>
                  ) : (
                    <ul className="icc-col__list">
                      {col.nodi.length
                        ? col.nodi.map(n => rigaNodo(n, col.livello))
                        : <li className="icc-col__empty">{listSearch ? 'Nessun risultato' : 'Nessun elemento'}</li>}
                    </ul>
                  )}
                  {col.livello === MAX_LIVELLO && !ultimo && <p className="icc-col__nota"><i className="fa-solid fa-circle-info" aria-hidden="true" /> Livello 4: è sempre l'ultimo livello del ramo.</p>}
                </section>
              )
            })}
          </div>
        </div>
      )}

      {modalOpen && (
        <CentroCostoModal
          albero={albero}
          navigate={navigate}
          iniziale={editTarget}
          defaultCodice={nextCodice}
          onClose={() => setModalOpen(false)}
          onSave={salvaCentro}
        />
      )}

      {deleteTarget && (
        <Modal open onClose={() => setDeleteTarget(null)} title="Elimina centro di costo" size="sm">
          <div className="icc-modal__form">
            <p className="icc-modal__confirm">
              Vuoi eliminare il centro di costo <strong>{deleteTarget.denominazione}</strong> ({deleteTarget.codice})?
              L'operazione non è reversibile.
            </p>
          </div>
          <div className="icc-modal__foot">
            <button type="button" className="sib-btn sib-btn--secondary" onClick={() => setDeleteTarget(null)}>Annulla</button>
            <button type="button" className="sib-btn sib-btn--danger" onClick={eliminaCentro}>
              <i className="fa-light fa-trash" /> Elimina
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

// ─── Modale: crea / modifica centro di costo ───────────────────────────
function CentroCostoModal({
  albero, navigate, iniziale, defaultCodice, onClose, onSave,
}: {
  albero: Nodo[]
  navigate: (p: string) => void
  iniziale?: CentroCosto | null
  defaultCodice: string
  onClose: () => void
  onSave: (c: Omit<CentroCosto, 'id'>) => void
}) {
  const isEdit = !!iniziale
  const [codice, setCodice]       = useState(iniziale?.codice ?? defaultCodice)
  const [denominazione, setDenom] = useState(iniziale?.denominazione ?? '')
  const [area, setArea]           = useState(iniziale?.area ?? AREE[0])
  const [macro, setMacro]         = useState(iniziale?.macroCategoria ?? MACRO_CATEGORIE[0])
  const [tipo, setTipo]           = useState<Tipo>(iniziale?.tipo ?? 'fisso')
  const [budget, setBudget]       = useState(iniziale?.budget_mensile ?? 0)
  const [attivo, setAttivo]       = useState(iniziale?.attivo ?? true)
  const [voci, setVoci]           = useState<string[]>(iniziale?.voci ?? [])
  const [voceDraft, setVoceDraft] = useState('')

  const canSave = denominazione.trim() !== ''

  // Suggerimenti dalle liste precompilate, livello per livello
  // Albero a radice: macro-categoria = radice; centri = nodi sotto la radice;
  // voci = ultimi livelli (foglie) sotto il centro scelto, del tipo scelto.
  const l2Sugg = unici([...albero.map(n => n.nome), macro])
  const radice = albero.find(n => n.nome === macro)
  const sotto = (n?: Nodo): Nodo[] => (n?.figli ?? []).flatMap(x => [x, ...sotto(x)])
  const l3Sugg = unici((radice ? sotto(radice).filter(n => !isFoglia(n)) : diLivello(albero, 2)).map(n => n.nome)).filter(n => n !== denominazione)
  const l3 = (radice ? sotto(radice) : sotto({ id: '', nome: '', figli: albero })).find(n => n.nome === denominazione)
  const l4Sugg = unici(tuttiFoglie(l3?.figli ?? []).filter(n => prevalente(n) === tipo).map(n => n.nome)).filter(v => !voci.includes(v))

  function addVoce() {
    const v = voceDraft.trim()
    if (!v || voci.includes(v)) { setVoceDraft(''); return }
    setVoci(prev => [...prev, v])
    setVoceDraft('')
  }
  function removeVoce(v: string) { setVoci(prev => prev.filter(x => x !== v)) }

  function handleSave() {
    if (!canSave) return
    onSave({
      codice: codice.trim() || defaultCodice,
      denominazione: denominazione.trim(),
      area,
      macroCategoria: macro,
      tipo,
      voci,
      budget_mensile: budget,
      utilizzo_percentuale: iniziale?.utilizzo_percentuale ?? 0,
      attivo,
    })
  }

  return (
    <Modal open onClose={onClose} title={isEdit ? 'Modifica centro di costo' : 'Nuovo centro di costo'} size="lg">
      <div className="icc-modal__form">
        <FormGrid cols={2}>
          <InputField name="codice" label="Codice" value={codice} onChange={e => setCodice(e.target.value)} />
          <SelectField
            name="tipo" label="Ultimo livello · Fisso o variabile" value={tipo}
            onChange={e => setTipo(e.target.value as Tipo)}
            options={[{ value: 'fisso', label: 'Costo fisso' }, { value: 'variabile', label: 'Costo variabile' }]}
          />
        </FormGrid>

        <FormGrid cols={2}>
          <SelectField
            name="macro" label="L1 · Macro-categoria (radice)" value={macro}
            onChange={e => setMacro(e.target.value)}
            options={unici([...l2Sugg, ...MACRO_CATEGORIE]).map(m => ({ value: m, label: m }))}
          />
          <SelectField
            name="area" label="Area operativa" value={area}
            onChange={e => setArea(e.target.value)}
            options={AREE.map(a => ({ value: a, label: a }))}
          />
        </FormGrid>

        <div className="icc-sugg-field">
          <InputField
            name="denominazione" label="Centro di costo (denominazione)" placeholder="Es. Ristorante & Bar"
            value={denominazione} onChange={e => setDenom(e.target.value)}
          />
          {l3Sugg.length > 0 && (
            <div className="icc-sugg">
              <span className="icc-sugg__lbl"><i className="fa-solid fa-lightbulb" aria-hidden="true" /> Suggeriti in {macro}:</span>
              {l3Sugg.map(n => (
                <button key={n} type="button" className="icc-sugg__item" onClick={() => setDenom(n)}>{n}</button>
              ))}
            </div>
          )}
        </div>

        {/* L4 — voci di costo analitiche */}
        <div className="icc-voci">
          <label className="icc-voci__label">Voci di costo (ultimo livello)</label>
          <div className="icc-voci__add">
            <input
              className="sib-input"
              placeholder="Aggiungi una voce (es. Materie prime)…"
              value={voceDraft}
              onChange={e => setVoceDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addVoce() } }}
            />
            <button type="button" className="sib-btn sib-btn--secondary" onClick={addVoce}>
              <i className="fa-light fa-plus" /> Aggiungi
            </button>
          </div>
          {l4Sugg.length > 0 && (
            <div className="icc-sugg">
              <span className="icc-sugg__lbl"><i className="fa-solid fa-lightbulb" aria-hidden="true" /> Suggerite per {denominazione}:</span>
              {l4Sugg.map(v => (
                <button key={v} type="button" className="icc-sugg__item" onClick={() => setVoci(prev => [...prev, v])}>
                  <i className="fa-solid fa-plus" aria-hidden="true" /> {v}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="icc-sugg__link" onClick={() => navigate('configuratore:costi-mapping')}>
            Le voci di costo si definiscono nel Configuratore › Mapping costi <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </button>
          {voci.length > 0
            ? (
              <div className="icc-voci__chips">
                {voci.map(v => (
                  <span key={v} className="icc-voci__chip">
                    {v}
                    <button type="button" onClick={() => removeVoce(v)} aria-label={`Rimuovi ${v}`}>
                      <i className="fa-light fa-xmark" />
                    </button>
                  </span>
                ))}
              </div>
            )
            : <p className="icc-voci__empty">Nessuna voce di costo. Aggiungile manualmente o importale dalle liste precompilate.</p>}
        </div>

        <FormGrid cols={2}>
          <InputField
            name="budget" label="Budget mensile" type="number" min={0} step={50}
            iconLeft="fa-light fa-euro-sign"
            value={budget} onChange={e => setBudget(Number(e.target.value) || 0)}
          />
          <div className="icc-modal__toggle">
            <ToggleSwitch label="Centro attivo" checked={attivo} onChange={setAttivo} />
          </div>
        </FormGrid>
      </div>

      <div className="icc-modal__foot">
        <FormActions
          onCancel={onClose}
          onConfirm={handleSave}
          confirmLabel={isEdit ? 'Salva modifiche' : 'Crea centro'}
          confirmIcon="fa-check"
          confirmDisabled={!canSave}
        />
      </div>
    </Modal>
  )
}
