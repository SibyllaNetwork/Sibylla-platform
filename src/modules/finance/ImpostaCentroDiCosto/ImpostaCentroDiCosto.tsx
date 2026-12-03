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
import { useConfirmStore } from '../../../store/useConfirmStore'
import MatriceCosti from './MatriceCosti'
import ListePrecompilate from './ListePrecompilate'
import TruncatedText from '../../../core/components/TruncatedText'
import { toast } from '../../../core/components/Toast/useToast'
import {
  type Nodo, type Tipo, diLivello, isFoglia, percorsiFoglie, tuttiFoglie, useListeCentriStore,
} from './listeCentri'
import { ripartizioneFoglia, useMatriceCostiStore } from '../../../store/useMatriceCostiStore'
import { QUADRANTI } from '../BudgetCosti/costiModello'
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

// ─── Liste precompilate ─────────────────────────────────────────────────
// Albero e operazioni in ./listeCentri (condiviso con la Matrice costi).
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
  const [aperti, setAperti] = useState<Set<number>>(new Set())
  const [tipoFiltro, setTipoFiltro] = useState<'tutti' | Tipo>('tutti')

  // Liste precompilate (albero condiviso con la Matrice costi) e selezione da importare
  const albero = useListeCentriStore(st => st.albero)
  // Ripartizione in % della Matrice costi: qui si legge soltanto
  const matAuto = useMatriceCostiStore(st => st.automatica)
  const matManuale = useMatriceCostiStore(st => st.manuale)
  const percorsoPerNome = useMemo(
    () => new Map(percorsiFoglie(albero).map(pth => [pth[pth.length - 1].nome.toLowerCase(), pth])),
    [albero],
  )
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [importate, setImportate] = useState(0)
  const confirm = useConfirmStore(st => st.confirm)

  const nextCodice = useMemo(() => {
    const nums = items.map(c => Number(c.codice.replace(/\D/g, ''))).filter(n => !Number.isNaN(n))
    const max = nums.length ? Math.max(...nums) : 121
    return `CC-${String(max + 1).padStart(4, '0')}`
  }, [items])

  const filtered = items.filter((c) => {
    const matchSearch = !search || `${c.codice} ${c.denominazione} ${c.macroCategoria}`.toLowerCase().includes(search.toLowerCase())
    const matchArea = area === 'Tutte le aree' || c.area === area
    const matchTipo = tipoFiltro === 'tutti' || c.tipo === tipoFiltro
    return matchSearch && matchArea && matchTipo
  })

  // Paginazione (10 per pagina) — standard piattaforma
  const PAGE_SIZE = 10
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => { setPage(1) }, [search, area, tipoFiltro, items.length])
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
  async function eliminaCentro(c: CentroCosto) {
    const ok = await confirm({
      title: 'Elimina centro di costo',
      message: <>Eliminare il centro di costo <strong>{c.denominazione}</strong> ({c.codice})? L'operazione non è reversibile.</>,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setItems(prev => prev.filter(x => x.id !== c.id))
    toast.success(`${c.denominazione} eliminato.`, 'Centri di costo')
  }
  const apriChiudi = (id: number) => setAperti(st => { const x = new Set(st); if (x.has(id)) x.delete(id); else x.add(id); return x })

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
    // foglia (dal secondo livello in giù), fisso/variabile = quello della foglia.
    for (const path of percorsiFoglie(albero)) {
      const foglia = path[path.length - 1]
      if (!selected.has(foglia.id)) continue
      importedVoci += 1
      const macro = path[0].nome
      const centro = path.length >= 2 ? path[path.length - 2].nome : foglia.nome
      const voce = path.length >= 2 ? [foglia.nome] : []
      const tipo = foglia.tipo ?? 'fisso'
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
              <li><StatusBadge variant="neutral">L1</StatusBadge> Natura del costo: <strong>variabili</strong> o <strong>fissi</strong>, con lo switch <strong>diretti / indiretti</strong> (i quattro quadranti della Matrice costi).</li>
              <li><StatusBadge variant="info">L2 · L3 · L4</StatusBadge> Macro-categoria › centro di costo › voce, es. Manutenzioni › Camere › Materassi. Un ramo può fermarsi prima.</li>
              <li><StatusBadge variant="warning">Ultimo livello</StatusBadge> È la voce di costo: le sue percentuali fra i quattro quadranti si impostano in <strong>Matrice costi</strong>.</li>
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
        <div className="icc-centri">
          {importate > 0 && (
            <AlertBanner type="success">{importate} {importate === 1 ? 'voce importata' : 'voci importate'} dalle liste precompilate nei centri configurati.</AlertBanner>
          )}
          <FilterToolbar>
            <InputField name="search" label="Ricerca" placeholder="Codice, nome o categoria" value={search} onChange={(e) => setSearch(e.target.value)} />
            <SelectField name="area" label="Area" value={area} onChange={(e) => setArea(e.target.value)} options={['Tutte le aree', ...AREE].map((r) => ({ value: r, label: r }))} />
            <SelectField name="tipo" label="Tipo" value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value as typeof tipoFiltro)}
              options={[{ value: 'tutti', label: 'Fissi e variabili' }, { value: 'fisso', label: 'Solo fissi' }, { value: 'variabile', label: 'Solo variabili' }]} />
            <button className="sib-btn sib-btn--primary" onClick={apriNuovo}>
              <i className="fa-solid fa-plus" /> Nuovo centro
            </button>
          </FilterToolbar>

          <div className="sib-table-wrap">
            <table className="sib-table icc-centri__table">
              <colgroup>
                <col className="icc-centri__c-cod" />
                <col className="icc-centri__c-nome" />
                <col className="icc-centri__c-macro" />
                <col className="icc-centri__c-tipo" />
                <col className="icc-centri__c-voci" />
                <col className="icc-centri__c-bud" />
                <col className="icc-centri__c-uso" />
                <col className="icc-centri__c-stato" />
                <col className="icc-centri__c-az" />
              </colgroup>
              <thead>
                <tr>
                  <th>Codice</th>
                  <th>Centro di costo</th>
                  <th>Macro-categoria</th>
                  <th>Tipo</th>
                  <th>Voci</th>
                  <th className="icc-centri__num">Budget mensile</th>
                  <th>Utilizzo</th>
                  <th>Stato</th>
                  <th className="icc-centri__az">Azioni</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((c) => {
                  const aperto = aperti.has(c.id)
                  return (
                    <React.Fragment key={c.id}>
                      <tr className={`icc-centri__row ${aperto ? 'icc-centri__row--open' : ''} ${c.attivo ? '' : 'icc-centri__row--off'}`}>
                        <td>
                          <button type="button" className={`icc-centri__tw ${aperto ? 'is-open' : ''}`} onClick={() => apriChiudi(c.id)}
                            aria-expanded={aperto} aria-label={`${aperto ? 'Chiudi' : 'Apri'} le voci di ${c.denominazione}`}>
                            <i className="fa-solid fa-caret-right" aria-hidden="true" />
                            <code>{c.codice}</code>
                          </button>
                        </td>
                        <td>
                          <TruncatedText text={c.denominazione} className="icc-centri__nome" />
                          <TruncatedText text={c.area} className="icc-centri__area" />
                        </td>
                        <td><TruncatedText text={c.macroCategoria} /></td>
                        <td><span className={`icc-centri__tipo icc-centri__tipo--${c.tipo}`}>{c.tipo === 'fisso' ? 'Fisso' : 'Variabile'}</span></td>
                        <td>
                          <button type="button" className="icc-centri__voci" onClick={() => apriChiudi(c.id)}>
                            {c.voci.length} {c.voci.length === 1 ? 'voce' : 'voci'}
                          </button>
                        </td>
                        <td className="icc-centri__num">{fmtEuro(c.budget_mensile)}</td>
                        <td>
                          <Tooltip text={`${c.utilizzo_percentuale}% del budget mensile già utilizzato`}>
                            <span className={`icc-centri__uso icc-centri__uso--${utilizzoTone(c.utilizzo_percentuale)}`}>
                              <span className="icc-centri__uso-bar">
                                {/* --w = utilizzo del budget (valore runtime) */}
                                <span style={{ ['--w' as any]: `${Math.min(100, c.utilizzo_percentuale)}%` }} />
                              </span>
                              <em>{c.utilizzo_percentuale}%</em>
                            </span>
                          </Tooltip>
                        </td>
                        <td>{c.attivo ? <StatusBadge variant="success">Attivo</StatusBadge> : <StatusBadge variant="neutral">Disattivo</StatusBadge>}</td>
                        <td className="icc-centri__az">
                          <span className="icc-centri__acts">
                            <Tooltip text="Modifica">
                              <button className="sib-btn sib-btn--icon" aria-label={`Modifica ${c.denominazione}`} onClick={() => apriModifica(c)}>
                                <i className="fa-solid fa-pen" />
                              </button>
                            </Tooltip>
                            <Tooltip text="Elimina">
                              <button className="sib-btn sib-btn--icon icc-centri__del" aria-label={`Elimina ${c.denominazione}`} onClick={() => eliminaCentro(c)}>
                                <i className="fa-solid fa-trash" />
                              </button>
                            </Tooltip>
                          </span>
                        </td>
                      </tr>
                      {aperto && (
                        <tr className="icc-centri__det">
                          <td colSpan={9}>
                            {c.voci.length ? (
                              <ul className="icc-centri__det-list">
                                {c.voci.map(v => {
                                  const pth = percorsoPerNome.get(v.toLowerCase())
                                  const r = pth ? ripartizioneFoglia(pth, matAuto, matManuale) : null
                                  const quote = r ? QUADRANTI.filter(q => r[q.id] > 0).sort((x, y) => r[y.id] - r[x.id]) : []
                                  return (
                                    <li key={v} className="icc-centri__det-voce">
                                      <TruncatedText text={v} className="icc-centri__det-nome" />
                                      {r ? (
                                        <Tooltip text={`${quote.map(q => `${q.nome} ${r[q.id]}%`).join(' · ')} — dalla Matrice costi`}>
                                          <button type="button" className="icc-centri__det-rip" onClick={() => setTab('matrice')}>
                                            <span className="icc-centri__det-bar" aria-hidden="true">
                                              {quote.map(q => (
                                                // --w = quota del quadrante (valore runtime)
                                                <span key={q.id} className={`icc-centri__seg icc-centri__seg--${q.id}`} style={{ ['--w' as any]: `${r[q.id]}%` }} />
                                              ))}
                                            </span>
                                            <span className={`icc-centri__det-q icc-centri__seg--${quote[0].id}`}>{quote[0].breve} {r[quote[0].id]}%</span>
                                          </button>
                                        </Tooltip>
                                      ) : (
                                        <span className="icc-centri__det-none">Non presente nelle liste</span>
                                      )}
                                    </li>
                                  )
                                })}
                              </ul>
                            ) : (
                              <p className="icc-centri__det-vuoto">Nessuna voce di costo: aggiungila da Modifica o importala dalle Liste precompilate.</p>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={9} className="sib-empty">Nessun centro di costo con questi filtri.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination className="icc-pager" page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      {tab === 'matrice' && <MatriceCosti />}

      {tab === 'liste' && (
        <ListePrecompilate
          selected={selected}
          setSelected={setSelected}
          onImporta={importaSelezionati}
          onApriMatrice={() => setTab('matrice')}
          navigate={navigate}
        />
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
  const l4Sugg = unici(tuttiFoglie(l3?.figli ?? []).filter(n => n.tipo === tipo).map(n => n.nome)).filter(v => !voci.includes(v))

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
            name="macro" label="L2 · Macro-categoria" value={macro}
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
