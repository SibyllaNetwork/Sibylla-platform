import React, { useEffect, useMemo, useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import { SelectField } from '../../../core/components/form'
import { getNotifiche, type NotificaDto } from '../../../services/notifiche.service'
import { useChatStore } from '../../../store/useChatStore'
import { useRichiesteOperativeStore } from '../../../store/useRichiesteOperativeStore'
import { useCashflowStore } from '../../../store/useCashflowStore'
import { usePreventiviSoggiornoStore } from '../../../store/usePreventiviSoggiornoStore'
import { usePraticheStore, praticheInRitardo } from '../../../store/usePraticheStore'
import { useVccEmesseStore, useVccRows, vccScadute } from '../../../store/useVccEmesseStore'
import { useEfficienzaStore, deltaEur, deltaPct } from '../../../store/useEfficienzaStore'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { useNotifPrefsStore } from '../../../store/useNotifPrefsStore'
import { toast } from '../../../core/components/Toast/useToast'
import { exportReportPickupPdf } from './reportPickupPdf'
import { useHrGestioneStore } from '../../../store/useHrGestioneStore'
import { useAvvisiRitardoOggi, testoAvvisoRitardo } from '../../hr/_presenze/avvisiRitardo'
import { useRegoleTimbraturaStore } from '../../../store/useRegoleTimbraturaStore'
import { ETICHETTA_DISCREPANZA, testoNotificaHr, useDiscrepanzeTurni, type Discrepanza } from '../../hr/_presenze/coerenzaTurni'
import { FASCIA_INFO as FASCIA_TURNO } from '../../../store/useTurniPersonaleStore'
import { isoDi as isoDiPresenze, minToHHMM } from '../../hr/_presenze/presenze.model'
import {
  useTurniPersonaleStore, suggerisciTurni, suggerimentiPerCadenza, etichettaSettimana, giornoMese, GIORNI_LUNGHI,
  giorniSettimana,
} from '../../../store/useTurniPersonaleStore'
import TurnoSettimanale from '../../hr/TurniPersonale/TurnoSettimanale'
import { scaricaTurnoPdf } from '../../hr/TurniPersonale/turnoPdf'
import './CentroNotifiche.sass'

interface ExtraBookingInfo {
  bookingId: string
  nazionalita: string
  checkIn: string
  checkOut: string
  stato: string
  camere: number
  persone: number
  tipologia: string
  pernotto: number
  servizi: number
}

interface NotificaUI {
  id: number
  sev: 'error' | 'warning' | 'info'
  title: string
  text: string
  ref: string
  date: string
  time: string
  group: 'oggi' | 'mese-corrente' | 'precedenti'
  read: boolean
  extra?: ExtraBookingInfo
  /** provenienza: colora campanella e titolo. 'tableau' abilita la chat dedicata */
  source?: 'platform' | 'tableau' | 'agora'
  /** notifica di tipo report: mostra i pulsanti Scarica / Visualizza report */
  report?: boolean
  /** pagina report da aprire con "Visualizza report" (default: report-pickup) */
  reportPage?: string
  /** etichetta del tipo report mostrata nel dettaglio (default: Pickup) */
  reportTipo?: string
  /** canale di consegna (es. "Email"): mostrato come badge al posto della severità */
  channel?: string
  /** Turni del personale: suggerimento di Sibylla (HR) o turno pubblicato (dipendente). */
  turni?: { kind: 'suggerimento'; lunedi: string } | { kind: 'pubblicato'; pubblicazioneId: string }
  /** Timbratura che non coincide col turno (all'ufficio del personale). */
  timbratura?: Discrepanza
}

const fmtEUR = (n: number) =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n)

// ── Date delle notifiche d'esempio: relative a oggi ─────────────────────────────
//  Il gruppo (oggi / mese corrente / precedenti) si deduce dalla data, così resta
//  coerente qualunque sia il giorno in cui si apre la demo.
const WD = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB']
const MM = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC']
const MM_BREVE = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
const WD_BREVE = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab']
const giorno = (offset: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset); return d }
function quando(giorniFa: number): { date: string; group: NotificaUI['group'] } {
  const d = giorno(-giorniFa)
  const oggi = giorno(0)
  const dd = String(d.getDate()).padStart(2, '0')
  if (giorniFa === 0) return { date: `${WD[d.getDay()]} ${dd} ${MM[d.getMonth()]}`, group: 'oggi' }
  if (d.getMonth() === oggi.getMonth() && d.getFullYear() === oggi.getFullYear()) return { date: `${WD[d.getDay()]} ${dd} ${MM[d.getMonth()]}`, group: 'mese-corrente' }
  return { date: `${dd} ${MM_BREVE[d.getMonth()]}`, group: 'precedenti' }
}
/** "sab 25/04/2026" a `offset` giorni da oggi. */
const giornoLungo = (offset: number) => {
  const d = giorno(offset)
  return `${WD_BREVE[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}
const anno = new Date().getFullYear()

const FALLBACK: NotificaUI[] = [
  { id:101, sev:'warning', title:'Segnalazione presa in carico', text:'', ref:'', ...quando(0), time:'14:32', read:false, source:'platform' },
  { id:102, sev:'info',    title:'Richiesta extra da TO',        text:'Nuova richiesta extra da TO: Tour Operator Test.', ref:'', ...quando(1), time:'12:08', read:false, source:'platform',
    extra: { bookingId:'0001/015161', nazionalita:'ITA', checkIn:giornoLungo(23), checkOut:giornoLungo(25), stato:'Opzionata', camere:50, persone:110, tipologia:'Studenti', pernotto:10600, servizi:0 } },
  { id:103, sev:'warning', title:'Segnalazione presa in carico', text:'', ref:'', ...quando(1), time:'12:07', read:true, source:'tableau' },
  { id:104, sev:'warning', title:'Segnalazione presa in carico', text:'', ref:'', ...quando(1), time:'11:14', read:true, source:'tableau' },
  { id:1,   sev:'error',   title:'Annullamento prenotazione da TO', text:`Il tour-operator Tour Operator Test ha annullato la prenotazione ${anno}/014505.`, ref:'', ...quando(12), time:'12:31', read:true, source:'platform' },
  { id:2,   sev:'warning', title:'Segnalazione presa in carico', text:'', ref:'', ...quando(21), time:'15:53', read:true, source:'agora' },
  { id:3,   sev:'info',    title:'Richiesta extra da TO', text:'Nuova richiesta extra da TO: Tour Operator Test.', ref:'', ...quando(45), time:'09:15', read:true, source:'tableau',
    extra: { bookingId:'0001/014474', nazionalita:'GER', checkIn:giornoLungo(-45), checkOut:giornoLungo(-43), stato:'Confermata', camere:12, persone:24, tipologia:'Famiglie', pernotto:4200, servizi:350 } },
  { id:4,   sev:'warning', title:'richiesta extra', text:`La prenotazione ${anno}014463 è passata in Extra a...`, ref:'', ...quando(45), time:'09:14', read:true, source:'agora' },
]

const groups = [
  { id:'oggi',        label:'Oggi',        icon:'fa-calendar-day'   },
  { id:'mese-corrente', label:'Mese corrente', icon:'fa-calendar-days'  },
  { id:'precedenti',  label:'Precedenti',  icon:'fa-folder-open'    },
]

const sevLabel: Record<string,string> = { error:'Errore', warning:'Avviso', info:'Info' }

const WEEKDAYS = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB']
const MONTHS = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC']

// ── Storico visualizzazioni ─────────────────────────────────────────────────────
// Elenco (mock) degli utenti a cui la notifica è stata destinata, con stato di
// lettura ed eventuale nota. Derivato in modo deterministico dall'id notifica,
// così ogni notifica mostra sempre lo stesso storico.
interface ViewerRow {
  name: string
  letta: boolean
  note?: string
}

const VIEWER_POOL = [
  'Claudia Carapucci',
  'Eleonora Saladini',
  'Francesca Poliziani',
  'Maria Falleni',
  'Matteo Pieri',
  'Roberta Manili',
  'Ruggero Novi',
  'Sara Buzzoni',
]

function viewersFor(n: NotificaUI): ViewerRow[] {
  return VIEWER_POOL.map((name, i) => {
    const seed = n.id + i * 7
    const letta = seed % 3 === 0
    // alcune righe portano una nota di dettaglio, coerente con l'eventuale extra
    const note =
      seed % 4 === 1
        ? n.extra
          ? `${n.date.toLowerCase()} ${n.time} · Presa in carico della richiesta extra — importo servizi ${fmtEUR(n.extra.servizi)} su prenotazione ${n.extra.bookingId}`
          : `${n.date.toLowerCase()} ${n.time} · Notifica aperta e presa in carico dall'operatore`
        : undefined
    return { name, letta, note }
  })
}

function adaptNotifica(n: NotificaDto): NotificaUI {
  const d = new Date(n.data_notifica)
  const valid = !Number.isNaN(d.getTime())
  const today = new Date()
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  const sameMonth = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()

  const group: NotificaUI['group'] = !valid
    ? 'precedenti'
    : sameDay(d, today)
    ? 'oggi'
    : sameMonth(d, today) || (today.getMonth() - d.getMonth() + (today.getFullYear() - d.getFullYear()) * 12 === 1)
    ? 'mese-corrente'
    : 'precedenti'

  const sev: NotificaUI['sev'] = (() => {
    if (n.urgente) return 'error'
    if ((n.colore_notifica || '').toLowerCase().includes('red')) return 'error'
    if ((n.colore_notifica || '').toLowerCase().includes('orange')) return 'warning'
    return 'info'
  })()

  return {
    id: n.id_notifica,
    sev,
    title: n.nome || n.tipo_notifica || 'Notifica',
    text: n.descrizione || n.notifica_completa || '',
    ref: n.id_segnalazione ? `ID: ${String(n.id_segnalazione).padStart(6, '0')}` : '',
    date: valid
      ? `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`
      : '',
    time: valid ? d.toTimeString().slice(0, 5) : '',
    group,
    read: n.letta,
  }
}

export default function CentroNotifiche({ navigate }: { navigate: (p: string) => void }) {
  const [tipoFilter,  setTipoFilter]  = useState('Tutte')
  const [search,      setSearch]      = useState('')
  const [collapsed,   setCollapsed]   = useState<Set<string>>(new Set())
  const [items,       setItems]       = useState<NotificaUI[]>(FALLBACK)
  const [loaded,      setLoaded]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)
  const [selectedId,  setSelectedId]  = useState<number | null>(null)
  const [viewersId,   setViewersId]   = useState<number | null>(null)

  const selectChatFromNotif = useChatStore(s => s.selectFromNotif)
  const openChat = (notifId: number) => {
    selectChatFromNotif(notifId)
    navigate('chat')
  }

  useEffect(() => {
    let cancelled = false
    getNotifiche()
      .then((data) => {
        if (cancelled) return
        setItems(data.map(adaptNotifica))
        setLoaded(true)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message ?? 'Impossibile caricare le notifiche')
        setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Richieste operative dei Tour Operator → notifiche "Richiesta operativa da TO".
  const richiesteOp = useRichiesteOperativeStore((s) => s.richieste)
  const richiesteNotifs: NotificaUI[] = useMemo(
    () =>
      richiesteOp.map((r, i) => {
        const d = new Date(r.createdAt)
        const today = new Date()
        const sameDay = d.toDateString() === today.toDateString()
        const sameMonth = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()
        const group: NotificaUI['group'] = sameDay ? 'oggi' : sameMonth ? 'mese-corrente' : 'precedenti'
        const extra = r.servizi.length ? ` Extra: ${r.servizi.map((s) => s.label).join(', ')}.` : ''
        return {
          id: 900000 + i,
          sev: 'info',
          title: 'Richiesta operativa da TO',
          text: `${r.nominativo} (booking ${r.bookingId}): ${r.descrizione}${extra}`,
          ref: `Booking ${r.bookingId}`,
          date: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`,
          time: d.toTimeString().slice(0, 5),
          group,
          read: r.stato === 'eseguita',
        }
      }),
    [richiesteOp],
  )

  // Solleciti di pagamento inviati dalla pagina Cashflow ai clienti in ritardo.
  const solleciti = useCashflowStore((s) => s.solleciti)
  const sollecitiNotifs: NotificaUI[] = useMemo(() => {
    const today = new Date()
    return solleciti.map((x, i) => {
      const d = new Date(x.inviatoIl)
      const sameDay = d.toDateString() === today.toDateString()
      const sameMonth = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()
      const importo = `${Math.round(x.importo).toLocaleString('it-IT')} €`
      return {
        id: 960000 + i,
        sev: 'warning' as const,
        title: 'Sollecito di pagamento inviato',
        text: `${x.cliente}: pagamento di ${importo} scaduto il ${new Date(x.scadenza).toLocaleDateString('it-IT')} (${x.struttura}). Il partner riceve la notifica su Platform.`,
        ref: x.cliente,
        date: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`,
        time: d.toTimeString().slice(0, 5),
        group: (sameDay ? 'oggi' : sameMonth ? 'mese-corrente' : 'precedenti') as NotificaUI['group'],
        read: false,
      }
    })
  }, [solleciti])

  // Liquidità arrivata alla soglia di sicurezza impostata nella pagina Cashflow.
  const allarmiSoglia = useCashflowStore((s) => s.allarmiSoglia)
  const sogliaNotifs: NotificaUI[] = useMemo(() => {
    const today = new Date()
    return allarmiSoglia.map((x, i) => {
      const d = new Date(x.inviatoIl)
      const sameDay = d.toDateString() === today.toDateString()
      const sameMonth = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()
      const eur = (n: number) => `${Math.round(n).toLocaleString('it-IT')} €`
      return {
        id: 965000 + i,
        sev: 'error' as const,
        title: 'Cassa alla soglia di sicurezza',
        text: `${x.struttura}: la liquidità su tutti i conti è ${eur(x.liquidita)}, alla soglia di sicurezza di ${eur(x.soglia)}. Verifica i pagamenti in uscita.`,
        ref: x.struttura,
        date: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`,
        time: d.toTimeString().slice(0, 5),
        group: (sameDay ? 'oggi' : sameMonth ? 'mese-corrente' : 'precedenti') as NotificaUI['group'],
        read: false,
      }
    })
  }, [allarmiSoglia])

  // Pagamenti con carta dei preventivi di soggiorno → autorizzato / rifiutato.
  const preventivi = usePreventiviSoggiornoStore((s) => s.preventivi)
  const pagamentiNotifs: NotificaUI[] = useMemo(() => {
    const today = new Date()
    return preventivi.flatMap((p) => (p.pagamenti ?? []).map((t) => ({ p, t })))
      .sort((a, b) => b.t.il.localeCompare(a.t.il))
      .map(({ p, t }, i) => {
        const d = new Date(t.il)
        const sameDay = d.toDateString() === today.toDateString()
        const sameMonth = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()
        const ok = t.esito === 'autorizzato'
        const carta = `${t.circuito} •••• ${t.ultime4}`
        return {
          id: 930000 + i,
          sev: ok ? 'info' : 'error',
          title: ok ? 'Pagamento autorizzato · prenotazione confermata' : 'Pagamento rifiutato',
          text: ok
            ? `${p.cliente || 'Il cliente'} ha pagato ${fmtEUR(t.importo)} (${t.tipo === 'caparra' ? 'caparra' : 'intero importo'}) con ${carta}, codice ${t.codiceAut}. Mail di conferma pronta nel preventivo ${p.codice}.`
            : `Il pagamento di ${fmtEUR(t.importo)} di ${p.cliente || 'un cliente'} con ${carta} non è andato a buon fine: ${t.motivo}. La proposta resta in attesa di pagamento.`,
          ref: `Preventivo ${p.codice}`,
          date: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`,
          time: d.toTimeString().slice(0, 5),
          group: (sameDay ? 'oggi' : sameMonth ? 'mese-corrente' : 'precedenti') as NotificaUI['group'],
          read: !!t.letta,
          source: 'platform' as const,
        } as NotificaUI
      })
  }, [preventivi])

  // Pratiche in attesa oltre la soglia SLA → notifica di sollecito (se attiva nel Configuratore).
  const pratiche = usePraticheStore((s) => s.pratiche)
  const slaHours = usePraticheStore((s) => s.slaHours)
  const notificaSolleciti = usePraticheStore((s) => s.notificaSolleciti)
  const praticheNotifs: NotificaUI[] = useMemo(() => {
    if (!notificaSolleciti) return []
    const nowMs = Date.now()
    return praticheInRitardo(pratiche, slaHours, nowMs).map((p, i) => ({
      id: 950000 + i,
      sev: 'warning',
      title: 'Sollecito gestione pratica',
      text: `La pratica "${p.destinazione}" è in attesa da oltre ${slaHours}h: accelera la gestione.`,
      ref: `Pratica ${p.destinazione}`,
      date: 'Oggi',
      time: '',
      group: 'oggi',
      read: false,
    }))
  }, [pratiche, slaHours, notificaSolleciti])

  // Ottimizzazioni dalla pagina "Efficienza operativa" → notifica ricavo (€ o %),
  // mostrata solo se il flag è attivo nelle impostazioni del Centro notifiche.
  const ottimizzazioni = useEfficienzaStore((s) => s.ottimizzazioni)
  const notificaEffOn  = useEfficienzaStore((s) => s.notificaOn)
  const modalitaEff    = useEfficienzaStore((s) => s.modalita)
  const efficienzaNotifs: NotificaUI[] = useMemo(() => {
    if (!notificaEffOn) return []
    return ottimizzazioni.map((o, i) => {
      const d = new Date(o.createdAt)
      const today = new Date()
      const sameDay = d.toDateString() === today.toDateString()
      const sameMonth = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()
      const group: NotificaUI['group'] = sameDay ? 'oggi' : sameMonth ? 'mese-corrente' : 'precedenti'
      const valore = modalitaEff === 'eur'
        ? `+${fmtEUR(deltaEur(o))}`
        : `+${deltaPct(o).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
      return {
        id: 970000 + i,
        sev: 'info',
        title: 'Ricavo da ottimizzazione',
        text: `Riallocate ${o.camere} camere su ${o.struttura} (${o.destinazione}) da ${o.daStruttura}: ${valore} di ricavo.`,
        ref: o.struttura,
        date: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`,
        time: d.toTimeString().slice(0, 5),
        group,
        read: false,
      }
    })
  }, [ottimizzazioni, notificaEffOn, modalitaEff])

  // Notifiche "Report Pickup" — mostrate solo se l'opzione è attiva nel
  // Configuratore notifiche. Consegnate via email; dal dettaglio si apre il report.
  const reportPickupOn = useNotifPrefsStore((s) => s.reportPickup)
  const reportCityTaxOn = useNotifPrefsStore((s) => s.reportCityTax)
  const reportNotifs: NotificaUI[] = useMemo(() => {
    if (!reportPickupOn) return []
    const base: { date: string; time: string; group: NotificaUI['group']; read: boolean }[] = [
      { ...quando(0), time: '09:00', read: false },
      { ...quando(2), time: '09:00', read: false },
      { ...quando(4), time: '09:00', read: true },
      { ...quando(6), time: '09:00', read: true },
    ]
    return base.map((b, i) => ({
      id: 980000 + i,
      sev: 'info' as const,
      title: 'Report PickUp',
      text: 'È disponibile il nuovo report PickUp.',
      ref: '',
      date: b.date, time: b.time, group: b.group,
      read: b.read, source: 'platform' as const, report: true, reportPage: 'report-pickup', reportTipo: 'Pickup', channel: 'Email',
    }))
  }, [reportPickupOn])

  // Notifiche "Report City Tax" — report settimanale della tassa di soggiorno,
  // consegnate ogni mattina alle 09:00 via email; dal dettaglio si apre il report.
  const cityTaxNotifs: NotificaUI[] = useMemo(() => {
    if (!reportCityTaxOn) return []
    const base: { date: string; time: string; group: NotificaUI['group']; read: boolean }[] = [
      { ...quando(0), time: '09:00', read: false },
      { ...quando(7), time: '09:00', read: true },
      { ...quando(14), time: '09:00', read: true },
    ]
    return base.map((b, i) => ({
      id: 970000 + i,
      sev: 'info' as const,
      title: 'Report City Tax',
      text: 'È disponibile il report settimanale della tassa di soggiorno, struttura per struttura.',
      ref: '',
      date: b.date, time: b.time, group: b.group,
      read: b.read, source: 'platform' as const, report: true, reportPage: 'report-city-tax', reportTipo: 'City Tax (tassa di soggiorno)', channel: 'Email',
    }))
  }, [reportCityTaxOn])

  // VCC incassate prima del check-in: casistiche scadute (data in passata,
  // delta importi ≠ 0, lavorazione non risolta) → notifica all'Amministrazione.
  const vccRows = useVccRows()
  const notificaVccOn = useVccEmesseStore((s) => s.notificaScadute)
  const vccNotifs: NotificaUI[] = useMemo(() => {
    const n = vccScadute(vccRows).length
    if (!notificaVccOn || n === 0) return []
    return [{
      id: 990000,
      sev: 'warning',
      title: 'VCC incassate: casistiche scadute',
      text: n === 1
        ? '1 VCC incassata prima del check-in ha un delta importi da lavorare con data in già passata.'
        : `${n} VCC incassate prima del check-in hanno un delta importi da lavorare con data in già passata.`,
      ref: '',
      date: 'Oggi', time: '09:00', group: 'oggi',
      read: false, source: 'platform', report: true, reportPage: 'pa-vcc-emesse', reportTipo: 'VCC emesse',
    }]
  }, [vccRows, notificaVccOn])

  // Turni del personale — suggerimenti di Sibylla all'HR (cadenza e attivazione
  // dalla riga "Turni del personale" di Configura notifiche) e turni pubblicati
  // che arrivano ai dipendenti con "Scarica PDF" e "Visualizza turno".
  const turniOn = useNotifPrefsStore((s) => s.turniPersonale)
  const turniCadenza = useNotifPrefsStore((s) => s.turniCadenza)
  const richiesteHr = useHrGestioneStore((s) => s.richieste)
  const pubblicazioniTurni = useTurniPersonaleStore((s) => s.pubblicazioni)
  const turniNotifs: NotificaUI[] = useMemo(() => {
    const sugg: NotificaUI[] = !turniOn ? [] : suggerimentiPerCadenza(turniCadenza).map((x, i) => {
      const sg = suggerisciTurni(x.lunedi, richiesteHr)
      const wd = GIORNI_LUNGHI[giorniSettimana(x.lunedi).indexOf(sg.picco.iso)].toLowerCase()
      return {
        id: 940000 + i,
        sev: sg.scoperture.length ? 'warning' : 'info',
        title: 'Suggerimento turni del personale',
        text: `Settimana ${etichettaSettimana(x.lunedi)}: occupazione media ${sg.occupazioneMedia}%, picco ${wd} ${giornoMese(sg.picco.iso)} (${sg.picco.occ}%). Il turno proposto tiene conto di ${sg.assenzeConsiderate.length} assenze tra ferie, permessi e malattia.`,
        ref: '',
        ...quando(x.giorniFa), time: '08:00',
        read: x.giorniFa > 0, source: 'platform' as const,
        turni: { kind: 'suggerimento' as const, lunedi: x.lunedi },
      }
    })
    const pubbl: NotificaUI[] = pubblicazioniTurni.map((p, i) => {
      const d = new Date(p.at)
      const today = new Date()
      const sameDay = d.toDateString() === today.toDateString()
      const sameMonth = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()
      return {
        id: 945000 + i,
        sev: 'info' as const,
        title: 'Turno settimanale pubblicato',
        text: `È disponibile il turno della settimana ${etichettaSettimana(p.lunedi)}: scaricalo in PDF o visualizzalo online.`,
        ref: '',
        date: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`,
        time: d.toTimeString().slice(0, 5),
        group: (sameDay ? 'oggi' : sameMonth ? 'mese-corrente' : 'precedenti') as NotificaUI['group'],
        read: i > 0, source: 'platform' as const,
        turni: { kind: 'pubblicato' as const, pubblicazioneId: p.id },
      }
    })
    return [...sugg, ...pubbl]
  }, [turniOn, turniCadenza, richiesteHr, pubblicazioniTurni])
  // Avvisi di ritardo dei dipendenti dall'App Op! → al responsabile HR
  // (attivabili dalla riga "Avviso di ritardo" di Configura notifiche).
  const ritardoOn = useNotifPrefsStore((s) => s.avvisiRitardo)
  const avvisiRitardo = useAvvisiRitardoOggi()
  const ritardoNotifs: NotificaUI[] = useMemo(() => !ritardoOn ? [] : avvisiRitardo.map((a, i) => ({
    id: 930000 + i,
    sev: 'warning' as const,
    title: 'Avviso di ritardo',
    text: testoAvvisoRitardo(a),
    ref: `Responsabile HR · ${a.dip.reparto}`,
    date: 'Oggi', time: minToHHMM(a.avvisatoAlle), group: 'oggi' as const,
    read: false, source: 'platform' as const, channel: 'App Op!',
  })), [ritardoOn, avvisiRitardo])
  // Timbrature che non coincidono col turno → sempre all'ufficio del personale
  // (con il messaggio inviato al dipendente nell'App Op!).
  const discrepanze = useDiscrepanzeTurni(7)
  const timbratureNotifs: NotificaUI[] = useMemo(() => {
    const oggi = new Date()
    return discrepanze.map((x, i) => {
      const d = new Date(`${x.iso}T00:00:00`)
      const sameDay = x.iso === isoDiPresenze(oggi)
      const sameMonth = d.getMonth() === oggi.getMonth() && d.getFullYear() === oggi.getFullYear()
      return {
        id: 920000 + i,
        sev: x.tipi.includes('struttura') || x.tipi.includes('mancata') ? 'error' as const : 'warning' as const,
        title: x.titolo,
        text: testoNotificaHr(x, false),
        ref: `Ufficio del personale · ${x.dip.reparto}`,
        date: `${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`,
        time: minToHHMM(x.alle),
        group: (sameDay ? 'oggi' : sameMonth ? 'mese-corrente' : 'precedenti') as NotificaUI['group'],
        read: !sameDay, source: 'platform' as const,
        timbratura: x,
      }
    })
  }, [discrepanze])
  const applicaSuggerimentoTurni = useTurniPersonaleStore((s) => s.applicaSuggerimento)
  const setFocusTurni = useTurniPersonaleStore((s) => s.setFocus)
  const assegnazioniTurni = useTurniPersonaleStore((s) => s.assegnazioni)
  const [turnoVistaId, setTurnoVistaId] = useState<string | null>(null)
  const apriTurni = (lunedi: string) => { setFocusTurni(lunedi); navigate('turni-personale') }
  const applicaTurni = async (lunedi: string) => {
    const giaInseriti = giorniSettimana(lunedi).reduce((n, g) => n + (assegnazioniTurni[g] ?? []).length, 0)
    if (giaInseriti > 0) {
      const ok = await confirm({
        title: 'Applica suggerimento',
        message: <>La settimana <strong>{etichettaSettimana(lunedi)}</strong> ha già {giaInseriti} turni: il suggerimento di Sibylla li sostituisce.</>,
        confirmLabel: 'Applica', danger: false,
      })
      if (!ok) return
    }
    applicaSuggerimentoTurni(suggerisciTurni(lunedi, richiesteHr))
    toast.success(`Turno della settimana ${etichettaSettimana(lunedi)} generato da Sibylla.`, 'Turni del personale')
    apriTurni(lunedi)
  }

  const allNotifications = useMemo(
    () => [...timbratureNotifs, ...ritardoNotifs, ...turniNotifs, ...pagamentiNotifs, ...vccNotifs, ...cityTaxNotifs, ...reportNotifs, ...efficienzaNotifs, ...praticheNotifs, ...richiesteNotifs, ...sollecitiNotifs, ...sogliaNotifs, ...items],
    [timbratureNotifs, sollecitiNotifs, sogliaNotifs, ritardoNotifs, turniNotifs, pagamentiNotifs, vccNotifs, cityTaxNotifs, reportNotifs, efficienzaNotifs, praticheNotifs, richiesteNotifs, items],
  )
  const initialReadIds = useMemo(
    () => allNotifications.filter((n) => n.read).map((n) => n.id),
    [allNotifications]
  )
  const [readSet, setReadSet] = useState<Set<number>>(new Set(initialReadIds))
  const [removedSet, setRemovedSet] = useState<Set<number>>(new Set())
  const confirm = useConfirmStore(s => s.confirm)

  useEffect(() => {
    setReadSet(new Set(initialReadIds))
  }, [initialReadIds])

  const toggleGroup  = (g: string) => setCollapsed(prev => { const n = new Set(prev); n.has(g) ? n.delete(g) : n.add(g); return n })
  const markRead     = (id: number) => setReadSet(prev => { const n = new Set(prev); n.add(id); return n })
  const markAllRead  = () => setReadSet(new Set(allNotifications.map(n => n.id)))

  const deleteNotif = async (id: number, title: string) => {
    const ok = await confirm({
      title: 'Elimina notifica',
      message: <>Vuoi eliminare la notifica <strong>«{title}»</strong>? L’operazione non è reversibile.</>,
    })
    if (!ok) return
    setRemovedSet(prev => new Set(prev).add(id))
    setSelectedId(prev => (prev === id ? null : prev))
  }

  const visibleNotifications = allNotifications.filter(n => !removedSet.has(n.id))
  const unreadCount  = visibleNotifications.filter(n => !readSet.has(n.id)).length

  const selectNotif = (id: number) => {
    setSelectedId(id)
    markRead(id)
  }

  const filtered = visibleNotifications.filter(n => {
    const matchTipo   = tipoFilter === 'Tutte' || sevLabel[n.sev] === tipoFilter
    const matchSearch = !search || n.title.toLowerCase().includes(search.toLowerCase()) || n.text.toLowerCase().includes(search.toLowerCase())
    return matchTipo && matchSearch
  })

  const selectedNotif = selectedId == null ? null : visibleNotifications.find(n => n.id === selectedId) ?? null

  return (
    <div>
      <PageHead
        title="Centro notifiche"
        subtitle={unreadCount > 0 ? `${unreadCount} notifiche non lette` : 'Tutte le notifiche sono state lette'}
        actions={
          <div className="notifiche__actions">
            <button className="sib-btn sib-btn--secondary" onClick={() => navigate('chat')}>
              <i className="fa-light fa-comments" aria-hidden="true" /> Apri chat
            </button>
            {unreadCount > 0 && (
              <button className="sib-btn sib-btn--secondary" onClick={markAllRead}>
                <i className="fa-light fa-check" aria-hidden="true" /> Segna tutte lette
              </button>
            )}
            <button className="sib-btn sib-btn--primary" onClick={() => navigate('configura-notifiche')}>
              <i className="fa-light fa-gear" aria-hidden="true" />
              Configura notifiche
            </button>
          </div>
        }
      />

      {/* Filter bar */}
      <div className="notifiche__filters">
        <SelectField
          name="tipoFilter"
          label="Tipo notifica"
          className="notifiche__filter-select"
          value={tipoFilter}
          onChange={e => setTipoFilter(e.target.value)}
          options={['Tutte','Errore','Avviso','Info'].map(o => ({ value: o, label: o }))}
        />
        <div className="notifiche__filter-search">
          <span className="notifiche__filter-label">Cerca</span>
          <div className="notifiche__search-wrap">
            <i className="fa-light fa-magnifying-glass notifiche__search-icon" aria-hidden="true" />
            <input className="sib-search-input notifiche__search-input" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca notifica..." />
            {search && (
              <button className="notifiche__search-clear" onClick={() => setSearch('')} aria-label="Pulisci ricerca">
                <i className="fa-light fa-xmark" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div className="notifiche__filter-count">
          <span className="notifiche__count">{filtered.length} risultat{filtered.length === 1 ? 'o' : 'i'}</span>
        </div>
      </div>

      {/* Split layout: list (left) | detail (right) */}
      <div className="notifiche__split">
        <section className="notifiche__list-col" aria-label="Elenco notifiche">
          <div className="notifiche__groups">
            {groups.map(group => {
              const groupItems  = filtered.filter(n => n.group === group.id)
              if (groupItems.length === 0) return null
              const isCollapsed = collapsed.has(group.id)
              const groupUnread = groupItems.filter(n => !readSet.has(n.id)).length

              return (
                <div key={group.id} className="notifiche__group">
                  <div
                    className={`notifiche__group-header ${isCollapsed ? 'notifiche__group-header--collapsed' : 'notifiche__group-header--expanded'}`}
                    onClick={() => toggleGroup(group.id)}
                  >
                    <div className="notifiche__group-left">
                      <span className="notifiche__group-icon">
                        <i className={`fa-light ${group.icon}`} aria-hidden="true" />
                      </span>
                      <span className="notifiche__group-label">{group.label}</span>
                      {groupUnread > 0 && <span className="notifiche__group-badge">{groupUnread}</span>}
                    </div>
                    <div className={`notifiche__group-chevron ${isCollapsed ? 'notifiche__group-chevron--collapsed' : ''}`}>
                      <i className="fa-light fa-chevron-down" aria-hidden="true" />
                    </div>
                  </div>

                  {!isCollapsed && groupItems.map((n) => {
                    const isRead     = readSet.has(n.id)
                    const isSelected = selectedId === n.id
                    return (
                      <div
                        key={n.id}
                        className={
                          'notifiche__row'
                          + (!isRead ? ' notifiche__row--unread' : '')
                          + (isSelected ? ' notifiche__row--selected' : '')
                        }
                        onClick={() => selectNotif(n.id)}
                      >
                        <div className="notifiche__row-icon" data-source={n.source ?? 'platform'}>
                          <i className="fa-light fa-bell" aria-hidden="true" />
                        </div>
                        <div className="notifiche__row-content">
                          <div className="notifiche__row-top">
                            <div className="notifiche__row-title-wrap">
                              {!isRead && <div className="notifiche__unread-dot" />}
                              <span className={`notifiche__row-title ${!isRead ? 'notifiche__row-title--unread' : ''}`} data-source={n.source ?? 'platform'}>{n.title}</span>
                              {n.channel ? (
                                <span className="notifiche__channel-badge">{n.channel}</span>
                              ) : (
                                <span className="notifiche__sev-badge" data-sev={n.sev}>
                                  {sevLabel[n.sev]}
                                </span>
                              )}
                            </div>
                            <div className="notifiche__row-meta">
                              <div className="notifiche__date-main">{n.date}</div>
                              <div className="notifiche__date-time">{n.time}</div>
                            </div>
                          </div>
                          {n.ref  && <div className="notifiche__row-ref">{n.ref}</div>}
                          {n.text && <p className="notifiche__row-text">{n.text}</p>}
                        </div>
                        <div className="notifiche__row-actions">
                          <Tooltip text={n.source === 'tableau' ? 'Apri chat' : 'Chat non disponibile'}>
                            <button
                              type="button"
                              className="notifiche__row-act"
                              aria-label="Apri chat"
                              disabled={n.source !== 'tableau'}
                              onClick={(e) => { e.stopPropagation(); openChat(n.id) }}
                            >
                              <i className="fa-light fa-comments" aria-hidden="true" />
                            </button>
                          </Tooltip>
                          <Tooltip text="Chi ha visualizzato">
                            <button
                              type="button"
                              className="notifiche__row-act"
                              aria-label="Chi ha visualizzato la notifica"
                              onClick={(e) => { e.stopPropagation(); setViewersId(n.id) }}
                            >
                              <i className="fa-light fa-eye" aria-hidden="true" />
                            </button>
                          </Tooltip>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}

            {filtered.length === 0 && (
              <div className="notifiche__empty">
                <i className="fa-light fa-bell notifiche__empty-icon" aria-hidden="true" />
                <p className="notifiche__empty-text">Nessuna notifica trovata</p>
              </div>
            )}
          </div>
        </section>

        <aside className="notifiche__detail-col" aria-label="Dettaglio notifica">
          {selectedNotif ? (
            <article className="notifiche__detail-panel" key={selectedNotif.id}>
              <header className="notifiche__detail-head">
                <div className="notifiche__detail-title-wrap">
                  <h3 className="notifiche__detail-title">{selectedNotif.title}</h3>
                  {selectedNotif.channel ? (
                    <span className="notifiche__channel-badge">{selectedNotif.channel}</span>
                  ) : (
                    <span className="notifiche__sev-badge" data-sev={selectedNotif.sev}>
                      {sevLabel[selectedNotif.sev]}
                    </span>
                  )}
                </div>
                <Tooltip text="Chiudi dettaglio">
                  <button
                    type="button"
                    className="notifiche__detail-close"
                    onClick={() => setSelectedId(null)}
                    aria-label="Chiudi dettaglio"
                  >
                    <i className="fa-light fa-xmark" aria-hidden="true" />
                  </button>
                </Tooltip>
              </header>

              {selectedNotif.text && !selectedNotif.timbratura && (
                <p className="notifiche__detail-lead">{selectedNotif.text}</p>
              )}
              {selectedNotif.timbratura && <DettaglioTimbratura x={selectedNotif.timbratura} navigate={navigate} />}

              {selectedNotif.turni?.kind === 'suggerimento' ? (() => {
                const lun = selectedNotif.turni.lunedi
                const sg = suggerisciTurni(lun, richiesteHr)
                return (
                  <>
                    <dl className="notifiche__detail-list">
                      <div className="notifiche__detail-list-row"><dt>Settimana</dt><dd>{etichettaSettimana(lun)}</dd></div>
                      <div className="notifiche__detail-list-row"><dt>Occupazione media</dt><dd>{sg.occupazioneMedia}%</dd></div>
                      <div className="notifiche__detail-list-row"><dt>Picco</dt><dd>{GIORNI_LUNGHI[giorniSettimana(lun).indexOf(sg.picco.iso)]} {giornoMese(sg.picco.iso)} · {sg.picco.occ}%</dd></div>
                      <div className="notifiche__detail-list-row"><dt>Turni proposti</dt><dd>{sg.turni} su {sg.fabbisognoTot} necessari</dd></div>
                      <div className="notifiche__detail-list-row"><dt>Assenze considerate</dt><dd>{sg.assenzeConsiderate.length}</dd></div>
                    </dl>
                    <ul className="notifiche__detail-notes">
                      {sg.note.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                    <div className="notifiche__detail-actions">
                      <button type="button" className="sib-btn sib-btn--secondary" onClick={() => apriTurni(lun)}>
                        <i className="fa-light fa-calendar-week" aria-hidden="true" /> Apri Turni del personale
                      </button>
                      <button type="button" className="sib-btn sib-btn--primary" onClick={() => applicaTurni(lun)}>
                        <i className="fa-light fa-wand-magic-sparkles" aria-hidden="true" /> Applica suggerimento
                      </button>
                    </div>
                  </>
                )
              })() : selectedNotif.turni?.kind === 'pubblicato' ? (() => {
                const pid = selectedNotif.turni.pubblicazioneId
                const p = pubblicazioniTurni.find(x => x.id === pid)
                if (!p) return null
                const at = new Date(p.at)
                return (
                  <>
                    <dl className="notifiche__detail-list">
                      <div className="notifiche__detail-list-row"><dt>Settimana</dt><dd>{etichettaSettimana(p.lunedi)}</dd></div>
                      <div className="notifiche__detail-list-row"><dt>Pubblicato il</dt><dd>{at.toLocaleDateString('it-IT')} · {at.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</dd></div>
                      <div className="notifiche__detail-list-row"><dt>Dipendenti in turno</dt><dd>{p.destinatari}</dd></div>
                    </dl>
                    <div className="notifiche__detail-actions">
                      <button
                        type="button"
                        className="sib-btn sib-btn--secondary"
                        onClick={async () => {
                          try {
                            await scaricaTurnoPdf(p)
                            toast.success('Download del turno avviato.', 'Turni del personale')
                          } catch {
                            toast.error('Impossibile generare il PDF del turno.', 'Turni del personale')
                          }
                        }}
                      >
                        <i className="fa-light fa-file-pdf" aria-hidden="true" /> Scarica PDF
                      </button>
                      <button type="button" className="sib-btn sib-btn--primary" onClick={() => setTurnoVistaId(p.id)}>
                        <i className="fa-light fa-eye" aria-hidden="true" /> Visualizza turno
                      </button>
                    </div>
                  </>
                )
              })() : selectedNotif.report ? (
                <>
                  <dl className="notifiche__detail-list">
                    <div className="notifiche__detail-list-row">
                      <dt>Tipo report</dt>
                      <dd>{selectedNotif.reportTipo ?? 'Pickup'}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Ricevuta il</dt>
                      <dd>{selectedNotif.date}{selectedNotif.time ? ` · ${selectedNotif.time}` : ''}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Canale</dt>
                      <dd>{selectedNotif.channel ?? 'Email'}</dd>
                    </div>
                  </dl>

                  <div className="notifiche__detail-actions">
                    {(selectedNotif.reportPage ?? 'report-pickup') === 'report-pickup' && (
                      <button
                        type="button"
                        className="sib-btn sib-btn--secondary"
                        onClick={async () => {
                          try {
                            await exportReportPickupPdf()
                            toast.success('Download del report Pickup avviato.', 'Report Pickup')
                          } catch {
                            toast.error('Impossibile generare il PDF del report.', 'Report Pickup')
                          }
                        }}
                      >
                        <i className="fa-light fa-file-arrow-down" aria-hidden="true" /> Scarica report PickUp
                      </button>
                    )}
                    <button
                      type="button"
                      className="sib-btn sib-btn--primary"
                      onClick={() => navigate(selectedNotif.reportPage ?? 'report-pickup')}
                    >
                      <i className="fa-light fa-chart-column" aria-hidden="true" /> Visualizza report
                    </button>
                  </div>
                </>
              ) : selectedNotif.extra ? (
                <>
                  <dl className="notifiche__detail-list">
                    <div className="notifiche__detail-list-row">
                      <dt>ID</dt>
                      <dd>{selectedNotif.extra.bookingId}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Nazionalità</dt>
                      <dd>{selectedNotif.extra.nazionalita}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Check-in</dt>
                      <dd>{selectedNotif.extra.checkIn}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Check-out</dt>
                      <dd>{selectedNotif.extra.checkOut}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Stato</dt>
                      <dd>{selectedNotif.extra.stato}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Camere</dt>
                      <dd>{selectedNotif.extra.camere}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Persone</dt>
                      <dd>{selectedNotif.extra.persone}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Tipologia</dt>
                      <dd>{selectedNotif.extra.tipologia}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Pernott.</dt>
                      <dd>{fmtEUR(selectedNotif.extra.pernotto)}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Servizi</dt>
                      <dd>{fmtEUR(selectedNotif.extra.servizi)}</dd>
                    </div>
                    <div className="notifiche__detail-list-row notifiche__detail-list-row--total">
                      <dt>Totale</dt>
                      <dd>{fmtEUR(selectedNotif.extra.pernotto + selectedNotif.extra.servizi)}</dd>
                    </div>
                  </dl>

                  <div className="notifiche__detail-actions">
                    <button
                      type="button"
                      className="sib-btn sib-btn--primary"
                      onClick={() => { /* TODO: hook to gestione prenotazione extra */ }}
                    >
                      Gestione della prenotazione extra
                    </button>
                    <button
                      type="button"
                      className="sib-btn sib-btn--danger"
                      onClick={() => deleteNotif(selectedNotif.id, selectedNotif.title)}
                    >
                      <i className="fa-light fa-trash-can" aria-hidden="true" /> Elimina
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <dl className="notifiche__detail-list">
                    <div className="notifiche__detail-list-row">
                      <dt>ID notifica</dt>
                      <dd>#{selectedNotif.id}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Tipologia</dt>
                      <dd>{sevLabel[selectedNotif.sev]}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Ricevuta il</dt>
                      <dd>{selectedNotif.date}{selectedNotif.time ? ` · ${selectedNotif.time}` : ''}</dd>
                    </div>
                    <div className="notifiche__detail-list-row">
                      <dt>Stato</dt>
                      <dd>{readSet.has(selectedNotif.id) ? 'Letta' : 'Non letta'}</dd>
                    </div>
                    {selectedNotif.ref && (
                      <div className="notifiche__detail-list-row">
                        <dt>Riferimento</dt>
                        <dd>{selectedNotif.ref}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="notifiche__detail-actions">
                    <button
                      type="button"
                      className="sib-btn sib-btn--secondary"
                      onClick={() => openChat(selectedNotif.id)}
                    >
                      <i className="fa-light fa-comments" aria-hidden="true" /> Apri chat
                    </button>
                    <button
                      type="button"
                      className="sib-btn sib-btn--danger"
                      onClick={() => deleteNotif(selectedNotif.id, selectedNotif.title)}
                    >
                      <i className="fa-light fa-trash-can" aria-hidden="true" /> Elimina
                    </button>
                  </div>
                </>
              )}
            </article>
          ) : (
            <div className="notifiche__detail-empty">
              <i className="fa-light fa-envelope-open notifiche__detail-empty-icon" aria-hidden="true" />
              <p className="notifiche__detail-empty-text">
                Seleziona una notifica per visualizzarne il dettaglio
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Turno settimanale pubblicato: visualizzazione digitale, senza download */}
      {(() => {
        const p = turnoVistaId ? pubblicazioniTurni.find(x => x.id === turnoVistaId) : null
        return (
          <Modal open={!!p} onClose={() => setTurnoVistaId(null)} title={p ? `Turno della settimana ${etichettaSettimana(p.lunedi)}` : ''} size="xl">
            {p && <TurnoSettimanale lunedi={p.lunedi} assegnazioni={p.assegnazioni} fasce={p.fasce} />}
          </Modal>
        )
      })()}

      {/* Storico visualizzazioni: chi ha già visto la notifica */}
      <Modal
        open={viewersId != null}
        onClose={() => setViewersId(null)}
        title="Storico visualizzazioni"
        size="lg"
      >
        {(() => {
          const notif = viewersId == null ? null : visibleNotifications.find(n => n.id === viewersId) ?? null
          if (!notif) return null
          const rows = viewersFor(notif)
          return (
            <div className="notifiche__viewers">
              <p className="notifiche__viewers-lead">
                Utenti destinatari della notifica <strong>«{notif.title}»</strong> e relativo stato di lettura.
              </p>
              <div className="sib-table-wrap notifiche__viewers-table">
                <table className="sib-table">
                  <thead>
                    <tr>
                      <th className="notifiche__viewers-col-user">Utente</th>
                      <th className="notifiche__viewers-col-read">Letta</th>
                      <th className="notifiche__viewers-col-note">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.name}>
                        <td>{r.name}</td>
                        <td className="notifiche__viewers-col-read">
                          <span className="notifiche__viewers-flag" data-read={r.letta}>
                            {r.letta ? 'Sì' : 'No'}
                          </span>
                        </td>
                        <td className="notifiche__viewers-col-note">
                          {r.note ? <TruncatedText text={r.note} className="notifiche__viewers-note" /> : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })()}
      </Modal>
    </div>
  )
}

/** Dettaglio di una timbratura che non coincide col turno: confronto e messaggio al dipendente. */
function DettaglioTimbratura({ x, navigate }: { x: Discrepanza; navigate: (p: string) => void }) {
  const giorno = new Date(`${x.iso}T00:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
  const fascia = x.turno ? FASCIA_TURNO[x.turno.fascia] : null
  return (
    <>
      <p className="notifiche__detail-lead">{x.testoHr}</p>
      <dl className="notifiche__detail-list">
        <div className="notifiche__detail-list-row"><dt>Dipendente</dt><dd>{x.dip.nome} {x.dip.cognome} · {x.dip.reparto}</dd></div>
        <div className="notifiche__detail-list-row"><dt>Giorno</dt><dd>{giorno}</dd></div>
        <div className="notifiche__detail-list-row"><dt>Discrepanza</dt><dd>{x.tipi.map((t) => ETICHETTA_DISCREPANZA[t]).join(' · ')}</dd></div>
        <div className="notifiche__detail-list-row">
          <dt>Turno previsto</dt>
          <dd>{x.turno && fascia ? `${fascia.nome} ${x.turno.orario.inizio}–${x.turno.orario.fine}${x.strutturaTurno ? ` · ${x.strutturaTurno}` : ''}` : `Nessuno (${x.motivo ?? 'riposo'})`}</dd>
        </div>
        <div className="notifiche__detail-list-row">
          <dt>Timbratura</dt>
          <dd>{x.timbratura
            ? `Entrata ${minToHHMM(x.timbratura.min)}${x.fasciaTimbratura && x.fasciaTimbratura !== x.turno?.fascia ? ` (${FASCIA_TURNO[x.fasciaTimbratura].nome.toLowerCase()})` : ''}${x.strutturaTimbratura ? ` · ${x.strutturaTimbratura}` : ''} · ${x.timbratura.postazione}`
            : 'Nessuna entrata'}</dd>
        </div>
      </dl>
      {useRegoleTimbraturaStore.getState().regole.avvisaDipendente && (
        <blockquote className="notifiche__detail-msg">
          <span className="notifiche__detail-msg-head"><i className="fa-solid fa-mobile-screen" aria-hidden="true" />Inviato a {x.dip.nome} nell'App Op!</span>
          {x.testoDipendente}
        </blockquote>
      )}
      <div className="notifiche__detail-actions">
        <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('turni-personale')}>
          <i className="fa-light fa-calendar-week" aria-hidden="true" /> Apri Turni del personale
        </button>
        <button type="button" className="sib-btn sib-btn--primary" onClick={() => navigate('hr-timbrature')}>
          <i className="fa-light fa-fingerprint" aria-hidden="true" /> Apri Timbrature
        </button>
      </div>
    </>
  )
}
