import { useMemo } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { Quadranti, VOCI, VoceCosto } from '../modules/finance/BudgetCosti/costiModello'

// ─── Matrice costi ───────────────────────────────────────────────────────────
//  Ripartizione di ogni voce di costo fra fissi/variabili × diretti/indiretti.
//  • automatica: vale la proposta del sistema (in produzione dai report di
//    Business Central già classificati);
//  • manuale: vale quella impostata dall'utente nella scheda Matrice costi di
//    Imposta centro di costo (trascinando le voci o con le percentuali).
//  La leggono Budget dei costi (viste fissi/variabili e diretti/indiretti) e,
//  in prospettiva, Margin waterfall.

interface MatriceCostiState {
  automatica: boolean
  manuale: Record<string, Quadranti>
  setAutomatica: (v: boolean) => void
  imposta: (voceId: string, q: Quadranti) => void
  ripristina: () => void
}

export const useMatriceCostiStore = create<MatriceCostiState>()(persist((set) => ({
  automatica: true,
  manuale: {},
  setAutomatica: (v) => set({ automatica: v }),
  imposta: (voceId, q) => set(s => ({ manuale: { ...s.manuale, [voceId]: q } })),
  ripristina: () => set({ manuale: {} }),
}), { name: 'sibylla.matrice-costi', version: 1 }))

/** Ripartizione in uso per la voce secondo la modalità corrente. */
export function ripartizione(voce: VoceCosto, automatica: boolean, manuale: Record<string, Quadranti>): Quadranti {
  return automatica ? voce.matrice : manuale[voce.id] ?? voce.matrice
}

/** Hook: mappa voce → ripartizione in uso. */
export function useRipartizioni(): Record<string, Quadranti> {
  const automatica = useMatriceCostiStore(s => s.automatica)
  const manuale = useMatriceCostiStore(s => s.manuale)
  return useMemo(() => Object.fromEntries(VOCI.map(v => [v.id, ripartizione(v, automatica, manuale)])), [automatica, manuale])
}
