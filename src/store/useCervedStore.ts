import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// ─── Servizi dati Cerved (Benchmark finanziario) ─────────────────────────────
//  Sibylla compra i documenti da Cerved e li rivende al cliente RIELABORATI
//  (carta intestata Sibylla, «Elaborazione attraverso Sibylla Platform»): così
//  il flusso è regolare. Il prezzo ribalta il costo Cerved con un markup %
//  impostato dall'Amministrazione piattaforma; il cliente paga col proprio
//  wallet aziendale e l'importo va al Wallet Sibylla.
//  Dati dimostrativi: in produzione listino e documenti arrivano dalle API
//  Cerved, saldo e movimenti dal BE dei wallet.

export interface AcquistoCerved {
  id: string
  ts: string
  cliente: string
  azienda: string
  documento: string
  costoCerved: number
  markupPct: number
  prezzo: number
}

interface CervedState {
  markupPct: number
  /** Saldo del wallet aziendale del cliente (demo). */
  saldoWallet: number
  acquisti: AcquistoCerved[]
  setMarkup: (pct: number) => void
  /** Addebita il wallet del cliente e accredita il Wallet Sibylla. false se il saldo non basta. */
  acquista: (a: Omit<AcquistoCerved, 'id' | 'ts'>) => boolean
}

export const useCervedStore = create<CervedState>()(persist((set, get) => ({
  markupPct: 35,
  saldoWallet: 250,
  acquisti: [],
  setMarkup: (pct) => set({ markupPct: pct }),
  acquista: (a) => {
    if (get().saldoWallet < a.prezzo) return false
    set(s => ({
      saldoWallet: Math.round((s.saldoWallet - a.prezzo) * 100) / 100,
      acquisti: [{ ...a, id: `CRV-${Date.now().toString(36).toUpperCase()}`, ts: new Date().toISOString() }, ...s.acquisti],
    }))
    return true
  },
}), { name: 'sibylla.cerved', version: 1 }))

/** Prezzo al cliente: costo Cerved ribaltato col markup, arrotondato al centesimo. */
export const prezzoCliente = (costo: number, markupPct: number) => Math.round(costo * (1 + markupPct / 100) * 100) / 100
