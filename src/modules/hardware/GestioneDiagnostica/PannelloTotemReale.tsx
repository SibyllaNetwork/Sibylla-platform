import React, { useCallback, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import Tooltip from '../../../core/components/Tooltip'
import Modal from '../../../core/components/Modal'
import TruncatedText from '../../../core/components/TruncatedText'
import { InputField, SelectField, RangeField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { useTotemStore, type TotemReale } from '../../../store/useTotemStore'
import { totemApi, TotemApiError, DOWNLOAD_AGENTE, TOTEM_API_URL, type TotemRealeDto, type TelemetriaReale } from '../_shared/totemApi'

/**
 * Pannello di un totem fisico collegato con l'agente Windows: abbinamento col codice, telemetria vera (riletta ogni
 * 3 secondi), schermata, comandi remoti con la console delle risposte e registro degli eventi.
 * Stessa impaginazione del pannello dimostrativo (classi .gdt) per restare coerente con la pagina.
 */

const RILETTURA_MS = 3000
const PUNTI = 40

const COMANDI: Record<string, { label: string; icona: string; conferma?: string; pericoloso?: boolean }> = {
  'riavvia-player':   { label: 'Riavvia il player', icona: 'rotate-right' },
  'riavvia':          { label: 'Riavvia Windows', icona: 'power-off', conferma: 'Il totem si riavvierà tra 10 secondi e tornerà in onda da solo dopo l\'accesso automatico.' },
  'schermo-off':      { label: 'Spegni lo schermo', icona: 'display' },
  'schermo-on':       { label: 'Accendi lo schermo', icona: 'display' },
  'sincronizza':      { label: 'Ricarica il palinsesto', icona: 'arrows-rotate' },
  'svuota-cache':     { label: 'Svuota la cache del player', icona: 'broom' },
  'screenshot':       { label: 'Cattura lo schermo', icona: 'camera' },
  'diagnosi-rete':    { label: 'Diagnosi di rete', icona: 'network-wired' },
  'manutenzione-on':  { label: 'Attiva la manutenzione', icona: 'screwdriver-wrench', conferma: 'Al posto del palinsesto comparirà la pagina «Torniamo presto».' },
  'manutenzione-off': { label: 'Termina la manutenzione', icona: 'circle-play' },
  'messaggio':        { label: 'Messaggio urgente', icona: 'bullhorn' },
  'regolazioni':      { label: 'Regolazioni', icona: 'sliders' },
  'apri-pagina':      { label: 'Cambia pagina del player', icona: 'globe' },
  'wifi':             { label: 'Cambia rete Wi-Fi', icona: 'wifi' },
  'scansiona-wifi':   { label: 'Cerca reti Wi-Fi', icona: 'magnifying-glass' },
  'dimentica-wifi':   { label: 'Dimentica rete', icona: 'trash' },
}

const TIPO_RETE: Record<string, { label: string; icona: string }> = {
  wifi: { label: 'Wi-Fi', icona: 'wifi' }, cavo: { label: 'Cavo di rete', icona: 'ethernet' },
  '4g': { label: '4G / 5G', icona: 'signal' }, nessuna: { label: 'Nessuna rete', icona: 'plug-circle-xmark' },
}

const fraFa = (iso: string | null) => {
  if (!iso) return '—'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 10) return 'adesso'
  if (s < 60) return `${s} s fa`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min fa`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h fa` : `${Math.round(h / 24)} gg fa`
}
const quando = (iso: string) => {
  const d = new Date(iso)
  const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? ora : `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} ${ora.slice(0, 5)}`
}

type Serie = Record<'cpu' | 'ram' | 'tempCpu' | 'latenza', number[]>

export default function PannelloTotemReale({ reale }: { reale: TotemReale }) {
  const { aggiornaReale, rimuoviReale } = useTotemStore()
  const confirm = useConfirmStore(s => s.confirm)
  const [d, setD] = useState<TotemRealeDto | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [serie, setSerie] = useState<Serie>({ cpu: [], ram: [], tempCpu: [], latenza: [] })
  const [schermata, setSchermata] = useState<{ immagine: string; ora: string } | null>(null)
  const [modale, setModale] = useState<null | 'messaggio' | 'schermata' | 'wifi'>(null)
  const [inviando, setInviando] = useState<string | null>(null)
  const ultimaDiag = useRef<string | null>(null)
  const ultimaShot = useRef<string | null>(null)

  const leggi = useCallback(async () => {
    try {
      const x = await totemApi.dettaglio(reale.id, reale.chiave)
      setD(x)
      setErrore(null)
      if (x.diagnostica && x.diagnosticaIl !== ultimaDiag.current) {
        ultimaDiag.current = x.diagnosticaIl
        const t = x.diagnostica
        setSerie(s => ({
          cpu: [...s.cpu, t.cpu ?? 0].slice(-PUNTI),
          ram: [...s.ram, t.ram ?? 0].slice(-PUNTI),
          tempCpu: t.tempCpu == null ? s.tempCpu : [...s.tempCpu, t.tempCpu].slice(-PUNTI),
          latenza: t.latenza == null ? s.latenza : [...s.latenza, t.latenza].slice(-PUNTI),
        }))
      }
      if (x.schermataIl && x.schermataIl !== ultimaShot.current) {
        ultimaShot.current = x.schermataIl
        setSchermata(await totemApi.schermata(reale.id, reale.chiave))
      }
    } catch (e) {
      setErrore(e instanceof TotemApiError ? e.message : 'Errore nella lettura del totem.')
    }
  }, [reale.id, reale.chiave])

  useEffect(() => {
    setD(null); setSerie({ cpu: [], ram: [], tempCpu: [], latenza: [] }); setSchermata(null)
    ultimaDiag.current = null; ultimaShot.current = null
    leggi()
    const id = window.setInterval(leggi, RILETTURA_MS)
    return () => window.clearInterval(id)
  }, [leggi])

  const invia = async (comando: string, parametri?: unknown) => {
    const spec = COMANDI[comando]
    if (spec?.conferma) {
      const ok = await confirm({ title: spec.label, message: <><strong>{reale.nome}</strong> · {spec.conferma}</>, confirmLabel: 'Conferma' })
      if (!ok) return
    }
    setInviando(comando)
    try {
      await totemApi.comando(reale.id, reale.chiave, comando, parametri)
      toast.info(`${spec?.label ?? comando}: inviato al totem, lo esegue entro 5 secondi.`, reale.nome)
      await leggi()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Comando non inviato.', reale.nome)
    } finally {
      setInviando(null)
    }
  }

  const nuovoCodice = async () => {
    const ok = await confirm({ title: 'Nuovo codice di abbinamento', message: 'Il totem attuale perderà l\'accesso finché non inserisci il nuovo codice nell\'agente.', confirmLabel: 'Genera' })
    if (!ok) return
    try {
      const c = await totemApi.nuovoCodice(reale.id, reale.chiave)
      aggiornaReale(reale.id, { codice: c.codice, codiceScade: c.codiceScade })
      await leggi()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Errore', reale.nome) }
  }

  const rimuovi = async () => {
    const ok = await confirm({ title: 'Rimuovi totem', message: <>Il totem <strong>{reale.nome}</strong> verrà scollegato da Platform: comandi, eventi e telemetria vengono cancellati. L'agente sul totem smetterà di funzionare.</>, confirmLabel: 'Rimuovi', danger: true })
    if (!ok) return
    try {
      await totemApi.rimuovi(reale.id, reale.chiave)
    } catch (e) {
      if (!(e instanceof TotemApiError && e.status === 401)) { toast.error(e instanceof Error ? e.message : 'Errore', reale.nome); return }
    }
    rimuoviReale(reale.id)
    toast.success(`${reale.nome} rimosso.`, 'Gestisci e diagnostica')
  }

  if (!d) {
    return (
      <section className="gdt__card">
        <p className="gdt__muted">{errore ?? 'Collegamento al totem…'}</p>
        {errore && <button type="button" className="gdt-cmd gdt-cmd--danger gdt-real__rimuovi" onClick={rimuovi}><i className="fa-solid fa-trash" aria-hidden="true" /><span>Rimuovi dall'elenco</span></button>}
      </section>
    )
  }

  const tel: TelemetriaReale = d.diagnostica ?? {}
  const online = d.stato === 'online'
  const inCorso = d.comandi.filter(c => !c.esitoIl)
  const occupato = (c: string) => inviando === c || inCorso.some(x => x.comando === c)

  const btn = (comando: string, onClick?: () => void, extra?: { disabled?: boolean; label?: string }) => {
    const spec = COMANDI[comando]
    const off = !online || extra?.disabled || occupato(comando)
    const b = (
      <button key={comando} type="button" className={clsx('gdt-cmd', spec.pericoloso && 'gdt-cmd--danger')} disabled={off} onClick={onClick ?? (() => invia(comando))}>
        <i className={clsx('fa-solid', occupato(comando) ? 'fa-spinner fa-spin' : `fa-${spec.icona}`)} aria-hidden="true" />
        <span>{extra?.label ?? spec.label}</span>
      </button>
    )
    return !online ? <Tooltip key={comando} text="Il totem non è in linea: comando non disponibile">{b}</Tooltip> : b
  }

  return (
    <>
      {/* ── Intestazione ── */}
      <section className="gdt__card gdt__id">
        <span className={`gdt__id-ico gdt__id-ico--${online ? 'online' : 'offline'}`}><i className="fa-solid fa-plug" aria-hidden="true" /></span>
        <div className="gdt__id-txt">
          <h2 className="gdt__id-name">{d.nome} <span className="gdt-real__tag">totem reale</span></h2>
          <span className="gdt__sub">{d.nomeComputer ?? 'Non ancora abbinato'}{d.modello ? ` · ${d.modello}` : ''}</span>
        </div>
        <dl className="gdt__facts">
          <div><dt>Stato</dt><dd><span className={`gdt__dot gdt__dot--${online ? 'online' : d.stato === 'offline' ? 'offline' : 'manutenzione'}`} />{online ? 'Online' : d.stato === 'offline' ? 'Offline' : 'Da abbinare'}</dd></div>
          <div><dt>Ultimo contatto</dt><dd>{fraFa(d.ultimoContatto)}</dd></div>
          <div><dt>Acceso da</dt><dd>{tel.uptimeOre != null ? `${Math.floor(tel.uptimeOre / 24)} gg ${tel.uptimeOre % 24} h` : '—'}</dd></div>
          <div><dt>Sistema</dt><dd>{(d.sistema ?? '—').replace('Microsoft ', '')}</dd></div>
          <div><dt>Indirizzo IP</dt><dd>{tel.ip ?? '—'}</dd></div>
          <div><dt>Agente</dt><dd>{d.versioneAgente ?? '—'}</dd></div>
        </dl>
      </section>

      {errore && <div className="gdt__alert" role="status"><i className="fa-solid fa-plug-circle-xmark" aria-hidden="true" /><span>{errore}</span></div>}

      {d.stato === 'da-abbinare' && (
        <section className="gdt__card gdt-pair">
          <header className="gdt__card-head"><h3 className="gdt__card-title">Abbina il totem</h3>
            {d.codiceScade && <span className="gdt__sub">Codice valido fino alle {new Date(d.codiceScade).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>}
          </header>
          <div className="gdt-pair__body">
            <div className="gdt-pair__codice">
              <span className="gdt__sub">Codice di abbinamento</span>
              <strong>{reale.codice ?? '— — — —'}</strong>
              <button type="button" className="gdt-cmd" onClick={nuovoCodice}><i className="fa-solid fa-arrows-rotate" aria-hidden="true" /><span>Nuovo codice</span></button>
            </div>
            <ol className="gdt-pair__passi">
              <li><a href={DOWNLOAD_AGENTE} download>Scarica l'agente</a> e copialo sul computer del totem (Windows 10 o 11).</li>
              <li>Fai doppio clic su <strong>Installa.cmd</strong> e accetta i permessi di amministratore.</li>
              <li>Inserisci il codice: entro pochi secondi il totem compare qui online.</li>
            </ol>
          </div>
          <p className="gdt__sub">Server: {TOTEM_API_URL}</p>
        </section>
      )}

      {d.stato !== 'da-abbinare' && (
        <>
          <div className="gdt__row">
            <section className="gdt__card">
              <header className="gdt__card-head">
                <h3 className="gdt__card-title">Telemetria del totem</h3>
                <span className="gdt__sub">{online ? <><span className="gdt__pulse" />dati veri, ogni 5 secondi</> : `Ultimo dato ricevuto ${fraFa(d.diagnosticaIl)}`}</span>
              </header>
              <div className="gdt-tel">
                <Spark label="Processore" unit="%" v={tel.cpu} s={serie.cpu} soglia={85} off={!online} />
                <Spark label="Memoria RAM" unit="%" v={tel.ram} s={serie.ram} soglia={90} off={!online} nota={tel.ramTotaleGb ? `su ${tel.ramTotaleGb} GB` : undefined} />
                <Spark label="Temperatura" unit=" °C" v={tel.tempCpu} s={serie.tempCpu} soglia={75} off={!online} nota={tel.tempCpu == null ? 'non esposta da questo computer' : undefined} />
                <Spark label="Latenza" unit=" ms" v={tel.latenza} s={serie.latenza} soglia={150} off={!online} nota="verso il server" />
                <Valore label="Disco" v={tel.disco != null ? `${tel.disco}%` : '—'} nota={tel.discoLiberoGb != null ? `${tel.discoLiberoGb} GB liberi` : undefined} warn={(tel.disco ?? 0) >= 90} />
                <Valore label="Rete" v={tel.tipoRete === 'wifi' ? `Wi-Fi ${tel.segnaleWifi ?? '—'}%` : tel.tipoRete === '4g' ? `4G ${tel.segnale4g ?? '—'}%` : tel.tipoRete ? TIPO_RETE[tel.tipoRete]?.label ?? '—' : tel.rete ?? '—'}
                  nota={tel.tipoRete === 'wifi' ? tel.ssid ?? undefined : tel.tipoRete === '4g' ? tel.operatore4g ?? undefined : tel.velocitaRete ?? undefined} warn={tel.tipoRete === 'wifi' && (tel.segnaleWifi ?? 100) < 40} />
                <Valore label="Player" v={tel.manutenzione ? 'Manutenzione' : tel.playerAttivo ? 'In onda' : 'Chiuso'} nota={tel.schermoSpento ? 'schermo spento' : tel.risoluzione ?? undefined} warn={!tel.playerAttivo} />
                <Valore label="Volume" v={tel.volume != null ? `${tel.volume}%` : '—'} nota={tel.luminosita != null ? `luminosità ${tel.luminosita}%` : 'luminosità dal monitor'} />
              </div>
            </section>

            <section className="gdt__card gdt__live">
              <header className="gdt__card-head">
                <h3 className="gdt__card-title">Ultima schermata</h3>
                {schermata && <span className="gdt__sub">{fraFa(schermata.ora)}</span>}
              </header>
              {schermata
                ? <button type="button" className="gdt-real__shot" onClick={() => setModale('schermata')} aria-label="Ingrandisci la schermata"><img src={`data:image/jpeg;base64,${schermata.immagine}`} alt={`Schermo di ${d.nome}`} /></button>
                : <p className="gdt__muted">Nessuna schermata: premi «Cattura».</p>}
              <div className="gdt__live-acts">
                {btn('screenshot', undefined, { label: 'Cattura' })}
                {btn('messaggio', () => setModale('messaggio'), { label: 'Messaggio' })}
              </div>
            </section>
          </div>

          <ReteTotem tel={tel} online={online} btn={btn} onCambia={() => setModale('wifi')}
            onDimentica={async ssid => {
              const ok = await confirm({ title: 'Dimentica rete Wi-Fi', message: <>Il totem non si collegherà più da solo a <strong>{ssid}</strong>.</>, confirmLabel: 'Dimentica', danger: true })
              if (ok) invia('dimentica-wifi', { ssid })
            }} />

          <section className="gdt__card">
            <header className="gdt__card-head">
              <h3 className="gdt__card-title">Amministrazione remota</h3>
              {inCorso.length > 0 && <span className="gdt__sub"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> {inCorso.length === 1 ? `${COMANDI[inCorso[0].comando]?.label ?? inCorso[0].comando}: in attesa del totem` : `${inCorso.length} comandi in attesa`}</span>}
            </header>
            <div className="gdt-adm">
              <div className="gdt-adm__group">
                <h4 className="gdt-adm__title">Accensione</h4>
                {btn('riavvia-player')}
                {btn('riavvia')}
                {tel.schermoSpento ? btn('schermo-on') : btn('schermo-off')}
              </div>
              <div className="gdt-adm__group">
                <h4 className="gdt-adm__title">Contenuti</h4>
                {btn('sincronizza')}
                {btn('svuota-cache')}
                {tel.manutenzione ? btn('manutenzione-off') : btn('manutenzione-on')}
              </div>
              <RegolazioniReali tel={tel} disabled={!online || occupato('regolazioni')} onApplica={(volume, luminosita) => invia('regolazioni', { volume, luminosita })} />
            </div>
          </section>
        </>
      )}

      <div className="gdt__row gdt__row--eq">
        <section className="gdt__card">
          <header className="gdt__card-head"><h3 className="gdt__card-title">Console del totem</h3><span className="gdt__sub">ultimi comandi</span></header>
          <div className="gdt-console" role="log" aria-live="polite">
            {!d.comandi.length && <span className="gdt-console__vuota">Nessun comando inviato a questo totem.</span>}
            {d.comandi.slice(0, 8).map(c => (
              <div key={c.id} className="gdt-console__blk">
                <span className="gdt-console__meta">{quando(c.creatoIl)} · {COMANDI[c.comando]?.label ?? c.comando}</span>
                {(c.uscita ?? '').split('\n').filter(Boolean).map((r, i) => <span key={i} className={clsx('gdt-console__line', r.startsWith('>') && 'gdt-console__line--cmd')}>{r}</span>)}
                {!c.esitoIl && <span className="gdt-console__line gdt-console__line--wait">{c.inviatoIl ? 'in esecuzione…' : 'in coda, il totem lo ritira al prossimo contatto…'}</span>}
                {c.esitoIl && <span className={clsx('gdt-console__line', c.ok ? 'gdt-console__line--ok' : 'gdt-console__line--ko')}>{c.ok ? '✓' : '✕'} {c.messaggio}</span>}
              </div>
            ))}
          </div>
        </section>
        <section className="gdt__card">
          <header className="gdt__card-head"><h3 className="gdt__card-title">Registro eventi</h3></header>
          <ul className="gdt-log">
            {d.eventi.slice(0, 14).map((e, i) => {
              const lv = e.gravita === 'info' ? 'ok' : e.gravita
              return (
                <li key={i} className="gdt-log__row">
                  <i className={clsx('fa-solid gdt-log__ico', `gdt-log__ico--${lv}`, lv === 'ok' ? 'fa-circle-info' : lv === 'avviso' ? 'fa-triangle-exclamation' : 'fa-circle-xmark')} aria-hidden="true" />
                  <span className="gdt-log__txt"><TruncatedText text={e.testo ?? e.tipo} /><span className="gdt__sub">Totem</span></span>
                  <span className="gdt-log__at">{quando(e.ora)}</span>
                </li>
              )
            })}
            {!d.eventi.length && <li className="gdt__muted">Nessun evento.</li>}
          </ul>
        </section>
      </div>

      <Impostazioni d={d} reale={reale} onRimuovi={rimuovi} onSalvato={leggi} />

      <Modal open={modale === 'schermata'} onClose={() => setModale(null)} title={`Schermata · ${d.nome}`} size="lg">
        {schermata && <div className="gdt-real__big"><img src={`data:image/jpeg;base64,${schermata.immagine}`} alt={`Schermo di ${d.nome}`} /><p className="gdt__sub">Acquisita {fraFa(schermata.ora)}</p></div>}
      </Modal>

      {modale === 'wifi' && (
        <CambiaWifi tel={tel} onClose={() => setModale(null)} onInvia={p => { setModale(null); invia('wifi', p) }} onCerca={() => invia('scansiona-wifi')} cercando={occupato('scansiona-wifi')} />
      )}

      {modale === 'messaggio' && (
        <MessaggioReale nome={d.nome} onClose={() => setModale(null)} onInvia={(testo, minuti) => { setModale(null); invia('messaggio', { testo, minuti }) }} />
      )}
    </>
  )
}

// ─── Rete del totem (Wi-Fi, cavo, 4G) ────────────────────────────────────────
function ReteTotem({ tel, online, btn, onCambia, onDimentica }: {
  tel: TelemetriaReale; online: boolean; btn: (c: string, onClick?: () => void, extra?: { disabled?: boolean; label?: string }) => React.ReactNode
  onCambia: () => void; onDimentica: (ssid: string) => void
}) {
  const tipo = TIPO_RETE[tel.tipoRete ?? ''] ?? null
  const salvate = (tel.retiSalvate ?? []).filter(n => n !== tel.ssid)
  return (
    <section className="gdt__card">
      <header className="gdt__card-head">
        <h3 className="gdt__card-title">Rete</h3>
        {tipo && <span className="gdt__sub"><i className={`fa-solid fa-${tipo.icona}`} aria-hidden="true" /> {tipo.label}</span>}
      </header>
      {tel.portaleAccesso && (
        <div className="gdt__alert" role="status">
          <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
          <span><strong>Rete ospiti con pagina di accesso.</strong> La rete «{tel.ssid}» chiede di accettare le condizioni da una pagina web: il totem non può farlo da solo. Collegalo alla rete dello staff o a una rete dedicata ai dispositivi.</span>
        </div>
      )}
      <div className="gdt-rete">
        <dl className="gdt-rete__dati">
          {tel.tipoRete === '4g' ? <>
            <div><dt>Operatore</dt><dd>{tel.operatore4g ?? '—'}</dd></div>
            <div><dt>Segnale 4G</dt><dd>{tel.segnale4g != null ? `${tel.segnale4g}%` : '—'}</dd></div>
          </> : <>
            <div><dt>Rete Wi-Fi</dt><dd>{tel.ssid ?? (tel.tipoRete === 'cavo' ? 'collegato via cavo' : '—')}</dd></div>
            <div><dt>Segnale</dt><dd className={clsx((tel.segnaleWifi ?? 100) < 40 && 'gdt__warn')}>{tel.segnaleWifi != null ? `${tel.segnaleWifi}%` : '—'}</dd></div>
            <div><dt>Banda e canale</dt><dd>{tel.bandaWifi || tel.canaleWifi ? `${tel.bandaWifi ?? ''}${tel.canaleWifi ? ` · canale ${tel.canaleWifi}` : ''}` : '—'}</dd></div>
          </>}
          <div><dt>Latenza</dt><dd>{tel.latenza != null ? `${tel.latenza} ms` : '—'}</dd></div>
          {tel.operatore4g && tel.tipoRete !== '4g' && <div><dt>4G di riserva</dt><dd>{tel.operatore4g}{tel.segnale4g != null ? ` · ${tel.segnale4g}%` : ''}</dd></div>}
        </dl>
        <div className="gdt-rete__salvate">
          <span className="gdt-met__lbl">Reti di riserva salvate sul totem</span>
          {salvate.length ? (
            <ul>
              {salvate.map(n => (
                <li key={n}>
                  <i className="fa-solid fa-wifi" aria-hidden="true" /><TruncatedText text={n} />
                  <Tooltip text={`Dimentica ${n}`}>
                    <button type="button" className="gdt-rete__x" aria-label={`Dimentica ${n}`} disabled={!online} onClick={() => onDimentica(n)}><i className="fa-solid fa-trash" aria-hidden="true" /></button>
                  </Tooltip>
                </li>
              ))}
            </ul>
          ) : <span className="gdt__sub">Nessuna: se la rete attuale cade il totem resta offline.</span>}
        </div>
        <div className="gdt-rete__acts">
          {btn('wifi', onCambia)}
          {btn('diagnosi-rete')}
        </div>
      </div>
    </section>
  )
}

function CambiaWifi({ tel, onClose, onInvia, onCerca, cercando }: {
  tel: TelemetriaReale; onClose: () => void; onInvia: (p: { ssid: string; password?: string; sicurezza: string; nascosta: boolean }) => void
  onCerca: () => void; cercando: boolean
}) {
  const [ssid, setSsid] = useState('')
  const [password, setPassword] = useState('')
  const [sicurezza, setSicurezza] = useState('wpa2')
  const reti = tel.retiVisibili ?? []
  const valido = ssid.trim() && (sicurezza === 'aperta' || (password.length >= 8 && password.length <= 63))
  const scegli = (n: { ssid: string; sicurezza: string }) => {
    setSsid(n.ssid)
    setSicurezza(/open|aperta/i.test(n.sicurezza) ? 'aperta' : /WPA3/i.test(n.sicurezza) ? 'wpa3' : 'wpa2')
  }
  return (
    <Modal open onClose={onClose} title="Cambia rete Wi-Fi" size="md">
      <div className="gdt-msgform">
        <div className="gdt-wifi__head">
          <span className="gdt__sub">{tel.scansioneIl ? `Reti viste dal totem ${fraFa(tel.scansioneIl)}` : 'Cerca le reti che il totem vede da dove si trova'}</span>
          <button type="button" className="gdt-cmd gdt-wifi__cerca" disabled={cercando} onClick={onCerca}>
            <i className={clsx('fa-solid', cercando ? 'fa-spinner fa-spin' : 'fa-magnifying-glass')} aria-hidden="true" /><span>Cerca reti</span>
          </button>
        </div>
        {reti.length > 0 && (
          <ul className="gdt-wifi__lista" role="listbox" aria-label="Reti visibili">
            {reti.map(n => (
              <li key={n.ssid}>
                <button type="button" role="option" aria-selected={ssid === n.ssid} className={clsx('gdt-wifi__rete', ssid === n.ssid && 'gdt-wifi__rete--on')} onClick={() => scegli(n)}>
                  <i className={clsx('fa-solid', n.segnale >= 70 ? 'fa-wifi' : n.segnale >= 40 ? 'fa-wifi gdt__warn' : 'fa-wifi gdt-wifi__debole')} aria-hidden="true" />
                  <TruncatedText text={n.ssid} className="gdt__strong" />
                  <span className="gdt__sub">{n.segnale}% · {n.sicurezza || '—'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <InputField name="wifi-ssid" label="Nome della rete" value={ssid} maxLength={32} onChange={e => setSsid(e.target.value)} placeholder="Es. Hotel-Staff" />
        <SelectField name="wifi-sicurezza" label="Sicurezza" value={sicurezza} onChange={e => setSicurezza(e.target.value)}
          options={[{ value: 'wpa2', label: 'WPA2 (la più comune)' }, { value: 'wpa3', label: 'WPA3' }, { value: 'aperta', label: 'Aperta, senza password' }]} />
        {sicurezza !== 'aperta' && <InputField name="wifi-password" type="password" label="Password" value={password} maxLength={63} autoComplete="new-password" onChange={e => setPassword(e.target.value)} hint="Tra 8 e 63 caratteri" />}
        <p className="gdt__sub">
          {tel.ssid ? <>Se entro 36 secondi la nuova rete non porta a Platform, il totem torna da solo su «{tel.ssid}». </> : null}
          La password arriva al totem e poi viene cancellata dal server. Evita le reti ospiti con pagina di accesso.
        </p>
        <div className="gdt-shot__acts">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={!valido} onClick={() => onInvia({ ssid: ssid.trim(), password: sicurezza === 'aperta' ? undefined : password, sicurezza, nascosta: !reti.some(n => n.ssid === ssid.trim()) && reti.length > 0 })}>
            <i className="fa-solid fa-wifi" aria-hidden="true" /> Collega il totem
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ─── Metrica con andamento (valori veri accumulati durante la visita) ────────
function Spark({ label, unit, v, s, soglia, off, nota }: { label: string; unit: string; v?: number | null; s: number[]; soglia?: number; off?: boolean; nota?: string }) {
  const min = s.length ? Math.min(...s) : 0, max = s.length ? Math.max(...s) : 0
  const span = max - min || 1
  const punti = s.length > 1 ? s.map((y, i) => `${(i / (s.length - 1)) * 100},${28 - ((y - min) / span) * 24}`).join(' ') : ''
  const alto = soglia !== undefined && v != null && v >= soglia
  return (
    <div className={clsx('gdt-met', off && 'gdt-met--off')}>
      <span className="gdt-met__lbl">{label}</span>
      <strong className={clsx('gdt-met__v', alto && 'gdt__warn')}>{v != null ? v.toLocaleString('it-IT') : '—'}{v != null && <small>{unit}</small>}</strong>
      <svg className={clsx('gdt-met__spark', alto && 'gdt-met__spark--warn')} viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
        {punti && <polyline points={`0,30 ${punti} 100,30`} className="gdt-met__area" />}
        {punti && <polyline points={punti} className="gdt-met__line" />}
      </svg>
      <span className="gdt-met__range">{nota ?? (s.length > 1 ? `min ${min} · max ${max}` : 'in raccolta…')}</span>
    </div>
  )
}

function Valore({ label, v, nota, warn }: { label: string; v: string; nota?: string; warn?: boolean }) {
  return (
    <div className="gdt-met">
      <span className="gdt-met__lbl">{label}</span>
      <strong className={clsx('gdt-met__v', warn && 'gdt__warn')}><TruncatedText text={v} /></strong>
      <span className="gdt-met__range">{nota ?? ' '}</span>
    </div>
  )
}

function RegolazioniReali({ tel, disabled, onApplica }: { tel: TelemetriaReale; disabled: boolean; onApplica: (volume: number, luminosita: number) => void }) {
  const [vol, setVol] = useState(tel.volume ?? 30)
  const [lum, setLum] = useState(tel.luminosita ?? 80)
  return (
    <div className="gdt-adm__group gdt-adm__group--reg">
      <h4 className="gdt-adm__title">Regolazioni</h4>
      <RangeField name="real-vol" label="Volume" value={vol} min={0} max={100} step={5} valueLabel={`${vol}%`} hideReset disabled={disabled} onChange={setVol} />
      <RangeField name="real-lum" label="Luminosità" value={lum} min={10} max={100} step={5} valueLabel={`${lum}%`} hideReset disabled={disabled} onChange={setLum}
        hint={tel.luminosita == null ? 'Su molti monitor esterni si regola solo dal menu dello schermo' : undefined} />
      <button type="button" className="sib-btn sib-btn--primary gdt-adm__apply" disabled={disabled} onClick={() => onApplica(vol, lum)}>
        <i className="fa-solid fa-paper-plane" aria-hidden="true" /> Applica al totem
      </button>
    </div>
  )
}

function Impostazioni({ d, reale, onRimuovi, onSalvato }: { d: TotemRealeDto; reale: TotemReale; onRimuovi: () => void; onSalvato: () => void }) {
  const aggiornaReale = useTotemStore(s => s.aggiornaReale)
  const [nome, setNome] = useState(d.nome)
  const [url, setUrl] = useState(d.urlPlayer ?? '')
  useEffect(() => { setNome(d.nome); setUrl(d.urlPlayer ?? '') }, [d.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const cambiato = nome.trim() !== d.nome || url.trim() !== (d.urlPlayer ?? '')
  const salva = async () => {
    if (url.trim() && !/^https:\/\//.test(url.trim())) { toast.error('La pagina del player deve iniziare con https://', d.nome); return }
    try {
      await totemApi.aggiorna(d.id, reale.chiave, { nome: nome.trim(), urlPlayer: url.trim() })
      aggiornaReale(d.id, { nome: nome.trim() })
      toast.success('Impostazioni salvate: il totem riapre la pagina al prossimo contatto.', d.nome)
      onSalvato()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Errore', d.nome) }
  }
  return (
    <section className="gdt__card">
      <header className="gdt__card-head"><h3 className="gdt__card-title">Impostazioni del totem</h3></header>
      <div className="gdt-real__form">
        <InputField name="real-nome" label="Nome" value={nome} maxLength={120} onChange={e => setNome(e.target.value)} />
        <InputField name="real-url" label="Pagina del player" value={url} placeholder="https://…" onChange={e => setUrl(e.target.value)} />
        <button type="button" className="sib-btn sib-btn--primary" disabled={!cambiato} onClick={salva}><i className="fa-solid fa-floppy-disk" aria-hidden="true" /> Salva</button>
      </div>
      <div className="gdt-adm__danger">
        <span>Scollega il totem da Platform: per ricollegarlo servirà un nuovo abbinamento.</span>
        <button type="button" className="gdt-cmd gdt-cmd--danger" onClick={onRimuovi}><i className="fa-solid fa-trash" aria-hidden="true" /><span>Rimuovi totem</span></button>
      </div>
    </section>
  )
}

function MessaggioReale({ nome, onClose, onInvia }: { nome: string; onClose: () => void; onInvia: (testo: string, minuti: number) => void }) {
  const [testo, setTesto] = useState('')
  const [minuti, setMinuti] = useState('30')
  return (
    <Modal open onClose={onClose} title={`Messaggio urgente · ${nome}`} size="sm">
      <div className="gdt-msgform">
        <p className="gdt__sub">Compare in una fascia rossa in primo piano sullo schermo del totem.</p>
        <InputField name="real-msg" label="Testo del messaggio" value={testo} maxLength={90} placeholder="Es. La piscina resta chiusa oggi" onChange={e => setTesto(e.target.value)} />
        <SelectField name="real-msg-durata" label="Resta a schermo per" value={minuti} onChange={e => setMinuti(e.target.value)}
          options={[{ value: '5', label: '5 minuti' }, { value: '30', label: '30 minuti' }, { value: '60', label: '1 ora' }, { value: '240', label: '4 ore' }]} />
        <div className="gdt-shot__acts">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={() => { onClose(); onInvia('', 1) }}>Togli il messaggio</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={!testo.trim()} onClick={() => onInvia(testo.trim(), Number(minuti))}><i className="fa-solid fa-bullhorn" aria-hidden="true" /> Manda in onda</button>
        </div>
      </div>
    </Modal>
  )
}

/** Modale «Collega un totem»: crea il totem in Op.Api e mostra il codice di abbinamento. */
export function CollegaTotem({ open, onClose, onCreato }: { open: boolean; onClose: () => void; onCreato: (id: string) => void }) {
  const aggiungiReale = useTotemStore(s => s.aggiungiReale)
  const [nome, setNome] = useState('')
  const [url, setUrl] = useState('https://sibylla-network.vercel.app/?totem')
  const [busy, setBusy] = useState(false)
  const crea = async () => {
    if (!/^https:\/\//.test(url.trim())) { toast.error('La pagina del player deve iniziare con https://', 'Collega un totem'); return }
    setBusy(true)
    try {
      const r = await totemApi.crea(nome.trim(), url.trim())
      aggiungiReale({ id: r.id, chiave: r.chiave, nome: nome.trim() || 'Totem', creatoIl: new Date().toISOString(), codice: r.codice, codiceScade: r.codiceScade })
      setNome('')
      onCreato(r.id)
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Errore', 'Collega un totem')
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Collega un totem" size="sm">
      <div className="gdt-msgform">
        <p className="gdt__sub">Crea il totem in Platform: riceverai un codice di abbinamento da inserire nell'agente installato sul computer del totem.</p>
        <InputField name="collega-nome" label="Nome del totem" value={nome} maxLength={120} placeholder="Es. Hall · Hotel Archimede" onChange={e => setNome(e.target.value)} />
        <InputField name="collega-url" label="Pagina del player" value={url} onChange={e => setUrl(e.target.value)} hint="Si apre a tutto schermo sul totem; la cambi quando vuoi" />
        <div className="gdt-shot__acts">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={busy || !nome.trim()} onClick={crea}><i className="fa-solid fa-link" aria-hidden="true" /> Crea e mostra il codice</button>
        </div>
      </div>
    </Modal>
  )
}
