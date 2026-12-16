import React, { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import PageHead from '../../../core/components/PageHead'
import Tooltip from '../../../core/components/Tooltip'
import Modal from '../../../core/components/Modal'
import TruncatedText from '../../../core/components/TruncatedText'
import { SearchField, SelectField, RangeField, InputField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import SpotPlayer, { CreativitaView, TotemFrame } from '../_shared/SpotPlayer'
import { useTotemMiei } from '../_shared/possesso'
import { campione, serie, salute, ipDi, eventiSistema, type Telemetria, type Livello } from '../_shared/diagnostica'
import {
  useTotemStore, fasciaOra, oggiT, trasmissioniDi, inserzioniDi, etichettaTotem, firmwareDi, FIRMWARE_ULTIMO,
  type Totem, type TipoComando, type ComandoRemoto,
} from '../../../store/useTotemStore'
import PannelloTotemReale, { CollegaTotem } from './PannelloTotemReale'
import './GestioneDiagnostica.sass'

/**
 * Gestisci e diagnostica — Dispositivi › Totem.
 * A sinistra «I miei totem»; a destra il totem scelto: stato dei componenti,
 * telemetria in tempo reale, schermo dal vivo e il pannello di amministrazione
 * remota (riavvii, schermo, manutenzione, contenuti, software, rete, ripristino),
 * con la console delle risposte del player e il registro degli eventi.
 * I comandi sono simulati: il back end li inoltrerà al player del totem.
 */

const STATO_LBL = { online: 'Online', offline: 'Offline', manutenzione: 'Manutenzione' } as const
const LIVELLO_LBL: Record<Livello, string> = { ok: 'Informazione', avviso: 'Avviso', errore: 'Errore' }
const PASSO_MS = 2000
const PUNTI = 40

const fraFa = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'adesso'
  if (m < 60) return `${m} min fa`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h fa` : `${Math.round(h / 24)} gg fa`
}
const ora = (iso: string) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const quando = (iso: string) => {
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString() ? ora(iso) : `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} ${ora(iso).slice(0, 5)}`
}

// ─── Comandi remoti ───────────────────────────────────────────────────────────
interface SpecComando {
  label: string
  icona: string
  cmd: string
  passi: string[]
  esito: string
  /** Si può inviare anche a totem offline (presa smart / 4G di riserva). */
  offline?: boolean
  pericoloso?: boolean
  conferma?: string
}
const COMANDI: Record<TipoComando, SpecComando> = {
  'riavvia-player':   { label: 'Riavvia il player', icona: 'rotate-right', cmd: 'player --restart', passi: ['arresto del player…', 'avvio del player…', 'palinsesto ripreso dallo spot corrente'], esito: 'Player riavviato in 12 s' },
  'riavvia':          { label: 'Riavvio completo', icona: 'power-off', cmd: 'system --reboot', passi: ['spegnimento del sistema…', 'avvio del sistema operativo…', 'collegamento a Platform…', 'palinsesto sincronizzato'], esito: 'Totem riavviato e di nuovo online', offline: true,
                        conferma: 'Il totem si spegnerà per circa un minuto. Se è offline il riavvio passa dalla presa smart di Sibylla.' },
  'schermo-off':      { label: 'Spegni lo schermo', icona: 'display', cmd: 'display --off', passi: ['retroilluminazione spenta'], esito: 'Schermo spento: il player resta raggiungibile' },
  'schermo-on':       { label: 'Accendi lo schermo', icona: 'display', cmd: 'display --on', passi: ['retroilluminazione accesa', 'palinsesto ripreso'], esito: 'Schermo acceso' },
  'manutenzione-on':  { label: 'Attiva la manutenzione', icona: 'screwdriver-wrench', cmd: 'maintenance --on', passi: ['palinsesto sospeso', 'pagina di cortesia a schermo'], esito: 'Totem in manutenzione',
                        conferma: 'Il palinsesto si ferma e gli spazi venduti in questo periodo non vanno in onda finché non riattivi il totem.' },
  'manutenzione-off': { label: 'Termina la manutenzione', icona: 'circle-play', cmd: 'maintenance --off', passi: ['pagina di cortesia rimossa', 'palinsesto ripreso'], esito: 'Totem di nuovo in onda' },
  'sincronizza':      { label: 'Sincronizza il palinsesto', icona: 'arrows-rotate', cmd: 'schedule --sync', passi: ['confronto con il palinsesto di Platform…', 'scaricati gli spot mancanti', 'palinsesto allineato'], esito: 'Palinsesto allineato' },
  'svuota-cache':     { label: 'Svuota la cache degli spot', icona: 'broom', cmd: 'cache --purge --keep-scheduled', passi: ['eliminati gli spot non più in programma', 'mantenuti gli spot dei prossimi 7 giorni'], esito: 'Memoria liberata' },
  'screenshot':       { label: 'Cattura lo schermo', icona: 'camera', cmd: 'display --capture', passi: ['schermata acquisita (1080 × 1920)'], esito: 'Schermata pronta' },
  'test-schermo':     { label: 'Test dello schermo', icona: 'palette', cmd: 'display --test-pattern 8s', passi: ['barre di colore a schermo per 8 secondi', 'nessun pixel difettoso segnalato'], esito: 'Test superato' },
  'calibra-touch':    { label: 'Calibra il touch', icona: 'hand-pointer', cmd: 'touch --calibrate', passi: ['rilevati 10 punti di contatto', 'calibrazione salvata'], esito: 'Touch calibrato' },
  'aggiorna-firmware':{ label: 'Aggiorna il software', icona: 'cloud-arrow-down', cmd: `firmware --update ${FIRMWARE_ULTIMO}`, passi: ['download del pacchetto (212 MB)…', 'verifica della firma digitale…', 'installazione…', 'riavvio del player…'], esito: `Aggiornato alla versione ${FIRMWARE_ULTIMO}`,
                        conferma: 'Il totem resterà fuori onda per 3–4 minuti durante l\'installazione.' },
  'diagnosi-rete':    { label: 'Diagnosi di rete', icona: 'network-wired', cmd: 'net --diagnose', passi: ['ping gateway: 2 ms', 'ping api.sibylla: 18 ms', 'DNS: ok', 'velocità: misurata', 'nessun problema rilevato'], esito: 'Rete in salute' },
  'messaggio':        { label: 'Messaggio urgente', icona: 'bullhorn', cmd: 'overlay --message', passi: ['messaggio a tutto schermo'], esito: 'Messaggio in onda' },
  'regolazioni':      { label: 'Regolazioni', icona: 'sliders', cmd: 'display --set', passi: ['valori applicati'], esito: 'Regolazioni applicate' },
  'ripristino':       { label: 'Ripristino impostazioni di fabbrica', icona: 'triangle-exclamation', cmd: 'system --factory-reset --keep-network', passi: ['cancellazione di spot e impostazioni locali…', 'ripristino della configurazione predefinita…', 'riavvio…', 'palinsesto riscaricato da Platform'], esito: 'Totem ripristinato', pericoloso: true,
                        conferma: 'Spot in memoria e impostazioni locali verranno cancellati; la connessione di rete resta. Il palinsesto verrà riscaricato da Platform.' },
}

export default function GestioneDiagnostica({ navigate, totemId }: { navigate: (p: string) => void; totemId?: string }) {
  const miei = useTotemMiei()
  const { progetti, trasmissioni, inserzioni, comandi, inviaComando, aggiornaComando, aggiornaTotem, aggiornaConfig, riavvia, reali } = useTotemStore()
  const [selReale, setSelReale] = useState<string | null>(null)
  const [collega, setCollega] = useState(false)
  const reale = reali.find(r => r.id === selReale)
  const confirm = useConfirmStore(s => s.confirm)
  const [cerca, setCerca] = useState('')
  const [sel, setSel] = useState(() => (totemId && miei.some(t => t.id === totemId) ? totemId : miei[0]?.id) ?? '')
  const [k, setK] = useState(() => Math.floor(Date.now() / PASSO_MS))
  const [test, setTest] = useState<string | null>(null)
  const [modale, setModale] = useState<null | 'screenshot' | 'messaggio'>(null)
  const [scatto, setScatto] = useState<string>('')
  const [livello, setLivello] = useState<'' | Livello>('')
  const timers = useRef<number[]>([])

  useEffect(() => {
    const id = window.setInterval(() => setK(Math.floor(Date.now() / PASSO_MS)), PASSO_MS)
    const attesi = timers.current
    return () => { window.clearInterval(id); attesi.forEach(x => window.clearTimeout(x)) }
  }, [])

  const t = miei.find(x => x.id === sel) ?? miei[0]
  const elenco = useMemo(() => {
    const q = cerca.trim().toLowerCase()
    return miei.filter(x => !q || `${x.luogo} ${x.nome} ${x.citta} ${x.seriale}`.toLowerCase().includes(q))
  }, [miei, cerca])

  if (!t) return null

  const online = t.stato !== 'offline'
  const tel: Telemetria | null = online ? campione(t, k) : null
  const voci = salute(t, tel)
  const inCorso = comandi.filter(c => c.totemId === t.id && c.stato === 'In corso')
  const occupato = (tipo: TipoComando) => inCorso.some(c => c.tipo === tipo)
  const fw = firmwareDi(t)

  // ── Esecuzione simulata: righe di console a intervalli, poi esito + effetto sul totem.
  const esegui = async (tipo: TipoComando, opts: { parametro?: string; effetto?: () => void; label?: string } = {}) => {
    const spec = COMANDI[tipo]
    if (!online && !spec.offline) return
    if (spec.conferma) {
      const ok = await confirm({ title: spec.label, message: <><strong>{etichettaTotem(t)}</strong> · {spec.conferma}</>, confirmLabel: spec.pericoloso ? 'Ripristina' : 'Conferma', danger: spec.pericoloso })
      if (!ok) return
    }
    const totem = t
    const id = inviaComando({ totemId: totem.id, tipo, label: opts.label ?? spec.label, parametro: opts.parametro, utente: 'Tu', output: [`> ${spec.cmd}${opts.parametro ? ` "${opts.parametro}"` : ''}`] })
    const fallisce = tipo === 'riavvia' && totem.id === 'tm-5' && !comandi.some(c => c.totemId === 'tm-5' && c.tipo === 'riavvia' && c.utente === 'Tu')
    const passi = fallisce ? ['presa smart: interruzione alimentazione…', 'nessuna risposta dal dispositivo dopo 60 s'] : spec.passi
    const durata = tipo === 'aggiorna-firmware' || tipo === 'ripristino' ? 1600 : tipo === 'riavvia' ? 1200 : 700
    passi.forEach((riga, i) => {
      timers.current.push(window.setTimeout(() => {
        const c = useTotemStore.getState().comandi.find(x => x.id === id)
        if (c) aggiornaComando(id, { output: [...c.output, riga] })
      }, durata * (i + 1)))
    })
    timers.current.push(window.setTimeout(() => {
      if (fallisce) {
        aggiornaComando(id, { stato: 'Errore', esito: 'Il totem non risponde: serve un intervento sul posto' })
        toast.error(`${etichettaTotem(totem)}: il riavvio non è riuscito. Abbiamo aperto una richiesta al supporto tecnico Sibylla.`, 'Gestisci e diagnostica')
        return
      }
      opts.effetto?.()
      aggiornaComando(id, { stato: 'Completato', esito: spec.esito })
      if (tipo !== 'screenshot' && tipo !== 'test-schermo') toast.success(`${etichettaTotem(totem)}: ${spec.esito.charAt(0).toLowerCase()}${spec.esito.slice(1)}.`, 'Gestisci e diagnostica')
    }, durata * (passi.length + 1)))
  }

  const cattura = () => esegui('screenshot', { effetto: () => { setScatto(new Date().toISOString()); setModale('screenshot') } })
  const testSchermo = () => esegui('test-schermo', { effetto: () => { setTest(t.id); timers.current.push(window.setTimeout(() => setTest(null), 8000)) } })

  // ── Cosa va in onda adesso sullo schermo del totem.
  const oggi = oggiT()
  const fascia = fasciaOra()
  const ins = t.stato === 'online' ? inserzioniDi(inserzioni, t.id, oggi, fascia)[0] : undefined
  const tr = trasmissioniDi(trasmissioni, t.id, oggi, fascia)
  const prog = progetti.find(p => p.id === (tr[0]?.progettoId ?? t.config.progettoRiempimento))
  const messaggioAttivo = t.messaggio && t.messaggio.fino > new Date().toISOString() ? t.messaggio : undefined
  const schermo = (
    <>
      {ins ? <CreativitaView c={ins.creativita} /> : <SpotPlayer progetto={prog} play={t.stato === 'online' && !t.schermoSpento && test !== t.id} ctx={{ citta: t.citta }} />}
      {t.stato === 'manutenzione' && <span className="gdt-cortesia"><i className="fa-solid fa-screwdriver-wrench" aria-hidden="true" /><strong>Torniamo presto</strong><span>Schermo in manutenzione</span></span>}
      {test === t.id && <span className="gdt-test" aria-label="Barre di colore del test">{Array.from({ length: 7 }, (_, i) => <span key={i} className={`gdt-test__bar gdt-test__bar--${i}`} />)}</span>}
      {messaggioAttivo && t.stato === 'online' && <span className="gdt-msg"><i className="fa-solid fa-bullhorn" aria-hidden="true" />{messaggioAttivo.testo}</span>}
    </>
  )
  const spento = t.stato === 'offline' || !!t.schermoSpento

  const peggiore = (x: Totem): Livello => {
    if (x.stato === 'offline') return 'errore'
    const v = salute(x, campione(x, k))
    return v.some(z => z.livello === 'errore') ? 'errore' : v.some(z => z.livello === 'avviso') ? 'avviso' : 'ok'
  }

  // ── Registro: eventi del dispositivo + comandi inviati da remoto.
  const registro = [
    ...eventiSistema(t).map(e => ({ ...e, fonte: 'Totem' })),
    ...comandi.filter(c => c.totemId === t.id && c.stato !== 'In corso').map(c => ({
      at: c.at, livello: (c.stato === 'Errore' ? 'errore' : 'ok') as Livello, testo: `${c.label}: ${c.esito ?? ''}`, fonte: c.utente === 'Tu' ? 'Comando remoto' : c.utente,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at)).filter(e => !livello || e.livello === livello)

  const console_ = comandi.filter(c => c.totemId === t.id).slice(0, 8)

  const btn = (tipo: TipoComando, extra: { onClick?: () => void; label?: string; disabled?: boolean; hint?: string } = {}) => {
    const spec = COMANDI[tipo]
    const off = (!online && !spec.offline) || extra.disabled || occupato(tipo)
    const b = (
      <button type="button" className={clsx('gdt-cmd', spec.pericoloso && 'gdt-cmd--danger')} disabled={off} onClick={extra.onClick ?? (() => esegui(tipo))}>
        <i className={clsx('fa-solid', occupato(tipo) ? 'fa-spinner fa-spin' : `fa-${spec.icona}`)} aria-hidden="true" />
        <span>{extra.label ?? spec.label}</span>
      </button>
    )
    const tip = !online && !spec.offline ? 'Il totem è offline: comando non disponibile' : extra.hint
    return tip ? <Tooltip key={tipo} text={tip}>{b}</Tooltip> : <React.Fragment key={tipo}>{b}</React.Fragment>
  }

  return (
    <div className="gdt">
      <PageHead
        title="Gestisci e diagnostica"
        subtitle="Diagnostica in tempo reale e amministrazione da remoto dei tuoi totem"
        actions={
          <div className="gdt__head-acts">
            <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('i-miei-totem')}><i className="fa-solid fa-map-location-dot" aria-hidden="true" /> Rete dei totem</button>
            <button type="button" className="sib-btn sib-btn--secondary" onClick={() => toast.info('Richiesta inviata al supporto tecnico Sibylla: ti contatteremo entro 4 ore lavorative.', 'Assistenza')}>
              <i className="fa-solid fa-headset" aria-hidden="true" /> Richiedi assistenza
            </button>
          </div>
        }
      />

      <div className="gdt__layout">
        {/* ── I miei totem ── */}
        <aside className="gdt__side">
          <div className="gdt__side-head">
            <h2 className="gdt__side-title">Totem collegati <span>{reali.length}</span></h2>
            <Tooltip text="Collega un totem reale con l'agente Windows">
              <button type="button" className="gdt__add" aria-label="Collega un totem" onClick={() => setCollega(true)}><i className="fa-solid fa-plus" aria-hidden="true" /></button>
            </Tooltip>
          </div>
          <ul className="gdt__list gdt__list--reali">
            {reali.map(r => (
              <li key={r.id}>
                <button type="button" className={clsx('gdt__item', r.id === selReale && 'gdt__item--sel')} onClick={() => setSelReale(r.id)} aria-pressed={r.id === selReale}>
                  <i className="fa-solid fa-plug gdt__item-ico" aria-hidden="true" />
                  <span className="gdt__item-txt">
                    <TruncatedText text={r.nome} className="gdt__strong" />
                    <span className="gdt__sub">Totem reale</span>
                  </span>
                </button>
              </li>
            ))}
            {!reali.length && <li className="gdt__muted">Nessun totem reale. <button type="button" className="gdt__link" onClick={() => setCollega(true)}>Collegane uno</button> per provarlo dal vivo.</li>}
          </ul>
          <h2 className="gdt__side-title gdt__side-title--sep">I miei totem <span>{miei.length}</span></h2>
          <SearchField name="cerca-totem-diag" placeholder="Cerca totem, città, n. di serie…" value={cerca} onChange={e => setCerca(e.target.value)} onClear={() => setCerca('')} />
          <ul className="gdt__list">
            {elenco.map(x => {
              const lv = peggiore(x)
              return (
                <li key={x.id}>
                  <button type="button" className={clsx('gdt__item', !reale && x.id === t.id && 'gdt__item--sel')} onClick={() => { setSel(x.id); setSelReale(null) }} aria-pressed={!reale && x.id === t.id}>
                    <span className={`gdt__dot gdt__dot--${x.stato}`} />
                    <span className="gdt__item-txt">
                      <TruncatedText text={etichettaTotem(x)} className="gdt__strong" />
                      <span className="gdt__sub">{x.citta} · {STATO_LBL[x.stato]}</span>
                    </span>
                    {lv !== 'ok' && (
                      <Tooltip text={lv === 'errore' ? 'Richiede un intervento' : 'Ci sono avvisi da controllare'}>
                        <i className={clsx('fa-solid', lv === 'errore' ? 'fa-circle-exclamation gdt__lv--errore' : 'fa-triangle-exclamation gdt__lv--avviso')} aria-label={LIVELLO_LBL[lv]} />
                      </Tooltip>
                    )}
                  </button>
                </li>
              )
            })}
            {!elenco.length && <li className="gdt__muted">Nessun totem trovato.</li>}
          </ul>
        </aside>

        {reale ? <div className="gdt__main"><PannelloTotemReale key={reale.id} reale={reale} /></div> : <div className="gdt__main">
          {/* ── Intestazione del totem ── */}
          <section className="gdt__card gdt__id">
            <span className={`gdt__id-ico gdt__id-ico--${t.stato}`}><i className="fa-solid fa-display" aria-hidden="true" /></span>
            <div className="gdt__id-txt">
              <h2 className="gdt__id-name">{etichettaTotem(t)}</h2>
              <span className="gdt__sub">{t.indirizzo}, {t.citta} · {t.modello}</span>
            </div>
            <dl className="gdt__facts">
              <div><dt>Stato</dt><dd><span className={`gdt__dot gdt__dot--${t.stato}`} />{STATO_LBL[t.stato]}</dd></div>
              <div><dt>Ultimo contatto</dt><dd>{online ? 'pochi secondi fa' : fraFa(t.ultimoPing)}</dd></div>
              <div><dt>Acceso da</dt><dd>{tel ? `${Math.floor(tel.uptimeOre / 24)} gg ${tel.uptimeOre % 24} h` : '—'}</dd></div>
              <div><dt>Software</dt><dd className={clsx(fw !== FIRMWARE_ULTIMO && 'gdt__warn')}>{fw}</dd></div>
              <div><dt>Indirizzo IP</dt><dd>{ipDi(t)}</dd></div>
              <div><dt>N. di serie</dt><dd>{t.seriale}</dd></div>
            </dl>
            <button type="button" className="sib-btn sib-btn--secondary gdt__id-btn" onClick={() => navigate(`totem-scheda:${t.id}`)}><i className="fa-solid fa-sliders" aria-hidden="true" /> Configura</button>
          </section>

          {!online && (
            <div className="gdt__alert" role="status">
              <i className="fa-solid fa-plug-circle-xmark" aria-hidden="true" />
              <span><strong>Il totem non risponde da {fraFa(t.ultimoPing).replace(' fa', '')}.</strong> I valori dei sensori sono fermi all'ultimo contatto. Prova il riavvio completo: passa dalla presa smart di Sibylla anche se il player è offline.</span>
            </div>
          )}

          <div className="gdt__row">
            {/* ── Stato dei componenti ── */}
            <section className="gdt__card">
              <header className="gdt__card-head">
                <h3 className="gdt__card-title">Stato dei componenti</h3>
                <span className="gdt__sub">{voci.filter(v => v.livello === 'ok').length} di {voci.length} in ordine</span>
              </header>
              <ul className="gdt-health">
                {voci.map(v => (
                  <li key={v.id} className="gdt-health__row">
                    <i className={`fa-solid fa-${v.icona} gdt-health__ico`} aria-hidden="true" />
                    <span className="gdt-health__lbl">{v.label}</span>
                    <TruncatedText text={v.nota} className="gdt-health__nota" />
                    <span className={`gdt-health__lv gdt-health__lv--${v.livello}`}>
                      <i className={clsx('fa-solid', v.livello === 'ok' ? 'fa-circle-check' : v.livello === 'avviso' ? 'fa-triangle-exclamation' : 'fa-circle-xmark')} aria-hidden="true" />
                      {v.livello === 'ok' ? 'Ok' : LIVELLO_LBL[v.livello]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* ── Schermo dal vivo ── */}
            <section className="gdt__card gdt__live">
              <header className="gdt__card-head">
                <h3 className="gdt__card-title">Schermo dal vivo</h3>
                <span className={clsx('gdt__badge-live', spento && 'gdt__badge-live--off')}>{spento ? 'OFF' : 'LIVE'}</span>
              </header>
              <TotemFrame spento={spento} className="gdt__frame">{schermo}</TotemFrame>
              <div className="gdt__live-acts">
                {btn('screenshot', { onClick: cattura, label: 'Cattura' })}
                {messaggioAttivo
                  ? <button type="button" className="gdt-cmd" onClick={() => esegui('messaggio', { label: 'Messaggio urgente rimosso', effetto: () => aggiornaTotem(t.id, { messaggio: undefined }) })}><i className="fa-solid fa-comment-slash" aria-hidden="true" /><span>Togli messaggio</span></button>
                  : btn('messaggio', { onClick: () => setModale('messaggio'), label: 'Messaggio' })}
              </div>
            </section>
          </div>

          {/* ── Telemetria ── */}
          <section className="gdt__card">
            <header className="gdt__card-head">
              <h3 className="gdt__card-title">Telemetria in tempo reale</h3>
              <span className="gdt__sub">{online ? <><span className="gdt__pulse" />aggiornata ogni 2 secondi</> : `Ultimo dato ricevuto ${fraFa(t.ultimoPing)}`}</span>
            </header>
            <div className="gdt-tel">
              <Metrica t={t} k={k} online={online} campo="cpu" label="Processore" unit="%" soglia={85} />
              <Metrica t={t} k={k} online={online} campo="ram" label="Memoria RAM" unit="%" soglia={90} />
              <Metrica t={t} k={k} online={online} campo="tempCpu" label="Temperatura" unit=" °C" soglia={62} />
              <Metrica t={t} k={k} online={online} campo="ventola" label="Ventola" unit=" giri/min" />
              <Metrica t={t} k={k} online={online} campo="latenza" label="Latenza" unit=" ms" soglia={120} />
              <Metrica t={t} k={k} online={online} campo="download" label="Velocità di rete" unit=" Mbit/s" />
              <Metrica t={t} k={k} online={online} campo="presenze" label="Persone davanti" unit="/h" />
              <Metrica t={t} k={k} online={online} campo="luce" label="Luce ambiente" unit=" lux" />
            </div>
          </section>

          {/* ── Pannello di amministrazione remota ── */}
          <section className="gdt__card">
            <header className="gdt__card-head">
              <h3 className="gdt__card-title">Amministrazione remota</h3>
              {inCorso.length > 0 && <span className="gdt__sub"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> {inCorso.length === 1 ? `${inCorso[0].label} in corso` : `${inCorso.length} comandi in corso`}</span>}
            </header>
            <div className="gdt-adm">
              <div className="gdt-adm__group">
                <h4 className="gdt-adm__title">Accensione</h4>
                {btn('riavvia-player')}
                {btn('riavvia', { onClick: () => esegui('riavvia', { effetto: () => riavvia(t.id) }) })}
                {t.schermoSpento
                  ? btn('schermo-on', { onClick: () => esegui('schermo-on', { effetto: () => aggiornaTotem(t.id, { schermoSpento: false }) }) })
                  : btn('schermo-off', { onClick: () => esegui('schermo-off', { effetto: () => aggiornaTotem(t.id, { schermoSpento: true }) }) })}
              </div>
              <div className="gdt-adm__group">
                <h4 className="gdt-adm__title">Contenuti</h4>
                {btn('sincronizza')}
                {btn('svuota-cache', { onClick: () => esegui('svuota-cache', { effetto: () => aggiornaTotem(t.id, { spazioDisco: Math.max(12, Math.round(t.spazioDisco * 0.45)) }) }), hint: `Memoria usata ${t.spazioDisco}%` })}
                {btn('test-schermo', { onClick: testSchermo })}
              </div>
              <div className="gdt-adm__group">
                <h4 className="gdt-adm__title">Manutenzione</h4>
                {t.stato === 'manutenzione'
                  ? btn('manutenzione-off', { onClick: () => esegui('manutenzione-off', { effetto: () => aggiornaTotem(t.id, { stato: 'online' }) }) })
                  : btn('manutenzione-on', { onClick: () => esegui('manutenzione-on', { effetto: () => aggiornaTotem(t.id, { stato: 'manutenzione' }) }) })}
                {btn('diagnosi-rete')}
                {t.config.touch && btn('calibra-touch')}
                {btn('aggiorna-firmware', {
                  onClick: () => esegui('aggiorna-firmware', { effetto: () => aggiornaTotem(t.id, { firmware: FIRMWARE_ULTIMO }) }),
                  disabled: fw === FIRMWARE_ULTIMO, hint: fw === FIRMWARE_ULTIMO ? `Già alla versione più recente (${fw})` : undefined,
                  label: fw === FIRMWARE_ULTIMO ? 'Software aggiornato' : `Aggiorna a ${FIRMWARE_ULTIMO}`,
                })}
              </div>
              <Regolazioni t={t} disabled={!online || occupato('regolazioni')}
                onApplica={(lum, vol) => esegui('regolazioni', { parametro: `luminosità ${lum}% · volume ${vol}%`, label: `Luminosità ${lum}% e volume ${vol}%`, effetto: () => aggiornaConfig(t.id, { luminosita: lum, volume: vol, autoLuminosita: false }) })} />
            </div>
            <div className="gdt-adm__danger">
              <span><strong>Zona riservata.</strong> Il ripristino cancella spot e impostazioni salvati sul totem.</span>
              {btn('ripristino', { onClick: () => esegui('ripristino', { effetto: () => aggiornaTotem(t.id, { spazioDisco: 14, schermoSpento: false, messaggio: undefined, stato: 'online' }) }) })}
            </div>
          </section>

          <div className="gdt__row gdt__row--eq">
            {/* ── Console ── */}
            <section className="gdt__card">
              <header className="gdt__card-head"><h3 className="gdt__card-title">Console del player</h3><span className="gdt__sub">ultimi comandi</span></header>
              <div className="gdt-console" role="log" aria-live="polite">
                {!console_.length && <span className="gdt-console__vuota">Nessun comando inviato a questo totem.</span>}
                {console_.map((c: ComandoRemoto) => (
                  <div key={c.id} className="gdt-console__blk">
                    <span className="gdt-console__meta">{quando(c.at)} · {c.utente}</span>
                    {c.output.map((r, i) => <span key={i} className={clsx('gdt-console__line', i === 0 && 'gdt-console__line--cmd')}>{r}</span>)}
                    {c.stato === 'In corso' && <span className="gdt-console__line gdt-console__line--wait">…</span>}
                    {c.stato !== 'In corso' && <span className={clsx('gdt-console__line', c.stato === 'Errore' ? 'gdt-console__line--ko' : 'gdt-console__line--ok')}>{c.stato === 'Errore' ? '✕' : '✓'} {c.esito}</span>}
                  </div>
                ))}
              </div>
            </section>

            {/* ── Registro eventi ── */}
            <section className="gdt__card">
              <header className="gdt__card-head">
                <h3 className="gdt__card-title">Registro eventi</h3>
                <SelectField name="livello-eventi" ariaLabel="Livello" className="gdt__filter" value={livello} onChange={e => setLivello(e.target.value as '' | Livello)}
                  options={[{ value: '', label: 'Tutti' }, { value: 'ok', label: 'Informazioni' }, { value: 'avviso', label: 'Avvisi' }, { value: 'errore', label: 'Errori' }]} />
              </header>
              <ul className="gdt-log">
                {registro.slice(0, 12).map((e, i) => (
                  <li key={i} className="gdt-log__row">
                    <i className={clsx('fa-solid gdt-log__ico', `gdt-log__ico--${e.livello}`, e.livello === 'ok' ? 'fa-circle-info' : e.livello === 'avviso' ? 'fa-triangle-exclamation' : 'fa-circle-xmark')} aria-label={LIVELLO_LBL[e.livello]} />
                    <span className="gdt-log__txt"><TruncatedText text={e.testo} /><span className="gdt__sub">{e.fonte}</span></span>
                    <span className="gdt-log__at">{quando(e.at)}</span>
                  </li>
                ))}
                {!registro.length && <li className="gdt__muted">Nessun evento con questo livello.</li>}
              </ul>
            </section>
          </div>
        </div>}
      </div>

      <CollegaTotem open={collega} onClose={() => setCollega(false)} onCreato={id => setSelReale(id)} />

      <Modal open={modale === 'screenshot'} onClose={() => setModale(null)} title={`Schermata · ${etichettaTotem(t)}`} size="md">
        <div className="gdt-shot">
          <TotemFrame spento={spento}>{schermo}</TotemFrame>
          <p className="gdt__sub">Acquisita alle {scatto ? ora(scatto) : ''} dal player del totem.</p>
          <div className="gdt-shot__acts">
            <button type="button" className="sib-btn sib-btn--secondary" onClick={() => setModale(null)}>Chiudi</button>
            <button type="button" className="sib-btn sib-btn--primary" onClick={() => { toast.success('Schermata salvata nei download.', 'Gestisci e diagnostica'); setModale(null) }}><i className="fa-solid fa-download" aria-hidden="true" /> Scarica</button>
          </div>
        </div>
      </Modal>

      {modale === 'messaggio' && (
        <ModaleMessaggio t={t} onClose={() => setModale(null)} onInvia={(testo, minuti) => {
          setModale(null)
          esegui('messaggio', { parametro: testo, effetto: () => aggiornaTotem(t.id, { messaggio: { testo, fino: new Date(Date.now() + minuti * 60000).toISOString() } }) })
        }} />
      )}
    </div>
  )
}

// ─── Metrica con grafico a linea ─────────────────────────────────────────────
function Metrica({ t, k, online, campo, label, unit, soglia }: { t: Totem; k: number; online: boolean; campo: keyof Telemetria; label: string; unit: string; soglia?: number }) {
  // Offline: serie ferma all'ultimo contatto.
  const kk = online ? k : Math.floor(new Date(t.ultimoPing).getTime() / PASSO_MS)
  const s = serie(t, kk, PUNTI, campo)
  const v = s[s.length - 1]
  const min = Math.min(...s), max = Math.max(...s)
  const span = max - min || 1
  const punti = s.map((y, i) => `${(i / (PUNTI - 1)) * 100},${28 - ((y - min) / span) * 24}`).join(' ')
  const alto = soglia !== undefined && v >= soglia
  return (
    <div className={clsx('gdt-met', !online && 'gdt-met--off')}>
      <span className="gdt-met__lbl">{label}</span>
      <strong className={clsx('gdt-met__v', alto && 'gdt__warn')}>{v.toLocaleString('it-IT')}<small>{unit}</small></strong>
      <svg className={clsx('gdt-met__spark', alto && 'gdt-met__spark--warn')} viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={`0,30 ${punti} 100,30`} className="gdt-met__area" />
        <polyline points={punti} className="gdt-met__line" />
      </svg>
      <span className="gdt-met__range">min {min.toLocaleString('it-IT')} · max {max.toLocaleString('it-IT')}</span>
    </div>
  )
}

// ─── Regolazioni rapide ──────────────────────────────────────────────────────
function Regolazioni({ t, disabled, onApplica }: { t: Totem; disabled: boolean; onApplica: (lum: number, vol: number) => void }) {
  const [lum, setLum] = useState(t.config.luminosita)
  const [vol, setVol] = useState(t.config.volume)
  useEffect(() => { setLum(t.config.luminosita); setVol(t.config.volume) }, [t.id, t.config.luminosita, t.config.volume])
  const cambiato = lum !== t.config.luminosita || vol !== t.config.volume
  return (
    <div className="gdt-adm__group gdt-adm__group--reg">
      <h4 className="gdt-adm__title">Regolazioni rapide</h4>
      <RangeField name="diag-lum" label="Luminosità" value={lum} min={10} max={100} step={5} valueLabel={`${lum}%`} hideReset disabled={disabled} onChange={setLum} />
      <RangeField name="diag-vol" label="Volume" value={vol} min={0} max={100} step={5} valueLabel={`${vol}%`} hideReset disabled={disabled} onChange={setVol} />
      <button type="button" className="sib-btn sib-btn--primary gdt-adm__apply" disabled={disabled || !cambiato} onClick={() => onApplica(lum, vol)}>
        <i className="fa-solid fa-paper-plane" aria-hidden="true" /> Applica al totem
      </button>
    </div>
  )
}

// ─── Messaggio urgente ───────────────────────────────────────────────────────
function ModaleMessaggio({ t, onClose, onInvia }: { t: Totem; onClose: () => void; onInvia: (testo: string, minuti: number) => void }) {
  const [testo, setTesto] = useState('')
  const [minuti, setMinuti] = useState('30')
  return (
    <Modal open onClose={onClose} title={`Messaggio urgente · ${etichettaTotem(t)}`} size="sm">
      <div className="gdt-msgform">
        <p className="gdt__sub">Compare in sovrimpressione sopra il palinsesto, per avvisi agli ospiti (ritardi, chiusure, emergenze).</p>
        <InputField name="msg-testo" label="Testo del messaggio" value={testo} maxLength={90} placeholder="Es. La piscina resta chiusa oggi per manutenzione" onChange={e => setTesto(e.target.value)} />
        <SelectField name="msg-durata" label="Resta a schermo per" value={minuti} onChange={e => setMinuti(e.target.value)}
          options={[{ value: '15', label: '15 minuti' }, { value: '30', label: '30 minuti' }, { value: '60', label: '1 ora' }, { value: '240', label: '4 ore' }, { value: '1440', label: 'Tutto il giorno' }]} />
        <div className="gdt-shot__acts">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={!testo.trim()} onClick={() => onInvia(testo.trim(), Number(minuti))}><i className="fa-solid fa-bullhorn" aria-hidden="true" /> Manda in onda</button>
        </div>
      </div>
    </Modal>
  )
}
