import React, { useState, useRef, useEffect } from 'react'
import T from '../core/tokens'
import Ico from '../core/icons/Ico'
import { useChatStore } from '../store/useChatStore'
import { useNotifPrefsStore } from '../store/useNotifPrefsStore'
import { useTurniPersonaleStore, etichettaSettimana, suggerimentiPerCadenza } from '../store/useTurniPersonaleStore'
import { useVccEmesseStore, useVccRows, vccScadute } from '../store/useVccEmesseStore'
import { usePreventiviSoggiornoStore } from '../store/usePreventiviSoggiornoStore'
import { useFbSenzaHotel } from '../modules/operation/FoodBeverage/useFbSenzaHotel'
import { useNotificheRistorazione } from './notificheRistorazione'
import { useAvvisiRitardoOggi, testoAvvisoRitardo } from '../modules/hr/_presenze/avvisiRitardo'
import { isoDi, minToHHMM } from '../modules/hr/_presenze/presenze.model'
import { testoNotificaHr, useDiscrepanzeTurni } from '../modules/hr/_presenze/coerenzaTurni'
import './notif.sass'

// ── Tipi ─────────────────────────────────────────────────────────────────────
type Sev    = 'error' | 'warning' | 'info'
type Origin = 'platform' | 'tableau' | 'agora'

interface Notif {
  id:     number
  sev:    Sev
  origin: Origin
  title:  string
  text:   string
  ref:    string
  date:   string
  read:   boolean
  // Pagina report da aprire con il pulsante "Visualizza report" (se presente).
  reportPage?: string
  /** Etichetta del pulsante che apre `reportPage` (default "Visualizza report"). */
  reportLabel?: string
  /** Pagamento di un preventivo di soggiorno: letta si salva nello store. */
  pagamento?: { preventivo: string; tentativo: string }
}

// ── Dati mock ─────────────────────────────────────────────────────────────────
const INIT_DATA: Notif[] = [
  { id:100, sev:'info',    origin:'platform', title:'Report Pickup disponibile',           text:'Il report Pickup settimanale è pronto da consultare.',                          ref:'',           date:'Oggi 15:10',  read:false, reportPage:'report-pickup' },
  { id:104, sev:'info',    origin:'platform', title:'Report City Tax disponibile',          text:'Il report settimanale della tassa di soggiorno (struttura per struttura) è pronto da consultare.', ref:'', date:'Oggi 09:00', read:false, reportPage:'report-city-tax' },
  { id:101, sev:'warning', origin:'platform', title:'Segnalazione presa in carico',         text:'',                                                                              ref:'',           date:'Oggi 14:32',  read:false },
  { id:102, sev:'info',    origin:'tableau',  title:'Richiesta extra da Tableau',           text:'Nuova richiesta extra da Tableau: Sibylla.',                                    ref:'',           date:'Oggi 12:08',  read:false },
  { id:103, sev:'info',    origin:'agora',    title:'Nuova prenotazione da Agora',          text:'Ricevuta prenotazione 2026/014510 dal canale Agora.',                           ref:'ID: 014510', date:'Oggi 11:42',  read:false },
  { id:1,   sev:'error',   origin:'tableau',  title:'Annullamento prenotazione da Tableau', text:'Il tour-operator Tour Operator Test ha annullato la prenotazione 2026/014505.', ref:'',           date:'26 Mar 12:31', read:true },
  { id:2,   sev:'warning', origin:'platform', title:'Segnalazione presa in carico',         text:'',                                                                              ref:'',           date:'17 Mar 15:53', read:true },
  { id:3,   sev:'info',    origin:'tableau',  title:'Richiesta extra da Tableau',           text:'Nuova richiesta extra da Tableau: Tour Operator Test.',                         ref:'ID: 014474', date:'19 Feb 09:15', read:true },
  { id:4,   sev:'warning', origin:'tableau',  title:'Richiesta extra',                      text:'La prenotazione 2026014463 è passata in Extra a...',                            ref:'',           date:'19 Feb 09:14', read:true },
]

// ── Helpers ───────────────────────────────────────────────────────────────────
// Il colore primario della notifica (icona, badge, accenti) deriva dall'origine
// della richiesta: Platform → blu, Tableau → verde, Agora → grigio ardesia (#708090).
const ORIGIN_CONFIG: Record<Origin, { bg: string; color: string; label: string }> = {
  platform: { bg: '#E8EEF4', color: '#204769', label: 'Platform' },
  tableau:  { bg: '#E6F2EC', color: '#206953', label: 'Tableau'  },
  agora:    { bg: '#EEF1F3', color: '#708090', label: 'Agora'    },
}

const SEV_LABEL: Record<Sev, string> = {
  error:   'Errore',
  warning: 'Avviso',
  info:    'Info',
}

type TabFilter = 'all' | 'unread' | 'platform' | 'tableau' | 'agora'

export default function NotifMenu({ navigate }: { navigate: (p: string) => void }) {
  const [open,    setOpen]    = useState(false)
  const [tab,     setTab]     = useState<TabFilter>('all')
  const [notifs,  setNotifs]  = useState<Notif[]>(INIT_DATA)
  const ref = useRef<HTMLDivElement>(null)
  const selectChatFromNotif = useChatStore(s => s.selectFromNotif)
  // Le notifiche-report compaiono solo se l'opzione è attiva nel Configuratore notifiche.
  const reportPickupOn = useNotifPrefsStore(s => s.reportPickup)
  const reportCityTaxOn = useNotifPrefsStore(s => s.reportCityTax)

  // Escludi le notifiche-report disabilitate dal configuratore.
  const visibiliStatiche = notifs.filter(n => !n.reportPage
    || (n.reportPage === 'report-pickup' && reportPickupOn)
    || (n.reportPage === 'report-city-tax' && reportCityTaxOn))

  // Casistiche VCC scadute (incassate prima del check-in, delta da lavorare).
  const vccScaduteN = vccScadute(useVccRows()).length
  const notificaVccOn = useVccEmesseStore(s => s.notificaScadute)
  const [vccLetta, setVccLetta] = useState(false)
  const VCC_ID = 900
  const visibili: Notif[] = notificaVccOn && vccScaduteN > 0
    ? [{
        id: VCC_ID, sev: 'warning', origin: 'platform',
        title: 'VCC incassate: casistiche scadute',
        text: vccScaduteN === 1
          ? '1 VCC incassata prima del check-in ha un delta importi da lavorare con data in già passata.'
          : `${vccScaduteN} VCC incassate prima del check-in hanno un delta importi da lavorare con data in già passata.`,
        ref: '', date: 'Oggi 09:00', read: vccLetta, reportPage: 'pa-vcc-emesse',
      }, ...visibiliStatiche]
    : visibiliStatiche

  // Esiti dei pagamenti con carta dei preventivi di soggiorno (autorizzati / rifiutati).
  const preventivi = usePreventiviSoggiornoStore(s => s.preventivi)
  const segnaPagamentoLetto = usePreventiviSoggiornoStore(s => s.segnaPagamentoLetto)
  const eurN = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
  const pagamenti: Notif[] = preventivi
    .flatMap(p => (p.pagamenti ?? []).map(t => ({ p, t })))
    .sort((a, b) => b.t.il.localeCompare(a.t.il))
    .slice(0, 20)
    .map(({ p, t }, i) => {
      const ok = t.esito === 'autorizzato'
      const d = new Date(t.il)
      return {
        id: 5000 + i, sev: ok ? 'info' : 'error', origin: 'platform',
        title: ok ? 'Pagamento autorizzato' : 'Pagamento rifiutato',
        text: ok
          ? `${p.cliente || 'Il cliente'} ha pagato ${eurN(t.importo)} con ${t.circuito} •••• ${t.ultime4}: prenotazione confermata.`
          : `${eurN(t.importo)} di ${p.cliente || 'un cliente'} con ${t.circuito} •••• ${t.ultime4}: ${t.motivo}.`,
        ref: `Preventivo ${p.codice}`,
        date: d.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
        read: !!t.letta, reportPage: `crea-preventivo:${p.id}`, reportLabel: 'Apri il preventivo',
        pagamento: { preventivo: p.id, tentativo: t.id },
      } as Notif
    })
  // Turni del personale: ultimo suggerimento di Sibylla e ultimo turno pubblicato
  // (il dettaglio, con Scarica PDF e Visualizza turno, è nel Centro notifiche).
  const turniOn = useNotifPrefsStore(s => s.turniPersonale)
  const turniCadenza = useNotifPrefsStore(s => s.turniCadenza)
  const ultimaPubbl = useTurniPersonaleStore(s => s.pubblicazioni[0])
  const [turniLetti, setTurniLetti] = useState<Set<number>>(new Set())
  const sugg = turniOn ? suggerimentiPerCadenza(turniCadenza)[0] : undefined
  const turniNotifs: Notif[] = [
    ...(sugg ? [{
      id: 6000, sev: 'info' as Sev, origin: 'platform' as Origin,
      title: 'Suggerimento turni del personale',
      text: `Sibylla ha preparato il turno della settimana ${etichettaSettimana(sugg.lunedi)} su occupazione e richieste di assenza.`,
      ref: '', date: sugg.giorniFa === 0 ? 'Oggi 08:00' : `${sugg.giorniFa} gg fa`, read: turniLetti.has(6000),
      reportPage: 'centro-notifiche', reportLabel: 'Apri nel Centro notifiche',
    }] : []),
    ...(ultimaPubbl ? [{
      id: 6001, sev: 'info' as Sev, origin: 'platform' as Origin,
      title: 'Turno settimanale pubblicato',
      text: `È disponibile il turno della settimana ${etichettaSettimana(ultimaPubbl.lunedi)}.`,
      ref: '', date: new Date(ultimaPubbl.at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
      read: turniLetti.has(6001), reportPage: 'centro-notifiche', reportLabel: 'Apri nel Centro notifiche',
    }] : []),
  ]
  // Avvisi di ritardo dei dipendenti dall'App Op! → al responsabile HR.
  const ritardoOn = useNotifPrefsStore(s => s.avvisiRitardo)
  const avvisiRitardo = useAvvisiRitardoOggi()
  const [ritardiLetti, setRitardiLetti] = useState<Set<number>>(new Set())
  const ritardoNotifs: Notif[] = !ritardoOn ? [] : avvisiRitardo.map((a, i) => ({
    id: 6100 + i, sev: 'warning' as Sev, origin: 'platform' as Origin,
    title: 'Avviso di ritardo',
    text: testoAvvisoRitardo(a),
    ref: `Responsabile HR · ${a.dip.reparto}`, date: `Oggi ${minToHHMM(a.avvisatoAlle)}`, read: ritardiLetti.has(6100 + i),
    reportPage: 'hr-timbrature', reportLabel: 'Apri Timbrature',
  }))
  // Timbrature di oggi che non coincidono col turno → sempre all'ufficio del personale.
  const discrepanze = useDiscrepanzeTurni(1)
  const [timbrLette, setTimbrLette] = useState<Set<string>>(new Set())
  const timbrNotifs: Notif[] = discrepanze.filter(x => x.iso === isoDi(new Date())).map((x, i) => ({
    id: 6200 + i, sev: (x.tipi.includes('struttura') || x.tipi.includes('mancata') ? 'error' : 'warning') as Sev, origin: 'platform' as Origin,
    title: x.titolo,
    text: testoNotificaHr(x, false),
    ref: `Ufficio del personale · ${x.dip.reparto}`, date: `Oggi ${minToHHMM(x.alle)}`, read: timbrLette.has(x.id),
    reportPage: 'hr-timbrature', reportLabel: 'Apri Timbrature',
  }))
  // Utenza stand alone (sola ristorazione): la campanella parla del ristorante, non dell'hotel.
  const standalone = useFbSenzaHotel()
  const ristorazione = useNotificheRistorazione(standalone)
  const [ristLette, setRistLette] = useState<Set<number>>(new Set())
  const ristNotifs: Notif[] = ristorazione.map(n => ({
    id: n.id, sev: n.sev, origin: 'platform', title: n.title, text: n.text, ref: n.ref, date: n.date,
    read: ristLette.has(n.id), reportPage: n.page, reportLabel: n.label,
  }))
  const tutte = standalone ? ristNotifs : [...timbrNotifs, ...ritardoNotifs, ...turniNotifs, ...pagamenti, ...visibili]

  const unreadCount = tutte.filter(n => !n.read).length

  // Chiudi cliccando fuori
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const markAllRead = () => {
    setVccLetta(true); setTurniLetti(new Set([6000, 6001])); setRitardiLetti(new Set(ritardoNotifs.map(n => n.id))); setTimbrLette(new Set(discrepanze.map(x => x.id))); setRistLette(new Set(ristNotifs.map(n => n.id))); setNotifs(prev => prev.map(n => ({ ...n, read: true })))
    pagamenti.forEach(n => n.pagamento && segnaPagamentoLetto(n.pagamento.preventivo, n.pagamento.tentativo))
  }
  const markRead    = (id: number) => {
    if (id === VCC_ID) setVccLetta(true)
    if (id === 6000 || id === 6001) setTurniLetti(prev => new Set(prev).add(id))
    if (ritardoNotifs.some(n => n.id === id)) setRitardiLetti(prev => new Set(prev).add(id))
    const tb = timbrNotifs.findIndex(n => n.id === id)
    if (tb >= 0) setTimbrLette(prev => new Set(prev).add(discrepanze.filter(x => x.iso === isoDi(new Date()))[tb].id))
    if (ristNotifs.some(n => n.id === id)) setRistLette(prev => new Set(prev).add(id))
    const pg = pagamenti.find(n => n.id === id)?.pagamento
    if (pg) segnaPagamentoLetto(pg.preventivo, pg.tentativo)
    setNotifs(prev => prev.map(n => n.id === id ? { ...n, read: true } : n))
  }

  const filtered = tutte.filter(n => {
    if (tab === 'unread')   return !n.read
    if (tab === 'platform') return n.origin === 'platform'
    if (tab === 'tableau')  return n.origin === 'tableau'
    if (tab === 'agora')    return n.origin === 'agora'
    return true
  })

  const TABS: { id: TabFilter; label: string }[] = [
    { id: 'all',    label: 'Tutte' },
    { id: 'unread', label: `Non lette${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
  ]

  return (
    <div ref={ref} className="notif-trigger">

      {/* ── Bottone campanella ── */}
      <button
        className={`notif-trigger__btn ${open ? 'notif-trigger__btn--active' : ''}`}
        onClick={() => setOpen(v => !v)}
      >
        <Ico n="bell" s={19} c="rgba(255,255,255,0.85)" />
      </button>

      {/* Badge contatore — posizionato sotto l'icona, non sopra */}
      {unreadCount > 0 && (
        <span className="notif-trigger__badge">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}

      {/* ── Dropdown ── */}
      {open && (
        <div className="notif-panel">

          {/* Header */}
          <div className="notif-header">
            <div className="notif-header__left">
              <h3 className="notif-header__title">Notifiche</h3>
              {unreadCount > 0 && (
                <span className="notif-header__unread">{unreadCount} nuove</span>
              )}
            </div>
            <div className="notif-header__actions">
              {unreadCount > 0 && (
                <button className="notif-header__mark-btn" onClick={markAllRead}>
                  Segna tutte lette
                </button>
              )}
              <button className="notif-header__close" onClick={() => setOpen(false)}>
                <Ico n="x" s={15} c={T.textDisabled} />
              </button>
            </div>
          </div>

          {/* Tabs filtro */}
          <div className="notif-tabs">
            {TABS.map(t => (
              <button
                key={t.id}
                className={`notif-tabs__tab ${tab === t.id ? 'notif-tabs__tab--active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Lista */}
          <div className="notif-list">
            {filtered.length === 0 ? (
              <div className="notif-empty">
                <Ico n="bell" s={28} c={T.textDisabled} />
                <p className="notif-empty__text">Nessuna notifica</p>
              </div>
            ) : filtered.map(n => {
              const cfg = ORIGIN_CONFIG[n.origin]
              return (
                <div
                  key={n.id}
                  className={`notif-item ${!n.read ? 'notif-item--unread' : ''}`}
                  onClick={() => markRead(n.id)}
                >
                  {!n.read && (
                    <div className="notif-item__dot" style={{ background: cfg.color }} />
                  )}
                  <div className="notif-item__icon-wrap">
                    <Ico n="bell" s={24} c={cfg.color} />
                  </div>
                  <div className="notif-item__body">
                    <div className="notif-item__top">
                      <span className="notif-item__title" style={{ color: cfg.color }}>
                        {n.title}
                      </span>
                      <div className="notif-item__meta">
                        <span className="notif-item__date">{n.date}</span>
                        <span className="notif-item__id">ID #{n.id}</span>
                        {!standalone && <button
                          type="button"
                          className="notif-item__chat-btn"
                          title={`Apri chat (${cfg.label})`}
                          aria-label="Apri chat con il mittente"
                          style={{ color: cfg.color }}
                          onClick={e => {
                            e.stopPropagation()
                            selectChatFromNotif(n.id)
                            navigate('chat')
                            setOpen(false)
                          }}
                        >
                          <i className="fa-light fa-comments" aria-hidden="true" />
                        </button>}
                      </div>
                    </div>
                    {n.ref && <div className="notif-item__ref">{n.ref}</div>}
                    {n.text && <p className="notif-item__text">{n.text}</p>}
                    {n.reportPage && (
                      <button
                        type="button"
                        className="notif-item__report-btn"
                        onClick={e => {
                          e.stopPropagation()
                          markRead(n.id)
                          navigate(n.reportPage!)
                          setOpen(false)
                        }}
                      >
                        <i className={`fa-light ${n.pagamento ? 'fa-file-invoice' : standalone ? 'fa-arrow-right' : 'fa-chart-column'}`} aria-hidden="true" /> {n.reportLabel ?? 'Visualizza report'}
                      </button>
                    )}
                    <div className="notif-item__badges">
                      <span
                        className="notif-item__origin-badge"
                        style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}33` }}
                      >
                        {cfg.label}
                      </span>
                      <span className="notif-item__sev-badge">
                        {SEV_LABEL[n.sev]}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Footer */}
          <div className="notif-footer">
            <button
              className="notif-footer__btn"
              onClick={() => { setOpen(false); navigate('centro-notifiche') }}
            >
              Vai al centro notifiche →
            </button>
          </div>

        </div>
      )}
    </div>
  )
}
