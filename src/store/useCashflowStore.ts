import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// ─── Cashflow: piano delle uscite e solleciti ────────────────────────────────
//  • piano: per struttura, la data di uscita scelta per ogni pagamento
//    spostabile (assente = alla scadenza). In produzione le date andranno a
//    Business Central; qui restano nel browser.
//  • solleciti: richieste di pagamento inviate ai clienti in ritardo. Il Centro
//    notifiche le mostra come "Sollecito di pagamento inviato" (per il partner
//    che usa Platform è la notifica "pagamento atteso").
//  • soglie: per struttura, la soglia di sicurezza della liquidità (somma di
//    tutti i conti) decisa dal responsabile; assente = quella proposta dal sistema.
//  • allarmiSoglia: quando la liquidità effettiva arriva alla soglia parte una
//    notifica nel Centro notifiche (una al giorno per struttura).

export interface Sollecito {
  incassoId: string
  struttura: string
  cliente: string
  importo: number
  scadenza: string
  inviatoIl: string
}

export interface AllarmeSoglia {
  struttura: string
  soglia: number
  liquidita: number
  /** giorno (yyyy-mm-dd) dell'avviso: uno al giorno per struttura */
  giorno: string
  inviatoIl: string
}

interface CashflowState {
  piani: Record<string, Record<string, string>>
  solleciti: Sollecito[]
  soglie: Record<string, number>
  allarmiSoglia: AllarmeSoglia[]
  impostaSoglia: (struttura: string, soglia: number) => void
  /** Registra l'avviso se la liquidità è alla soglia (o sotto) e oggi non è già partito. */
  verificaSoglia: (struttura: string, liquidita: number, soglia: number, giorno: string) => boolean
  pianifica: (struttura: string, uscitaId: string, data: string | null) => void
  applicaPiano: (struttura: string, piano: Record<string, string>) => void
  ripristina: (struttura: string) => void
  sollecita: (s: Omit<Sollecito, 'inviatoIl'>) => void
}

export const useCashflowStore = create<CashflowState>()(persist((set, get) => ({
  piani: {},
  solleciti: [],
  soglie: {},
  allarmiSoglia: [],
  impostaSoglia: (struttura, soglia) => set(s => ({ soglie: { ...s.soglie, [struttura]: soglia } })),
  verificaSoglia: (struttura, liquidita, soglia, giorno) => {
    if (liquidita > soglia) return false
    if (get().allarmiSoglia.some(a => a.struttura === struttura && a.giorno === giorno && a.soglia === soglia)) return false
    set(s => ({
      allarmiSoglia: [{ struttura, soglia, liquidita, giorno, inviatoIl: new Date().toISOString() },
        ...s.allarmiSoglia.filter(a => !(a.struttura === struttura && a.giorno === giorno))],
    }))
    return true
  },
  pianifica: (struttura, uscitaId, data) => set(s => {
    const piano = { ...(s.piani[struttura] ?? {}) }
    if (data) piano[uscitaId] = data
    else delete piano[uscitaId]
    return { piani: { ...s.piani, [struttura]: piano } }
  }),
  applicaPiano: (struttura, piano) => set(s => ({ piani: { ...s.piani, [struttura]: { ...(s.piani[struttura] ?? {}), ...piano } } })),
  ripristina: (struttura) => set(s => ({ piani: { ...s.piani, [struttura]: {} } })),
  sollecita: (x) => set(s => ({
    solleciti: [{ ...x, inviatoIl: new Date().toISOString() }, ...s.solleciti.filter(y => y.incassoId !== x.incassoId)],
  })),
}), { name: 'sibylla.cashflow', version: 2, migrate: (p: any) => ({ soglie: {}, allarmiSoglia: [], ...p }) }))
