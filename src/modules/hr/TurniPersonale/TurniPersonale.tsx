import React, { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import PageHead from '../../../core/components/PageHead'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import VistaSwitch from '../../../core/components/VistaSwitch'
import { InputField, RadioGroup, SelectField, ToggleSwitch } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { useStrutturaPagina } from '../../../hooks/useStrutturaCorrente'
import { DIPENDENTI_HR, REPARTI_HR, isoOf, useHrGestioneStore, type Reparto } from '../../../store/useHrGestioneStore'
import {
  FASCE, FASCIA_INFO, GIORNI_BREVI, GIORNI_LUNGHI, RIPOSO_MINIMO,
  addGiorni, assenzaDi, bloccaTurno, chiaveTurno, contrattoDi, etichettaSettimana, fabbisognoFascia,
  giornoMese, livelloCarico, lunediDi, occupazione, oreFascia, prossimoInvio, riposoTra, suggerisciTurni,
  useTurniPersonaleStore, type Fascia, type InvioTurni, type OrariFasce, type SuggerimentoTurni, type VistaTurni,
  TIPI_REGOLA, descriviRegola, suMisuraCompleta, esclusaDallaStruttura, violazioniRegole, strutturaTurno, sedeAbituale, turnoDi, type RegolaTurno, type TipoRegola, type Violazione,
} from '../../../store/useTurniPersonaleStore'
import { festivitaNazionale, MESI_LUNGHI, repartoIcon } from '../_presenze/presenze.model'
import Pagination from '../../../core/components/Pagination'
import './TurniPersonale.sass'

const PER_PAGINA = 10

/**
 * Turni del personale — HR › Gestione delle presenze.
 * Calendario dei turni per reparto, in tre ampiezze (settimana, mese,
 * trimestre). Ogni turno è una fascia: mattina, pomeriggio o notte, con orari
 * propri per reparto. Si scelgono la fascia (pennello) e si «dipingono» le
 * caselle persona × giorno, anche trascinando; la gomma toglie il turno.
 * Controlli dal vivo: assenze da Richieste, 11 h di riposo tra due turni,
 * copertura di ogni fascia sul fabbisogno del giorno (occupazione).
 * L'invio al personale resta settimanale: giorno e ora si scelgono in
 * «Imposta invio», e ogni settimana si può pubblicare anche a mano.
 */

type Pennello = Fascia | 'gomma'
type StatoSett = 'pubblicata' | 'da-ripubblicare' | 'bozza' | 'vuota'

const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
const SIGLA_ASS: Record<string, string> = { Ferie: 'FER', ROL: 'ROL', Permesso: 'PER', Malattia: 'MAL' }
const ORE = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const OPZ_ORE = [...ORE, '24:00'].map(o => ({ value: o, label: o }))
const VISTE = [
  { value: 'settimana' as VistaTurni, label: 'Settimana', icon: 'fa-calendar-week', hint: 'Dettaglio con orari' },
  { value: 'mese' as VistaTurni, label: 'Mese', icon: 'fa-calendar-days', hint: 'Tutti i giorni' },
  { value: 'trimestre' as VistaTurni, label: 'Trimestre', icon: 'fa-calendar-range', hint: 'Copertura a colpo d’occhio' },
]

const dataDa = (iso: string) => new Date(`${iso}T12:00:00`)
const dow = (iso: string) => (dataDa(iso).getDay() + 6) % 7
const hh = (o: { inizio: string; fine: string }) => `${o.inizio.replace(':00', '')}–${o.fine.replace(':00', '')}`
const fmtQuando = (d: Date) => `${GIORNI_LUNGHI[(d.getDay() + 6) % 7].toLowerCase()} ${d.getDate()} ${MESI_BREVI[d.getMonth()]} alle ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const fmtAt = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` }

/** Giorni del periodo visualizzato. */
function periodo(vista: VistaTurni, rif: string) {
  const d = dataDa(rif)
  if (vista === 'settimana') return Array.from({ length: 7 }, (_, i) => addGiorni(lunediDi(rif), i))
  const m0 = vista === 'mese' ? d.getMonth() : Math.floor(d.getMonth() / 3) * 3
  const mesi = vista === 'mese' ? 1 : 3
  const out: string[] = []
  for (let x = new Date(d.getFullYear(), m0, 1, 12); x < new Date(d.getFullYear(), m0 + mesi, 1, 12); x.setDate(x.getDate() + 1)) out.push(isoOf(x))
  return out
}
function etichettaPeriodo(vista: VistaTurni, rif: string) {
  const d = dataDa(rif)
  if (vista === 'settimana') return etichettaSettimana(lunediDi(rif))
  if (vista === 'mese') return `${MESI_LUNGHI[d.getMonth()]} ${d.getFullYear()}`
  const q = Math.floor(d.getMonth() / 3)
  return `${MESI_LUNGHI[q * 3]} – ${MESI_LUNGHI[q * 3 + 2]} ${d.getFullYear()}`
}
function spostaPeriodo(vista: VistaTurni, rif: string, dir: number) {
  if (vista === 'settimana') return addGiorni(rif, 7 * dir)
  const d = dataDa(rif)
  return isoOf(new Date(d.getFullYear(), d.getMonth() + dir * (vista === 'mese' ? 1 : 3), 1, 12))
}

export default function TurniPersonale({ navigate }: { navigate: (p: string) => void }) {
  const richieste = useHrGestioneStore(s => s.richieste)
  const st = useTurniPersonaleStore()
  const { assegnazioni, fasce, orari, invio, vista, settimane, focusLunedi, imposta, svuota, applicaSuggerimenti, pubblica, setFocus, setOrari, setInvio, setVista, regole, salvaRegola, eliminaRegola } = st
  const confirm = useConfirmStore(s => s.confirm)
  const [struttura, setStruttura, opzioniStrutture, elencoStrutture] = useStrutturaPagina()

  const oggi = isoOf(new Date())
  const [rif, setRif] = useState(() => focusLunedi ?? oggi)
  useEffect(() => { if (focusLunedi) { setRif(focusLunedi); setVista('settimana'); setFocus(null) } }, [focusLunedi, setFocus, setVista])

  const [reparto, setReparto] = useState<Reparto | ''>('')
  const [pennello, setPennello] = useState<Pennello>('M')
  // Struttura in cui il pennello assegna il turno: parte da quella della pagina, chi crea i turni la cambia.
  const [sedePennello, setSedePennello] = useState(struttura)
  useEffect(() => { setSedePennello(struttura) }, [struttura])
  const [suggeriti, setSuggeriti] = useState<SuggerimentoTurni[] | null>(null)
  const [modOrari, setModOrari] = useState(false)
  const [modInvio, setModInvio] = useState(false)
  const [modRegole, setModRegole] = useState<{ dipendenteId?: number; crea?: boolean } | null>(null)

  const giorni = useMemo(() => periodo(vista, rif), [vista, rif])
  const settimanePeriodo = useMemo(() => Array.from(new Set(giorni.map(lunediDi))), [giorni])
  const reparti = (reparto ? [reparto] : REPARTI_HR) as Reparto[]

  // Paginazione della griglia: 10 persone per pagina; il reparto compare se ha persone nella pagina
  // (la copertura del reparto resta calcolata su tutto il personale).
  const [pagina, setPagina] = useState(1)
  useEffect(() => { setPagina(1) }, [reparto])
  const personale = reparti.flatMap(rep => DIPENDENTI_HR.filter(d => d.reparto === rep))
  const pagine = Math.max(1, Math.ceil(personale.length / PER_PAGINA))
  const paginaCorr = Math.min(pagina, pagine)
  const inPagina = new Set(personale.slice((paginaCorr - 1) * PER_PAGINA, paginaCorr * PER_PAGINA).map(d => d.id))

  const fasciaDi = (iso: string, id: number): Fascia | null =>
    (assegnazioni[iso] ?? []).includes(id) ? (fasce[chiaveTurno(iso, id)] ?? 'M') : null
  /** Struttura del turno: quella scelta all'assegnazione, altrimenti l'abituale. */
  const sedeDi = (iso: string, id: number) => st.sedi?.[chiaveTurno(iso, id)] ?? sedeAbituale(id, elencoStrutture)

  /** Ore di riposo sotto il minimo rispetto al turno del giorno prima. */
  const riposoCorto = (iso: string, id: number, f: Fascia) => {
    const ieri = fasciaDi(addGiorni(iso, -1), id)
    if (!ieri) return null
    const rep = DIPENDENTI_HR.find(d => d.id === id)!.reparto as Reparto
    const ore = riposoTra(orari[rep][ieri], orari[rep][f])
    return ore < RIPOSO_MINIMO ? { ore, ieri } : null
  }
  /** Regole del personale infrante dal turno (persona, giorno, fascia). */
  const ctxRegole = {
    struttura,
    fasciaDi: (iso: string, id: number) => fasciaDi(iso, id),
    turniSettimana: (iso: string, id: number) => Array.from({ length: 7 }, (_, i) => addGiorni(lunediDi(iso), i)).filter(g => fasciaDi(g, id)).length,
  }
  const violazioni = (iso: string, id: number, f: Fascia): Violazione[] => violazioniRegole(regole, id, iso, f, ctxRegole)
  const coperti = (iso: string, rep: Reparto, f: Fascia) =>
    (assegnazioni[iso] ?? []).filter(id => DIPENDENTI_HR.find(d => d.id === id)?.reparto === rep && fasciaDi(iso, id) === f).length

  const statoSett = (l: string): StatoSett => {
    const s = settimane[l]
    const vuota = Array.from({ length: 7 }, (_, i) => addGiorni(l, i)).every(g => !(assegnazioni[g] ?? []).length)
    if (s?.pubblicataAt) return s.daRipubblicare ? 'da-ripubblicare' : 'pubblicata'
    return vuota ? 'vuota' : 'bozza'
  }

  // ── Pennello: clic o trascinamento sulle caselle ──
  const tratto = useRef<{ modo: 'dipingi' | 'togli'; avvisi: Set<string> } | null>(null)
  useEffect(() => {
    const fine = () => { tratto.current = null; document.body.classList.remove('tpe-painting') }
    window.addEventListener('mouseup', fine)
    return () => window.removeEventListener('mouseup', fine)
  }, [])
  const avvisa = (k: string, msg: string) => {
    if (tratto.current?.avvisi.has(k)) return
    tratto.current?.avvisi.add(k)
    toast.warning(msg, 'Turni del personale')
  }
  const applica = (iso: string, id: number) => {
    const t = tratto.current
    if (!t) return
    const d = DIPENDENTI_HR.find(x => x.id === id)!
    const rep = d.reparto as Reparto
    if (t.modo === 'togli' || pennello === 'gomma') { if (fasciaDi(iso, id)) imposta(iso, id, null); return }
    const a = assenzaDi(richieste, id, iso)
    if (bloccaTurno(a)) { avvisa(`a${id}${iso}`, `${d.nome} ${d.cognome} è in ${a!.tipo.toLowerCase()} il ${giornoMese(iso)}.`); return }
    if (!orari[rep][pennello].attiva) { avvisa(`f${rep}`, `${rep} non ha il turno di ${FASCIA_INFO[pennello].nome.toLowerCase()}: attivalo in «Orari per reparto».`); return }
    if (fasciaDi(iso, id) === pennello && (!sedePennello || sedeDi(iso, id) === sedePennello)) return
    const giaInTurno = !!fasciaDi(iso, id)
    const vs = violazioniRegole(regole, id, iso, pennello, { ...ctxRegole, struttura: sedePennello || struttura, turniSettimana: (i, x) => ctxRegole.turniSettimana(i, x) + (giaInTurno ? 0 : 1) })
    const obbligo = vs.find(v => v.forza === 'obbligo')
    if (obbligo) { avvisa(`o${obbligo.regola.id}${iso}`, `Regola: ${obbligo.testo}.`); return }
    imposta(iso, id, pennello, sedePennello || struttura)
    vs.forEach(v => avvisa(`p${v.regola.id}${iso}`, `Preferenza non rispettata: ${v.testo}.`))
    const r = riposoCorto(iso, id, pennello)
    if (r) avvisa(`r${id}${iso}`, `${d.nome} ${d.cognome}: solo ${r.ore} h di riposo dopo il turno di ${FASCIA_INFO[r.ieri].nome.toLowerCase()} del giorno prima.`)
  }
  const inizia = (e: React.MouseEvent, iso: string, id: number) => {
    if (e.button !== 0) return
    e.preventDefault()
    // Stessa fascia nella stessa struttura: il tratto toglie; in un'altra struttura la sposta.
    const giaUguale = pennello !== 'gomma' && fasciaDi(iso, id) === pennello && (!sedePennello || sedeDi(iso, id) === sedePennello)
    tratto.current = { modo: pennello === 'gomma' || giaUguale ? 'togli' : 'dipingi', avvisi: new Set() }
    document.body.classList.add('tpe-painting')
    applica(iso, id)
  }

  // ── Azioni ──
  const apriSuggerimento = () => setSuggeriti(settimanePeriodo.map(l => suggerisciTurni(l, richieste, regole, struttura)))
  const confermaSuggerimento = () => {
    if (!suggeriti) return
    applicaSuggerimenti(suggeriti, struttura)
    toast.success(suggeriti.length === 1
      ? `Turni della settimana ${etichettaSettimana(suggeriti[0].lunedi)} proposti da Sibylla: rifiniscili col pennello.`
      : `${suggeriti.length} settimane proposte da Sibylla: rifiniscile col pennello.`, 'Turni del personale')
    setSuggeriti(null)
  }
  const pubblicaSett = async (l: string) => {
    if (statoSett(l) === 'vuota') { toast.warning('La settimana non ha turni da inviare.', 'Turni del personale'); return }
    const ok = await confirm({
      title: 'Invia il turno',
      message: <>Il turno della settimana <strong>{etichettaSettimana(l)}</strong> arriva subito ai dipendenti nel Centro notifiche e nell'App Op!, con mattine, pomeriggi e notti di ciascuno.</>,
      confirmLabel: 'Invia ora', danger: false,
    })
    if (!ok) return
    const p = pubblica(l)
    toast.success(`Turno ${etichettaSettimana(l)} inviato a ${p.destinatari} dipendenti.`, 'Turni del personale')
  }
  const daInviare = settimanePeriodo.filter(l => ['bozza', 'da-ripubblicare'].includes(statoSett(l)))
  const pubblicaPeriodo = async () => {
    if (vista === 'settimana') { pubblicaSett(settimanePeriodo[0]); return }
    if (!daInviare.length) { toast.info('Tutte le settimane del periodo sono già state inviate.', 'Turni del personale'); return }
    const ok = await confirm({
      title: 'Invia le settimane in bozza',
      message: <>Invii ai dipendenti {daInviare.length === 1 ? 'la settimana' : `le ${daInviare.length} settimane`} <strong>{daInviare.map(etichettaSettimana).join(', ')}</strong>? Ogni settimana arriva come turno a sé.</>,
      confirmLabel: 'Invia', danger: false,
    })
    if (!ok) return
    const n = daInviare.map(l => pubblica(l).destinatari).reduce((a, b) => Math.max(a, b), 0)
    toast.success(`${daInviare.length} ${daInviare.length === 1 ? 'settimana inviata' : 'settimane inviate'} a ${n} dipendenti.`, 'Turni del personale')
  }
  const svuotaSett = async (l: string) => {
    const ok = await confirm({
      title: 'Svuota settimana',
      message: <>Togli tutti i turni della settimana <strong>{etichettaSettimana(l)}</strong>?{statoSett(l) !== 'bozza' && statoSett(l) !== 'vuota' && ' È già stata inviata: andrà inviata di nuovo.'}</>,
      confirmLabel: 'Svuota', danger: true,
    })
    if (ok) svuota(l)
  }

  // ── Riepilogo del periodo (in linea, sotto il calendario) ──
  const riepilogo = useMemo(() => {
    let turni = 0, scoperte = 0, corti = 0, regoleKo = 0
    const perFascia: Record<Fascia, number> = { M: 0, P: 0, N: 0 }
    for (const g of giorni) {
      for (const id of assegnazioni[g] ?? []) {
        const d = DIPENDENTI_HR.find(x => x.id === id)
        if (!d || !reparti.includes(d.reparto as Reparto)) continue
        const f = fasce[chiaveTurno(g, id)] ?? 'M'
        turni++; perFascia[f]++
        if (riposoCorto(g, id, f)) corti++
        if (violazioni(g, id, f).length) regoleKo++
      }
      // Le settimane ancora vuote non contano: non sono pianificate, non scoperte.
      if (statoSett(lunediDi(g)) === 'vuota') continue
      for (const r of reparti) for (const f of FASCE) if (coperti(g, r, f) < fabbisognoFascia(r, g, f, orari)) scoperte++
    }
    return { turni, perFascia, scoperte, corti, regoleKo }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giorni, assegnazioni, fasce, orari, reparto, regole, struttura])

  const prossimo = prossimoInvio(invio)
  const giorniAlProssimo = Math.round((prossimo.quando.getTime() - Date.now()) / 86400000)
  const nelPeriodo = giorni.includes(oggi)

  return (
    <div className="tpe">
      <PageHead
        title="Turni del personale"
        subtitle="Mattina, pomeriggio e notte per reparto: pianifica sul calendario, l'invio al personale è settimanale"
      />

      {/* ── Filtri, periodo, azioni ── */}
      <div className="tpe__bar">
        <SelectField name="struttura" label="Struttura" className="tpe__field tpe__field--struttura" value={struttura}
          onChange={e => setStruttura(e.target.value)} options={opzioniStrutture} />
        <SelectField name="reparto" label="Reparto" className="tpe__field" value={reparto}
          onChange={e => setReparto(e.target.value as Reparto | '')}
          options={[{ value: '', label: 'Tutti i reparti' }, ...REPARTI_HR.map(r => ({ value: r, label: r }))]} />
        <span className="tpe__spacer" aria-hidden="true" />
        <button type="button" className="sib-btn sib-btn--secondary" onClick={() => setModRegole({})}>
          <i className="fa-solid fa-scale-balanced" aria-hidden="true" /> Regole del personale ({regole.filter(r => r.attiva).length})
        </button>
        <button type="button" className="sib-btn sib-btn--secondary" onClick={apriSuggerimento}>
          <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> Suggerimento Sibylla
        </button>
        <button type="button" className="sib-btn sib-btn--primary" onClick={pubblicaPeriodo}>
          <i className="fa-solid fa-paper-plane" aria-hidden="true" />
          {vista === 'settimana' ? (statoSett(settimanePeriodo[0]) === 'da-ripubblicare' ? 'Invia di nuovo' : 'Invia settimana') : `Invia bozze${daInviare.length ? ` (${daInviare.length})` : ''}`}
        </button>
      </div>

      {/* ── Fasce del turno: pennello + giornata per reparto ── */}
      <section className="tpe-fasce" aria-label="Turni di mattina, pomeriggio e notte">
        <div className="tpe-fasce__brushes" role="radiogroup" aria-label="Pennello">
          {FASCE.map(f => {
            const attivi = reparti.filter(r => orari[r][f].attiva)
            const orariDiversi = new Set(attivi.map(r => hh(orari[r][f]))).size > 1
            return (
              <button key={f} type="button" role="radio" aria-checked={pennello === f}
                className={clsx('tpe-brush', `tpe-brush--${f}`, pennello === f && 'tpe-brush--on', !attivi.length && 'tpe-brush--off')}
                onClick={() => setPennello(f)}>
                <span className="tpe-brush__ico"><i className={`fa-solid ${FASCIA_INFO[f].icona}`} aria-hidden="true" /></span>
                <span className="tpe-brush__txt">
                  <span className="tpe-brush__nome">{FASCIA_INFO[f].nome}</span>
                  <span className="tpe-brush__ore">
                    {!attivi.length ? 'Non prevista' : orariDiversi ? `Orari per reparto (${attivi.length})` : `${orari[attivi[0]][f].inizio} – ${orari[attivi[0]][f].fine}`}
                  </span>
                </span>
                <span className="tpe-brush__key">{f}</span>
              </button>
            )
          })}
          <button type="button" role="radio" aria-checked={pennello === 'gomma'}
            className={clsx('tpe-brush tpe-brush--gomma', pennello === 'gomma' && 'tpe-brush--on')} onClick={() => setPennello('gomma')}>
            <span className="tpe-brush__ico"><i className="fa-solid fa-eraser" aria-hidden="true" /></span>
            <span className="tpe-brush__txt"><span className="tpe-brush__nome">Riposo</span><span className="tpe-brush__ore">Toglie il turno</span></span>
          </button>
          <div className="tpe-fasce__sede">
            <SelectField name="sede-pennello" label="Struttura del turno" className="tpe-fasce__sede-sel" value={sedePennello}
              onChange={e => setSedePennello(e.target.value)} options={opzioniStrutture} />
            <span className="tpe-fasce__sede-txt">
              <i className="fa-solid fa-hotel" aria-hidden="true" />
              I turni che disegni vanno in questa struttura; ripassa un turno con la stessa fascia per spostarlo qui.
            </span>
          </div>
          <p className="tpe-fasce__hint">
            <i className="fa-solid fa-paintbrush" aria-hidden="true" />
            Scegli la fascia e clicca o trascina sulle caselle; ripassando sulla stessa fascia la togli.
          </p>
          <div className="tpe-fasce__regole">
            <span className="tpe-fasce__regole-t"><i className="fa-solid fa-scale-balanced" aria-hidden="true" />Regole attive</span>
            {regole.filter(r => r.attiva && reparti.includes(DIPENDENTI_HR.find(d => d.id === r.dipendenteId)?.reparto as Reparto)).slice(0, 4).map((r, i) => (
              <span key={r.id} className={`tpe-fasce__regola tpe-fasce__regola--${r.forza}`} style={{ '--i': i } as React.CSSProperties}>
                <i className={`fa-solid ${r.forza === 'obbligo' ? 'fa-lock' : 'fa-heart'}`} aria-hidden="true" />
                <TruncatedText text={descriviRegola(r)} />
              </span>
            ))}
            <span className="tpe-fasce__regole-acts">
              <button type="button" className="tpe-fasce__regole-all" onClick={() => setModRegole({ crea: true })}>
                <i className="fa-solid fa-plus" aria-hidden="true" /> Crea regola
              </button>
              <button type="button" className="tpe-fasce__regole-all" onClick={() => setModRegole({})}>
                <i className="fa-solid fa-list-check" aria-hidden="true" /> Gestisci regole
              </button>
            </span>
          </div>
        </div>

        <div className="tpe-day">
          <div className="tpe-day__head">
            <span className="tpe-day__title">La giornata per reparto</span>
            <button type="button" className="tpe-day__edit" onClick={() => setModOrari(true)}>
              <i className="fa-solid fa-sliders" aria-hidden="true" /> Orari per reparto
            </button>
          </div>
          <div className="tpe-day__rows">
            {reparti.map((r, i) => (
              <div key={r} className={`tpe-day__row tpe-rep--${REPARTI_HR.indexOf(r)}`} style={{ '--i': i } as React.CSSProperties}>
                <span className="tpe-day__rep"><i className={`fa-solid ${repartoIcon(r)}`} aria-hidden="true" /><TruncatedText text={r} /></span>
                <Ribbon orari={orari[r]} />
              </div>
            ))}
            <div className="tpe-day__row tpe-day__row--scale" aria-hidden="true">
              <span />
              <span className="tpe-day__scale">{[0, 6, 12, 18, 24].map(h => <span key={h} style={{ '--h': h } as React.CSSProperties}>{h}</span>)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Invio settimanale ── */}
      <div className={clsx('tpe-invio', !invio.automatico && 'tpe-invio--off')}>
        <span className="tpe-invio__ico"><i className="fa-solid fa-paper-plane" aria-hidden="true" /></span>
        <span className="tpe-invio__txt">
          {invio.automatico ? (
            <>Invio automatico ogni <strong>{GIORNI_LUNGHI[invio.giorno].toLowerCase()} alle {invio.ora}</strong>: il prossimo, {fmtQuando(prossimo.quando)}
              {giorniAlProssimo <= 0 ? ' (oggi)' : giorniAlProssimo === 1 ? ' (domani)' : ` (tra ${giorniAlProssimo} giorni)`}, invia la settimana <strong>{etichettaSettimana(prossimo.lunedi)}</strong></>
          ) : (
            <>Invio automatico disattivato: le settimane si inviano a mano con <strong>Invia settimana</strong>. Giorno abituale: {GIORNI_LUNGHI[invio.giorno].toLowerCase()} alle {invio.ora}.</>
          )}
        </span>
        {invio.automatico && <BadgeStato stato={statoSett(prossimo.lunedi)} />}
        <button type="button" className="tpe-invio__btn" onClick={() => setModInvio(true)}>
          <i className="fa-solid fa-calendar-clock" aria-hidden="true" /> Imposta invio
        </button>
      </div>

      {/* ── Calendario: ampiezza e periodo ── */}
      <div className="tpe__calbar">
        <VistaSwitch value={vista} options={VISTE} onChange={setVista} ariaLabel="Ampiezza del calendario" />
        <div className="tpe__period">
          <span className="tpe__period-label">{VISTE.find(v => v.value === vista)!.label}</span>
          <div className="tpe__period-nav">
            <Tooltip text="Periodo precedente">
              <button type="button" className="tpe__nav-btn" onClick={() => setRif(spostaPeriodo(vista, rif, -1))} aria-label="Periodo precedente">
                <i className="fa-solid fa-chevron-left" aria-hidden="true" />
              </button>
            </Tooltip>
            <span key={`${vista}${giorni[0]}`} className="tpe__period-txt">{etichettaPeriodo(vista, rif)}</span>
            <Tooltip text="Periodo successivo">
              <button type="button" className="tpe__nav-btn" onClick={() => setRif(spostaPeriodo(vista, rif, 1))} aria-label="Periodo successivo">
                <i className="fa-solid fa-chevron-right" aria-hidden="true" />
              </button>
            </Tooltip>
            {!nelPeriodo && <button type="button" className="sib-btn sib-btn--ghost tpe__today" onClick={() => setRif(oggi)}>Oggi</button>}
          </div>
        </div>
        <span className="tpe__spacer" aria-hidden="true" />
        <button type="button" className="sib-btn sib-btn--secondary tpe__calbar-btn" onClick={() => navigate('hr-piano-ferie')}>
          <i className="fa-solid fa-umbrella-beach" aria-hidden="true" /> Piano ferie
        </button>
      </div>

      {/* ── Legenda dei colori dei reparti ── */}
      <div className="tpe__replegend" aria-label="Colori dei reparti">
        <span className="tpe__replegend-t">Reparti</span>
        {reparti.map(r => (
          <span key={r} className={`tpe__replegend-i tpe-rep--${REPARTI_HR.indexOf(r)}`}>
            <span className="tpe__replegend-dot" aria-hidden="true" />
            <i className={`fa-solid ${repartoIcon(r)}`} aria-hidden="true" />{r}
          </span>
        ))}
      </div>

      {/* ── Calendario ── */}
      <div key={vista} className="tpe-cal">
        {vista === 'trimestre' ? (
          <Trimestre giorni={giorni} oggi={oggi} reparti={reparti} orari={orari} coperti={coperti} statoSett={statoSett}
            onApri={iso => { setRif(iso); setVista('settimana') }} />
        ) : (
          <div className={clsx('tpe-grid', vista === 'mese' && 'tpe-grid--mese')}>
            <table className="tpe-grid__table">
              <colgroup>
                <col className="tpe-grid__c-dip" />
                {giorni.map(g => <col key={g} />)}
                <col className="tpe-grid__c-tot" />
              </colgroup>
              <thead>
                <tr className="tpe-grid__weeks">
                  <th />
                  {settimanePeriodo.map(l => {
                    const span = giorni.filter(g => lunediDi(g) === l).length
                    const s = statoSett(l)
                    return (
                      <th key={l} colSpan={span} className="tpe-grid__week">
                        <span className="tpe-grid__week-in">
                          {span >= 3 && <span className="tpe-grid__week-lbl">{vista === 'mese' ? etichettaSettimana(l).replace(/ \d{4}$/, '') : 'Settimana'}</span>}
                          <BadgeStato stato={s} breve={span < 5} at={settimane[l]?.pubblicataAt} />
                          {s !== 'vuota' && s !== 'pubblicata' && (
                            <Tooltip text={s === 'da-ripubblicare' ? 'Modificata dopo l’invio: invia di nuovo' : 'Invia ora questa settimana'}>
                              <button type="button" className="tpe-grid__week-act" onClick={() => pubblicaSett(l)} aria-label="Invia la settimana">
                                <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                              </button>
                            </Tooltip>
                          )}
                          {s !== 'vuota' && span >= 4 && (
                            <Tooltip text="Svuota la settimana">
                              <button type="button" className="tpe-grid__week-act" onClick={() => svuotaSett(l)} aria-label="Svuota la settimana">
                                <i className="fa-solid fa-trash-can" aria-hidden="true" />
                              </button>
                            </Tooltip>
                          )}
                        </span>
                      </th>
                    )
                  })}
                  <th />
                </tr>
                <tr className="tpe-grid__days">
                  <th className="tpe-grid__dip-h">Personale</th>
                  {giorni.map(g => {
                    const occ = occupazione(g)
                    const fest = festivitaNazionale(dataDa(g))
                    return (
                      <th key={g} className={clsx(dow(g) >= 5 && 'tpe-grid__we', g === oggi && 'tpe-grid__today', fest && 'tpe-grid__fest')}>
                        <Tooltip text={`${GIORNI_LUNGHI[dow(g)]} ${giornoMese(g)}${fest ? ` · ${fest}` : ''} · occupazione ${occ}%`}>
                          <span className="tpe-grid__dh">
                            <span className="tpe-grid__wd">{vista === 'mese' ? GIORNI_BREVI[dow(g)].charAt(0) : GIORNI_BREVI[dow(g)]}</span>
                            <span className="tpe-grid__dn">{vista === 'mese' ? Number(g.slice(8)) : giornoMese(g)}</span>
                            <span className={`tpe-grid__occ tpe-grid__occ--${livelloCarico(occ)}`} style={{ '--occ': `${occ}%` } as React.CSSProperties} />
                          </span>
                        </Tooltip>
                      </th>
                    )
                  })}
                  <th className="tpe-grid__tot-h">{vista === 'mese' ? 'Ore' : 'Giorni'}</th>
                </tr>
              </thead>
              <tbody>
                {reparti.map(rep => {
                  const staff = DIPENDENTI_HR.filter(d => d.reparto === rep && inPagina.has(d.id))
                  if (!staff.length) return null
                  return (
                    <React.Fragment key={rep}>
                      <tr className={`tpe-grid__group tpe-rep--${REPARTI_HR.indexOf(rep)}`}>
                        <th scope="rowgroup">
                          <span className="tpe-grid__group-name"><i className={`fa-solid ${repartoIcon(rep)}`} aria-hidden="true" />{rep}</span>
                          <span className="tpe-grid__group-ore">
                            {FASCE.filter(f => orari[rep][f].attiva).map(f => <span key={f} className={`tpe-f tpe-f--${f}`}>{f} {hh(orari[rep][f])}</span>)}
                          </span>
                        </th>
                        {giorni.map(g => (
                          <td key={g} className={clsx(dow(g) >= 5 && 'tpe-grid__we', g === oggi && 'tpe-grid__today')}>
                            <Copertura iso={g} rep={rep} orari={orari} coperti={coperti} compatta={vista === 'mese'} />
                          </td>
                        ))}
                        <td />
                      </tr>
                      {staff.map(d => {
                        const c = contrattoDi(d.id)
                        const suoi = giorni.filter(g => fasciaDi(g, d.id))
                        const ore = suoi.reduce((s, g) => s + oreFascia(orari[rep][fasciaDi(g, d.id)!]), 0)
                        const settimana = vista === 'settimana'
                        const over = settimana && suoi.length > c.giorni
                        const sue = regole.filter(r => r.attiva && r.dipendenteId === d.id)
                        const esclusa = esclusaDallaStruttura(regole, d.id, struttura)
                        return (
                          <tr key={d.id} className={clsx('tpe-grid__row', `tpe-rep--${REPARTI_HR.indexOf(rep)}`, esclusa && 'tpe-grid__row--esclusa')}>
                            <th scope="row" className="tpe-grid__dip">
                              <span className="tpe-grid__avatar">{d.nome.charAt(0)}{d.cognome.charAt(0)}</span>
                              <span className="tpe-grid__dip-txt">
                                <TruncatedText text={`${d.nome} ${d.cognome}`} className="tpe-grid__dip-nome" />
                                <TruncatedText text={esclusa ? 'Non lavora in questa struttura' : `${c.tipo} · ${sedeAbituale(d.id, elencoStrutture) || 'Struttura non indicata'}`} className="tpe-grid__dip-sub" />
                              </span>
                              {sue.length > 0 && (
                                <Tooltip content={<span className="tpe-reg-tip">{sue.map(r => <span key={r.id}>{r.forza === 'obbligo' ? '● ' : '○ '}{descriviRegola(r, false)}</span>)}</span>}>
                                  <button type="button" className="tpe-grid__rules" onClick={() => setModRegole({ dipendenteId: d.id })} aria-label={`Regole di ${d.nome} ${d.cognome}`}>
                                    <i className="fa-solid fa-scale-balanced" aria-hidden="true" />{sue.length}
                                  </button>
                                </Tooltip>
                              )}
                            </th>
                            {giorni.map(g => {
                              const f = fasciaDi(g, d.id)
                              const a = assenzaDi(richieste, d.id, g)
                              const bloc = bloccaTurno(a)
                              const corto = f ? riposoCorto(g, d.id, f) : null
                              const vs = f ? violazioni(g, d.id, f) : []
                              const ko = vs.some(v => v.forza === 'obbligo')
                              const t = f ? turnoDi(st, d.id, g) : null
                              const sede = t ? strutturaTurno(t, d.id, elencoStrutture) : ''
                              const altrove = !!sede && sede !== struttura
                              const titolo = f
                                ? `${FASCIA_INFO[f].nome} ${orari[rep][f].inizio}–${orari[rep][f].fine} · ${sede}${corto ? ` · solo ${corto.ore} h di riposo dal turno precedente` : ''}${a?.inAttesa ? ` · ${a.tipo.toLowerCase()} da approvare` : ''}${vs.map(v => ` · ${v.forza === 'obbligo' ? 'Regola' : 'Preferenza'}: ${v.testo}`).join('')}`
                                : a ? `${a.tipo}${a.inAttesa ? ' (da approvare)' : ''}` : 'Riposo'
                              return (
                                <td key={g}
                                  className={clsx('tpe-cell', dow(g) >= 5 && 'tpe-grid__we', g === oggi && 'tpe-grid__today', bloc && 'tpe-cell--abs', pennello !== 'gomma' && !f && !bloc && `tpe-cell--hover-${pennello}`)}
                                  onMouseDown={e => inizia(e, g, d.id)}
                                  onMouseEnter={() => applica(g, d.id)}>
                                  {f ? (
                                    <Tooltip text={titolo}><span key={f} className={clsx('tpe-chip', `tpe-chip--${f}`, altrove && 'tpe-chip--altrove', (corto || ko) && 'tpe-chip--warn', !ko && vs.length > 0 && 'tpe-chip--pref', a?.inAttesa && 'tpe-chip--attesa')}>
                                      {settimana && <i className={`fa-solid ${FASCIA_INFO[f].icona}`} aria-hidden="true" />}
                                      <span className="tpe-chip__l">{settimana ? FASCIA_INFO[f].nome : f}</span>
                                      {settimana && <span className="tpe-chip__h">{hh(orari[rep][f])}{sede && <> · {sede}</>}</span>}
                                      {altrove && !settimana && <i className="fa-solid fa-hotel tpe-chip__sede" aria-label={`Turno a ${sede}`} />}
                                      {(corto || vs.length > 0) && <i className={`fa-solid ${vs.length ? 'fa-scale-unbalanced' : 'fa-triangle-exclamation'} tpe-chip__warn`} aria-hidden="true" />}
                                    </span></Tooltip>
                                  ) : a ? (
                                    <Tooltip text={titolo}><span className={clsx('tpe-abs', a.inAttesa && 'tpe-abs--attesa')}>{settimana ? a.tipo : SIGLA_ASS[a.tipo]}</span></Tooltip>
                                  ) : null}
                                </td>
                              )
                            })}
                            <td className={clsx('tpe-grid__tot', over && 'tpe-grid__tot--over')}>
                              {settimana
                                ? <Tooltip text={`${suoi.length} turni su ${c.giorni} giorni previsti dal contratto · ${ore} h`}><span>{suoi.length}/{c.giorni}</span></Tooltip>
                                : <Tooltip text={`${suoi.length} turni nel mese`}><span>{ore}</span></Tooltip>}
                            </td>
                          </tr>
                        )
                      })}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {vista !== 'trimestre' && pagine > 1 && (
          <Pagination className="tpe-cal__pagination" page={paginaCorr} totalPages={pagine} onPageChange={setPagina} />
        )}

        <div className="tpe-cal__foot">
          <span className="tpe-cal__sum">
            <strong>{riepilogo.turni}</strong> turni nel periodo
            {FASCE.map(f => <span key={f} className={`tpe-f tpe-f--${f}`}><i className={`fa-solid ${FASCIA_INFO[f].icona}`} aria-hidden="true" />{FASCIA_INFO[f].nome} {riepilogo.perFascia[f]}</span>)}
          </span>
          <span className={clsx('tpe-cal__alert', riepilogo.scoperte ? 'tpe-cal__alert--ko' : 'tpe-cal__alert--ok')}>
            <i className={`fa-solid ${riepilogo.scoperte ? 'fa-triangle-exclamation' : 'fa-circle-check'}`} aria-hidden="true" />
            {riepilogo.scoperte ? `${riepilogo.scoperte} fasce sotto il fabbisogno` : 'Fasce pianificate coperte'}
          </span>
          <span className={clsx('tpe-cal__alert', riepilogo.corti ? 'tpe-cal__alert--warn' : 'tpe-cal__alert--ok')}>
            <i className={`fa-solid ${riepilogo.corti ? 'fa-bed' : 'fa-circle-check'}`} aria-hidden="true" />
            {riepilogo.corti ? `${riepilogo.corti} riposi sotto le ${RIPOSO_MINIMO} h` : `Riposi di almeno ${RIPOSO_MINIMO} h`}
          </span>
          <span className={clsx('tpe-cal__alert', riepilogo.regoleKo ? 'tpe-cal__alert--warn' : 'tpe-cal__alert--ok')}>
            <i className={`fa-solid ${riepilogo.regoleKo ? 'fa-scale-unbalanced' : 'fa-scale-balanced'}`} aria-hidden="true" />
            {riepilogo.regoleKo ? `${riepilogo.regoleKo} turni contro le regole del personale` : 'Regole del personale rispettate'}
          </span>
          <span className="tpe-cal__legend">
            <span className="tpe-abs tpe-abs--leg">FER</span> Assenza
            <span className="tpe-abs tpe-abs--attesa tpe-abs--leg">ROL</span> Da approvare
            <span className="tpe-cal__leg-sede"><i className="fa-solid fa-hotel" aria-hidden="true" /> In un'altra struttura</span>
          </span>
        </div>
      </div>

      {suggeriti && (
        <ModaleSuggerimento suggeriti={suggeriti} giaPresenti={giorni.some(g => (assegnazioni[g] ?? []).length > 0)}
          onClose={() => setSuggeriti(null)} onApplica={confermaSuggerimento} />
      )}
      {modOrari && <ModaleOrari orari={orari} onClose={() => setModOrari(false)} onSalva={o => { setOrari(o); setModOrari(false); toast.success('Orari dei turni aggiornati.', 'Turni del personale') }} />}
      {modRegole && (
        <ModaleRegole regole={regole} strutture={elencoStrutture} focus={modRegole.dipendenteId} crea={modRegole.crea}
          onClose={() => setModRegole(null)} onSalva={salvaRegola}
          onElimina={async r => {
            const ok = await confirm({ title: 'Elimina regola', message: <>Eliminare la regola «{descriviRegola(r)}»? Non entrerà più nella costruzione dei turni.</>, confirmLabel: 'Elimina' })
            if (ok) { eliminaRegola(r.id); toast.info('Regola eliminata.', 'Regole del personale') }
          }} />
      )}
      {modInvio && <ModaleInvio invio={invio} onClose={() => setModInvio(false)} onSalva={i => { setInvio(i); setModInvio(false); toast.success(`Invio impostato: ${GIORNI_LUNGHI[i.giorno].toLowerCase()} alle ${i.ora}.`, 'Turni del personale') }} />}
    </div>
  )
}

// ─── Pezzi ────────────────────────────────────────────────────────────────────

/** Le tre fasce di un reparto sulle 24 ore (la notte scavalca la mezzanotte). */
function Ribbon({ orari }: { orari: OrariFasce[Reparto] }) {
  const pezzi: { f: Fascia; da: number; a: number }[] = []
  FASCE.forEach(f => {
    const o = orari[f]
    if (!o.attiva) return
    const [h1, m1] = o.inizio.split(':').map(Number)
    const [h2, m2] = o.fine.split(':').map(Number)
    const a = h1 + m1 / 60, b = h2 + m2 / 60
    if (b > a) pezzi.push({ f, da: a, a: b })
    else { pezzi.push({ f, da: a, a: 24 }); if (b > 0) pezzi.push({ f, da: 0, a: b }) }
  })
  return (
    <span className="tpe-rib">
      {pezzi.map((p, i) => (
        <span key={i} className={`tpe-rib__seg tpe-rib__seg--${p.f}`} style={{ '--da': p.da, '--a': p.a } as React.CSSProperties}>
          <Tooltip text={`${FASCIA_INFO[p.f].nome} ${orari[p.f].inizio}–${orari[p.f].fine}`}><span className="tpe-rib__lbl">{p.a - p.da >= 3 ? p.f : ''}</span></Tooltip>
        </span>
      ))}
    </span>
  )
}

function BadgeStato({ stato, breve, at }: { stato: StatoSett; breve?: boolean; at?: string }) {
  const m = {
    pubblicata: { ico: 'fa-circle-check', txt: 'Inviata', tip: at ? `Inviata il ${fmtAt(at)}` : 'Inviata' },
    'da-ripubblicare': { ico: 'fa-rotate', txt: 'Da reinviare', tip: 'Modificata dopo l’invio' },
    bozza: { ico: 'fa-pen-to-square', txt: 'Bozza', tip: 'Non ancora inviata al personale' },
    vuota: { ico: 'fa-circle-dashed', txt: 'Vuota', tip: 'Nessun turno' },
  }[stato]
  return (
    <Tooltip text={m.tip}>
      <span className={`tpe-st tpe-st--${stato}`}><i className={`fa-solid ${m.ico}`} aria-hidden="true" />{!breve && m.txt}</span>
    </Tooltip>
  )
}

/** Copertura di un reparto in un giorno: una tacca per fascia, piena se coperta. */
function Copertura({ iso, rep, orari, coperti, compatta }: {
  iso: string; rep: Reparto; orari: OrariFasce; compatta?: boolean
  coperti: (iso: string, rep: Reparto, f: Fascia) => number
}) {
  const xs = FASCE.filter(f => orari[rep][f].attiva).map(f => ({ f, c: coperti(iso, rep, f), n: fabbisognoFascia(rep, iso, f, orari) }))
  return (
    <Tooltip text={xs.map(x => `${FASCIA_INFO[x.f].nome} ${x.c}/${x.n}`).join(' · ')}>
      <span className={clsx('tpe-cov', compatta && 'tpe-cov--mini')}>
        {xs.map(x => (
          <span key={x.f} className={clsx('tpe-cov__f', `tpe-cov__f--${x.f}`, x.c < x.n && 'tpe-cov__f--sotto', x.n === 0 && 'tpe-cov__f--zero')}>
            {!compatta && <>{x.c}/{x.n}</>}
          </span>
        ))}
      </span>
    </Tooltip>
  )
}

/** Trimestre: tre mesi a calendario, ogni giorno con la copertura di mattina, pomeriggio e notte. */
function Trimestre({ giorni, oggi, reparti, orari, coperti, statoSett, onApri }: {
  giorni: string[]; oggi: string; reparti: Reparto[]; orari: OrariFasce
  coperti: (iso: string, rep: Reparto, f: Fascia) => number
  statoSett: (l: string) => StatoSett
  onApri: (iso: string) => void
}) {
  const mesi = Array.from(new Set(giorni.map(g => g.slice(0, 7))))
  return (
    <div className="tpe-q">
      {mesi.map((m, mi) => {
        const delMese = giorni.filter(g => g.startsWith(m))
        const settimane = Array.from(new Set(delMese.map(lunediDi)))
        const [y, mm] = m.split('-').map(Number)
        return (
          <section key={m} className="tpe-q__mese" style={{ '--i': mi } as React.CSSProperties}>
            <h3 className="tpe-q__title">{MESI_LUNGHI[mm - 1]} <span>{y}</span></h3>
            <div className="tpe-q__wd"><span />{GIORNI_BREVI.map(g => <span key={g}>{g.charAt(0)}{g.slice(1).toLowerCase()}</span>)}</div>
            {settimane.map(l => (
              <div key={l} className="tpe-q__week">
                <BadgeStato stato={statoSett(l)} breve />
                {Array.from({ length: 7 }, (_, i) => addGiorni(l, i)).map(g => {
                  if (!g.startsWith(m)) return <span key={g} className="tpe-q__day tpe-q__day--out" />
                  const xs = FASCE.map(f => {
                    const n = reparti.reduce((s, r) => s + fabbisognoFascia(r, g, f, orari), 0)
                    const c = reparti.reduce((s, r) => s + coperti(g, r, f), 0)
                    return { f, n, c }
                  }).filter(x => x.n > 0 || x.c > 0)
                  const sotto = xs.some(x => x.c < x.n)
                  const vuoto = xs.every(x => x.c === 0)
                  return (
                    <Tooltip key={g} content={
                      <span className="tpe-q__tip">
                        <strong>{GIORNI_LUNGHI[dow(g)]} {giornoMese(g)}</strong>
                        {xs.map(x => <span key={x.f}>{FASCIA_INFO[x.f].nome}: {x.c} su {x.n}</span>)}
                        <em>Clic: apri la settimana</em>
                      </span>
                    }>
                      <button type="button" onClick={() => onApri(g)}
                        className={clsx('tpe-q__day', g === oggi && 'tpe-q__day--today', dow(g) >= 5 && 'tpe-q__day--we', sotto && !vuoto && 'tpe-q__day--sotto', vuoto && 'tpe-q__day--vuoto')}>
                        <span className="tpe-q__n">{Number(g.slice(8))}</span>
                        <span className="tpe-q__bars">
                          {xs.map(x => (
                            <span key={x.f} className={`tpe-q__bar tpe-q__bar--${x.f}`}>
                              <span style={{ '--p': `${x.n ? Math.min(100, (x.c / x.n) * 100) : 100}%` } as React.CSSProperties} />
                            </span>
                          ))}
                        </span>
                      </button>
                    </Tooltip>
                  )
                })}
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}

function ModaleSuggerimento({ suggeriti, giaPresenti, onClose, onApplica }: {
  suggeriti: SuggerimentoTurni[]; giaPresenti: boolean; onClose: () => void; onApplica: () => void
}) {
  const occ = Math.round(suggeriti.reduce((s, x) => s + x.occupazioneMedia, 0) / suggeriti.length)
  const turni = suggeriti.reduce((s, x) => s + x.turni, 0)
  const serve = suggeriti.reduce((s, x) => s + x.fabbisognoTot, 0)
  const note = Array.from(new Set(suggeriti.flatMap(s => s.note))).slice(0, 6)
  return (
    <Modal open onClose={onClose} title="Suggerimento di Sibylla" size="lg">
      <div className="tpe-sug">
        <p className="tpe-sug__lead">
          {suggeriti.length === 1 ? <>Turni proposti per la settimana <strong>{etichettaSettimana(suggeriti[0].lunedi)}</strong></> : <>Turni proposti per <strong>{suggeriti.length} settimane</strong></>},
          calcolati su occupazione prevista ({occ}% in media), contratti, ferie, permessi e malattie. Le persone in servizio sono distribuite su
          mattina, pomeriggio e notte secondo gli orari del reparto, rispettando le {RIPOSO_MINIMO} ore di riposo.
        </p>
        <div className="tpe-sug__weeks">
          {suggeriti.map((s, i) => {
            const pct = s.fabbisognoTot ? Math.min(100, Math.round((s.turni / s.fabbisognoTot) * 100)) : 100
            return (
              <div key={s.lunedi} className="tpe-sug__week" style={{ '--i': i } as React.CSSProperties}>
                <span className="tpe-sug__week-lbl">{etichettaSettimana(s.lunedi)}</span>
                <span className="tpe-sug__track"><span style={{ '--p': `${pct}%` } as React.CSSProperties} /></span>
                <span className="tpe-sug__week-n">{s.turni} turni</span>
                <span className={clsx('tpe-sug__week-sc', s.scoperture.length && 'tpe-sug__week-sc--ko')}>
                  {s.scoperture.length ? `${s.scoperture.reduce((n, x) => n + x.mancano, 0)} da coprire` : 'completa'}
                </span>
              </div>
            )
          })}
        </div>
        <p className="tpe-sug__tot"><strong>{turni}</strong> turni proposti su {serve} giornate di fabbisogno.</p>
        <ul className="tpe-sug__notes">{note.map((n, i) => <li key={i}>{n}</li>)}</ul>
        {giaPresenti && (
          <p className="tpe-sug__warn"><i className="fa-solid fa-circle-info" aria-hidden="true" /> Applicando il suggerimento sostituisci i turni già inseriti nelle settimane del periodo.</p>
        )}
        <div className="tpe-sug__actions">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" onClick={onApplica}>
            <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> Applica suggerimento
          </button>
        </div>
      </div>
    </Modal>
  )
}

function ModaleOrari({ orari, onClose, onSalva }: { orari: OrariFasce; onClose: () => void; onSalva: (o: OrariFasce) => void }) {
  const [bozza, setBozza] = useState<OrariFasce>(() => JSON.parse(JSON.stringify(orari)))
  const set = (r: Reparto, f: Fascia, k: 'attiva' | 'inizio' | 'fine', v: boolean | string) =>
    setBozza(b => ({ ...b, [r]: { ...b[r], [f]: { ...b[r][f], [k]: v } } }))
  return (
    <Modal open onClose={onClose} title="Orari dei turni per reparto" size="xl">
      <div className="tpe-ora">
        <p className="tpe-ora__lead">Ogni reparto ha la sua mattina, il suo pomeriggio e la sua notte. Spegni le fasce che il reparto non prevede: non si potranno assegnare.</p>
        <table className="sib-table tpe-ora__table">
          <colgroup><col className="tpe-ora__c-rep" /><col /><col /><col /><col className="tpe-ora__c-rib" /></colgroup>
          <thead>
            <tr>
              <th>Reparto</th>
              {FASCE.map(f => <th key={f}><span className={`tpe-f tpe-f--${f}`}><i className={`fa-solid ${FASCIA_INFO[f].icona}`} aria-hidden="true" />{FASCIA_INFO[f].nome}</span></th>)}
              <th>Giornata</th>
            </tr>
          </thead>
          <tbody>
            {REPARTI_HR.map(r => (
              <tr key={r}>
                <td><span className="tpe-ora__rep"><i className={`fa-solid ${repartoIcon(r)}`} aria-hidden="true" />{r}</span></td>
                {FASCE.map(f => {
                  const o = bozza[r][f]
                  return (
                    <td key={f}>
                      <span className={clsx('tpe-ora__cell', !o.attiva && 'tpe-ora__cell--off')}>
                        <span className="tpe-ora__top">
                          <ToggleSwitch checked={o.attiva} onChange={v => set(r, f, 'attiva', v)} />
                          <span className="tpe-ora__h">{o.attiva ? `${oreFascia(o)} h` : 'Non prevista'}</span>
                        </span>
                        <span className="tpe-ora__sels">
                        <SelectField name={`${r}-${f}-i`} ariaLabel={`${r} ${FASCIA_INFO[f].nome} inizio`} className="tpe-ora__sel" value={o.inizio}
                          disabled={!o.attiva} onChange={e => set(r, f, 'inizio', e.target.value)} options={OPZ_ORE} />
                        <SelectField name={`${r}-${f}-f`} ariaLabel={`${r} ${FASCIA_INFO[f].nome} fine`} className="tpe-ora__sel" value={o.fine}
                          disabled={!o.attiva} onChange={e => set(r, f, 'fine', e.target.value)} options={OPZ_ORE} />
                        </span>
                      </span>
                    </td>
                  )
                })}
                <td><Ribbon orari={bozza[r]} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="tpe-ora__note"><i className="fa-solid fa-circle-info" aria-hidden="true" /> I turni già assegnati mantengono la fascia e prendono i nuovi orari; le settimane già inviate andranno reinviate per far arrivare gli orari aggiornati.</p>
        <div className="tpe-sug__actions">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" onClick={() => onSalva(bozza)}>Salva orari</button>
        </div>
      </div>
    </Modal>
  )
}

function ModaleInvio({ invio, onClose, onSalva }: { invio: InvioTurni; onClose: () => void; onSalva: (i: InvioTurni) => void }) {
  const [b, setB] = useState(invio)
  const p = prossimoInvio(b)
  return (
    <Modal open onClose={onClose} title="Invio del turno al personale" size="md">
      <div className="tpe-inv">
        <p className="tpe-inv__lead">Il turno si pianifica per settimana, mese o trimestre, ma arriva ai dipendenti <strong>una settimana alla volta</strong>, nel Centro notifiche e nell'App Op!.</p>
        <span className="tpe-inv__label">Giorno di invio</span>
        <div className="tpe-inv__days" role="radiogroup" aria-label="Giorno di invio">
          {GIORNI_LUNGHI.map((g, i) => (
            <button key={g} type="button" role="radio" aria-checked={b.giorno === i}
              className={clsx('tpe-inv__day', b.giorno === i && 'tpe-inv__day--on', i >= 5 && 'tpe-inv__day--we')}
              onClick={() => setB({ ...b, giorno: i })}>
              <span>{g.slice(0, 3)}</span>
            </button>
          ))}
        </div>
        <div className="tpe-inv__row">
          <SelectField name="inv-ora" label="Ora" value={b.ora} onChange={e => setB({ ...b, ora: e.target.value })} options={ORE.slice(12, 44).map(o => ({ value: o, label: o }))} />
          <SelectField name="inv-anticipo" label="Settimana inviata" value={String(b.anticipo)} onChange={e => setB({ ...b, anticipo: Number(e.target.value) })}
            options={[{ value: '1', label: 'La settimana successiva' }, { value: '2', label: 'Fra due settimane' }]} />
        </div>
        <ToggleSwitch label="Invio automatico" description="Se spento, le settimane si inviano solo a mano" checked={b.automatico} onChange={v => setB({ ...b, automatico: v })} />
        <ToggleSwitch label="Promemoria il giorno prima" description="Avviso all'ufficio del personale se la settimana è ancora in bozza" checked={b.promemoria} onChange={v => setB({ ...b, promemoria: v })} />
        <div className="tpe-inv__preview">
          <i className="fa-solid fa-paper-plane" aria-hidden="true" />
          <span>
            {b.automatico ? 'Prossimo invio' : 'Giorno abituale'}: <strong>{fmtQuando(p.quando)}</strong>, con il turno della settimana <strong>{etichettaSettimana(p.lunedi)}</strong>.
            {b.promemoria && <> Promemoria {GIORNI_LUNGHI[(b.giorno + 6) % 7].toLowerCase()} se è ancora in bozza.</>}
          </span>
        </div>
        <div className="tpe-sug__actions">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" onClick={() => onSalva(b)}>Salva</button>
        </div>
      </div>
    </Modal>
  )
}

// ─── Regole del personale ─────────────────────────────────────────────────────
const nuovaRegola = (dipendenteId = DIPENDENTI_HR[0].id, suMisura = false): RegolaTurno => suMisura
  ? { id: `rg-${Date.now().toString(36)}`, dipendenteId, tipo: 'personalizzata', effetto: 'non-lavora', fasce: [], giorni: [], strutture: [], forza: 'obbligo', attiva: true }
  : { id: `rg-${Date.now().toString(36)}`, dipendenteId, tipo: 'solo-fasce', fasce: ['M'], forza: 'obbligo', attiva: true }
const regolaCompleta = (r: RegolaTurno) => {
  switch (r.tipo) {
    case 'solo-fasce': case 'mai-fasce': return !!r.fasce?.length
    case 'mai-strutture': case 'solo-strutture': return !!r.strutture?.length
    case 'giorni-liberi': return !!r.giorni?.length
    case 'max-turni-settimana': case 'max-notti-consecutive': return !!r.numero
    case 'non-con': case 'sempre-con': return r.collegaId != null && r.collegaId !== r.dipendenteId
    case 'personalizzata': return suMisuraCompleta(r)
  }
}
const toggle = <T,>(xs: T[] | undefined, x: T) => (xs ?? []).includes(x) ? (xs ?? []).filter(y => y !== x) : [...(xs ?? []), x]

function ModaleRegole({ regole, strutture, focus, crea, onClose, onSalva, onElimina }: {
  regole: RegolaTurno[]; strutture: string[]; focus?: number; crea?: boolean
  onClose: () => void; onSalva: (r: RegolaTurno) => void; onElimina: (r: RegolaTurno) => void
}) {
  const [bozza, setBozza] = useState<RegolaTurno>(() => nuovaRegola(focus, crea))
  const suMisura = bozza.tipo === 'personalizzata'
  const passaA = (misura: boolean) => { if (misura !== suMisura) setBozza(b => ({ ...nuovaRegola(b.dipendenteId, misura), id: b.id, forza: b.forza, attiva: b.attiva, nota: b.nota })) }
  const [inModifica, setInModifica] = useState(false)
  const [filtro, setFiltro] = useState(focus ? String(focus) : '')
  const tipo = TIPI_REGOLA.find(t => t.value === bozza.tipo)!
  const cambiaTipo = (t: TipoRegola) => setBozza(b => ({
    id: b.id, dipendenteId: b.dipendenteId, forza: b.forza, attiva: b.attiva, nota: b.nota, tipo: t,
    ...(t === 'solo-fasce' || t === 'mai-fasce' ? { fasce: [t === 'mai-fasce' ? 'N' : 'M'] as Fascia[] } : {}),
    ...(t === 'mai-strutture' || t === 'solo-strutture' ? { strutture: [] } : {}),
    ...(t === 'giorni-liberi' ? { giorni: [6] } : {}),
    ...(t === 'max-turni-settimana' ? { numero: 5 } : t === 'max-notti-consecutive' ? { numero: 2 } : {}),
    ...(t === 'non-con' || t === 'sempre-con' ? { collegaId: DIPENDENTI_HR.find(d => d.id !== b.dipendenteId)!.id } : {}),
  }))
  const salva = () => {
    if (!regolaCompleta(bozza)) { toast.warning('Completa la regola prima di salvarla.', 'Regole del personale'); return }
    onSalva(bozza)
    toast.success(inModifica ? 'Regola aggiornata.' : `Regola aggiunta: ${descriviRegola(bozza)}.`, 'Regole del personale')
    setBozza(nuovaRegola(bozza.dipendenteId, suMisura)); setInModifica(false)
  }
  const persone = DIPENDENTI_HR.filter(d => !filtro || String(d.id) === filtro)
    .map(d => ({ d, rs: regole.filter(r => r.dipendenteId === d.id) }))
    .filter(x => x.rs.length || filtro)

  return (
    <Modal open onClose={onClose} title="Regole del personale" size="xl">
      <div className="tpe-reg">
        <p className="tpe-reg__lead">Vincoli per persona che entrano nella costruzione dei turni: il pennello non li lascia infrangere se sono <strong>obblighi</strong>, Sibylla li rispetta nei suggerimenti e segnala le <strong>preferenze</strong> non rispettate.</p>

        {/* ── Costruttore ── */}
        <div className={clsx('tpe-reg__builder', inModifica && 'tpe-reg__builder--edit')}>
          <div className="tpe-reg__mode" role="tablist" aria-label="Nuova regola">
            <button type="button" role="tab" aria-selected={!suMisura} disabled={inModifica && suMisura}
              className={clsx('tpe-reg__mode-btn', !suMisura && 'tpe-reg__mode-btn--on')} onClick={() => passaA(false)}>
              <i className="fa-solid fa-list" aria-hidden="true" /> Dal catalogo
            </button>
            <button type="button" role="tab" aria-selected={suMisura} disabled={inModifica && !suMisura}
              className={clsx('tpe-reg__mode-btn', suMisura && 'tpe-reg__mode-btn--on')} onClick={() => passaA(true)}>
              <i className="fa-solid fa-sliders" aria-hidden="true" /> Crea regola
            </button>
            <span className="tpe-reg__mode-hint">
              {suMisura
                ? 'Componi tu la regola: scegli l\'effetto e almeno una condizione tra fasce, giorni e strutture.'
                : 'Scegli una delle regole pronte e completala.'}
            </span>
          </div>
          <div className="tpe-reg__row">
            <SelectField name="rg-dip" label="Chi" value={String(bozza.dipendenteId)}
              onChange={e => setBozza(b => ({ ...b, dipendenteId: Number(e.target.value) }))}
              options={DIPENDENTI_HR.map(d => ({ value: String(d.id), label: `${d.nome} ${d.cognome} · ${d.reparto}` }))} />
            {suMisura
              ? <InputField name="rg-titolo" label="Nome della regola (facoltativo)" placeholder="Es. Weekend di Pasqua, Turno corto…" value={bozza.titolo ?? ''}
                  onChange={e => setBozza(b => ({ ...b, titolo: e.target.value || undefined }))} />
              : <SelectField name="rg-tipo" label="Regola" value={bozza.tipo} onChange={e => cambiaTipo(e.target.value as TipoRegola)}
                  options={TIPI_REGOLA.filter(t => t.value !== 'personalizzata').map(t => ({ value: t.value, label: t.label }))} />}
            <RadioGroup name="rg-forza" label="Tipo" value={bozza.forza} onChange={v => setBozza(b => ({ ...b, forza: v as RegolaTurno['forza'] }))}
              options={[{ value: 'obbligo', label: 'Obbligo' }, { value: 'preferenza', label: 'Preferenza' }]} />
          </div>

          {suMisura && (
            <div className="tpe-reg__custom">
              <div className="tpe-reg__cond">
                <span className="tpe-reg__cond-l">Effetto</span>
                <RadioGroup name="rg-effetto" value={bozza.effetto ?? 'non-lavora'}
                  onChange={v => setBozza(b => ({ ...b, effetto: v as RegolaTurno['effetto'] }))}
                  options={[{ value: 'non-lavora', label: 'Non lavora quando…' }, { value: 'lavora-solo', label: 'Lavora solo quando…' }]} />
              </div>
              <div className="tpe-reg__cond">
                <span className="tpe-reg__cond-l">Fasce</span>
                <div className="tpe-reg__value">
                  {FASCE.map(f => (
                    <button key={f} type="button" aria-pressed={bozza.fasce?.includes(f)}
                      className={clsx('tpe-reg__opt', `tpe-reg__opt--${f}`, bozza.fasce?.includes(f) && 'tpe-reg__opt--on')}
                      onClick={() => setBozza(b => ({ ...b, fasce: toggle(b.fasce, f) }))}>
                      <i className={`fa-solid ${FASCIA_INFO[f].icona}`} aria-hidden="true" />{FASCIA_INFO[f].nome}
                    </button>
                  ))}
                </div>
              </div>
              <div className="tpe-reg__cond">
                <span className="tpe-reg__cond-l">Giorni</span>
                <div className="tpe-reg__value">
                  {GIORNI_LUNGHI.map((g, i) => (
                    <button key={g} type="button" aria-pressed={bozza.giorni?.includes(i)}
                      className={clsx('tpe-reg__opt tpe-reg__opt--day', bozza.giorni?.includes(i) && 'tpe-reg__opt--on')}
                      onClick={() => setBozza(b => ({ ...b, giorni: toggle(b.giorni, i).sort() }))}>{g}</button>
                  ))}
                </div>
              </div>
              <div className="tpe-reg__cond">
                <span className="tpe-reg__cond-l">Strutture</span>
                <div className="tpe-reg__value">
                  {strutture.map(x => (
                    <button key={x} type="button" aria-pressed={bozza.strutture?.includes(x)}
                      className={clsx('tpe-reg__opt', bozza.strutture?.includes(x) && 'tpe-reg__opt--on')}
                      onClick={() => setBozza(b => ({ ...b, strutture: toggle(b.strutture, x) }))}>
                      <i className="fa-solid fa-hotel" aria-hidden="true" />{x}
                    </button>
                  ))}
                </div>
              </div>
              <p className="tpe-reg__cond-hint">
                <i className="fa-solid fa-circle-info" aria-hidden="true" />
                Le condizioni lasciate vuote valgono per tutte le fasce, i giorni o le strutture; quelle scelte devono valere insieme.
              </p>
            </div>
          )}

          <div className={clsx('tpe-reg__value', suMisura && 'tpe-reg__value--none')}>
            {(bozza.tipo === 'solo-fasce' || bozza.tipo === 'mai-fasce') && FASCE.map(f => (
              <button key={f} type="button" aria-pressed={bozza.fasce?.includes(f)}
                className={clsx('tpe-reg__opt', `tpe-reg__opt--${f}`, bozza.fasce?.includes(f) && 'tpe-reg__opt--on')}
                onClick={() => setBozza(b => ({ ...b, fasce: toggle(b.fasce, f) }))}>
                <i className={`fa-solid ${FASCIA_INFO[f].icona}`} aria-hidden="true" />{FASCIA_INFO[f].nome}
              </button>
            ))}
            {(bozza.tipo === 'mai-strutture' || bozza.tipo === 'solo-strutture') && strutture.map(x => (
              <button key={x} type="button" aria-pressed={bozza.strutture?.includes(x)}
                className={clsx('tpe-reg__opt', bozza.strutture?.includes(x) && 'tpe-reg__opt--on')}
                onClick={() => setBozza(b => ({ ...b, strutture: toggle(b.strutture, x) }))}>
                <i className="fa-solid fa-hotel" aria-hidden="true" />{x}
              </button>
            ))}
            {bozza.tipo === 'giorni-liberi' && GIORNI_LUNGHI.map((g, i) => (
              <button key={g} type="button" aria-pressed={bozza.giorni?.includes(i)}
                className={clsx('tpe-reg__opt tpe-reg__opt--day', bozza.giorni?.includes(i) && 'tpe-reg__opt--on')}
                onClick={() => setBozza(b => ({ ...b, giorni: toggle(b.giorni, i).sort() }))}>{g}</button>
            ))}
            {(bozza.tipo === 'max-turni-settimana' || bozza.tipo === 'max-notti-consecutive') && (
              <SelectField name="rg-num" label={bozza.tipo === 'max-turni-settimana' ? 'Turni a settimana, al massimo' : 'Notti di fila, al massimo'}
                className="tpe-reg__num" value={String(bozza.numero)} onChange={e => setBozza(b => ({ ...b, numero: Number(e.target.value) }))}
                options={Array.from({ length: 7 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
            )}
            {(bozza.tipo === 'non-con' || bozza.tipo === 'sempre-con') && (
              <SelectField name="rg-col" label="Collega" className="tpe-reg__num" value={String(bozza.collegaId)}
                onChange={e => setBozza(b => ({ ...b, collegaId: Number(e.target.value) }))}
                options={DIPENDENTI_HR.filter(d => d.id !== bozza.dipendenteId).map(d => ({ value: String(d.id), label: `${d.nome} ${d.cognome} · ${d.reparto}` }))} />
            )}
          </div>

          <InputField name="rg-nota" label="Motivo (facoltativo)" placeholder="Es. accordo di conciliazione, distanza da casa…" value={bozza.nota ?? ''}
            onChange={e => setBozza(b => ({ ...b, nota: e.target.value || undefined }))} />

          <div className="tpe-reg__preview">
            <span className={clsx('tpe-reg__ico', `tpe-reg__ico--${bozza.forza}`)}><i className={`fa-solid ${tipo.icona}`} aria-hidden="true" /></span>
            <span key={JSON.stringify(bozza)} className="tpe-reg__sentence">
              {bozza.titolo && suMisura && <span className="tpe-reg__titolo">{bozza.titolo}</span>}
              {regolaCompleta(bozza) ? descriviRegola(bozza) : <em>{suMisura ? 'Scegli almeno una condizione…' : 'Completa la regola…'}</em>}
              <span className={`tpe-reg__forza tpe-reg__forza--${bozza.forza}`}>{bozza.forza === 'obbligo' ? 'obbligo' : 'preferenza'}</span>
            </span>
            {inModifica && <button type="button" className="sib-btn sib-btn--secondary" onClick={() => { setBozza(nuovaRegola(bozza.dipendenteId, suMisura)); setInModifica(false) }}>Annulla modifica</button>}
            <button type="button" className="sib-btn sib-btn--primary" onClick={salva}>
              <i className={`fa-solid ${inModifica ? 'fa-check' : 'fa-plus'}`} aria-hidden="true" /> {inModifica ? 'Salva regola' : 'Aggiungi regola'}
            </button>
          </div>
        </div>

        {/* ── Elenco ── */}
        <div className="tpe-reg__list-head">
          <span><strong>{regole.length}</strong> regole · {regole.filter(r => r.attiva).length} attive</span>
          <SelectField name="rg-filtro" ariaLabel="Filtra per persona" className="tpe-reg__filtro" value={filtro} onChange={e => setFiltro(e.target.value)}
            options={[{ value: '', label: 'Tutto il personale' }, ...DIPENDENTI_HR.map(d => ({ value: String(d.id), label: `${d.nome} ${d.cognome}` }))]} />
        </div>
        <div className="tpe-reg__list">
          {persone.map(({ d, rs }, i) => (
            <section key={d.id} className="tpe-reg__person" style={{ '--i': i } as React.CSSProperties}>
              <header>
                <span className="tpe-grid__avatar">{d.nome.charAt(0)}{d.cognome.charAt(0)}</span>
                <strong>{d.nome} {d.cognome}</strong>
                <span className="tpe-reg__rep"><i className={`fa-solid ${repartoIcon(d.reparto)}`} aria-hidden="true" />{d.reparto}</span>
              </header>
              {!rs.length && <p className="tpe-reg__empty">Nessuna regola: Sibylla la considera disponibile su tutte le fasce e le strutture.</p>}
              {rs.map(r => (
                <div key={r.id} className={clsx('tpe-reg__item', !r.attiva && 'tpe-reg__item--off', bozza.id === r.id && inModifica && 'tpe-reg__item--edit')}>
                  <span className={clsx('tpe-reg__ico', `tpe-reg__ico--${r.forza}`)}><i className={`fa-solid ${TIPI_REGOLA.find(t => t.value === r.tipo)!.icona}`} aria-hidden="true" /></span>
                  <span className="tpe-reg__txt">
                    <TruncatedText text={r.titolo ? `${r.titolo} · ${descriviRegola(r, false)}` : descriviRegola(r, false)} className="tpe-reg__frase" />
                    {r.nota && <TruncatedText text={r.nota} className="tpe-reg__nota" />}
                  </span>
                  <span className={`tpe-reg__forza tpe-reg__forza--${r.forza}`}>
                    <i className={`fa-solid ${r.forza === 'obbligo' ? 'fa-lock' : 'fa-heart'}`} aria-hidden="true" />{r.forza === 'obbligo' ? 'Obbligo' : 'Preferenza'}
                  </span>
                  <ToggleSwitch checked={r.attiva} onChange={v => onSalva({ ...r, attiva: v })} />
                  <Tooltip text="Modifica">
                    <button type="button" className="tpe-reg__act" aria-label="Modifica regola" onClick={() => { setBozza(r); setInModifica(true) }}>
                      <i className="fa-solid fa-pen" aria-hidden="true" />
                    </button>
                  </Tooltip>
                  <Tooltip text="Elimina">
                    <button type="button" className="tpe-reg__act" aria-label="Elimina regola" onClick={() => onElimina(r)}>
                      <i className="fa-solid fa-trash" aria-hidden="true" />
                    </button>
                  </Tooltip>
                </div>
              ))}
            </section>
          ))}
        </div>
        <div className="tpe-sug__actions">
          <button type="button" className="sib-btn sib-btn--primary" onClick={onClose}>Chiudi</button>
        </div>
      </div>
    </Modal>
  )
}
