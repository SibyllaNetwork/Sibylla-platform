import { useAccessStore } from '../../../store/useAccessStore'
import { useTotemStore, type Totem } from '../../../store/useTotemStore'

/**
 * Chi possiede totem e chi no.
 * Tutti gli utenti Platform creano spot nell'Editor palinsesti; chi possiede totem
 * li pianifica sui propri schermi e può vendere spazi a terzi, chi non ne ha può
 * solo acquistare spazi sui totem degli altri membri della rete.
 * Demo: i Tour Operator non hanno totem propri, le strutture ricettive sì.
 * Il back end restituirà i totem del cliente collegato.
 */
export function useProfiloTotem() {
  const { assist, currentProfileId, profiles } = useAccessStore()
  const moduli = assist ? assist.moduli : (currentProfileId ? profiles.find(p => p.id === currentProfileId)?.moduli : undefined)
  const chiave = assist ? `assist:${assist.intestatarioId}` : (currentProfileId ?? 'default')
  return { chiave, senzaTotem: !!moduli?.includes('tour-operator') }
}

/** Totem posseduti dall'utente collegato (vuoto per chi non ne possiede). */
export function useTotemMiei(): Totem[] {
  const totem = useTotemStore(s => s.totem)
  const { senzaTotem } = useProfiloTotem()
  return senzaTotem ? [] : totem
}
