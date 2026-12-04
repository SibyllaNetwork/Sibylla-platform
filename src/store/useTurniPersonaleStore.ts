import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  DIPENDENTI_HR, REPARTI_HR, isoOf, nomeDipendente, useHrGestioneStore,
  type Reparto, type RichiestaAssenza, type TipoAssenza,
} from './useHrGestioneStore'
import type { CadenzaTurni } from './useNotifPrefsStore'
export type { CadenzaTurni }

// ─── HUMAN RESOURCES › TURNI DEL PERSONALE ───────────────────────────────────
// Turno settimanale: per ogni giorno, l'elenco dei dipendenti in servizio.
// Lo compilano a mano l'HR e i responsabili di reparto (trascinando i nomi sui
// giorni) oppure l'algoritmo di Sibylla, che tiene conto di ferie, permessi e
// malattie (store HR) e del carico di lavoro (occupazione della struttura).
// Pubblicare la settimana notifica il turno ai dipendenti nel Centro notifiche.
// Mock persistito (demo): il back end sostituirà seed, occupazione e algoritmo.

// ─── Contratti: giorni lavorativi a settimana ────────────────────────────────
export interface ContrattoTurno {
  /** Etichetta del contratto, es. "Part time 60%". */
  tipo: string
  /** Giorni di servizio a settimana previsti dal contratto. */
  giorni: number
}

// Full time su 5 giorni (40 h), full time su 6 giorni (CCNL turismo), part time
// verticali in percentuale (80% = 4 giorni, 60% = 3, 40% = 2) e lavoro a chiamata.
export const CONTRATTI_TURNO: Record<number, ContrattoTurno> = {
  1:  { tipo: 'Full time',              giorni: 5 },
  2:  { tipo: 'Full time',              giorni: 5 },
  3:  { tipo: 'Full time su 6 giorni',  giorni: 6 },
  4:  { tipo: 'Part time 60%',          giorni: 3 },
  5:  { tipo: 'Part time 80%',          giorni: 4 },
  6:  { tipo: 'Full time',              giorni: 5 },
  7:  { tipo: 'Part time 40%',          giorni: 2 },
  8:  { tipo: 'Full time',              giorni: 5 },
  9:  { tipo: 'Full time',              giorni: 5 },
  10: { tipo: 'Full time su 6 giorni',  giorni: 6 },
  11: { tipo: 'A chiamata (3 giorni)',  giorni: 3 },
  12: { tipo: 'Full time',              giorni: 5 },
}
export const contrattoDi = (id: number): ContrattoTurno => CONTRATTI_TURNO[id] ?? { tipo: 'Full time', giorni: 5 }

// ─── Date ─────────────────────────────────────────────────────────────────────
const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12) }
export const addGiorni = (iso: string, n: number) => { const d = parse(iso); d.setDate(d.getDate() + n); return isoOf(d) }
/** Lunedì della settimana che contiene `iso`. */
export const lunediDi = (iso: string) => { const d = parse(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d) }
export const giorniSettimana = (lunedi: string) => Array.from({ length: 7 }, (_, i) => addGiorni(lunedi, i))

const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
export const GIORNI_BREVI = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']
export const GIORNI_LUNGHI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica']
/** "9 – 15 nov 2026" (o "30 nov – 6 dic 2026"). */
export function etichettaSettimana(lunedi: string) {
  const a = parse(lunedi), b = parse(addGiorni(lunedi, 6))
  const fine = `${b.getDate()} ${MESI_BREVI[b.getMonth()]} ${b.getFullYear()}`
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${fine}` : `${a.getDate()} ${MESI_BREVI[a.getMonth()]} – ${fine}`
}
export const giornoMese = (iso: string) => { const d = parse(iso); return `${d.getDate()} ${MESI_BREVI[d.getMonth()]}` }

// ─── Carico di lavoro: occupazione della struttura ───────────────────────────
// Mock deterministico per data: weekend più pieni, piccola variazione giornaliera.
const BASE_OCC = [62, 58, 61, 67, 83, 94, 76]
export function occupazione(iso: string) {
  const d = parse(iso)
  const wd = (d.getDay() + 6) % 7
  const seed = (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) * 9301 + 49297
  const rumore = ((seed % 233280) / 233280) * 12 - 6
  return Math.max(35, Math.min(99, Math.round(BASE_OCC[wd] + rumore)))
}
export type LivelloCarico = 'basso' | 'medio' | 'alto'
export const livelloCarico = (occ: number): LivelloCarico => occ >= 85 ? 'alto' : occ >= 65 ? 'medio' : 'basso'

/** Persone necessarie per reparto in base all'occupazione del giorno. */
export function fabbisognoReparto(reparto: Reparto, iso: string) {
  const occ = occupazione(iso)
  const wd = (parse(iso).getDay() + 6) % 7
  switch (reparto) {
    case 'Front office':    return occ >= 85 ? 3 : occ >= 60 ? 2 : 1
    case 'Cucina':          return occ >= 80 ? 2 : 1
    case 'Housekeeping':    return occ >= 85 ? 2 : 1
    case 'Manutenzione':    return wd === 6 ? 0 : 1
    case 'Amministrazione': return wd >= 5 ? 0 : 1
    case 'F&B':             return occ >= 80 ? 2 : 1
  }
}
export const fabbisogno = (iso: string, reparto?: Reparto | '') =>
  (reparto ? [reparto] : REPARTI_HR).reduce((s, r) => s + fabbisognoReparto(r, iso), 0)

// ─── Assenze (dalle richieste HR) ────────────────────────────────────────────
export interface AssenzaGiorno { tipo: TipoAssenza; inAttesa: boolean; /** ROL/permesso a ore nella giornata. */ ore?: number }
/** Assenza del dipendente nel giorno: approvata, oppure in attesa di approvazione. */
export function assenzaDi(richieste: RichiestaAssenza[], id: number, iso: string): AssenzaGiorno | null {
  const attive = richieste.filter(x => x.dipendenteId === id && x.dal <= iso && x.al >= iso
    && (x.stato === 'Approvata' || x.stato === 'Da approvare' || x.stato === 'Al responsabile'))
  // Le approvate prevalgono sulle richieste ancora da decidere.
  const pick = attive.find(x => x.stato === 'Approvata') ?? attive[0]
  return pick ? { tipo: pick.tipo, inAttesa: pick.stato !== 'Approvata', ore: pick.dal === pick.al ? pick.ore : undefined } : null
}
/** Permesso e ROL di poche ore: il dipendente resta assegnabile. */
export const bloccaTurno = (a: AssenzaGiorno | null) =>
  !!a && !a.inAttesa && a.tipo !== 'Permesso' && !(a.tipo === 'ROL' && a.ore != null && a.ore < 8)


// ─── Regole del personale ────────────────────────────────────────────────────
// Vincoli per persona che entrano nella costruzione dei turni: dove può
// lavorare, in quali fasce e giorni, quanti turni, con chi. «Obbligo» blocca il
// pennello e il suggerimento; «Preferenza» si rispetta quando si può e, se
// infranta, è solo segnalata.
export type TipoRegola =
  | 'solo-fasce' | 'mai-fasce' | 'mai-strutture' | 'solo-strutture'
  | 'giorni-liberi' | 'max-turni-settimana' | 'max-notti-consecutive' | 'non-con' | 'sempre-con'
  | 'personalizzata'
export type ForzaRegola = 'obbligo' | 'preferenza'

export interface RegolaTurno {
  id: string
  dipendenteId: number
  tipo: TipoRegola
  fasce?: Fascia[]
  strutture?: string[]
  /** 0 = lunedì … 6 = domenica. */
  giorni?: number[]
  numero?: number
  collegaId?: number
  /** Solo per le regole su misura: nome dato da chi la crea. */
  titolo?: string
  /** Regola su misura: «non lavora» quando valgono le condizioni, o «lavora solo» quando valgono. */
  effetto?: 'non-lavora' | 'lavora-solo'
  forza: ForzaRegola
  attiva: boolean
  nota?: string
}

export const TIPI_REGOLA: { value: TipoRegola; label: string; icona: string }[] = [
  { value: 'solo-fasce',            label: 'Lavora solo in certe fasce',        icona: 'fa-clock' },
  { value: 'mai-fasce',             label: 'Non lavora in certe fasce',         icona: 'fa-clock-rotate-left' },
  { value: 'mai-strutture',         label: 'Non lavora in certe strutture',     icona: 'fa-hotel' },
  { value: 'solo-strutture',        label: 'Lavora solo in certe strutture',    icona: 'fa-building-circle-check' },
  { value: 'giorni-liberi',         label: 'Giorni in cui non lavora',          icona: 'fa-calendar-xmark' },
  { value: 'max-turni-settimana',   label: 'Massimo di turni a settimana',      icona: 'fa-gauge' },
  { value: 'max-notti-consecutive', label: 'Massimo di notti di fila',          icona: 'fa-moon' },
  { value: 'non-con',               label: 'Non nello stesso turno di…',        icona: 'fa-people-arrows' },
  { value: 'sempre-con',            label: 'Sempre nello stesso turno di…',     icona: 'fa-people-pulling' },
  { value: 'personalizzata',        label: 'Regola su misura',                  icona: 'fa-sliders' },
]

/** Condizioni di una regola su misura (vuote = qualsiasi). */
const condizioniDi = (r: RegolaTurno) => ({ fasce: r.fasce ?? [], giorni: r.giorni ?? [], strutture: r.strutture ?? [] })
/** Il turno (giorno della settimana, fascia, struttura) rientra nelle condizioni? `f` assente = qualsiasi fascia. */
function rientra(r: RegolaTurno, wd: number, f?: Fascia, struttura?: string) {
  const c = condizioniDi(r)
  return (!c.giorni.length || c.giorni.includes(wd))
    && (!c.fasce.length || !f || c.fasce.includes(f))
    && (!c.strutture.length || (!!struttura && c.strutture.includes(struttura)))
}
/** Regola su misura infranta dal turno? */
const suMisuraInfranta = (r: RegolaTurno, wd: number, f: Fascia, struttura?: string) => {
  const c = condizioniDi(r)
  if (r.effetto === 'lavora-solo') {
    return (!!c.giorni.length && !c.giorni.includes(wd)) || (!!c.fasce.length && !c.fasce.includes(f))
      || (!!c.strutture.length && !!struttura && !c.strutture.includes(struttura))
  }
  return rientra(r, wd, f, struttura) && (!c.strutture.length || !!struttura)
}
/** Regola su misura che esclude l'intero giorno (qualsiasi fascia). */
const suMisuraBloccaGiorno = (r: RegolaTurno, wd: number, struttura?: string) => {
  const c = condizioniDi(r)
  if (r.effetto === 'lavora-solo') {
    return (!!c.giorni.length && !c.giorni.includes(wd)) || (!!c.strutture.length && !!struttura && !c.strutture.includes(struttura))
  }
  return !c.fasce.length && rientra(r, wd, undefined, struttura) && (!c.strutture.length || !!struttura)
}
/** Regola su misura che esclude la persona dalla struttura. */
const suMisuraEscludeStruttura = (r: RegolaTurno, struttura: string) => {
  const c = condizioniDi(r)
  if (r.effetto === 'lavora-solo') return !!c.strutture.length && !c.strutture.includes(struttura)
  return !c.fasce.length && !c.giorni.length && c.strutture.includes(struttura)
}
/** Almeno una condizione: una regola su misura vuota bloccherebbe tutto. */
export const suMisuraCompleta = (r: RegolaTurno) => {
  const c = condizioniDi(r)
  return !!(c.fasce.length || c.giorni.length || c.strutture.length)
}

const elenca = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`
const FASCIA_LOWER: Record<Fascia, string> = { M: 'mattina', P: 'pomeriggio', N: 'notte' }

/** La regola in italiano: «Francesco Rossi lavora solo di mattina». */
export function descriviRegola(r: RegolaTurno, conNome = true) {
  const chi = conNome ? `${nomeDipendente(r.dipendenteId)} ` : ''
  const fs = elenca((r.fasce ?? []).map(f => FASCIA_LOWER[f]))
  const sts = elenca(r.strutture ?? [])
  const gg = elenca((r.giorni ?? []).map(g => GIORNI_LUNGHI[g].toLowerCase()))
  switch (r.tipo) {
    case 'solo-fasce':            return `${chi}lavora solo di ${fs}`
    case 'mai-fasce':             return `${chi}non lavora di ${fs}`
    case 'mai-strutture':         return `${chi}non può lavorare a ${sts}`
    case 'solo-strutture':        return `${chi}lavora solo a ${sts}`
    case 'giorni-liberi':         return `${chi}non lavora ${gg}`
    case 'max-turni-settimana':   return `${chi}fa al massimo ${r.numero} turni a settimana`
    case 'max-notti-consecutive': return `${chi}fa al massimo ${r.numero} ${r.numero === 1 ? 'notte' : 'notti'} di fila`
    case 'non-con':               return `${chi}non lavora nello stesso turno di ${nomeDipendente(r.collegaId ?? 0)}`
    case 'sempre-con':            return `${chi}lavora sempre nello stesso turno di ${nomeDipendente(r.collegaId ?? 0)}`
    case 'personalizzata': {
      const quando = [fs && `di ${fs}`, gg && `di ${gg}`, sts && `a ${sts}`].filter(Boolean).join(' ')
      return `${chi}${r.effetto === 'lavora-solo' ? 'lavora solo' : 'non lavora'} ${quando}`.trim()
    }
  }
}

export interface ContestoRegole {
  struttura?: string
  /** Fascia di una persona in un giorno (null = non in turno). */
  fasciaDi: (iso: string, id: number) => Fascia | null
  /** Turni della persona nella settimana di `iso`. */
  turniSettimana?: (iso: string, id: number) => number
}
export interface Violazione { regola: RegolaTurno; testo: string; forza: ForzaRegola }

/** Regole infrante se la persona fa la fascia `f` nel giorno `iso`. */
export function violazioniRegole(regole: RegolaTurno[], id: number, iso: string, f: Fascia, ctx: ContestoRegole): Violazione[] {
  const wd = (parse(iso).getDay() + 6) % 7
  const out: Violazione[] = []
  for (const r of regole) {
    if (!r.attiva || r.dipendenteId !== id) continue
    let ko = false
    switch (r.tipo) {
      case 'solo-fasce':     ko = !(r.fasce ?? []).includes(f); break
      case 'mai-fasce':      ko = (r.fasce ?? []).includes(f); break
      case 'mai-strutture':  ko = !!ctx.struttura && (r.strutture ?? []).includes(ctx.struttura); break
      case 'solo-strutture': ko = !!ctx.struttura && !!r.strutture?.length && !r.strutture.includes(ctx.struttura); break
      case 'giorni-liberi':  ko = (r.giorni ?? []).includes(wd); break
      case 'max-turni-settimana': ko = !!ctx.turniSettimana && ctx.turniSettimana(iso, id) > (r.numero ?? 7); break
      case 'max-notti-consecutive': {
        if (f !== 'N') break
        let n = 1
        for (let d = addGiorni(iso, -1); ctx.fasciaDi(d, id) === 'N'; d = addGiorni(d, -1)) n++
        for (let d = addGiorni(iso, 1); ctx.fasciaDi(d, id) === 'N'; d = addGiorni(d, 1)) n++
        ko = n > (r.numero ?? 7)
        break
      }
      case 'non-con':    ko = r.collegaId != null && ctx.fasciaDi(iso, r.collegaId) === f; break
      case 'sempre-con': { const c = r.collegaId != null ? ctx.fasciaDi(iso, r.collegaId) : null; ko = c != null && c !== f; break }
      case 'personalizzata': ko = suMisuraCompleta(r) && suMisuraInfranta(r, wd, f, ctx.struttura); break
    }
    if (ko) out.push({ regola: r, testo: descriviRegola(r), forza: r.forza })
  }
  return out
}

/** Regole che escludono la persona da un intero giorno (struttura, giorni liberi). */
export function bloccataNelGiorno(regole: RegolaTurno[], id: number, iso: string, struttura?: string, conPreferenze = false) {
  const wd = (parse(iso).getDay() + 6) % 7
  return regole.some(r => r.attiva && r.dipendenteId === id && (r.forza === 'obbligo' || conPreferenze) && (
    (r.tipo === 'giorni-liberi' && (r.giorni ?? []).includes(wd)) ||
    (r.tipo === 'mai-strutture' && !!struttura && (r.strutture ?? []).includes(struttura)) ||
    (r.tipo === 'solo-strutture' && !!struttura && !!r.strutture?.length && !r.strutture.includes(struttura)) ||
    (r.tipo === 'personalizzata' && suMisuraCompleta(r) && suMisuraBloccaGiorno(r, wd, struttura))
  ))
}
/** Persona esclusa dalla struttura per regola (obbligo). */
export const esclusaDallaStruttura = (regole: RegolaTurno[], id: number, struttura?: string) =>
  !!struttura && regole.some(r => r.attiva && r.dipendenteId === id && r.forza === 'obbligo' && (
    (r.tipo === 'mai-strutture' && (r.strutture ?? []).includes(struttura)) ||
    (r.tipo === 'solo-strutture' && !!r.strutture?.length && !r.strutture.includes(struttura)) ||
    (r.tipo === 'personalizzata' && suMisuraCompleta(r) && suMisuraEscludeStruttura(r, struttura))))

const maxTurniRegola = (regole: RegolaTurno[], id: number) =>
  Math.min(...regole.filter(r => r.attiva && r.dipendenteId === id && r.tipo === 'max-turni-settimana').map(r => r.numero ?? 7), 7)

export const REGOLE_SEED: RegolaTurno[] = [
  { id: 'rg-1', dipendenteId: 11, tipo: 'solo-fasce', fasce: ['M'], forza: 'obbligo', attiva: true, nota: 'Accordo di conciliazione: figli piccoli' },
  { id: 'rg-2', dipendenteId: 5, tipo: 'mai-strutture', strutture: ['Hotel Siracusa'], forza: 'obbligo', attiva: true, nota: 'Distanza da casa' },
  { id: 'rg-3', dipendenteId: 1, tipo: 'max-notti-consecutive', numero: 2, forza: 'obbligo', attiva: true },
  { id: 'rg-4', dipendenteId: 4, tipo: 'giorni-liberi', giorni: [6], forza: 'preferenza', attiva: true },
  { id: 'rg-5', dipendenteId: 3, tipo: 'non-con', collegaId: 12, forza: 'preferenza', attiva: true, nota: 'Coprono la stessa postazione' },
  { id: 'rg-6', dipendenteId: 2, tipo: 'mai-fasce', fasce: ['N'], forza: 'obbligo', attiva: true },
]

// ─── Algoritmo di Sibylla ─────────────────────────────────────────────────────
export type Assegnazioni = Record<string, number[]>

export interface SuggerimentoTurni {
  lunedi: string
  assegnazioni: Assegnazioni
  occupazioneMedia: number
  picco: { iso: string; occ: number }
  turni: number
  fabbisognoTot: number
  assenzeConsiderate: { id: number; tipo: TipoAssenza; inAttesa: boolean; giorni: number }[]
  scoperture: { iso: string; reparto: Reparto; mancano: number }[]
  note: string[]
}

export function suggerisciTurni(lunedi: string, richieste: RichiestaAssenza[], regole: RegolaTurno[] = [], struttura?: string): SuggerimentoTurni {
  const giorni = giorniSettimana(lunedi)
  const out: Assegnazioni = Object.fromEntries(giorni.map(g => [g, [] as number[]]))
  const scoperture: SuggerimentoTurni['scoperture'] = []
  const note: string[] = []
  // Ordine di copertura: prima i giorni più carichi.
  const perCarico = [...giorni].sort((a, b) => occupazione(b) - occupazione(a))

  for (const rep of REPARTI_HR) {
    const staff = DIPENDENTI_HR.filter(d => d.reparto === rep && !esclusaDallaStruttura(regole, d.id, struttura))
    const residui = new Map(staff.map(d => [d.id, Math.min(contrattoDi(d.id).giorni, maxTurniRegola(regole, d.id))]))
    // Disponibile: nessuna assenza (le richieste in attesa vengono evitate) e nessuna regola
    // che lo escluda dal giorno; le preferenze si rispettano finché c'è qualcun altro.
    const libero = (id: number, iso: string) => !assenzaDi(richieste, id, iso) && !bloccataNelGiorno(regole, id, iso, struttura)
    const preferisce = (id: number, iso: string) => !bloccataNelGiorno(regole, id, iso, struttura, true)
    const assegna = (id: number, iso: string) => { out[iso].push(id); residui.set(id, (residui.get(id) ?? 0) - 1) }

    // 1° giro: copre il fabbisogno dei giorni più carichi.
    for (const iso of perCarico) {
      let serve = fabbisognoReparto(rep, iso)
      const candidati = () => staff
        .filter(d => (residui.get(d.id) ?? 0) > 0 && !out[iso].includes(d.id) && libero(d.id, iso))
        .sort((a, b) => Number(preferisce(b.id, iso)) - Number(preferisce(a.id, iso)) || (residui.get(b.id) ?? 0) - (residui.get(a.id) ?? 0))
      while (serve > 0) {
        const c = candidati()[0]
        if (!c) break
        assegna(c.id, iso); serve--
      }
      if (serve > 0) scoperture.push({ iso, reparto: rep, mancano: serve })
    }
    // 2° giro: i giorni di contratto rimasti vanno sui giorni con più occupazione.
    for (const d of staff) {
      for (const iso of perCarico) {
        if ((residui.get(d.id) ?? 0) <= 0) break
        if (out[iso].includes(d.id) || !libero(d.id, iso) || !preferisce(d.id, iso)) continue
        if (fabbisognoReparto(rep, iso) === 0) continue
        assegna(d.id, iso)
      }
    }
  }

  // Assenze della settimana che l'algoritmo ha considerato.
  const assenze = new Map<string, SuggerimentoTurni['assenzeConsiderate'][number]>()
  for (const iso of giorni) for (const d of DIPENDENTI_HR) {
    const a = assenzaDi(richieste, d.id, iso)
    if (!a) continue
    const k = `${d.id}-${a.tipo}-${a.inAttesa}`
    const cur = assenze.get(k)
    if (cur) cur.giorni++
    else assenze.set(k, { id: d.id, tipo: a.tipo, inAttesa: a.inAttesa, giorni: 1 })
  }
  const assenzeConsiderate = Array.from(assenze.values())

  const occs = giorni.map(occupazione)
  const occupazioneMedia = Math.round(occs.reduce((s, x) => s + x, 0) / 7)
  const iPicco = occs.indexOf(Math.max(...occs))
  const turni = giorni.reduce((s, g) => s + out[g].length, 0)
  const fabbisognoTot = giorni.reduce((s, g) => s + fabbisogno(g), 0)

  note.push(`Picco di occupazione ${GIORNI_LUNGHI[iPicco].toLowerCase()} ${giornoMese(giorni[iPicco])} (${occs[iPicco]}%): più personale su Front office, Cucina e Housekeeping.`)
  for (const a of assenzeConsiderate) {
    const chi = nomeDipendente(a.id)
    note.push(a.inAttesa
      ? `${chi}: richiesta di ${a.tipo.toLowerCase()} ancora da approvare (${a.giorni} gg), lasciata libera per prudenza.`
      : `${chi} assente per ${a.tipo.toLowerCase()} (${a.giorni} gg): turni coperti dai colleghi del reparto.`)
  }
  // Scoperture raggruppate per reparto: una nota sola con i giorni interessati.
  for (const rep of REPARTI_HR) {
    const sc = scoperture.filter(s => s.reparto === rep).sort((x, y) => x.iso.localeCompare(y.iso))
    if (!sc.length) continue
    const tot = sc.reduce((n, s) => n + s.mancano, 0)
    const quando = sc.map(s => `${GIORNI_BREVI[giorni.indexOf(s.iso)].toLowerCase()}${s.mancano > 1 ? ` (${s.mancano})` : ''}`).join(', ')
    note.push(`${rep}: ${tot === 1 ? 'manca 1 turno' : `mancano ${tot} turni`} (${quando}). Valuta un extra o lo spostamento di un riposo.`)
  }

  for (const g of giorni) out[g].sort((a, b) => a - b)
  return { lunedi, assegnazioni: out, occupazioneMedia, picco: { iso: giorni[iPicco], occ: occs[iPicco] }, turni, fabbisognoTot, assenzeConsiderate, scoperture, note }
}


// ─── Fasce: mattina, pomeriggio, notte (orari diversi per reparto) ───────────
export type Fascia = 'M' | 'P' | 'N'
export const FASCE: Fascia[] = ['M', 'P', 'N']
export const FASCIA_INFO: Record<Fascia, { nome: string; icona: string }> = {
  M: { nome: 'Mattina',    icona: 'fa-sun' },
  P: { nome: 'Pomeriggio', icona: 'fa-cloud-sun' },
  N: { nome: 'Notte',      icona: 'fa-moon' },
}
export interface OrarioFascia { attiva: boolean; inizio: string; fine: string }
export type OrariReparto = Record<Fascia, OrarioFascia>
export type OrariFasce = Record<Reparto, OrariReparto>

const of = (inizio: string, fine: string, attiva = true): OrarioFascia => ({ attiva, inizio, fine })
export const ORARI_DEFAULT: OrariFasce = {
  'Front office':    { M: of('07:00', '15:00'), P: of('15:00', '23:00'), N: of('23:00', '07:00') },
  'F&B':             { M: of('06:30', '14:30'), P: of('16:00', '24:00'), N: of('00:00', '06:00', false) },
  Housekeeping:      { M: of('08:00', '16:00'), P: of('14:00', '22:00'), N: of('22:00', '06:00', false) },
  Manutenzione:      { M: of('07:00', '15:00'), P: of('13:00', '21:00'), N: of('21:00', '07:00', false) },
  Cucina:            { M: of('06:00', '14:00'), P: of('15:00', '23:00'), N: of('23:00', '06:00', false) },
  Amministrazione:   { M: of('08:30', '14:30'), P: of('13:00', '18:00', false), N: of('22:00', '06:00', false) },
}

export const minuti = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
/** Durata della fascia in ore (la notte scavalca la mezzanotte). */
export const oreFascia = (o: OrarioFascia) => { const a = minuti(o.inizio); let b = minuti(o.fine); if (b <= a) b += 1440; return (b - a) / 60 }
/** Fine della fascia in minuti dal mezzanotte del giorno d'inizio. */
const fineAss = (o: OrarioFascia) => { const a = minuti(o.inizio); const b = minuti(o.fine); return b <= a ? b + 1440 : b }
/** Ore di riposo tra la fascia di un giorno e quella del giorno dopo. */
export const riposoTra = (ieri: OrarioFascia, oggi: OrarioFascia) => (1440 + minuti(oggi.inizio) - fineAss(ieri)) / 60
export const RIPOSO_MINIMO = 11

export const chiaveTurno = (iso: string, id: number) => `${iso}|${id}`

// ─── Struttura del turno ─────────────────────────────────────────────────────
// Ogni turno si svolge in una struttura: quella scelta quando lo si assegna,
// altrimenti la struttura abituale della persona. Serve anche per controllare
// le timbrature (chi timbra in un hotel diverso da quello del turno).
/** Struttura abituale (demo): quasi tutti nella prima del cliente, qualcuno nelle altre. */
const SEDE_DEMO: Record<number, number> = { 4: 1, 7: 1, 10: 2 }
export const sedeAbituale = (id: number, elenco: string[]) => (elenco.length ? elenco[(SEDE_DEMO[id] ?? 0) % elenco.length] : '')

/** Turno di una persona in un giorno, con orari e struttura. */
export interface TurnoDelGiorno {
  fascia: Fascia
  /** Minuti dalla mezzanotte; la fine della notte supera 1440. */
  inizio: number
  fine: number
  orario: OrarioFascia
  /** Struttura scelta all'assegnazione; senza, vale quella abituale. */
  sede?: string
}
type StatoTurni = Pick<TurniState, 'assegnazioni' | 'fasce' | 'orari' | 'sedi'>

/** La settimana del giorno ha turni pianificati (altrimenti non c'è niente da confrontare). */
export const settimanaPianificata = (st: Pick<TurniState, 'assegnazioni'>, iso: string) =>
  giorniSettimana(lunediDi(iso)).some(g => (st.assegnazioni[g] ?? []).length > 0)

export function turnoDi(st: StatoTurni, id: number, iso: string): TurnoDelGiorno | null {
  if (!(st.assegnazioni[iso] ?? []).includes(id)) return null
  const k = chiaveTurno(iso, id)
  const fascia = st.fasce[k] ?? 'M'
  const rep = repartoDi(id)
  const orario = st.orari[rep]?.[fascia] ?? ORARI_DEFAULT[rep][fascia]
  const inizio = minuti(orario.inizio)
  return { fascia, inizio, fine: fineAss(orario), orario, sede: st.sedi?.[k] }
}

/** Struttura in cui si svolge il turno. */
export const strutturaTurno = (t: TurnoDelGiorno, id: number, elenco: string[]) => t.sede ?? sedeAbituale(id, elenco)
export const repartoDi = (id: number) => DIPENDENTI_HR.find(d => d.id === id)?.reparto as Reparto

/** Persone necessarie in una fascia: il fabbisogno del giorno ripartito su mattina, pomeriggio e notte. */
export function fabbisognoFascia(rep: Reparto, iso: string, f: Fascia, orari: OrariFasce = ORARI_DEFAULT) {
  const o = orari[rep]?.[f]
  if (!o?.attiva) return 0
  const base = fabbisognoReparto(rep, iso)
  if (base === 0) return 0
  if (f === 'N') return 1
  if (f === 'M') return Math.max(1, Math.ceil(base / 2))
  return Math.max(1, Math.floor(base / 2))
}

/**
 * Mattina, pomeriggio o notte per ogni persona in servizio: prima la notte, poi
 * il pomeriggio e la mattina, rispettando le 11 ore di riposo (rotazione in
 * avanti) e preferendo chi ieri faceva la stessa fascia.
 */
export function distribuisciFasce(assegnazioni: Assegnazioni, giorni: string[], orari: OrariFasce, base: Record<string, Fascia> = {}, regole: RegolaTurno[] = [], struttura?: string) {
  const out: Record<string, Fascia> = {}
  const ieriDi = (iso: string, id: number) => out[chiaveTurno(addGiorni(iso, -1), id)] ?? base[chiaveTurno(addGiorni(iso, -1), id)]
  for (const iso of [...giorni].sort()) {
    for (const rep of REPARTI_HR) {
      const ids = (assegnazioni[iso] ?? []).filter(id => repartoDi(id) === rep)
      const liberi = new Set(ids)
      const fasciaDi = (d: string, id: number) => out[chiaveTurno(d, id)] ?? base[chiaveTurno(d, id)] ?? null
      const ctx = { struttura, fasciaDi }
      const ok = (id: number, f: Fascia, conPreferenze = false) => {
        const ieri = ieriDi(iso, id)
        if (ieri && riposoTra(orari[rep][ieri], orari[rep][f]) < RIPOSO_MINIMO) return false
        return !violazioniRegole(regole, id, iso, f, ctx).some(v => v.forza === 'obbligo' || conPreferenze)
      }
      for (const f of ['N', 'P', 'M'] as Fascia[]) {
        let serve = fabbisognoFascia(rep, iso, f, orari)
        const cand = () => Array.from(liberi).filter(id => ok(id, f))
          .sort((a, b) => Number(ok(b, f, true)) - Number(ok(a, f, true)) || Number(ieriDi(iso, b) === f) - Number(ieriDi(iso, a) === f))
        while (serve > 0) { const c = cand()[0]; if (c == null) break; out[chiaveTurno(iso, c)] = f; liberi.delete(c); serve-- }
      }
      // Chi resta va sulla prima fascia attiva compatibile (di solito la mattina).
      for (const id of Array.from(liberi)) {
        const f = FASCE.find(x => orari[rep][x].attiva && ok(id, x, true)) ?? FASCE.find(x => orari[rep][x].attiva && ok(id, x))
          ?? FASCE.find(x => orari[rep][x].attiva) ?? 'M'
        out[chiaveTurno(iso, id)] = f
      }
    }
  }
  return out
}

// ─── Invio del turno al personale (sempre settimanale) ───────────────────────
export interface InvioTurni {
  /** Giorno della settimana dell'invio: 0 = lunedì … 6 = domenica. */
  giorno: number
  ora: string
  /** Settimane di anticipo: 1 = la settimana successiva. */
  anticipo: number
  automatico: boolean
  /** Promemoria all'HR il giorno prima se la settimana è ancora in bozza. */
  promemoria: boolean
}
export const INVIO_DEFAULT: InvioTurni = { giorno: 3, ora: '17:00', anticipo: 1, automatico: true, promemoria: true }

/** Prossimo invio programmato e settimana che parte. */
export function prossimoInvio(inv: InvioTurni, adesso = new Date()) {
  const [h, m] = inv.ora.split(':').map(Number)
  const d = new Date(adesso)
  const wd = (d.getDay() + 6) % 7
  d.setDate(d.getDate() + ((inv.giorno - wd + 7) % 7))
  d.setHours(h, m, 0, 0)
  if (d <= adesso) d.setDate(d.getDate() + 7)
  const lunedi = addGiorni(lunediDi(isoOf(d)), 7 * inv.anticipo)
  return { quando: d, lunedi }
}

// ─── Store ────────────────────────────────────────────────────────────────────
export type OrigineTurno = 'manuale' | 'sibylla'

export interface SettimanaTurni {
  origine: OrigineTurno
  /** Modificata a mano dopo il suggerimento di Sibylla. */
  modificata?: boolean
  salvataAt?: string
  pubblicataAt?: string
  /** Modificata dopo la pubblicazione: va inviata di nuovo. */
  daRipubblicare?: boolean
}

export interface PubblicazioneTurno {
  id: string
  lunedi: string
  /** ISO datetime. */
  at: string
  /** Fotografia del turno inviato ai dipendenti. */
  assegnazioni: Assegnazioni
  /** Fascia di ogni turno inviato ("iso|id" → M/P/N). */
  fasce?: Record<string, Fascia>
  destinatari: number
}

export type VistaTurni = 'settimana' | 'mese' | 'trimestre'

interface TurniState {
  assegnazioni: Assegnazioni
  /** Fascia di ogni turno: "iso|id" → M/P/N. */
  fasce: Record<string, Fascia>
  /** Struttura di ogni turno scelta all'assegnazione: "iso|id" → nome. */
  sedi: Record<string, string>
  orari: OrariFasce
  invio: InvioTurni
  vista: VistaTurni
  regole: RegolaTurno[]
  settimane: Record<string, SettimanaTurni>
  pubblicazioni: PubblicazioneTurno[]
  /** Settimana da aprire quando si arriva da una notifica. */
  focusLunedi: string | null

  assegna: (iso: string, id: number) => void
  rimuovi: (iso: string, id: number) => void
  sposta: (da: string, a: string, id: number) => void
  svuota: (lunedi: string) => void
  applicaSuggerimento: (s: SuggerimentoTurni) => void
  salva: (lunedi: string) => void
  pubblica: (lunedi: string) => PubblicazioneTurno
  setFocus: (lunedi: string | null) => void
  /** Turno di una persona in un giorno: fascia, oppure null per toglierlo; con la struttura in cui si svolge. */
  imposta: (iso: string, id: number, f: Fascia | null, struttura?: string) => void
  /** Più settimane suggerite insieme (mese o trimestre). */
  applicaSuggerimenti: (s: SuggerimentoTurni[], struttura?: string) => void
  setOrari: (o: OrariFasce) => void
  setInvio: (i: InvioTurni) => void
  setVista: (v: VistaTurni) => void
  salvaRegola: (r: RegolaTurno) => void
  eliminaRegola: (id: string) => void
}

const uid = () => `pt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const settimanaDi = (iso: string) => lunediDi(iso)
const toccata = (st: TurniState, iso: string): Record<string, SettimanaTurni> => {
  const l = settimanaDi(iso)
  const cur = st.settimane[l] ?? { origine: 'manuale' as OrigineTurno }
  return { ...st.settimane, [l]: { ...cur, modificata: cur.origine === 'sibylla' ? true : cur.modificata, daRipubblicare: cur.pubblicataAt ? true : cur.daRipubblicare } }
}

function seed(): Pick<TurniState, 'assegnazioni' | 'fasce' | 'sedi' | 'orari' | 'invio' | 'vista' | 'regole' | 'settimane' | 'pubblicazioni' | 'focusLunedi'> {
  const richieste = useHrGestioneStore.getState().richieste
  const oggi = lunediDi(isoOf(new Date()))
  const prec = addGiorni(oggi, -7)
  const assegnazioni: Assegnazioni = {}
  const pubblicazioni: PubblicazioneTurno[] = []
  // Settimana scorsa e corrente: generate da Sibylla, la corrente ritoccata a mano.
  const prox = addGiorni(oggi, 7)
  let fasce: Record<string, Fascia> = {}
  for (const l of [prec, oggi, prox]) {
    const s = suggerisciTurni(l, richieste, REGOLE_SEED)
    Object.assign(assegnazioni, s.assegnazioni)
    fasce = { ...fasce, ...distribuisciFasce(s.assegnazioni, giorniSettimana(l), ORARI_DEFAULT, fasce, REGOLE_SEED) }
    if (l === prox) continue
    const at = `${addGiorni(l, -4)}T17:00:00`
    pubblicazioni.unshift({ id: `pt-seed-${l}`, lunedi: l, at, assegnazioni: s.assegnazioni, fasce, destinatari: new Set(Object.values(s.assegnazioni).flat()).size })
  }
  return {
    assegnazioni, fasce, sedi: {}, orari: ORARI_DEFAULT, invio: INVIO_DEFAULT, vista: 'settimana', regole: REGOLE_SEED,
    settimane: {
      [prec]: { origine: 'sibylla', salvataAt: `${addGiorni(prec, -3)}T17:20:00`, pubblicataAt: `${addGiorni(prec, -3)}T17:30:00` },
      [oggi]: { origine: 'sibylla', modificata: true, salvataAt: `${addGiorni(oggi, -4)}T16:50:00`, pubblicataAt: `${addGiorni(oggi, -4)}T17:00:00` },
      [prox]: { origine: 'sibylla', salvataAt: `${addGiorni(oggi, -1)}T11:10:00` },
    },
    pubblicazioni,
    focusLunedi: null,
  }
}

export const useTurniPersonaleStore = create<TurniState>()(persist((set, get) => ({
  ...seed(),

  assegna: (iso, id) => set(st => (st.assegnazioni[iso] ?? []).includes(id) ? st : ({
    assegnazioni: { ...st.assegnazioni, [iso]: [...(st.assegnazioni[iso] ?? []), id] },
    settimane: toccata(st, iso),
  })),
  rimuovi: (iso, id) => set(st => ({
    assegnazioni: { ...st.assegnazioni, [iso]: (st.assegnazioni[iso] ?? []).filter(x => x !== id) },
    settimane: toccata(st, iso),
  })),
  sposta: (da, a, id) => set(st => {
    if (da === a || (st.assegnazioni[a] ?? []).includes(id)) return st
    return {
      assegnazioni: { ...st.assegnazioni, [da]: (st.assegnazioni[da] ?? []).filter(x => x !== id), [a]: [...(st.assegnazioni[a] ?? []), id] },
      settimane: toccata(st, a),
    }
  }),
  svuota: (lunedi) => set(st => {
    const next = { ...st.assegnazioni }
    const gs = giorniSettimana(lunedi)
    for (const g of gs) next[g] = []
    const fasce = Object.fromEntries(Object.entries(st.fasce).filter(([k]) => !gs.includes(k.split('|')[0])))
    const sedi = Object.fromEntries(Object.entries(st.sedi ?? {}).filter(([k]) => !gs.includes(k.split('|')[0])))
    const prima = st.settimane[lunedi]
    return { assegnazioni: next, fasce, sedi, settimane: { ...st.settimane, [lunedi]: { origine: 'manuale', pubblicataAt: prima?.pubblicataAt, daRipubblicare: !!prima?.pubblicataAt } } }
  }),
  applicaSuggerimento: (s) => get().applicaSuggerimenti([s]),
  applicaSuggerimenti: (xs, struttura) => set(st => {
    let assegnazioni = { ...st.assegnazioni }
    let fasce = { ...st.fasce }
    const settimane = { ...st.settimane }
    for (const s of [...xs].sort((a, b) => a.lunedi.localeCompare(b.lunedi))) {
      const gs = giorniSettimana(s.lunedi)
      assegnazioni = { ...assegnazioni, ...s.assegnazioni }
      fasce = Object.fromEntries(Object.entries(fasce).filter(([k]) => !gs.includes(k.split('|')[0])))
      fasce = { ...fasce, ...distribuisciFasce(s.assegnazioni, gs, st.orari, fasce, st.regole, struttura) }
      const prima = settimane[s.lunedi]
      settimane[s.lunedi] = { ...prima, origine: 'sibylla', modificata: false, daRipubblicare: !!prima?.pubblicataAt }
    }
    return { assegnazioni, fasce, settimane }
  }),
  imposta: (iso, id, f, struttura) => set(st => {
    const k = chiaveTurno(iso, id)
    const giorno = st.assegnazioni[iso] ?? []
    const fasce = { ...st.fasce }
    const sedi = { ...st.sedi }
    if (f) fasce[k] = f; else delete fasce[k]
    if (f && struttura) sedi[k] = struttura; else if (!f) delete sedi[k]
    const assegnazioni = { ...st.assegnazioni, [iso]: f ? (giorno.includes(id) ? giorno : [...giorno, id]) : giorno.filter(x => x !== id) }
    return { assegnazioni, fasce, sedi, settimane: toccata(st, iso) }
  }),
  setOrari: (orari) => set({ orari }),
  setInvio: (invio) => set({ invio }),
  setVista: (vista) => set({ vista }),
  salvaRegola: (r) => set(st => ({ regole: st.regole.some(x => x.id === r.id) ? st.regole.map(x => x.id === r.id ? r : x) : [...st.regole, r] })),
  eliminaRegola: (id) => set(st => ({ regole: st.regole.filter(x => x.id !== id) })),
  salva: (lunedi) => set(st => ({ settimane: { ...st.settimane, [lunedi]: { ...(st.settimane[lunedi] ?? { origine: 'manuale' }), salvataAt: new Date().toISOString() } } })),
  pubblica: (lunedi) => {
    const st = get()
    const snap: Assegnazioni = Object.fromEntries(giorniSettimana(lunedi).map(g => [g, [...(st.assegnazioni[g] ?? [])]]))
    const at = new Date().toISOString()
    const gs = giorniSettimana(lunedi)
    const fasce = Object.fromEntries(Object.entries(st.fasce).filter(([k]) => gs.includes(k.split('|')[0])))
    const p: PubblicazioneTurno = { id: uid(), lunedi, at, assegnazioni: snap, fasce, destinatari: new Set(Object.values(snap).flat()).size }
    set({
      pubblicazioni: [p, ...st.pubblicazioni],
      settimane: { ...st.settimane, [lunedi]: { ...(st.settimane[lunedi] ?? { origine: 'manuale' }), salvataAt: at, pubblicataAt: at, daRipubblicare: false } },
    })
    return p
  },
  setFocus: (lunedi) => set({ focusLunedi: lunedi }),
}), { name: 'sibylla.turni-personale', version: 3, migrate: () => seed() as unknown as TurniState }))

/** Giorni ancora assegnabili al dipendente nella settimana (contratto − assegnati). */
export function giorniResidui(assegnazioni: Assegnazioni, lunedi: string, id: number) {
  const usati = giorniSettimana(lunedi).filter(g => (assegnazioni[g] ?? []).includes(id)).length
  return contrattoDi(id).giorni - usati
}

// ─── Notifiche "Suggerimento turni" (cadenza dal Configura notifiche) ────────
export const CADENZE_TURNI: { value: CadenzaTurni; label: string }[] = [
  { value: 'giornaliera',   label: 'Ogni giorno' },
  { value: 'settimanale',   label: 'Ogni settimana' },
  { value: 'bisettimanale', label: 'Ogni due settimane' },
  { value: 'mensile',       label: 'Ogni mese' },
]

/** Quando sono arrivati i suggerimenti (giorni fa) e per quale settimana, secondo la cadenza. */
export function suggerimentiPerCadenza(cadenza: CadenzaTurni): { giorniFa: number; lunedi: string }[] {
  const oggi = isoOf(new Date())
  const prossimo = addGiorni(lunediDi(oggi), 7)
  const daLunedi = (parse(oggi).getDay() + 6) % 7
  switch (cadenza) {
    case 'giornaliera':   return [0, 1, 2].map(g => ({ giorniFa: g, lunedi: prossimo }))
    case 'settimanale':   return [{ giorniFa: daLunedi, lunedi: prossimo }, { giorniFa: daLunedi + 7, lunedi: addGiorni(prossimo, -7) }]
    case 'bisettimanale': return [{ giorniFa: daLunedi, lunedi: prossimo }]
    case 'mensile':       return [{ giorniFa: parse(oggi).getDate() - 1, lunedi: prossimo }]
  }
}
