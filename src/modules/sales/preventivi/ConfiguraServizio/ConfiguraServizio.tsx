import React, { useEffect, useMemo, useState } from 'react'
import PageHead from '../../../../core/components/PageHead'
import AlertBanner from '../../../../core/components/AlertBanner'
import Tooltip from '../../../../core/components/Tooltip'
import TruncatedText from '../../../../core/components/TruncatedText'
import { InputField, RadioGroup, SelectField, ToggleSwitch } from '../../../../core/components/form'
import { toast } from '../../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../../store/useConfirmStore'
import { useStrutturaPagina } from '../../../../hooks/useStrutturaCorrente'
import {
  DOMINIO_SIBYLLA, configDi, mittenteDi, useConfigInvioMailStore, type ConfigInvioMail,
} from '../../../../store/useConfigInvioMailStore'
import { TEMPLATE_DEFAULT, footerEffettivo } from '../CreaPreventivo/templateSoggiorno'
import { preventivoEsempio } from '../CreaPreventivo/esempio'
import { mailHtml } from '../CreaPreventivo/soggiorno'
import { INVIO_PORTAL, nuovaOperazione, spedisciMail } from '../CreaPreventivo/spedisciMail'
import './ConfiguraServizio.sass'

/**
 * Configura servizio (Gestione dei preventivi): come partono le mail dei
 * preventivi (preventivo, conferma, pagamento non riuscito) e i pagamenti con
 * carta. Per struttura.
 *
 * Le mail partono dal servizio di posta di Sibylla (Mailgun, regione UE,
 * docs/portal-invio-mail-mailgun.md), già autenticato contro lo spam: la
 * struttura non inserisce chiavi né caselle, sceglie solo come appare la mail
 * (nome, Rispondi a, copia nascosta) e, se vuole, un dominio proprio da
 * verificare. Senza server collegato le mail si scaricano come .eml.
 */

const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
const dominioOk = (s: string) => /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s.trim())
const urlOk = (s: string) => /^https:\/\/[^\s/]+\.[^\s]+$/i.test(s.trim())
// Sottodominio dedicato (mail.miohotel.it): gli MX dei rimbalzi non toccano le caselle dell'hotel.
const sottodominio = (s: string) => s.trim().split('.').length >= 3
const radice = (s: string) => s.trim().split('.').slice(-2).join('.')

interface Controllo { ok: boolean; testo: string; sezione: string }

function controlli(c: ConfigInvioMail, emailFooter: string): Controllo[] {
  const out: Controllo[] = []
  out.push({
    ok: c.rispondiA ? emailOk(c.rispondiA) : emailOk(emailFooter),
    testo: 'Indirizzo per le risposte dei clienti', sezione: 'mittente',
  })
  if (c.copiaNascosta) out.push({ ok: emailOk(c.copiaNascosta), testo: 'Indirizzo della copia nascosta', sezione: 'mittente' })
  if (c.dominioProprio) {
    out.push({ ok: dominioOk(c.dominio), testo: 'Dominio di invio', sezione: 'dominio' })
    out.push({ ok: dominioOk(c.dominio) && sottodominio(c.dominio), testo: 'Sottodominio dedicato', sezione: 'dominio' })
    out.push({
      ok: emailOk(c.emailMittente) && !!c.dominio && c.emailMittente.trim().toLowerCase().endsWith('@' + c.dominio.trim().toLowerCase()),
      testo: 'Mittente sul dominio', sezione: 'dominio',
    })
  }
  if (c.urlPubblico) out.push({ ok: urlOk(c.urlPubblico), testo: 'Indirizzo della pagina pubblica (https)', sezione: 'link' })
  if (c.nexiAttivo) {
    out.push({ ok: !!c.nexiAlias.trim(), testo: 'Alias Nexi XPay', sezione: 'nexi' })
    out.push({ ok: !!c.nexiChiave || c.nexiChiaveImpostata, testo: 'Chiave segreta (MAC) Nexi', sezione: 'nexi' })
  }
  return out
}

export default function ConfiguraServizio({ navigate }: { navigate: (p: string) => void }) {
  const [struttura, setStruttura, opzioni] = useStrutturaPagina()
  const salvate = useConfigInvioMailStore((s) => s.config)
  const salvaStore = useConfigInvioMailStore((s) => s.salva)
  const confirm = useConfirmStore((s) => s.confirm)
  const [c, setC] = useState<ConfigInvioMail>(() => configDi(struttura, salvate))
  const [modificato, setModificato] = useState(false)
  const [prova, setProva] = useState('')
  const [inProva, setInProva] = useState(false)

  // Cambiando struttura si carica la sua configurazione.
  useEffect(() => { setC(configDi(struttura, useConfigInvioMailStore.getState().config)); setModificato(false) }, [struttura])

  // Email della struttura dalla sua scheda: risposte dei clienti se "Rispondi a" è vuoto.
  const emailFooter = (footerEffettivo(TEMPLATE_DEFAULT.footer, struttura).email ?? '').trim()
  const set = (patch: Partial<ConfigInvioMail>) => { setC((x) => ({ ...x, ...patch })); setModificato(true) }
  const lista = useMemo(() => controlli(c, emailFooter), [c, emailFooter])
  const mancanti = lista.filter((x) => !x.ok)
  const completa = mancanti.length === 0
  const salvata = salvate[struttura]
  const mitt = mittenteDi(c, struttura)
  const risposte = c.rispondiA.trim() || emailFooter

  const cambiaStruttura = async (s: string) => {
    const ok = !modificato || await confirm({
      title: 'Modifiche non salvate', message: `Passare a ${s} senza salvare la configurazione di ${struttura}?`, confirmLabel: 'Cambia senza salvare', danger: true,
    })
    if (ok) setStruttura(s)
  }
  const salva = () => {
    salvaStore(struttura, c)
    setC((x) => ({ ...x, nexiChiaveImpostata: x.nexiChiaveImpostata || !!x.nexiChiave }))
    setModificato(false)
    toast.success(completa
      ? 'Configurazione completa e salvata.'
      : `Configurazione salvata: ${mancanti.length === 1 ? 'resta un dato da sistemare' : `restano ${mancanti.length} dati da sistemare`}.`, struttura)
  }
  const copia = (testo: string, cosa: string) => { navigator.clipboard?.writeText(testo); toast.info(`${cosa} copiato`) }

  // Mail di prova: il preventivo d'esempio della struttura, spedito (o scaricato) all'indirizzo indicato.
  const inviaProva = async () => {
    if (!emailOk(prova) || inProva) return
    if (modificato) salvaStore(struttura, c)
    setInProva(true)
    const pr = { ...preventivoEsempio(struttura, TEMPLATE_DEFAULT.id), cliente: 'Cliente di prova', email: prova.trim() }
    const esito = await spedisciMail({
      pr, tipo: 'preventivo', prova: true, oggetto: `Prova · preventivo di ${struttura}`,
      htmlInvio: mailHtml(pr, { template: TEMPLATE_DEFAULT, invio: true }), rispondiA: risposte,
      nomeFile: `Prova ${struttura}`, idOperazione: nuovaOperazione(),
    })
    setInProva(false)
    if (esito.ok) toast.success(esito.messaggio, 'Mail di prova')
    else toast.error(esito.messaggio, 'Mail di prova')
  }

  // Record DNS del dominio proprio (forma di Mailgun, regione UE): la chiave DKIM la dà il servizio quando aggiunge il dominio.
  const dom = c.dominio.trim() || 'mail.tuodominio.it'
  const dns = [
    { tipo: 'TXT', nome: dom, valore: 'v=spf1 include:mailgun.org ~all', scopo: 'SPF: autorizza il servizio di Sibylla a spedire per il dominio' },
    { tipo: 'TXT', nome: `<selettore>._domainkey.${dom}`, valore: 'Chiave DKIM: la fornisce Sibylla quando aggiunge il dominio', scopo: 'DKIM: firma le mail, evita lo spam' },
    { tipo: 'MX', nome: dom, valore: '10 mxa.eu.mailgun.org', scopo: 'Rimbalzi: notifiche di mancata consegna (solo sul sottodominio)' },
    { tipo: 'MX', nome: dom, valore: '10 mxb.eu.mailgun.org', scopo: 'Rimbalzi: secondo server' },
    { tipo: 'CNAME', nome: `email.${dom}`, valore: 'eu.mailgun.org', scopo: 'Tracciamento delle aperture dal tuo dominio' },
    { tipo: 'TXT', nome: `_dmarc.${dom}`, valore: `v=DMARC1; p=none; rua=mailto:dmarc@${radice(dom)}`, scopo: 'DMARC: regola per le mail non firmate' },
  ]
  const base = c.urlPubblico.trim().replace(/\/+$/, '') || 'https://<pagina pubblica>'
  const urlNexi = [
    { label: 'URL di ritorno (esito al cliente)', valore: `${base}/pagamento/esito` },
    { label: 'URL di notifica (server-to-server)', valore: `${base}/api/nexi/notifica` },
    { label: 'URL di annullamento', valore: `${base}/pagamento/annullato` },
  ]

  const segreto = (name: string, label: string, valore: string, impostata: boolean, onChange: (v: string) => void, hint?: string) => (
    <InputField name={name} label={label} required type="password" value={valore} autoComplete="new-password"
      placeholder={impostata && !valore ? '•••••••• inserita in precedenza: reinseriscila per il server' : ''} hint={hint}
      onChange={(e) => onChange(e.target.value)} />
  )
  // Completa solo se la sezione ha dati richiesti e sono tutti a posto.
  const sezioneOk = (s: string) => lista.some((x) => x.sezione === s) && !lista.some((x) => x.sezione === s && !x.ok)
  // Icona di sezione allo standard piattaforma (fa-solid, blu, 16px, senza riquadro);
  // a sezione completa la spunta verde accanto al titolo.
  const Ico = ({ ico }: { ico: string }) => <i className={`fa-solid ${ico} cfgsrv__sec-ico`} aria-hidden="true" />
  const Ok = ({ s }: { s: string }) => (sezioneOk(s)
    ? <Tooltip text="Sezione completa"><i className="fa-solid fa-circle-check cfgsrv__sec-ok" aria-label="Sezione completa" /></Tooltip>
    : null)

  return (
    <div className="cfgsrv">
      <PageHead title="Configura servizio" subtitle="Come partono le mail dei preventivi e i pagamenti con carta"
        onBack={() => navigate('crea-preventivo')} />

      <div className="cfgsrv__top">
        <SelectField name="cfg-struttura" label="Struttura" value={struttura} onChange={(e) => cambiaStruttura(e.target.value)} options={opzioni} />
        <span className={'cfgsrv__stato ' + (completa ? 'is-ok' : 'is-warn')}>
          <i className={'fa-solid ' + (completa ? 'fa-circle-check' : 'fa-circle-exclamation')} aria-hidden="true" />
          {!completa ? `${mancanti.length === 1 ? 'Un dato' : `${mancanti.length} dati`} da sistemare`
            : INVIO_PORTAL ? 'Pronto: le mail partono dal servizio di posta Sibylla' : 'Dati completi · in attesa del collegamento al server di invio'}
        </span>
        {salvata?.aggiornato && <span className="cfgsrv__agg">Salvata il {salvata.aggiornato}</span>}
      </div>

      {!INVIO_PORTAL && (
        <AlertBanner type="info">
          Il server di invio non è ancora collegato alla piattaforma: fino ad allora le mail dei preventivi si scaricano come file .eml,
          già conformi, da spedire dal programma di posta. Questa pagina prepara i dati che serviranno al collegamento.
        </AlertBanner>
      )}

      <div className="cfgsrv__layout">
        <div className="cfgsrv__main">
          {/* 1. Servizio */}
          <section className="cfgsrv__card">
            <header className="cfgsrv__head"><Ico ico="fa-paper-plane" /><div><h3>Servizio di posta Sibylla</h3><span>Da dove partono le mail ai clienti</span></div></header>
            <div className="cfgsrv__body">
              <p className="cfgsrv__testo">
                Le mail partono dal servizio di posta di Sibylla, con server in Europa, già autenticato contro lo spam (SPF, DKIM e DMARC sul
                dominio <strong>{DOMINIO_SIBYLLA}</strong>). Non servono chiavi né caselle: rimbalzi e segnalazioni di spam arrivano nel Centro notifiche.
              </p>
              <dl className="cfgsrv__anteprima" aria-label="Come vede la mail il cliente">
                <dt>Da</dt><dd><TruncatedText text={`${mitt.nome} <${mitt.email}>`} /></dd>
                <dt>Rispondi a</dt><dd>{risposte ? <TruncatedText text={risposte} /> : <span className="cfgsrv__manca">da indicare nel mittente</span>}</dd>
                {c.copiaNascosta && <><dt>Copia nascosta</dt><dd><TruncatedText text={c.copiaNascosta} /></dd></>}
              </dl>
            </div>
          </section>

          {/* 2. Mittente */}
          <section className="cfgsrv__card">
            <header className="cfgsrv__head"><Ico ico="fa-id-card" /><div><h3>Mittente <Ok s="mittente" /></h3><span>Come appare la mail al cliente e dove arrivano le risposte</span></div></header>
            <div className="cfgsrv__body">
              <div className="cfgsrv__grid">
                <InputField name="from-nome" label="Nome del mittente" value={c.nomeMittente} placeholder={struttura}
                  hint='Compare come "Nome via Sibylla"' onChange={(e) => set({ nomeMittente: e.target.value })} />
                <InputField name="reply" label="Rispondi a" type="email" required={!emailFooter} value={c.rispondiA}
                  placeholder={emailFooter || 'prenotazioni@miohotel.it'}
                  hint={emailFooter ? "Vuoto = l'email della struttura. Qui arrivano anche le accettazioni dal pulsante della mail" : 'Qui arrivano le risposte e le accettazioni dal pulsante della mail'}
                  onChange={(e) => set({ rispondiA: e.target.value.trim() })} error={c.rispondiA && !emailOk(c.rispondiA) ? 'Indirizzo non valido' : undefined} />
                <InputField name="bcc" label="Copia nascosta all'hotel" type="email" value={c.copiaNascosta} placeholder="Per archiviare ogni mail inviata"
                  onChange={(e) => set({ copiaNascosta: e.target.value.trim() })} error={c.copiaNascosta && !emailOk(c.copiaNascosta) ? 'Indirizzo non valido' : undefined} />
              </div>
            </div>
          </section>

          {/* 3. Dominio proprio */}
          <section className="cfgsrv__card">
            <header className="cfgsrv__head">
              <Ico ico="fa-globe" />
              <div><h3>Spedisci dal tuo dominio {c.dominioProprio && <Ok s="dominio" />}</h3><span>Facoltativo: le mail partono da un indirizzo dell'hotel invece che da Sibylla</span></div>
              <ToggleSwitch label="Attivo" checked={c.dominioProprio} onChange={(v) => set({ dominioProprio: v })} className="cfgsrv__show" />
            </header>
            {c.dominioProprio && (
              <div className="cfgsrv__body">
                <div className="cfgsrv__grid">
                  <InputField name="dominio" label="Dominio di invio" required value={c.dominio} placeholder="mail.miohotel.it"
                    onChange={(e) => set({ dominio: e.target.value.trim().toLowerCase() })}
                    error={c.dominio && !dominioOk(c.dominio) ? 'Dominio non valido' : c.dominio && !sottodominio(c.dominio) ? 'Usa un sottodominio dedicato, es. mail.' + c.dominio : undefined}
                    hint="Un sottodominio dedicato: così le caselle di posta dell'hotel non vengono toccate" />
                  <InputField name="from-mail" label="Indirizzo del mittente" required type="email" value={c.emailMittente}
                    placeholder={`prenotazioni@${dom}`} onChange={(e) => set({ emailMittente: e.target.value.trim() })}
                    error={c.emailMittente && !emailOk(c.emailMittente) ? 'Indirizzo non valido'
                      : c.emailMittente && c.dominio && !c.emailMittente.toLowerCase().endsWith('@' + c.dominio.toLowerCase()) ? `Deve finire con @${c.dominio}` : undefined} />
                </div>
                <span className="cfgsrv__group">Record DNS da pubblicare</span>
                <div className="sib-table-wrap cfgsrv__dns">
                  <table className="sib-table">
                    <colgroup><col className="cfgsrv__c-tipo" /><col className="cfgsrv__c-nome" /><col /><col className="cfgsrv__c-stato" /><col className="cfgsrv__c-az" /></colgroup>
                    <thead><tr><th>Tipo</th><th>Nome</th><th>Valore</th><th>Stato</th><th aria-label="Copia" /></tr></thead>
                    <tbody>
                      {dns.map((r, i) => (
                        <tr key={i}>
                          <td>{r.tipo}</td>
                          <td><TruncatedText text={r.nome} /></td>
                          <td><TruncatedText text={r.valore} full={`${r.valore} · ${r.scopo}`} /></td>
                          <td><span className="cfgsrv__verifica"><i className="fa-solid fa-clock" aria-hidden="true" /> Da verificare</span></td>
                          <td>
                            <Tooltip text="Copia il valore">
                              <button type="button" className="sib-btn sib-btn--icon cfgsrv__ico" aria-label={`Copia ${r.tipo} ${r.nome}`} onClick={() => copia(r.valore, 'Valore')}>
                                <i className="fa-solid fa-copy" aria-hidden="true" />
                              </button>
                            </Tooltip>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="cfgsrv__hint">
                  Li pubblica chi gestisce il DNS dell'hotel (registrar o hosting). La chiave DKIM e la verifica del dominio le fa Sibylla
                  quando il server di invio è collegato. Fino alla verifica le mail partono da {mitt.email} a nome della struttura.
                </p>
              </div>
            )}
          </section>

          {/* 4. Link */}
          <section className="cfgsrv__card">
            <header className="cfgsrv__head"><Ico ico="fa-link" /><div><h3>Link nelle mail <Ok s="link" /></h3><span>La pagina che si apre dai pulsanti Accetta, Paga e Riprova</span></div></header>
            <div className="cfgsrv__body">
              <div className="cfgsrv__grid">
                <InputField name="url" label="Indirizzo della pagina pubblica" value={c.urlPubblico} placeholder="https://preventivi.miohotel.it"
                  onChange={(e) => set({ urlPubblico: e.target.value.trim() })} error={c.urlPubblico && !urlOk(c.urlPubblico) ? 'Serve un indirizzo https://' : undefined}
                  hint="Facoltativo: vuoto = l'indirizzo fornito da Sibylla. Finché la pagina pubblica non è attiva, i pulsanti rispondono alla struttura via mail" />
                <SelectField name="validita" label="Validità dei link" value={String(c.validitaLink)} onChange={(e) => set({ validitaLink: Number(e.target.value) })}
                  options={[7, 15, 30, 60, 90].map((g) => ({ value: String(g), label: `${g} giorni` }))} />
              </div>
            </div>
          </section>

          {/* 5. Nexi */}
          <section className="cfgsrv__card">
            <header className="cfgsrv__head">
              <Ico ico="fa-credit-card" />
              <div><h3>Pagamenti con carta · Nexi XPay {c.nexiAttivo && <Ok s="nexi" />}</h3><span>Caparra o saldo dopo l'accettazione della proposta</span></div>
              <ToggleSwitch label="Attivi" checked={c.nexiAttivo} onChange={(v) => set({ nexiAttivo: v })} className="cfgsrv__show" />
            </header>
            {c.nexiAttivo && (
              <div className="cfgsrv__body">
                <RadioGroup name="nexi-amb" label="Ambiente" value={c.nexiAmbiente} onChange={(v) => set({ nexiAmbiente: v as 'test' | 'produzione' })}
                  options={[{ value: 'test', label: 'Test (nessun addebito)' }, { value: 'produzione', label: 'Produzione' }]} />
                <div className="cfgsrv__grid">
                  <InputField name="nexi-alias" label="Alias" required value={c.nexiAlias} placeholder="ALIAS_WEB_00000000" autoComplete="off" onChange={(e) => set({ nexiAlias: e.target.value.trim() })}
                    hint="Nel back office Nexi XPay, sezione Amministrazione › Gestione chiavi" />
                  {segreto('nexi-mac', 'Chiave segreta (MAC)', c.nexiChiave, c.nexiChiaveImpostata, (v) => set({ nexiChiave: v }), 'Firma le richieste di pagamento: non va mai condivisa')}
                </div>
                <span className="cfgsrv__group">Da comunicare a Nexi</span>
                <ul className="cfgsrv__urls">
                  {urlNexi.map((u) => (
                    <li key={u.label}>
                      <span>{u.label}</span>
                      <code><TruncatedText text={u.valore} /></code>
                      <Tooltip text="Copia l'indirizzo">
                        <button type="button" className="sib-btn sib-btn--icon cfgsrv__ico" aria-label={`Copia ${u.label}`} onClick={() => copia(u.valore, 'Indirizzo')}>
                          <i className="fa-solid fa-copy" aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Riepilogo */}
        <aside className="cfgsrv__aside">
          <div className="cfgsrv__check">
            <h4>Verifica dei dati</h4>
            <ul>
              {lista.map((x) => (
                <li key={x.testo} className={x.ok ? 'is-ok' : ''}>
                  <i className={'fa-solid ' + (x.ok ? 'fa-circle-check' : 'fa-circle')} aria-hidden="true" /> {x.testo}
                </li>
              ))}
            </ul>
            <button type="button" className="sib-btn sib-btn--primary" onClick={salva}>
              <i className="fa-regular fa-floppy-disk" aria-hidden="true" /> Salva configurazione
            </button>
            {modificato && <span className="cfgsrv__dirty"><i className="fa-solid fa-circle" aria-hidden="true" /> Modifiche non salvate</span>}
          </div>

          <div className="cfgsrv__check">
            <h4>Mail di prova</h4>
            <InputField name="prova" label={INVIO_PORTAL ? 'Invia una prova a' : 'Scarica una prova per'} type="email" value={prova} placeholder="tuo@indirizzo.it"
              onChange={(e) => setProva(e.target.value)} error={prova && !emailOk(prova) ? 'Indirizzo non valido' : undefined} />
            <button type="button" className="sib-btn sib-btn--secondary cfgsrv__full" disabled={!emailOk(prova) || inProva} onClick={() => void inviaProva()}>
              <i className={INVIO_PORTAL ? 'fa-regular fa-paper-plane' : 'fa-regular fa-download'} aria-hidden="true" /> {INVIO_PORTAL ? 'Invia la prova' : 'Scarica la prova (.eml)'}
            </button>
            <p className="cfgsrv__hint">Un preventivo d'esempio della struttura, col template Classico e il mittente configurato qui.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
