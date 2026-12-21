// ─── Prezzi statici e stagionalità della prenotazione ────────────────────────
//  Le stagionalità sono quelle configurate nel Configuratore (Stagionalità,
//  per segmento B2B / Gruppi) e i prezzi statici sono quelli dei Listini
//  gruppi alla stagionalità del giorno. I periodi sono di un anno tariffario:
//  un giorno si confronta per mese/giorno, a prescindere dall'anno.

import {
  useStagionalitaStore,
  stagioniDaPeriodi,
  type SegmentoStagionalita,
  type StagioneConfigurata,
} from '../../../impostazioni/Configuratore/panes/Stagionalita/stagionalitaData'
import { seedGruppiConfig, contestoStruttura, LST_STRUTTURE } from '../../../impostazioni/Configuratore/panes/_listini/listiniData'

export type ModalitaPrezzi = 'dinamici' | 'statici'

export const MODALITA_PREZZI: { value: ModalitaPrezzi; label: string }[] = [
  { value: 'dinamici', label: 'Dinamici' },
  { value: 'statici',  label: 'Statici' },
]

const mmdd = (iso: string) => iso.slice(5, 10)

/** Notti del soggiorno (yyyy-MM-dd), dal giorno di arrivo a quello prima della partenza. */
export function giorniSoggiorno(dal: string, al: string): string[] {
  if (!dal || !al || al <= dal) return []
  const out: string[] = []
  const d = new Date(`${dal}T12:00:00`)
  const fine = new Date(`${al}T12:00:00`)
  while (d < fine && out.length < 400) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    d.setDate(d.getDate() + 1)
  }
  return out
}

/** Stagionalità del giorno per il segmento (null = giorno fuori stagionalità). */
export function stagioneDelGiorno(iso: string, segmento: SegmentoStagionalita = 'gruppi'): StagioneConfigurata | null {
  const periodi = useStagionalitaStore.getState().periodi[segmento] ?? []
  const p = periodi.find(x => mmdd(iso) >= mmdd(x.from) && mmdd(iso) <= mmdd(x.to))
  if (!p) return null
  return stagioniDaPeriodi(periodi).find(s => s.id === p.stagioneId) ?? null
}

/** Stagionalità distinte attraversate da un soggiorno, nell'ordine dei giorni. */
export function stagioniSoggiorno(dal: string, al: string, segmento: SegmentoStagionalita = 'gruppi'): (StagioneConfigurata | null)[] {
  const viste = new Map<string, StagioneConfigurata | null>()
  for (const g of giorniSoggiorno(dal, al)) {
    const s = stagioneDelGiorno(g, segmento)
    const k = s?.id ?? '—'
    if (!viste.has(k)) viste.set(k, s)
  }
  return Array.from(viste.values())
}

// Tariffa a persona per notte del listino gruppi (lotto base della prima
// struttura del listino) alla stagionalità data. Ricalcolata solo quando
// cambiano i periodi configurati.
let cache: { periodi: unknown; tariffe: Record<string, number> } | null = null
function tariffeListino(): Record<string, number> {
  const periodi = useStagionalitaStore.getState().periodi.gruppi
  if (cache?.periodi === periodi) return cache.tariffe
  const stagioni = stagioniDaPeriodi(periodi)
  const lotto = seedGruppiConfig(stagioni).lotti[contestoStruttura(LST_STRUTTURE[0].id)]?.[0]
  const tariffe = Object.fromEntries(stagioni.map(s => [s.id, lotto?.tariffe[s.id]?.tariffaAdulti ?? 0]))
  cache = { periodi, tariffe }
  return tariffe
}

/** Prezzo statico di listino per il giorno (null = giorno fuori stagionalità). */
export function prezzoListinoGiorno(iso: string): number | null {
  const s = stagioneDelGiorno(iso, 'gruppi')
  return s ? tariffeListino()[s.id] ?? null : null
}
