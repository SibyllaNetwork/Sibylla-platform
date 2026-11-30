import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// ─── Activity based cost ─────────────────────────────────────────────────────
//  Ogni attività (fatturazione, check-in, meeting…) è composta dai processi /
//  risorse che la svolgono (mapping) e da un activity driver per ognuna, che
//  dice quanta parte della risorsa l'attività consuma:
//    • tempo  → costo orario × ore al giorno × % del tempo × giorni lavorati
//    • quota  → costo mensile della risorsa × % attribuita all'attività
//    • unita  → costo per unità prodotta × volume del mese
//  Costo dell'attività al mese = somma; costo unitario = mese / volume.
//  Dati dimostrativi: in produzione costi orari e risorse da HR/Business Central.

export type TipoRisorsa = 'personale' | 'utenze' | 'software' | 'materiali' | 'servizi'
export type Driver = 'tempo' | 'quota' | 'unita'

export interface Risorsa {
  id: string
  nome: string
  tipo: TipoRisorsa
  driver: Driver
  /** tempo: € l'ora · quota: € al mese · unita: € per unità */
  costo: number
  /** tempo: ore lavorate al giorno */
  oreGiorno?: number
  /** tempo/quota: % dedicata all'attività */
  pct?: number
  /** tempo: giorni lavorati nel mese */
  giorni?: number
}

export interface Attivita {
  id: string
  nome: string
  icona: string
  /** Unità che l'attività produce (fattura, check-in, meeting…). */
  unita: string
  /** Unità prodotte al mese. */
  volume: number
  risorse: Risorsa[]
}

const r = (id: string, nome: string, tipo: TipoRisorsa, driver: Driver, costo: number, extra: Partial<Risorsa> = {}): Risorsa =>
  ({ id, nome, tipo, driver, costo, ...extra })

export const ATTIVITA_SEED: Attivita[] = [
  {
    id: 'fatt', nome: 'Fatturazione', icona: 'fa-file-invoice', unita: 'fattura', volume: 1000,
    risorse: [
      r('f1', 'Addetta amministrazione', 'personale', 'tempo', 25, { oreGiorno: 8, pct: 20, giorni: 22 }),
      r('f2', 'Responsabile amministrativo (controllo)', 'personale', 'tempo', 38, { oreGiorno: 8, pct: 5, giorni: 22 }),
      r('f3', 'Software gestionale', 'software', 'quota', 420, { pct: 30 }),
      r('f4', 'Fatturazione elettronica SDI', 'servizi', 'unita', 0.12),
      r('f5', 'Utenze ufficio', 'utenze', 'quota', 900, { pct: 8 }),
    ],
  },
  {
    id: 'checkin', nome: 'Check-in', icona: 'fa-key', unita: 'check-in', volume: 1450,
    risorse: [
      r('c1', 'Receptionist', 'personale', 'tempo', 22, { oreGiorno: 8, pct: 35, giorni: 26 }),
      r('c2', 'Night auditor', 'personale', 'tempo', 24, { oreGiorno: 8, pct: 10, giorni: 26 }),
      r('c3', 'PMS e firma digitale', 'software', 'quota', 650, { pct: 40 }),
      r('c4', 'Tessere camera', 'materiali', 'unita', 0.35),
      r('c5', 'Comunicazione alloggiati', 'servizi', 'unita', 0.05),
    ],
  },
  {
    id: 'meeting', nome: 'Meeting', icona: 'fa-people-group', unita: 'meeting', volume: 12,
    risorse: [
      r('m1', 'Direttore', 'personale', 'tempo', 55, { oreGiorno: 8, pct: 6, giorni: 22 }),
      r('m2', 'Capi reparto (6)', 'personale', 'tempo', 168, { oreGiorno: 8, pct: 5, giorni: 22 }),
      r('m3', 'Sala riunioni', 'utenze', 'quota', 600, { pct: 15 }),
    ],
  },
  {
    id: 'booking', nome: 'Booking', icona: 'fa-calendar-check', unita: 'prenotazione', volume: 1900,
    risorse: [
      r('b1', 'Addetto prenotazioni', 'personale', 'tempo', 23, { oreGiorno: 8, pct: 55, giorni: 22 }),
      r('b2', 'Channel manager', 'software', 'quota', 480, { pct: 100 }),
      r('b3', 'Booking engine (fee)', 'servizi', 'unita', 0.9),
    ],
  },
  {
    id: 'tel', nome: 'Telefonate', icona: 'fa-phone', unita: 'telefonata', volume: 2600,
    risorse: [
      r('t1', 'Receptionist', 'personale', 'tempo', 22, { oreGiorno: 8, pct: 15, giorni: 26 }),
      r('t2', 'Centralino VoIP', 'software', 'quota', 210, { pct: 100 }),
      r('t3', 'Traffico telefonico', 'utenze', 'unita', 0.04),
    ],
  },
  {
    id: 'colaz', nome: 'Colazione al tavolo', icona: 'fa-mug-saucer', unita: 'servizio', volume: 620,
    risorse: [
      r('k1', 'Cameriere di sala', 'personale', 'tempo', 19, { oreGiorno: 6, pct: 30, giorni: 26 }),
      r('k2', 'Materie prime colazione', 'materiali', 'unita', 3.1),
      r('k3', 'Lavaggio stoviglie e tovagliato', 'servizi', 'unita', 0.45),
    ],
  },
]

export const NOME_TIPO: Record<TipoRisorsa, string> = {
  personale: 'Personale', utenze: 'Utenze', software: 'Software', materiali: 'Materiali', servizi: 'Servizi esterni',
}
export const NOME_DRIVER: Record<Driver, string> = { tempo: 'Tempo dedicato', quota: 'Quota della risorsa', unita: 'Per unità prodotta' }

/** Costo mensile della risorsa attribuito all'attività. */
export function costoMese(x: Risorsa, volume: number): number {
  if (x.driver === 'tempo') return x.costo * (x.oreGiorno ?? 8) * ((x.pct ?? 0) / 100) * (x.giorni ?? 22)
  if (x.driver === 'quota') return x.costo * ((x.pct ?? 0) / 100)
  return x.costo * volume
}

/** Descrizione leggibile del driver: «20% di 8 h/giorno = 1,6 h/giorno». */
export function testoDriver(x: Risorsa): string {
  const n = (v: number) => v.toLocaleString('it-IT', { maximumFractionDigits: 2 })
  if (x.driver === 'tempo') return `${n(x.pct ?? 0)}% di ${n(x.oreGiorno ?? 8)} h = ${n((x.oreGiorno ?? 8) * (x.pct ?? 0) / 100)} h/giorno · ${x.giorni ?? 22} gg`
  if (x.driver === 'quota') return `${n(x.pct ?? 0)}% della risorsa`
  return 'per ogni unità prodotta'
}

export const totaleMese = (a: Attivita) => a.risorse.reduce((s, x) => s + costoMese(x, a.volume), 0)

interface State {
  attivita: Attivita[]
  salva: (a: Attivita) => void
  elimina: (id: string) => void
}

export const useActivityCostStore = create<State>()(persist((set) => ({
  attivita: ATTIVITA_SEED,
  salva: (a) => set(s => ({ attivita: s.attivita.some(x => x.id === a.id) ? s.attivita.map(x => (x.id === a.id ? a : x)) : [...s.attivita, a] })),
  elimina: (id) => set(s => ({ attivita: s.attivita.filter(x => x.id !== id) })),
}), { name: 'sibylla.activity-cost', version: 1 }))
