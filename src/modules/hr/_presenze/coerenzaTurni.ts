import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStrutturaCorrente } from '../../../hooks/useStrutturaCorrente'
import { useHrGestioneStore } from '../../../store/useHrGestioneStore'
import { DIPENDENTI_PRESENZE, useGiornataPresenze, type DipendentePresenze } from '../../../store/useRegistroPresenzeStore'
import { useRegoleTimbraturaStore, type RegoleTimbratura } from '../../../store/useRegoleTimbraturaStore'
import {
  FASCE, FASCIA_INFO, addGiorni, assenzaDi, bloccaTurno, minuti, repartoDi, sedeAbituale, settimanaPianificata,
  strutturaTurno, turnoDi, useTurniPersonaleStore,
  type AssenzaGiorno, type Fascia, type OrariReparto, type TurnoDelGiorno,
} from '../../../store/useTurniPersonaleStore'
import { dataDa, GIORNO_MIN, isoDi, MESI_LUNGHI, minToHHMM, type Timbratura } from './presenze.model'

// ─── Timbrature ↔ turni del personale ────────────────────────────────────────
//  Ogni giornata si confronta col turno pianificato in «Turni del personale»:
//   - orario: l'entrata cade fuori dalla fascia del turno (es. timbra la mattina
//     ma è di turno il pomeriggio);
//   - struttura: timbra in un hotel diverso da quello del turno;
//   - senza turno: timbra in un giorno di riposo, di ferie o di malattia;
//   - mancata: il turno è iniziato e non c'è nessuna entrata.
//  Per ogni discrepanza partono due messaggi: al dipendente nell'App Op!
//  (disattivabile nelle Regole di timbratura) e, sempre, all'ufficio del personale.

export type TipoDiscrepanza = 'orario' | 'struttura' | 'senza-turno' | 'mancata'

export interface Discrepanza {
  /** "dipId|iso": una sola discrepanza per persona e giorno. */
  id: string
  dip: DipendentePresenze
  iso: string
  tipi: TipoDiscrepanza[]
  /** Minuto dell'evento: la timbratura, o l'inizio del turno più la tolleranza se manca l'entrata. */
  alle: number
  timbratura?: Timbratura
  turno?: TurnoDelGiorno
  strutturaTurno?: string
  strutturaTimbratura?: string
  /** Fascia in cui cade l'orario della timbratura (null se in nessuna). */
  fasciaTimbratura?: Fascia | null
  /** Perché non c'era turno: riposo, ferie, malattia… */
  motivo?: string
  titolo: string
  testoHr: string
  testoDipendente: string
}

export const ETICHETTA_DISCREPANZA: Record<TipoDiscrepanza, string> = {
  orario: 'Fuori orario',
  struttura: 'Altra struttura',
  'senza-turno': 'Senza turno',
  mancata: 'Entrata mancante',
}

/** "all'Hotel Noto", "al Resort Taormina", "alla Locanda…". */
export function presso(struttura: string) {
  if (/^(locanda|villa|casa|masseria|tenuta|dimora|residenza|pensione|foresteria|baita|osteria|trattoria|taverna)\b/i.test(struttura)) return `alla ${struttura}`
  if (/^[aeiouh]/i.test(struttura)) return `all'${struttura}`
  if (/^(s[^aeiou]|z|gn|ps|x|y)/i.test(struttura)) return `allo ${struttura}`
  return `al ${struttura}`
}

const altraStruttura = (sede: string, elenco: string[]) => {
  const altre = elenco.filter((s) => s !== sede)
  return altre.length ? altre[sede.length % altre.length] : sede
}

/** Fascia del reparto in cui cade un orario (con un'ora d'anticipo sull'inizio). */
export function fasciaDellOra(orari: OrariReparto, min: number): Fascia | null {
  return FASCE.find((f) => {
    const o = orari[f]
    if (!o.attiva) return false
    const a = minuti(o.inizio) - 60
    let b = minuti(o.fine)
    if (b <= minuti(o.inizio)) b += GIORNO_MIN
    return (min >= a && min < b) || (min + GIORNO_MIN >= a && min + GIORNO_MIN < b)
  }) ?? null
}

const orarioTurno = (t: TurnoDelGiorno) => `${t.orario.inizio}–${t.orario.fine}`
const nomeFascia = (f: Fascia) => FASCIA_INFO[f].nome.toLowerCase()
const giornoDi = (iso: string, oggiIso: string) => {
  if (iso === oggiIso) return 'oggi'
  if (iso === addGiorni(oggiIso, -1)) return 'ieri'
  const d = dataDa(iso)
  return `il ${d.getDate()} ${MESI_LUNGHI[d.getMonth()].toLowerCase()}`
}
const motivoAssenza = (a: AssenzaGiorno | null) =>
  !a ? 'giorno di riposo' : a.tipo === 'Ferie' ? 'ferie' : a.tipo === 'Malattia' ? 'malattia' : a.tipo

export interface ContestoVerifica {
  orari: OrariReparto
  elenco: string[]
  regole: RegoleTimbratura
  oggiIso: string
  /** Minuti di adesso (per oggi conta solo quello che è già successo). */
  adesso: number
}

/** Confronta la giornata di una persona col suo turno. */
export function verificaGiornata(
  dip: DipendentePresenze, iso: string, timbrature: Timbratura[],
  turno: TurnoDelGiorno | null, assenza: AssenzaGiorno | null, ctx: ContestoVerifica,
): Discrepanza | null {
  const { regole, elenco, orari } = ctx
  const oggi = iso === ctx.oggiIso
  if (iso > ctx.oggiIso) return null
  const nome = `${dip.nome} ${dip.cognome}`
  const quando = giornoDi(iso, ctx.oggiIso)
  const era = oggi ? 'è' : 'era'
  // «il turno di oggi», «di ieri», «del 2 dicembre»
  const delGiorno = quando.startsWith('il ') ? `del ${quando.slice(3)}` : `di ${quando}`
  const sedeTurno = turno ? strutturaTurno(turno, dip.id, elenco) : sedeAbituale(dip.id, elenco)
  const strutturaDi = (t: Timbratura) => t.struttura ?? (t.fuoriSede ? altraStruttura(sedeTurno, elenco) : sedeTurno)
  const entrate = timbrature.filter((t) => t.verso === 'entrata').sort((a, b) => a.min - b.min)
  const fuori = !turno || bloccaTurno(assenza)
  const base = { id: `${dip.id}|${iso}`, dip, iso, strutturaTurno: turno ? sedeTurno : undefined }

  // Nessuna entrata: segnalata solo se c'era un turno ed è passata la tolleranza.
  if (!entrate.length) {
    if (fuori || !regole.mancata || !turno) return null
    const scade = turno.inizio + regole.mancataDopo
    if (scade >= GIORNO_MIN || (oggi && ctx.adesso < scade)) return null
    if (timbrature.length) return null
    const dove = elenco.length > 1 ? ` ${presso(sedeTurno)}` : ''
    return {
      ...base, tipi: ['mancata'], alle: scade, turno,
      titolo: 'Turno senza timbratura',
      testoHr: `${nome} (${dip.reparto}) ${era} di turno ${quando}${dove}, ${nomeFascia(turno.fascia)} ${orarioTurno(turno)}: nessuna entrata timbrata ${regole.mancataDopo} minuti dopo l'inizio.`,
      testoDipendente: `Ciao ${dip.nome}, il tuo turno di ${nomeFascia(turno.fascia)} (${orarioTurno(turno)})${dove} è iniziato alle ${turno.orario.inizio} e non risulta nessuna entrata. Se sei in servizio ricordati di timbrare, altrimenti avvisa l'ufficio del personale.`,
    }
  }

  const prima = entrate[0]
  const sedeTimbr = strutturaDi(prima)
  const fasciaTimbr = fasciaDellOra(orari, prima.min)
  const doveTimbr = elenco.length > 1 ? ` ${presso(sedeTimbr)}` : ''

  // Timbra in un giorno senza turno (riposo, ferie, malattia).
  if (fuori) {
    if (!regole.senzaTurno) return null
    const motivo = motivoAssenza(assenza)
    return {
      ...base, tipi: ['senza-turno'], alle: prima.min, timbratura: prima, strutturaTimbratura: sedeTimbr, fasciaTimbratura: fasciaTimbr, motivo,
      titolo: 'Timbratura senza turno',
      testoHr: `${nome} (${dip.reparto}) ha timbrato l'entrata alle ${minToHHMM(prima.min)}${doveTimbr}, ma ${quando} non ${era} di turno (${motivo}).`,
      testoDipendente: `Ciao ${dip.nome}, hai timbrato l'entrata alle ${minToHHMM(prima.min)}${doveTimbr}, ma ${quando} non risulti di turno (${motivo}). Se ti hanno chiesto di coprire un turno avvisa l'ufficio del personale.`,
    }
  }

  const tipi: TipoDiscrepanza[] = []
  let colpevole = prima
  if (regole.orario) {
    const primaFuori = prima.min < turno.inizio - regole.anticipoMax || prima.min > turno.inizio + regole.ritardoMax
    const altraFuori = entrate.slice(1).find((t) => t.min < turno.inizio - regole.anticipoMax || t.min >= turno.fine)
    if (primaFuori || altraFuori) { tipi.push('orario'); colpevole = primaFuori ? prima : altraFuori! }
  }
  if (regole.struttura && elenco.length > 1) {
    const sbagliata = entrate.find((t) => strutturaDi(t) !== sedeTurno)
    if (sbagliata) { tipi.push('struttura'); if (!tipi.includes('orario')) colpevole = sbagliata }
  }
  if (!tipi.length) return null

  const sedeC = strutturaDi(colpevole)
  const fasciaC = fasciaDellOra(orari, colpevole.min)
  const ora = minToHHMM(colpevole.min)
  const inFascia = tipi.includes('orario') && fasciaC && fasciaC !== turno.fascia ? ` (fascia di ${nomeFascia(fasciaC)})` : ''
  const timbrato = `l'entrata alle ${ora}${inFascia}${elenco.length > 1 ? ` ${presso(sedeC)}` : ''}`
  const previsto = tipi.length === 2
    ? `è di ${nomeFascia(turno.fascia)} (${orarioTurno(turno)}) ${presso(sedeTurno)}`
    : tipi[0] === 'orario'
      ? `è di ${nomeFascia(turno.fascia)} (${orarioTurno(turno)})`
      : `(${nomeFascia(turno.fascia)} ${orarioTurno(turno)}) è previsto ${presso(sedeTurno)}`
  return {
    ...base, tipi, alle: colpevole.min, timbratura: colpevole, turno, strutturaTimbratura: sedeC, fasciaTimbratura: fasciaC,
    titolo: tipi.length === 2 ? 'Timbratura fuori orario e in un\'altra struttura'
      : tipi[0] === 'orario' ? 'Timbratura fuori dall\'orario del turno' : 'Timbratura in un\'altra struttura',
    testoHr: `${nome} (${dip.reparto}) ha timbrato ${timbrato}: il turno ${delGiorno} ${tipi[0] === 'struttura' && tipi.length === 1
      ? `(${nomeFascia(turno.fascia)} ${orarioTurno(turno)}) ${era} previsto ${presso(sedeTurno)}`
      : `${era} di ${nomeFascia(turno.fascia)}, ${orarioTurno(turno)}${tipi.length === 2 ? `, ${presso(sedeTurno)}` : ''}`}.`,
    testoDipendente: `Ciao ${dip.nome}, hai timbrato ${timbrato}, ma il tuo turno ${delGiorno} ${previsto}. Se hai cambiato turno con un collega avvisa l'ufficio del personale.`,
  }
}

/** Minuti di adesso, aggiornati ogni minuto. */
function useMinutoCorrente() {
  const [adesso, setAdesso] = useState(() => new Date())
  useEffect(() => { const t = window.setInterval(() => setAdesso(new Date()), 60_000); return () => window.clearInterval(t) }, [])
  return adesso
}

/** Funzione (dipendente, giorno) → discrepanza col turno, legata allo stato corrente. */
export function useVerificaTurni() {
  const giornata = useGiornataPresenze()
  const assegnazioni = useTurniPersonaleStore((s) => s.assegnazioni)
  const fasce = useTurniPersonaleStore((s) => s.fasce)
  const orari = useTurniPersonaleStore((s) => s.orari)
  const sedi = useTurniPersonaleStore((s) => s.sedi)
  const richieste = useHrGestioneStore((s) => s.richieste)
  const regole = useRegoleTimbraturaStore((s) => s.regole)
  const { elenco } = useStrutturaCorrente()
  const ora = useMinutoCorrente()
  const oggiIso = isoDi(ora)
  const adesso = ora.getHours() * 60 + ora.getMinutes()

  return useCallback((dip: DipendentePresenze, iso: string): Discrepanza | null => {
    const st = { assegnazioni, fasce, orari, sedi }
    if (!settimanaPianificata(st, iso)) return null
    const assenza = assenzaDi(richieste, dip.id, iso)
    return verificaGiornata(dip, iso, giornata(dip.id, iso).timbrature, turnoDi(st, dip.id, iso),
      assenza && !assenza.inAttesa ? assenza : null,
      { orari: orari[repartoDi(dip.id)], elenco, regole, oggiIso, adesso })
  }, [giornata, assegnazioni, fasce, orari, sedi, richieste, regole, elenco, oggiIso, adesso])
}

/** Discrepanze degli ultimi giorni fino a questo minuto, le più recenti prima. */
export function useDiscrepanzeTurni(giorni = 7): Discrepanza[] {
  const verifica = useVerificaTurni()
  return useMemo(() => {
    const oggiIso = isoDi(new Date())
    const out: Discrepanza[] = []
    for (let i = 0; i < giorni; i++) {
      const iso = addGiorni(oggiIso, -i)
      DIPENDENTI_PRESENZE.forEach((dip) => { const x = verifica(dip, iso); if (x) out.push(x) })
    }
    return out.sort((a, b) => b.iso.localeCompare(a.iso) || b.alle - a.alle)
  }, [verifica, giorni])
}

/** Testo della notifica all'ufficio del personale, con il messaggio inviato al dipendente. */
export function testoNotificaHr(x: Discrepanza, conMessaggio = true) {
  const avviso = useRegoleTimbraturaStore.getState().regole.avvisaDipendente
  if (!avviso) return x.testoHr
  return conMessaggio
    ? `${x.testoHr} Messaggio inviato a ${x.dip.nome} nell'App Op!: «${x.testoDipendente}»`
    : `${x.testoHr} Avvisato anche ${x.dip.nome} nell'App Op!.`
}
