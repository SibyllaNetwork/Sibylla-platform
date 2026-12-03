import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Quadrante, Quadranti } from '../BudgetCosti/costiModello'

// ─── Liste precompilate: albero dinamico da 1 a 4 livelli ──────────────
//  L1  Variabili / Fissi (con lo switch Diretti / Indiretti): non è un nodo
//      dell'albero ma il quadrante della Matrice costi in cui cade la voce;
//  L2  macro-categoria (radice dell'albero), es. Utenze, Manutenzioni;
//  L3  centro di costo, es. Camere;
//  L4  voce di costo, es. Materassi.
// Un ramo può fermarsi prima: l'ultimo livello del ramo (la foglia) è la voce
// di costo, ripartita in % nella Matrice costi. L'albero reale ha quindi al
// massimo 3 livelli (L2–L4).
// L'albero è condiviso (store) fra le due schede: una voce aggiunta dalla
// Matrice compare nelle Liste e la ripartizione della Matrice si legge nelle
// Liste sulla stessa voce.

export type Tipo = 'fisso' | 'variabile'
export type Livello = 1 | 2 | 3 | 4
export const MAX_LIVELLO = 4
/** Livelli reali dell'albero (L2–L4): L1 è Variabili / Fissi. */
export const MAX_REALE = 3

export interface Nodo {
  id: string
  nome: string
  /** Solo sulle foglie (ultimo livello del ramo). */
  tipo?: Tipo
  /** Solo sulle foglie: importo annuo di riferimento (struttura tipo). */
  annuo?: number
  /** Macro-categoria o centro: resta tale anche senza voci (non diventa una voce). */
  gruppo?: boolean
  figli?: Nodo[]
}

/** Radice che raccoglie le voci tolte da un ramo: restano in Matrice costi. */
export const LIBERE = 'n-libere'
export const NOME_LIBERE = 'Voci da assegnare'

const F = (id: string, nome: string, tipo: Tipo, annuo: number): Nodo => ({ id, nome, tipo, annuo })
const N = (id: string, nome: string, figli: Nodo[]): Nodo => ({ id, nome, gruppo: true, figli })

export const GERARCHIA: Nodo[] = [
  N('n-pers', 'Costi del personale', [
    N('n-rec', 'Reception / Front Office', [
      F('n-stip-rec', 'Stipendi receptionist', 'fisso', 420_000),
      F('n-contr', 'Contributi e oneri', 'fisso', 380_000),
      F('n-form', 'Formazione del personale', 'fisso', 35_000),
    ]),
    N('n-hk-p', 'Housekeeping', [F('n-stip-hk', 'Stipendi cameriere ai piani', 'fisso', 520_000)]),
    N('n-stag', 'Personale extra & stagionale', [
      F('n-stag-p', 'Personale stagionale', 'variabile', 260_000),
      F('n-extra', 'Straordinari', 'variabile', 90_000),
    ]),
  ]),
  N('n-ut', 'Utenze', [
    N('n-en', 'Energia', [
      F('n-en-quota', 'Quota fissa e potenza impegnata', 'fisso', 180_000),
      F('n-en-cons', 'Consumi elettrici', 'variabile', 420_000),
    ]),
    F('n-acq', 'Acqua', 'variabile', 150_000),
    F('n-gas', 'Gas / Riscaldamento', 'variabile', 210_000),
    F('n-net', 'Connettività / Internet', 'fisso', 36_000),
  ]),
  N('n-mn', 'Manutenzioni', [
    N('n-cam', 'Camere', [
      F('n-mat', 'Materassi', 'variabile', 45_000),
      F('n-tende', 'Tende e tessili', 'variabile', 28_000),
      F('n-lamp', 'Lampadine', 'variabile', 12_000),
    ]),
    N('n-aree', 'Aree comuni', [
      F('n-asc', 'Ascensore (contratto)', 'fisso', 24_000),
      F('n-clima', 'Impianto di climatizzazione', 'fisso', 60_000),
      F('n-pisc', 'Piscina e giardino', 'fisso', 48_000),
    ]),
  ]),
  N('n-op', 'Spese operative', [
    N('n-rist', 'Ristorante & Bar', [
      F('n-mp', 'Materie prime alimentari', 'variabile', 980_000),
      F('n-bev', 'Bevande', 'variabile', 310_000),
      F('n-stov', 'Stoviglie e monouso', 'variabile', 55_000),
    ]),
    N('n-hk-v', 'Housekeeping', [
      F('n-pul', 'Prodotti per la pulizia', 'variabile', 85_000),
      F('n-bianc', 'Biancheria', 'variabile', 190_000),
      F('n-amen', 'Cortesia camera (amenities)', 'variabile', 120_000),
    ]),
    N('n-spa', 'SPA & Wellness', [
      F('n-tratt', 'Prodotti per trattamenti', 'variabile', 70_000),
      F('n-teli', 'Teli e accappatoi', 'variabile', 32_000),
    ]),
  ]),
  N('n-comm', 'Commerciale & Marketing', [
    N('n-dist', 'Distribuzione', [
      F('n-ota', 'Commissioni OTA', 'variabile', 640_000),
      F('n-cc', 'Commissioni carte di credito', 'variabile', 95_000),
    ]),
    F('n-mkt', 'Marketing e advertising', 'fisso', 280_000),
  ]),
  N('n-amm', 'Amministrazione & generali', [
    F('n-assic', 'Assicurazioni', 'fisso', 110_000),
    F('n-commerc', 'Commercialista', 'fisso', 60_000),
    F('n-pms', 'Software gestionale (PMS)', 'fisso', 48_000),
  ]),
  F('n-ammort', 'Ammortamenti', 'fisso', 600_000),
]

export const isFoglia = (n: Nodo) => !n.gruppo && !n.figli?.length
export function foglie(n: Nodo): string[] {
  if (isFoglia(n)) return [n.id]
  return n.figli!.flatMap(foglie)
}
/** Percorsi radice → foglia (per l'import nei centri configurati e per la Matrice). */
export function percorsiFoglie(nodi: Nodo[], su: Nodo[] = []): Nodo[][] {
  return nodi.flatMap(n => (isFoglia(n) ? [[...su, n]] : percorsiFoglie(n.figli!, [...su, n])))
}
/** Tutti i nodi a una data profondità (1 = radici). */
export function diLivello(nodi: Nodo[], livello: number, d = 1): Nodo[] {
  return nodi.flatMap(n => (d === livello ? [n] : diLivello(n.figli ?? [], livello, d + 1)))
}
export const tuttiFoglie = (nodi: Nodo[]): Nodo[] => nodi.flatMap(n => (isFoglia(n) ? [n] : tuttiFoglie(n.figli!)))
/** Nodi non foglia con la loro profondità e il percorso (dove si può aggiungere una voce). */
export function nodiPadre(nodi: Nodo[], su: Nodo[] = []): { nodo: Nodo; percorso: Nodo[] }[] {
  return nodi.flatMap(n => (isFoglia(n) ? [] : [{ nodo: n, percorso: [...su, n] }, ...nodiPadre(n.figli!, [...su, n])]))
}

// ── Operazioni sull'albero (immutabili) ─────────────────────────────────
export function mappa(nodi: Nodo[], f: (n: Nodo) => Nodo | null): Nodo[] {
  return nodi.map(f).filter(Boolean).map(n => (n!.figli ? { ...n!, figli: mappa(n!.figli, f) } : n!)) as Nodo[]
}
export const rinominaNodo = (nodi: Nodo[], id: string, nome: string) => mappa(nodi, n => (n.id === id ? { ...n, nome } : n))
export const impostaTipo = (nodi: Nodo[], id: string, tipo: Tipo) => mappa(nodi, n => (n.id === id ? { ...n, tipo } : n))
/** Elimina il nodo; se il padre resta senza figli torna foglia (eredita il tipo dell'eliminato). */
export function eliminaNodo(nodi: Nodo[], id: string): Nodo[] {
  const via = (lista: Nodo[]): Nodo[] => lista.filter(n => n.id !== id).map(n => {
    if (!n.figli) return n
    const rimosso = n.figli.find(x => x.id === id)
    const figli = via(n.figli)
    if (figli.length || n.gruppo) return { ...n, figli }
    return { id: n.id, nome: n.nome, tipo: rimosso?.tipo ?? n.tipo ?? 'fisso' }
  })
  return via(nodi)
}
/** Aggiunge un figlio: il padre smette di essere foglia e perde fisso/variabile, che passa al figlio. */
export function aggiungiFiglio(nodi: Nodo[], parentId: string, figlio: Nodo): Nodo[] {
  return mappa(nodi, n => (n.id === parentId
    ? { id: n.id, nome: n.nome, gruppo: true, figli: [...(n.figli ?? []), { ...figlio, tipo: figlio.gruppo ? undefined : figlio.tipo ?? n.tipo ?? 'fisso' }] }
    : n))
}

function trovaNodo(nodi: Nodo[], id: string): Nodo | null {
  for (const n of nodi) {
    if (n.id === id) return n
    const r = trovaNodo(n.figli ?? [], id)
    if (r) return r
  }
  return null
}

/** Sposta voci (foglie) sotto un altro nodo; con padreId = LIBERE finiscono in
 *  «Voci da assegnare» (creata se serve). Il ramo di partenza resta com'è. */
export function spostaVoci(nodi: Nodo[], ids: string[], padreId: string): Nodo[] {
  if (!ids.length) return nodi
  const voci = ids.map(id => trovaNodo(nodi, id)).filter((n): n is Nodo => !!n && isFoglia(n))
  const via = new Set(voci.map(v => v.id))
  const togli = (lista: Nodo[]): Nodo[] => lista.filter(n => !via.has(n.id))
    .map(n => (n.figli ? { ...n, figli: togli(n.figli) } : n))
  let out = togli(nodi)
  if (padreId === LIBERE && !out.some(n => n.id === LIBERE)) out = [...out, { id: LIBERE, nome: NOME_LIBERE, gruppo: true, figli: [] }]
  out = mappa(out, n => (n.id === padreId ? { ...n, gruppo: true, figli: [...(n.figli ?? []), ...voci] } : n))
  // «Voci da assegnare» sparisce quando si svuota
  return out.filter(n => n.id !== LIBERE || (n.figli ?? []).length > 0)
}

// ── Store condiviso fra Liste precompilate e Matrice costi ─────────────
interface ListeCentriState {
  albero: Nodo[]
  setAlbero: (f: Nodo[] | ((a: Nodo[]) => Nodo[])) => void
}

export const useListeCentriStore = create<ListeCentriState>()(persist((set) => ({
  albero: GERARCHIA,
  setAlbero: (f) => set(s => ({ albero: typeof f === 'function' ? f(s.albero) : f })),
}), {
  name: 'sibylla.liste-centri',
  version: 3,
  // v1 aveva 4 livelli reali (ora L1 è Variabili / Fissi); v2 senza gruppi: si riparte dall'albero base
  migrate: () => ({ albero: GERARCHIA }) as any,
}))

// ── Ripartizione delle voci nella matrice ───────────────────────────────
// Proposta del sistema per una foglia: fissa o variabile come la classifica la
// lista, diretta se il ramo è di un reparto operativo (personale, spese
// operative, distribuzione), indiretta altrimenti.
const RAMI_DIRETTI = new Set(['n-pers', 'n-op', 'n-dist'])

export const VUOTA: Quadranti = { vd: 0, vi: 0, fd: 0, fi: 0 }

export function propostaFoglia(percorso: Nodo[]): Quadranti {
  const foglia = percorso[percorso.length - 1]
  const diretta = percorso.some(n => RAMI_DIRETTI.has(n.id))
  const q = `${foglia.tipo === 'variabile' ? 'v' : 'f'}${diretta ? 'd' : 'i'}` as Quadrante
  return { ...VUOTA, [q]: 100 }
}

/** Quota fissa di una ripartizione (per leggere il tipo prevalente). */
export const quotaFissa = (q: Quadranti) => q.fd + q.fi
