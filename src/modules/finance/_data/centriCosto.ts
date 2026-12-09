// ─── CENTRI DI COSTO: gerarchia su 4 livelli ────────────────────────────────────
//  Albero dei centri di costo di una struttura ricettiva, da 1 a 4 livelli
//  collegati a radice (L1 macro-categoria → … → L4 analitico). È la lista
//  precompilata di Imposta centro di costo e la chiave con cui Cost analysis
//  filtra il grafico dei costi per mese.
//
//  Nel mock ogni foglia riceve una quota delle voci del conto economico
//  (`QUOTE_VOCI`): la somma delle quote di ogni voce è 1, così il totale dei
//  centri coincide con i costi totali del conto economico.
import type { FinanceData } from './financeMock'

export interface NodoCentro {
  id: string
  nome: string
  /** Solo sulle foglie (ultimo livello del ramo): quota fissa in % (il resto è variabile). */
  fisso?: number
  figli?: NodoCentro[]
}

const F = (id: string, nome: string, fisso: number): NodoCentro => ({ id, nome, fisso })
const N = (id: string, nome: string, figli: NodoCentro[]): NodoCentro => ({ id, nome, figli })

export const GERARCHIA_CENTRI: NodoCentro[] = [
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

/** Quota di ogni voce del conto economico assegnata alle foglie (somma per voce = 1). */
const QUOTE_VOCI: Record<string, [string, number][]> = {
  'personale-camere': [['n-stip-rec', 0.35], ['n-contr', 0.25], ['n-form', 0.05], ['n-stip-hk', 0.35]],
  'personale-fb': [['n-stag-p', 0.6], ['n-extra', 0.4]],
  amministrazione: [['n-commerc', 0.5], ['n-pms', 0.2], ['n-assic', 0.3]],
  energia: [['n-en-quota', 0.3], ['n-en-cons', 0.4], ['n-acq', 0.12], ['n-gas', 0.14], ['n-net', 0.04]],
  manutenzione: [['n-mat', 0.15], ['n-tende', 0.1], ['n-lamp', 0.05], ['n-asc', 0.2], ['n-clima', 0.3], ['n-pisc', 0.2]],
  'food-cost': [['n-mp', 0.7], ['n-bev', 0.3]],
  'altri-fb': [['n-stov', 1]],
  lavanderia: [['n-pul', 0.3], ['n-bianc', 0.5], ['n-amen', 0.2]],
  'altri-camere': [['n-amen', 0.5], ['n-lamp', 0.5]],
  'costi-altri': [['n-tratt', 0.6], ['n-teli', 0.4]],
  commissioni: [['n-ota', 0.8], ['n-cc', 0.2]],
  marketing: [['n-mkt', 1]],
  struttura: [['n-ammort', 1]],
}

/** Valori mese per mese di OGNI nodo dell'albero (un gruppo = somma dei figli). */
export function valoriCentri(d: FinanceData, nodi: NodoCentro[] = GERARCHIA_CENTRI): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  const foglia = (id: string) => d.mesi.map((m) => m.costi.reduce((acc, c) => {
    const q = QUOTE_VOCI[c.key]?.find(([f]) => f === id)?.[1] ?? 0
    return acc + c.valore * q
  }, 0))
  const visita = (n: NodoCentro): number[] => {
    const v = n.figli?.length
      ? n.figli.map(visita).reduce((acc, f) => acc.map((x, i) => x + f[i]), d.mesi.map(() => 0))
      : foglia(n.id)
    out[n.id] = v
    return v
  }
  nodi.forEach(visita)
  return out
}

/** Foglie (id) sotto un nodo, il nodo stesso se è una foglia. */
export function foglieCentro(n: NodoCentro): string[] {
  return n.figli?.length ? n.figli.flatMap(foglieCentro) : [n.id]
}

/** Peso di ogni voce del conto economico coperto da un insieme di foglie (0…1). */
export function pesiVociDaFoglie(foglie: Iterable<string>): Record<string, number> {
  const set = new Set(foglie)
  const out: Record<string, number> = {}
  for (const [voce, quote] of Object.entries(QUOTE_VOCI)) {
    const w = quote.reduce((acc, [f, q]) => acc + (set.has(f) ? q : 0), 0)
    if (w > 0) out[voce] = w
  }
  return out
}

/** Ripartizione annua di un nodo: totale, parte fissa (behavior) e parte diretta (allocation). */
export interface RipartoCentro { tot: number; fisso: number; diretto: number }

/**
 * Totale annuo di ogni nodo dell'albero diviso in fisso/variabile e
 * diretto/indiretto. Le quote fisse e dirette vengono dalle voci del conto
 * economico (le stesse degli indicatori), così la somma dei nodi coincide con
 * CostPOR / CostPAR. `pesi` = peso di ogni voce nella selezione (assente = 0).
 */
export function ripartoCentri(d: FinanceData, pesi: Record<string, number>, nodi: NodoCentro[] = GERARCHIA_CENTRI): Record<string, RipartoCentro> {
  const out: Record<string, RipartoCentro> = {}
  const foglia = (id: string): RipartoCentro => {
    const r = { tot: 0, fisso: 0, diretto: 0 }
    for (const m of d.mesi) {
      for (const c of m.costi) {
        const q = (QUOTE_VOCI[c.key]?.find(([f]) => f === id)?.[1] ?? 0) * (pesi[c.key] ?? 0)
        if (!q) continue
        r.tot += c.valore * q
        r.fisso += c.fisso * q
        if (c.reparto) r.diretto += c.valore * q
      }
    }
    return r
  }
  const visita = (n: NodoCentro): RipartoCentro => {
    const r = n.figli?.length
      ? n.figli.map(visita).reduce((acc, f) => ({ tot: acc.tot + f.tot, fisso: acc.fisso + f.fisso, diretto: acc.diretto + f.diretto }), { tot: 0, fisso: 0, diretto: 0 })
      : foglia(n.id)
    out[n.id] = r
    return r
  }
  nodi.forEach(visita)
  return out
}

/**
 * Nodi da mostrare a un livello dello standard Sibylla (2 = macro area,
 * 3 = centro di costo, 4 = voce di costo; il livello 1 è Behavior/Allocation).
 * Nell'albero le radici sono le macro aree; un ramo che finisce prima del
 * livello chiesto compare con la sua ultima voce, così il totale resta intero.
 */
export function nodiAlLivello(livello: 2 | 3 | 4, nodi: NodoCentro[] = GERARCHIA_CENTRI): NodoCentro[] {
  const prof = livello - 2
  const scendi = (n: NodoCentro, d: number): NodoCentro[] => (
    d === prof || !n.figli?.length ? [n] : n.figli.flatMap((f) => scendi(f, d + 1))
  )
  return nodi.flatMap((n) => scendi(n, 0))
}
