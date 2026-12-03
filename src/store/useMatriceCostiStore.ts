import { useMemo } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { Quadranti, VOCI, VoceCosto } from '../modules/finance/BudgetCosti/costiModello'
import {
  Nodo, percorsiFoglie, propostaFoglia, useListeCentriStore,
} from '../modules/finance/ImpostaCentroDiCosto/listeCentri'

// ─── Matrice costi ───────────────────────────────────────────────────────────
//  Ripartizione di ogni voce di costo (le foglie delle Liste precompilate di
//  Imposta centro di costo) fra fissi/variabili × diretti/indiretti.
//  • automatica: vale la proposta del sistema (dal tipo fisso/variabile della
//    lista e dal ramo diretto/indiretto);
//  • manuale: vale quella impostata dall'utente nella scheda Matrice costi
//    (trascinando le voci o con le percentuali). Le percentuali si inseriscono
//    SOLO lì e si leggono, sulla stessa voce, nelle Liste precompilate.
//  La leggono Budget dei costi (viste fissi/variabili e diretti/indiretti) e,
//  in prospettiva, Margin waterfall.

interface MatriceCostiState {
  automatica: boolean
  /** Ripartizioni impostate a mano, per id della foglia. */
  manuale: Record<string, Quadranti>
  setAutomatica: (v: boolean) => void
  imposta: (voceId: string, q: Quadranti) => void
  rimuovi: (voceId: string) => void
  ripristina: () => void
}

export const useMatriceCostiStore = create<MatriceCostiState>()(persist((set) => ({
  automatica: true,
  manuale: {},
  setAutomatica: (v) => set({ automatica: v }),
  imposta: (voceId, q) => set(s => ({ manuale: { ...s.manuale, [voceId]: q } })),
  rimuovi: (voceId) => set(s => {
    const { [voceId]: _, ...resto } = s.manuale
    return { manuale: resto }
  }),
  ripristina: () => set({ manuale: {} }),
}), {
  name: 'sibylla.matrice-costi',
  version: 2,
  // v1 era indicizzata sulle voci del Budget: si riparte dalla proposta.
  migrate: () => ({ automatica: true, manuale: {} }) as any,
}))

/** Ripartizione in uso per una foglia (percorso radice → foglia). */
export function ripartizioneFoglia(percorso: Nodo[], automatica: boolean, manuale: Record<string, Quadranti>): Quadranti {
  const foglia = percorso[percorso.length - 1]
  return automatica ? propostaFoglia(percorso) : manuale[foglia.id] ?? propostaFoglia(percorso)
}

// Voci del Budget dei costi → rami delle Liste precompilate: in modalità
// manuale la voce del Budget prende la media, pesata sugli importi, delle
// ripartizioni delle foglie del ramo.
const RAMI_VOCI: Record<string, string> = {
  'pers-op': 'n-pers', fb: 'n-rist', amen: 'n-amen', lav: 'n-bianc', pul: 'n-pul',
  comm: 'n-dist', en: 'n-en', acq: 'n-acq', man: 'n-mn', mkt: 'n-mkt',
}

function ripartizioneVoce(voce: VoceCosto, automatica: boolean, manuale: Record<string, Quadranti>, albero: Nodo[]): Quadranti {
  if (automatica || !RAMI_VOCI[voce.id]) return voce.matrice
  const ramo = RAMI_VOCI[voce.id]
  const percorsi = percorsiFoglie(albero).filter(p => p.some(n => n.id === ramo))
  if (!percorsi.some(p => manuale[p[p.length - 1].id])) return voce.matrice
  const tot = { vd: 0, vi: 0, fd: 0, fi: 0 }
  let peso = 0
  for (const p of percorsi) {
    const w = p[p.length - 1].annuo || 1
    const r = ripartizioneFoglia(p, false, manuale)
    tot.vd += r.vd * w; tot.vi += r.vi * w; tot.fd += r.fd * w; tot.fi += r.fi * w
    peso += w
  }
  if (!peso) return voce.matrice
  const out = { vd: Math.round(tot.vd / peso), vi: Math.round(tot.vi / peso), fd: Math.round(tot.fd / peso), fi: 0 }
  out.fi = 100 - out.vd - out.vi - out.fd
  return out
}

/** Hook: mappa voce del Budget → ripartizione in uso. */
export function useRipartizioni(): Record<string, Quadranti> {
  const automatica = useMatriceCostiStore(s => s.automatica)
  const manuale = useMatriceCostiStore(s => s.manuale)
  const albero = useListeCentriStore(s => s.albero)
  return useMemo(
    () => Object.fromEntries(VOCI.map(v => [v.id, ripartizioneVoce(v, automatica, manuale, albero)])),
    [automatica, manuale, albero],
  )
}
