import React, { useMemo, useState } from 'react'
import PageHead from '../../../core/components/PageHead'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import { DatePickerField, InputField, SelectField, ToggleSwitch } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { REPARTI_HR } from '../../../store/useHrGestioneStore'
import {
  DIPENDENTI_PRESENZE, useGiornataPresenze, useRegistroPresenzeStore, type DipendentePresenze,
} from '../../../store/useRegistroPresenzeStore'
import {
  chiaveGiorno, festivitaNazionale, fmtOre, GSETT, hhmmToMin, isoDi, MESI_LUNGHI, minToHHMM, repartoIcon,
  type Timbratura, type VersoTimbratura,
} from '../_presenze/presenze.model'
import { POSTAZIONI } from '../_presenze/ModaleTimbrature'
import {
  ETICHETTA_DISCREPANZA, verificaGiornata, useVerificaTurni, type Discrepanza,
} from '../_presenze/coerenzaTurni'
import { useStrutturaCorrente } from '../../../hooks/useStrutturaCorrente'
import { useRegoleTimbraturaStore, REGOLE_TIMBRATURA_DEFAULT, type RegoleTimbratura } from '../../../store/useRegoleTimbraturaStore'
import {
  FASCIA_INFO, assenzaDi, repartoDi, sedeAbituale, settimanaPianificata, strutturaTurno, turnoDi, useTurniPersonaleStore,
  type TurnoDelGiorno,
} from '../../../store/useTurniPersonaleStore'
import { useHrGestioneStore } from '../../../store/useHrGestioneStore'
import { exportXls } from '../hrExport'
import '../_presenze/RegistroMensile.sass'
import './Timbrature.sass'

/**
 * Timbrature — HR › Gestione delle presenze.
 * Lo storico delle entrate e uscite del personale, con lo stesso stile a
 * griglia del Registro presenze (vista dettagliata): un riquadro per
 * dipendente con i giorni del mese in colonna e, per riga, ogni coppia
 * entrata/uscita e le ore lavorate. Clic su un orario per correggerlo o
 * eliminarlo, doppio clic su una casella vuota per aggiungere la timbratura.
 * QR di timbratura, kiosk e app dipendenti sono in «Qr Code & kiosk».
 * Ogni giornata si confronta col turno (riga «Turno»): le timbrature fuori
 * orario, in un'altra struttura o in un giorno senza turno sono segnate, e
 * le regole del controllo si impostano da «Regole di timbratura».
 */

interface FormTimbratura {
  /** Timbratura in modifica: giorno e id d'origine. */
  orig?: { dipId: number; iso: string; id: string }
  dipId: string
  data: string
  ora: string
  verso: VersoTimbratura
  postazione: string
  struttura: string
  note: string
}

interface Coppia { entrata?: Timbratura; uscita?: Timbratura }

interface GiornoTimbr {
  iso: string
  n: number
  dow: number
  oggi: boolean
  futuro: boolean
  festivita: string | null
  coppie: Coppia[]
  lavorati: number
  manuale: boolean
  /** Turno pianificato del giorno (solo nelle settimane con i turni). */
  turno: TurnoDelGiorno | null
  pianificato: boolean
  sede: string
  discrepanza: Discrepanza | null
}

const fmtData = (iso: string) => iso.split('-').reverse().join('/')
const MESI_BREVI = MESI_LUNGHI.map((m) => m.slice(0, 3).toLowerCase())
const ORDINALI = ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª']

/** Timbrature del giorno in coppie entrata → uscita, in ordine d'orario. */
function coppieDi(timbrature: Timbratura[]): Coppia[] {
  const out: Coppia[] = []
  ;[...timbrature].sort((a, b) => a.min - b.min).forEach((t) => {
    const ultima = out[out.length - 1]
    if (t.verso === 'entrata' || !ultima || ultima.uscita) out.push(t.verso === 'entrata' ? { entrata: t } : { uscita: t })
    else ultima.uscita = t
  })
  return out
}

const lavoratiDi = (coppie: Coppia[]) => coppie.reduce((s, c) => s + (c.entrata && c.uscita ? Math.max(0, c.uscita.min - c.entrata.min) : 0), 0)

export default function Timbrature({ navigate }: { navigate: (p: string) => void }) {
  const giornata = useGiornataPresenze()
  const timbratureManuali = useRegistroPresenzeStore((s) => s.timbrature)
  const impostaTimbrature = useRegistroPresenzeStore((s) => s.impostaTimbrature)
  const confirm = useConfirmStore((s) => s.confirm)

  const oggi = new Date()
  const oggiIso = isoDi(oggi)
  const [anno, setAnno] = useState(oggi.getFullYear())
  const [mese, setMese] = useState(oggi.getMonth())
  const [reparto, setReparto] = useState('')
  const [cerca, setCerca] = useState('')
  const [form, setForm] = useState<FormTimbratura | null>(null)
  const [soloDiscrepanze, setSoloDiscrepanze] = useState(false)
  const [modRegole, setModRegole] = useState(false)
  const verifica = useVerificaTurni()
  const turniSt = {
    assegnazioni: useTurniPersonaleStore((s) => s.assegnazioni),
    fasce: useTurniPersonaleStore((s) => s.fasce),
    orari: useTurniPersonaleStore((s) => s.orari),
    sedi: useTurniPersonaleStore((s) => s.sedi),
  }
  const richieste = useHrGestioneStore((s) => s.richieste)
  const regole = useRegoleTimbraturaStore((s) => s.regole)
  const setRegole = useRegoleTimbraturaStore((s) => s.setRegole)
  const { elenco } = useStrutturaCorrente()

  const nudgeMese = (d: number) => {
    const x = new Date(anno, mese + d, 1)
    setAnno(x.getFullYear()); setMese(x.getMonth())
  }
  const vaiAOggi = () => { setAnno(oggi.getFullYear()); setMese(oggi.getMonth()) }

  const filtrati = useMemo(() => DIPENDENTI_PRESENZE.filter((d) =>
    (!reparto || d.reparto === reparto) &&
    (!cerca.trim() || `${d.nome} ${d.cognome}`.toLowerCase().includes(cerca.trim().toLowerCase()))), [reparto, cerca])

  // Giorni del mese per dipendente (fino a oggi: le timbrature future non esistono ancora).
  const mesePerDip = useMemo(() => {
    const nGiorni = new Date(anno, mese + 1, 0).getDate()
    const m = new Map<number, GiornoTimbr[]>()
    filtrati.forEach((dip) => {
      const giorni: GiornoTimbr[] = []
      for (let n = 1; n <= nGiorni; n++) {
        const d = new Date(anno, mese, n)
        const iso = isoDi(d)
        const futuro = iso > oggiIso
        const coppie = futuro ? [] : coppieDi(giornata(dip.id, iso).timbrature)
        const pianificato = settimanaPianificata(turniSt, iso)
        const turno = pianificato ? turnoDi(turniSt, dip.id, iso) : null
        giorni.push({
          iso, n, dow: d.getDay(), oggi: iso === oggiIso, futuro, festivita: festivitaNazionale(d),
          coppie, lavorati: lavoratiDi(coppie), manuale: !!timbratureManuali[chiaveGiorno(dip.id, iso)],
          turno, pianificato, sede: turno ? strutturaTurno(turno, dip.id, elenco) : '',
          discrepanza: futuro ? null : verifica(dip, iso),
        })
      }
      m.set(dip.id, giorni)
    })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrati, anno, mese, oggiIso, giornata, timbratureManuali, verifica, turniSt.assegnazioni, turniSt.fasce, turniSt.orari, turniSt.sedi, elenco])

  const dipendenti = useMemo(() => !soloDiscrepanze ? filtrati
    : filtrati.filter((d) => (mesePerDip.get(d.id) ?? []).some((g) => g.discrepanza)), [filtrati, soloDiscrepanze, mesePerDip])
  const nDiscrepanze = useMemo(() => filtrati.reduce((s, d) => s + (mesePerDip.get(d.id) ?? []).filter((g) => g.discrepanza).length, 0), [filtrati, mesePerDip])

  // ── Nuova / modifica / elimina ──
  const nuova = (dipId = '', data = oggiIso, verso: VersoTimbratura = 'entrata') => setForm({
    dipId, data, ora: data === oggiIso ? minToHHMM(oggi.getHours() * 60 + oggi.getMinutes()) : verso === 'entrata' ? '09:00' : '18:00',
    verso, postazione: 'inserita dall\'HR', struttura: strutturaPrevista(Number(dipId), data), note: '',
  })
  const modifica = (dip: DipendentePresenze, iso: string, t: Timbratura) => setForm({
    orig: { dipId: dip.id, iso, id: t.id },
    dipId: String(dip.id), data: iso, ora: minToHHMM(t.min), verso: t.verso, postazione: t.postazione,
    struttura: strutturaTimbratura(dip.id, iso, t), note: t.note ?? '',
  })

  /** Struttura del turno del giorno (o quella abituale): proposta per la nuova timbratura. */
  function strutturaPrevista(dipId: number, iso: string) {
    if (!dipId) return elenco[0] ?? ''
    const t = turnoDi(turniSt, dipId, iso)
    return t ? strutturaTurno(t, dipId, elenco) : sedeAbituale(dipId, elenco)
  }
  /** Struttura in cui è stata timbrata (le generate seguono il turno, salvo quelle «fuori sede»). */
  function strutturaTimbratura(dipId: number, iso: string, t: Timbratura) {
    if (t.struttura) return t.struttura
    const sede = strutturaPrevista(dipId, iso)
    const altre = elenco.filter((x) => x !== sede)
    return t.fuoriSede && altre.length ? altre[sede.length % altre.length] : sede
  }

  /** Controllo dal vivo nella modale: la timbratura così com'è torna col turno? */
  const anteprima = useMemo(() => {
    if (!form?.dipId || !form.data || !form.ora) return null
    const dipId = Number(form.dipId)
    const dip = DIPENDENTI_PRESENZE.find((d) => d.id === dipId)
    if (!dip || !settimanaPianificata(turniSt, form.data)) return null
    const voce: Timbratura = { id: form.orig?.id ?? 'nuova', min: hhmmToMin(form.ora), verso: form.verso, postazione: form.postazione, struttura: form.struttura || undefined }
    const stessa = form.orig && form.orig.dipId === dipId && form.orig.iso === form.data
    const lista = giornata(dipId, form.data).timbrature
      .filter((t) => !stessa || t.id !== voce.id)
      .map((t) => ({ ...t, struttura: strutturaTimbratura(dipId, form.data, t) }))
    const assenza = assenzaDi(richieste, dipId, form.data)
    const x = verificaGiornata(dip, form.data, [...lista, voce], turnoDi(turniSt, dipId, form.data), assenza && !assenza.inAttesa ? assenza : null,
      { orari: turniSt.orari[repartoDi(dipId)], elenco, regole, oggiIso, adesso: 24 * 60 })
    return x && x.timbratura?.id === voce.id ? x : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, oggiIso, giornata, richieste, regole, elenco, turniSt.assegnazioni, turniSt.fasce, turniSt.orari, turniSt.sedi])

  function salva() {
    if (!form || !form.dipId || !form.data || !form.ora) return
    const dipId = Number(form.dipId)
    const voce: Timbratura = {
      id: form.orig?.id ?? `t${Date.now()}`,
      min: hhmmToMin(form.ora), verso: form.verso, postazione: form.postazione, note: form.note.trim() || undefined,
      ...(form.struttura ? { struttura: form.struttura } : {}),
    }
    const stessoGiorno = form.orig && form.orig.dipId === dipId && form.orig.iso === form.data
    if (form.orig && !stessoGiorno) {
      // Spostata su un altro giorno o dipendente: esce dalla giornata d'origine.
      const o = form.orig
      impostaTimbrature(chiaveGiorno(o.dipId, o.iso), giornata(o.dipId, o.iso).timbrature.filter((t) => t.id !== o.id))
    }
    const lista = giornata(dipId, form.data).timbrature
    impostaTimbrature(chiaveGiorno(dipId, form.data), stessoGiorno ? lista.map((t) => (t.id === voce.id ? voce : t)) : [...lista, voce])
    const nome = DIPENDENTI_PRESENZE.find((d) => d.id === dipId)
    if (anteprima) toast.warning(`${anteprima.titolo}: messaggio inviato all'ufficio del personale${regole.avvisaDipendente ? ` e a ${nome?.nome} nell'App Op!` : ''}.`, 'Timbrature')
    toast.success(`${voce.verso === 'entrata' ? 'Entrata' : 'Uscita'} delle ${form.ora} di ${nome?.nome} ${nome?.cognome} ${form.orig ? 'aggiornata' : 'registrata'}.`, form.orig ? 'Timbratura modificata' : 'Timbratura aggiunta')
    setForm(null)
  }

  async function elimina() {
    if (!form?.orig) return
    const o = form.orig
    const dip = DIPENDENTI_PRESENZE.find((d) => d.id === o.dipId)
    const t = giornata(o.dipId, o.iso).timbrature.find((x) => x.id === o.id)
    if (!dip || !t) return
    const ok = await confirm({
      title: 'Elimina timbratura',
      message: `Eliminare l'${t.verso} delle ${minToHHMM(t.min)} del ${fmtData(o.iso)} di ${dip.nome} ${dip.cognome}? La presenza della giornata verrà ricalcolata.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    impostaTimbrature(chiaveGiorno(o.dipId, o.iso), giornata(o.dipId, o.iso).timbrature.filter((x) => x.id !== o.id))
    toast.success('Timbratura eliminata.', 'Eliminata')
    setForm(null)
  }

  function esporta() {
    const righe: string[][] = []
    dipendenti.forEach((dip) => (mesePerDip.get(dip.id) ?? []).forEach((g) => g.coppie.forEach((c) => {
      ;[c.entrata, c.uscita].forEach((t) => t && righe.push([
        `${dip.nome} ${dip.cognome}`, dip.reparto, t.verso === 'entrata' ? 'Entrata' : 'Uscita', fmtData(g.iso), minToHHMM(t.min), t.postazione,
        strutturaTimbratura(dip.id, g.iso, t),
        g.turno ? `${FASCIA_INFO[g.turno.fascia].nome} ${g.turno.orario.inizio}–${g.turno.orario.fine} · ${g.sede}` : g.pianificato ? 'Riposo' : '',
        g.discrepanza?.timbratura?.id === t.id ? g.discrepanza.tipi.map((x) => ETICHETTA_DISCREPANZA[x]).join(', ') : '',
        t.note ?? '',
      ]))
    })))
    exportXls(`timbrature_${anno}-${String(mese + 1).padStart(2, '0')}`, ['Dipendente', 'Reparto', 'Tipo', 'Data', 'Ora', 'Postazione', 'Struttura', 'Turno', 'Non coincide', 'Note'], righe)
  }

  return (
    <div className="tmb">
      <PageHead
        title="Timbrature"
        subtitle="Storico delle entrate e uscite del personale, giorno per giorno"
        onBack={() => navigate('home')}
        actions={
          <div className="tmb__head-actions">
            <button type="button" className="sib-btn sib-btn--secondary" onClick={() => setModRegole(true)}>
              <i className="fa-solid fa-user-clock" aria-hidden="true" />Regole di timbratura
            </button>
            <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('hr-qr-kiosk')}>
              <i className="fa-solid fa-qrcode" aria-hidden="true" />Qr Code & kiosk
            </button>
            <button type="button" className="sib-btn sib-btn--primary" onClick={() => nuova()}>
              <i className="fa-solid fa-plus" aria-hidden="true" />Nuova timbratura
            </button>
          </div>
        }
      />

      <div className="tmb__toolbar">
        <SelectField name="reparto" label="Reparto" className="tmb__f-rep" value={reparto} onChange={(e) => setReparto(e.target.value)}
          options={[{ value: '', label: 'Tutti i reparti' }, ...REPARTI_HR.map((r) => ({ value: r, label: r }))]} />
        <InputField name="ricerca" label="Cerca" className="tmb__f-cerca" placeholder="Cerca dipendente" value={cerca} onChange={(e) => setCerca(e.target.value)} />
        <ToggleSwitch className="tmb__f-disc" checked={soloDiscrepanze} onChange={setSoloDiscrepanze}
          label={`Solo chi non coincide col turno (${nDiscrepanze})`} />
        <div className="tmb__tools">
          <div className="tmb__periodo">
            <Tooltip text="Mese precedente">
              <button type="button" className="tmb__per-btn" aria-label="Mese precedente" onClick={() => nudgeMese(-1)}>
                <i className="fa-solid fa-chevron-left" />
              </button>
            </Tooltip>
            <span className="tmb__per-label">{MESI_LUNGHI[mese]} {anno}</span>
            <Tooltip text="Mese successivo">
              <button type="button" className="tmb__per-btn" aria-label="Mese successivo" onClick={() => nudgeMese(1)}>
                <i className="fa-solid fa-chevron-right" />
              </button>
            </Tooltip>
          </div>
          <button type="button" className="sib-btn sib-btn--ghost tmb__oggi" onClick={vaiAOggi}>Oggi</button>
          <Tooltip text="Timbrature del mese in Excel">
            <button type="button" className="tmb__icon-btn" onClick={esporta} disabled={!dipendenti.length} aria-label="Timbrature del mese in Excel">
              <i className="fa-regular fa-file-xls" />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="rpm">
        <div className="rpm__legend" aria-label="Legenda">
          <span className="rpm__leg"><span className="tmb__leg-dot tmb__leg-dot--in" aria-hidden="true" />Entrata</span>
          <span className="rpm__leg"><span className="tmb__leg-dot tmb__leg-dot--out" aria-hidden="true" />Uscita</span>
          <span className="rpm__leg"><i className="fa-solid fa-triangle-exclamation tmb__warn" aria-hidden="true" />Timbratura mancante</span>
          <span className="rpm__leg"><span className="tmb__leg-fasce"><b className="tmb__f tmb__f--M">M</b><b className="tmb__f tmb__f--P">P</b><b className="tmb__f tmb__f--N">N</b></span>Turno del giorno</span>
          <span className="rpm__leg"><i className="fa-solid fa-circle-exclamation tmb__ko" aria-hidden="true" />Non coincide col turno</span>
          <span className="rpm__legend-end">
            <span className="rpm__leg"><i className="fa-solid fa-pen" aria-hidden="true" />Inserita o corretta dall'HR</span>
          </span>
        </div>

        {dipendenti.map((dip) => {
          const giorni = mesePerDip.get(dip.id) ?? []
          const righeCoppie = Math.max(1, ...giorni.map((g) => g.coppie.length))
          const nTimbr = giorni.reduce((s, g) => s + g.coppie.reduce((k, c) => k + (c.entrata ? 1 : 0) + (c.uscita ? 1 : 0), 0), 0)
          const daApp = giorni.reduce((s, g) => s + g.coppie.reduce((k, c) => k + [c.entrata, c.uscita].filter((t) => t?.postazione === 'App Op!').length, 0), 0)
          const mancanti = giorni.filter((g) => !g.oggi && g.coppie.some((c) => !c.entrata || !c.uscita)).length
          const manuali = giorni.filter((g) => g.manuale && g.coppie.length).length
          const fuoriTurno = giorni.filter((g) => g.discrepanza).length
          const oreTot = giorni.reduce((s, g) => s + g.lavorati, 0)
          return (
            <section key={dip.id} className="rpm__card">
              <header className="rpm__head">
                <span className="rpm__avatar rpm__avatar--ini">{dip.nome[0]}{dip.cognome[0]}</span>
                <span className="rpm__nome">{dip.nome} {dip.cognome}</span>
                <span className="rpm__reparto"><i className={`fa-solid ${repartoIcon(dip.reparto)}`} aria-hidden="true" />{dip.reparto}</span>
              </header>

              <table className="rpm__grid tmb__grid">
                <colgroup>
                  <col className="rpm__c-label" />
                  {giorni.map((g) => <col key={g.iso} />)}
                  <col className="rpm__c-tot" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="row">Giorno</th>
                    {giorni.map((g) => (
                      <th key={g.iso} className={cls(g)}>
                        {g.festivita ? <Tooltip text={g.festivita}><span className="rpm__fest">{g.n}</span></Tooltip> : g.n}
                      </th>
                    ))}
                    <th className="rpm__tot-col">Totale</th>
                  </tr>
                  <tr className="rpm__r-gsett">
                    <th scope="row">G. sett.</th>
                    {giorni.map((g) => <th key={g.iso} className={cls(g)}>{GSETT[g.dow]}</th>)}
                    <th className="rpm__tot-col" />
                  </tr>
                </thead>
                <tbody>
                  <tr className="tmb__r-turno">
                    <th scope="row">Turno</th>
                    {giorni.map((g) => (
                      <td key={g.iso} className={`${cls(g)} tmb__cell--ro`}>
                        <CellaTurno g={g} multi={elenco.length > 1} />
                      </td>
                    ))}
                    <td className="rpm__tot-col" />
                  </tr>
                  {Array.from({ length: righeCoppie }).flatMap((_, k) => (['entrata', 'uscita'] as const).map((verso) => (
                    <tr key={`${k}-${verso}`} className={verso === 'uscita' && k < righeCoppie - 1 ? 'tmb__r-sep' : undefined}>
                      <th scope="row">{righeCoppie > 1 ? `${ORDINALI[k] ?? `${k + 1}ª`} ${verso}` : verso === 'entrata' ? 'Entrata' : 'Uscita'}</th>
                      {giorni.map((g) => {
                        const c = g.coppie[k]
                        const t = c?.[verso]
                        // Coppia iniziata ma senza l'altra metà (escluso oggi, con il dipendente ancora dentro).
                        const manca = !!c && !t && !(g.oggi && verso === 'uscita')
                        const ko = !!t && g.discrepanza?.timbratura?.id === t.id
                        return (
                          <td key={g.iso} className={`${cls(g)}${g.futuro ? ' tmb__cell--fut' : ' tmb__cell'}`}
                            onDoubleClick={() => !g.futuro && !t && nuova(String(dip.id), g.iso, verso)}>
                            {t ? (
                              <Tooltip content={<CellaTooltip t={t} iso={g.iso} anno={anno} struttura={elenco.length > 1 ? strutturaTimbratura(dip.id, g.iso, t) : ''} discrepanza={ko ? g.discrepanza : null} />}>
                                <button type="button" className={`tmb__time ${verso === 'entrata' ? 'rpm__in' : 'rpm__out'}${ko ? ' tmb__time--ko' : ''}`}
                                  aria-label={`Modifica ${verso} delle ${minToHHMM(t.min)} del ${fmtData(g.iso)}`} onClick={() => modifica(dip, g.iso, t)}>
                                  {minToHHMM(t.min)}
                                  {g.manuale && <i className="fa-solid fa-pen rpm__mod" aria-hidden="true" />}
                                </button>
                              </Tooltip>
                            ) : manca ? (
                              <Tooltip text={`${verso === 'entrata' ? 'Entrata' : 'Uscita'} mancante: doppio clic per aggiungerla`}>
                                <i className="fa-solid fa-triangle-exclamation tmb__warn" aria-label={`${verso} mancante`} />
                              </Tooltip>
                            ) : null}
                          </td>
                        )
                      })}
                      <td className="rpm__tot-col" />
                    </tr>
                  )))}
                  <tr className="tmb__r-ore">
                    <th scope="row">Ore</th>
                    {giorni.map((g) => (
                      <td key={g.iso} className={`${cls(g)} tmb__cell--ro`}>{g.lavorati > 0 && fmtOreBreve(g.lavorati)}</td>
                    ))}
                    <td className="rpm__tot-col">{oreTot > 0 && fmtOreBreve(oreTot)}</td>
                  </tr>
                </tbody>
              </table>

              <footer className="rpm__foot">
                <div className="rpm__tot">
                  <span><b className="rpm__tot-ord">{nTimbr}</b> {nTimbr === 1 ? 'Timbratura' : 'Timbrature'}</span>
                  <span><b className="rpm__tot-ord">{fmtOre(oreTot)}</b> Lavorate</span>
                  {daApp > 0 && <span><b className="rpm__tot-per">{daApp}</b> Dall'App Op!</span>}
                  {mancanti > 0 && <span><b className="rpm__tot-ano">{mancanti}</b> {mancanti === 1 ? 'Giorno con timbratura mancante' : 'Giorni con timbrature mancanti'}</span>}
                  {fuoriTurno > 0 && <span><b className="tmb__tot-ko">{fuoriTurno}</b> {fuoriTurno === 1 ? 'Giorno che non coincide col turno' : 'Giorni che non coincidono col turno'}</span>}
                  {manuali > 0 && <span className="rpm__tot-mod"><i className="fa-solid fa-pen" aria-hidden="true" /> {manuali} {manuali === 1 ? 'giorno modificato' : 'giorni modificati'}</span>}
                </div>
                <span className="rpm__hint">Clic su un orario per modificarlo · doppio clic su una casella vuota per aggiungere</span>
              </footer>
            </section>
          )
        })}

        {dipendenti.length === 0 && <div className="rpm__empty">Nessun dipendente per i filtri selezionati.</div>}
      </div>

      {/* ── Nuova / modifica timbratura ── */}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.orig ? 'Modifica timbratura' : 'Nuova timbratura'} size="md">
        {form && (
          <div className="tmb-form">
            <SelectField name="dipendente" label="Dipendente" required value={form.dipId} onChange={(e) => setForm({ ...form, dipId: e.target.value })}
              placeholder="Scegli il dipendente"
              options={DIPENDENTI_PRESENZE.map((d) => ({ value: String(d.id), label: `${d.cognome} ${d.nome} · ${d.reparto}` }))} />
            <div className="tmb-form__grid">
              <DatePickerField name="data" label="Data" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
              <DatePickerField name="ora" label="Ora" type="time" value={form.ora} onChange={(e) => setForm({ ...form, ora: e.target.value })} />
              <SelectField name="tipo" label="Tipo" value={form.verso} onChange={(e) => setForm({ ...form, verso: e.target.value as VersoTimbratura })}
                options={[{ value: 'entrata', label: 'Entrata' }, { value: 'uscita', label: 'Uscita' }]} />
            </div>
            <div className={elenco.length > 1 ? 'tmb-form__pair' : undefined}>
              <SelectField name="postazione" label="Postazione" value={form.postazione} onChange={(e) => setForm({ ...form, postazione: e.target.value })}
                options={Array.from(new Set([...POSTAZIONI, form.postazione])).map((p) => ({ value: p, label: p }))} />
              {elenco.length > 1 && (
                <SelectField name="struttura" label="Struttura" value={form.struttura} onChange={(e) => setForm({ ...form, struttura: e.target.value })}
                  options={Array.from(new Set([...elenco, form.struttura].filter(Boolean))).map((x) => ({ value: x, label: x }))} />
              )}
            </div>
            {anteprima && (
              <div className="tmb-form__check" role="status">
                <i className="fa-solid fa-circle-exclamation" aria-hidden="true" />
                <span>
                  <b>{anteprima.titolo}.</b> {anteprima.testoHr}
                  <em>Al salvataggio parte il messaggio all'ufficio del personale{regole.avvisaDipendente ? ' e al dipendente nell\'App Op!' : ''}.</em>
                </span>
              </div>
            )}
            <InputField name="note" label="Note (opzionale)" placeholder="Es. recupero, timbratura dimenticata…" value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })} />
            {form.data > oggiIso && (
              <p className="tmb__hint tmb__hint--warn">La data è nel futuro: la timbratura comparirà nello storico da quel giorno.</p>
            )}
            <div className="tmb-form__actions">
              {form.orig && (
                <button type="button" className="sib-btn sib-btn--ghost tmb-form__del" onClick={elimina}>
                  <i className="fa-solid fa-trash" aria-hidden="true" />Elimina
                </button>
              )}
              <button type="button" className="sib-btn sib-btn--secondary" onClick={() => setForm(null)}>Annulla</button>
              <button type="button" className="sib-btn sib-btn--primary" onClick={salva} disabled={!form.dipId || !form.data || !form.ora}>
                {form.orig ? 'Salva modifiche' : 'Aggiungi timbratura'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {modRegole && (
        <ModaleRegoleTimbratura regole={regole} onClose={() => setModRegole(false)}
          onSalva={(r) => { setRegole(r); setModRegole(false); toast.success('Regole di timbratura aggiornate.', 'Timbrature') }} />
      )}
    </div>
  )
}

/** "8h 30'" → compatto per la cella: "8:30". */
const fmtOreBreve = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`

function cls(g: GiornoTimbr) {
  return [g.festivita || g.dow === 0 || g.dow === 6 ? 'rpm__we' : '', g.oggi ? 'rpm__oggi' : ''].filter(Boolean).join(' ')
}

function CellaTooltip({ t, iso, anno, struttura, discrepanza }: { t: Timbratura; iso: string; anno: number; struttura: string; discrepanza: Discrepanza | null }): React.ReactElement {
  const [, m, g] = iso.split('-').map(Number)
  return (
    <span className="rpm__tip">
      <span className="rpm__tip-t">{t.verso === 'entrata' ? 'Entrata' : 'Uscita'} delle {minToHHMM(t.min)} · {g} {MESI_BREVI[m - 1]} {anno}</span>
      <span>Postazione: {t.postazione}</span>
      {struttura && <span>Struttura: {struttura}</span>}
      {t.note && <span>{t.note}</span>}
      {discrepanza && <span className="tmb__tip-ko">{discrepanza.titolo}: {discrepanza.testoHr}</span>}
    </span>
  )
}

/** Turno del giorno sopra le timbrature: fascia colorata, e l'avviso quando la giornata non coincide. */
function CellaTurno({ g, multi }: { g: GiornoTimbr; multi: boolean }): React.ReactElement | null {
  if (!g.pianificato) return null
  const x = g.discrepanza
  const t = g.turno
  const testo = t
    ? `${FASCIA_INFO[t.fascia].nome} ${t.orario.inizio}–${t.orario.fine}${multi ? ` · ${g.sede}` : ''}`
    : 'Riposo'
  return (
    <Tooltip content={
      <span className="rpm__tip">
        <span className="rpm__tip-t">Turno: {testo}</span>
        {x && <span className="tmb__tip-ko">{x.titolo}: {x.testoHr}</span>}
      </span>
    }>
      <span className={`tmb__turno${x ? ' tmb__turno--ko' : ''}`} aria-label={`Turno: ${testo}${x ? `. ${x.titolo}` : ''}`}>
        {t ? <b className={`tmb__f tmb__f--${t.fascia}`}>{t.fascia}</b> : <span className="tmb__f-rip">–</span>}
        {x && <i className="fa-solid fa-circle-exclamation tmb__ko" aria-hidden="true" />}
      </span>
    </Tooltip>
  )
}

/** Regole del controllo timbrature ↔ turni. */
function ModaleRegoleTimbratura({ regole, onClose, onSalva }: { regole: RegoleTimbratura; onClose: () => void; onSalva: (r: RegoleTimbratura) => void }) {
  const [b, setB] = useState<RegoleTimbratura>(regole)
  const num = (k: 'anticipoMax' | 'ritardoMax' | 'mancataDopo') => (e: React.ChangeEvent<HTMLInputElement>) =>
    setB({ ...b, [k]: Math.max(0, Math.min(600, Number(e.target.value) || 0)) })
  const voci: { k: 'orario' | 'struttura' | 'senzaTurno' | 'mancata'; icona: string; titolo: string; desc: string; extra?: React.ReactNode }[] = [
    {
      k: 'orario', icona: 'fa-clock', titolo: 'Fuori dall\'orario del turno',
      desc: 'L\'entrata cade fuori dalla fascia del turno: per esempio timbra la mattina ma è di turno il pomeriggio.',
      extra: (
        <div className="tmb-reg__nums">
          <InputField name="anticipo" type="number" label="Anticipo accettato (min)" min={0} max={600} value={b.anticipoMax} onChange={num('anticipoMax')} disabled={!b.orario} />
          <InputField name="ritardo" type="number" label="Fuori orario dopo (min)" min={0} max={600} value={b.ritardoMax} onChange={num('ritardoMax')} disabled={!b.orario}
            hint="Prima è un ritardo, non un altro turno" />
        </div>
      ),
    },
    { k: 'struttura', icona: 'fa-hotel', titolo: 'In un\'altra struttura', desc: 'Timbra in una struttura diversa da quella in cui è previsto il turno.' },
    { k: 'senzaTurno', icona: 'fa-bed', titolo: 'Senza turno', desc: 'Timbra in un giorno di riposo, di ferie o di malattia.' },
    {
      k: 'mancata', icona: 'fa-user-clock', titolo: 'Entrata mancante', desc: 'Il turno è iniziato e non c\'è nessuna entrata.',
      extra: (
        <div className="tmb-reg__nums">
          <InputField name="mancata" type="number" label="Segnala dopo (min)" min={0} max={600} value={b.mancataDopo} onChange={num('mancataDopo')} disabled={!b.mancata} />
        </div>
      ),
    },
  ]
  return (
    <Modal open onClose={onClose} title="Regole di timbratura" size="md">
      <div className="tmb-reg">
        <p className="tmb-reg__lead">Ogni timbratura si confronta col turno del giorno in «Turni del personale». Quando non coincide parte un messaggio all'ufficio del personale e, se vuoi, anche al dipendente.</p>
        <ul className="tmb-reg__list">
          {voci.map((v) => (
            <li key={v.k} className={`tmb-reg__item${b[v.k] ? '' : ' tmb-reg__item--off'}`}>
              <i className={`fa-solid ${v.icona} tmb-reg__ico`} aria-hidden="true" />
              <div className="tmb-reg__body">
                <ToggleSwitch checked={b[v.k]} onChange={(on) => setB({ ...b, [v.k]: on })} label={v.titolo} description={v.desc} />
                {v.extra}
              </div>
            </li>
          ))}
        </ul>
        <div className="tmb-reg__dest">
          <span className="tmb-reg__dest-t">Chi riceve il messaggio</span>
          <span className="tmb-reg__dest-hr"><i className="fa-solid fa-lock" aria-hidden="true" />Ufficio del personale: sempre, nel Centro notifiche e nella campanella</span>
          <ToggleSwitch checked={b.avvisaDipendente} onChange={(on) => setB({ ...b, avvisaDipendente: on })}
            label="Anche il dipendente, nell'App Op!" description="Con l'orario e la struttura in cui è previsto il suo turno" />
        </div>
        <div className="tmb-form__actions">
          <button type="button" className="sib-btn sib-btn--ghost tmb-reg__reset" onClick={() => setB(REGOLE_TIMBRATURA_DEFAULT)}>
            <i className="fa-solid fa-rotate-left" aria-hidden="true" />Valori consigliati
          </button>
          <button type="button" className="sib-btn sib-btn--secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" onClick={() => onSalva(b)}>Salva regole</button>
        </div>
      </div>
    </Modal>
  )
}
