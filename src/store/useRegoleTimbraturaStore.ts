import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// ─── HUMAN RESOURCES › REGOLE DI TIMBRATURA ──────────────────────────────────
// Ogni timbratura si confronta con il turno del giorno (Turni del personale):
// orario della fascia, struttura del turno, giorno di riposo o di ferie, turno
// senza nessuna entrata. Quando non coincidono parte un messaggio al
// dipendente (App Op!) e, sempre, uno all'ufficio del personale.

export interface RegoleTimbratura {
  /** Entrata fuori dall'orario della fascia del turno. */
  orario: boolean
  /** Minuti d'anticipo sull'inizio del turno ancora accettati. */
  anticipoMax: number
  /** Minuti dopo l'inizio del turno oltre i quali la prima entrata è fuori orario (prima è un ritardo). */
  ritardoMax: number
  /** Timbratura in una struttura diversa da quella del turno. */
  struttura: boolean
  /** Timbratura in un giorno senza turno (riposo, ferie, malattia). */
  senzaTurno: boolean
  /** Turno iniziato senza nessuna entrata. */
  mancata: boolean
  /** Minuti dall'inizio del turno dopo i quali l'entrata mancante si segnala. */
  mancataDopo: number
  /** Messaggio anche al dipendente nell'App Op! (l'ufficio del personale riceve sempre). */
  avvisaDipendente: boolean
}

export const REGOLE_TIMBRATURA_DEFAULT: RegoleTimbratura = {
  orario: true, anticipoMax: 60, ritardoMax: 120,
  struttura: true, senzaTurno: true,
  mancata: true, mancataDopo: 60,
  avvisaDipendente: true,
}

interface RegoleTimbraturaState {
  regole: RegoleTimbratura
  setRegole: (r: RegoleTimbratura) => void
}

export const useRegoleTimbraturaStore = create<RegoleTimbraturaState>()(persist((set) => ({
  regole: REGOLE_TIMBRATURA_DEFAULT,
  setRegole: (regole) => set({ regole }),
}), { name: 'sibylla.regole-timbratura', version: 1 }))
