import React, { useEffect, useMemo, useRef, useState } from 'react'
import Modal from '../../../core/components/Modal'
import Tooltip from '../../../core/components/Tooltip'
import TruncatedText from '../../../core/components/TruncatedText'
import VistaSwitch from '../../../core/components/VistaSwitch'
import { InputField, NumCell, SearchField, SelectField } from '../../../core/components/form'
import { toast } from '../../../core/components/Toast/useToast'
import { useConfirmStore } from '../../../store/useConfirmStore'
import { ripartizioneFoglia, useMatriceCostiStore } from '../../../store/useMatriceCostiStore'
import { QUADRANTI, Quadrante, Quadranti, fmtEur } from '../BudgetCosti/costiModello'
import {
  type Nodo, MAX_REALE, VUOTA, aggiungiFiglio, eliminaNodo, impostaTipo, nodiPadre, percorsiFoglie, propostaFoglia,
  quotaFissa, useListeCentriStore,
} from './listeCentri'
import { applicaImport, leggiImport, scaricaTemplate } from './matriceExcel'
import './MatriceCosti.sass'

/**
 * Matrice costi — terza scheda di Imposta centro di costo. Qui si configurano
 * le voci di costo, cioè l'ultimo livello (L4) delle Liste precompilate:
 * ciascuna si ripartisce fra Variabili/Fissi × Diretti/Indiretti con
 * percentuali che sommano 100. Le percentuali si inseriscono SOLO qui e si
 * leggono, sulla stessa voce, nelle Liste precompilate.
 *   • Trascina una voce dall'elenco in un quadrante: 100% lì.
 *   • Trascina un chip da un quadrante all'altro: sposta quella quota.
 *   • Clic su voce o chip: percentuali libere.
 *   • «+» su Voci di costo: nuova voce, che entra anche nelle Liste.
 * In Automatica vale la proposta del sistema; il primo spostamento passa da
 * solo a Manuale. La ripartizione alimenta Budget dei costi.
 */

const RIGHE: { id: 'v' | 'f'; nome: string }[] = [{ id: 'v', nome: 'Variabili' }, { id: 'f', nome: 'Fissi' }]
const COLONNE: { id: 'd' | 'i'; nome: string }[] = [{ id: 'd', nome: 'Diretti' }, { id: 'i', nome: 'Indiretti' }]
const NOME_Q = (q: Quadrante) => QUADRANTI.find(x => x.id === q)!.nome

interface Voce {
  id: string
  nome: string
  annuo: number
  percorso: Nodo[]
  rip: Quadranti
  manuale: boolean
}

type Trascina = { id: string; da?: Quadrante } | null

const fmtK = (v: number) => (v >= 1_000_000
  ? `${(v / 1_000_000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} M€`
  : `${Math.round(v / 1000).toLocaleString('it-IT')}k €`)
const pct = (v: number, tot: number) => (tot ? Math.round((v / tot) * 100) : 0)

export default function MatriceCosti() {
  const automatica = useMatriceCostiStore(s => s.automatica)
  const manuale = useMatriceCostiStore(s => s.manuale)
  const setAutomatica = useMatriceCostiStore(s => s.setAutomatica)
  const imposta = useMatriceCostiStore(s => s.imposta)
  const rimuovi = useMatriceCostiStore(s => s.rimuovi)
  const ripristina = useMatriceCostiStore(s => s.ripristina)
  const albero = useListeCentriStore(s => s.albero)
  const setAlbero = useListeCentriStore(s => s.setAlbero)
  const confirm = useConfirmStore(s => s.confirm)

  const [aperta, setAperta] = useState<Voce | null>(null)
  const [nuova, setNuova] = useState(false)
  const [cerca, setCerca] = useState('')
  const [drag, setDrag] = useState<Trascina>(null)
  const [sopra, setSopra] = useState<Quadrante | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  useEffect(() => {
    if (!flash) return undefined
    const t = window.setTimeout(() => setFlash(null), 1800)
    return () => window.clearTimeout(t)
  }, [flash])

  const voci = useMemo<Voce[]>(() => percorsiFoglie(albero).map(p => {
    const f = p[p.length - 1]
    return {
      id: f.id, nome: f.nome, annuo: f.annuo ?? 0, percorso: p,
      rip: ripartizioneFoglia(p, automatica, manuale), manuale: !automatica && !!manuale[f.id],
    }
  }), [albero, automatica, manuale])

  const totale = voci.reduce((s, v) => s + v.annuo, 0)
  const totQ = (q: Quadrante) => voci.reduce((s, v) => s + v.annuo * v.rip[q] / 100, 0)
  const totRiga = (r: 'v' | 'f') => totQ(`${r}d` as Quadrante) + totQ(`${r}i` as Quadrante)
  const totCol = (c: 'd' | 'i') => totQ(`v${c}` as Quadrante) + totQ(`f${c}` as Quadrante)

  // Elenco a sinistra raggruppato per radice (L1), filtrato dalla ricerca
  const gruppi = useMemo(() => {
    const ql = cerca.trim().toLowerCase()
    const out: { id: string; nome: string; voci: Voce[] }[] = []
    for (const v of voci) {
      if (ql && !v.percorso.some(n => n.nome.toLowerCase().includes(ql))) continue
      const r = v.percorso[0]
      let g = out.find(x => x.id === r.id)
      if (!g) out.push(g = { id: r.id, nome: r.nome, voci: [] })
      g.voci.push(v)
    }
    return out
  }, [voci, cerca])

  /** Applica una ripartizione: in Automatica passa da sola a Manuale. */
  // Un solo avviso per azione: il passaggio a Manuale, oppure la conferma (le
  // voci trascinate si riconoscono già dal lampeggio, niente avviso).
  function applica(id: string, q: Quadranti, msg: string, avvisa = true) {
    if (automatica) {
      setAutomatica(false)
      toast.info(`${msg} Sei passato alla ripartizione manuale: le altre voci restano sulla proposta del sistema.`, 'Matrice manuale')
    } else if (avvisa) {
      toast.success(msg, 'Matrice costi')
    }
    imposta(id, q)
    // fisso / variabile nelle Liste segue la quota prevalente
    setAlbero(a => impostaTipo(a, id, quotaFissa(q) >= 50 ? 'fisso' : 'variabile'))
    setFlash(id)
  }

  function lascia(q: Quadrante) {
    const d = drag
    setDrag(null); setSopra(null)
    if (!d) return
    const v = voci.find(x => x.id === d.id)
    if (!v) return
    if (d.da) {
      if (d.da === q) return
      const quota = v.rip[d.da]
      applica(v.id, { ...v.rip, [q]: v.rip[q] + quota, [d.da]: 0 },
        `${v.nome}: ${quota}% spostato da ${NOME_Q(d.da).toLowerCase()} a ${NOME_Q(q).toLowerCase()}.`, false)
    } else {
      if (v.rip[q] === 100) return
      applica(v.id, { ...VUOTA, [q]: 100 }, `${v.nome}: 100% nei ${NOME_Q(q).toLowerCase()}.`, false)
    }
  }

  const inizia = (e: React.DragEvent, t: NonNullable<Trascina>) => {
    e.dataTransfer.setData('text/plain', t.id)
    e.dataTransfer.effectAllowed = 'move'
    setDrag(t)
  }
  const fine = () => { setDrag(null); setSopra(null) }

  const nManuali = Object.keys(manuale).length

  // ── Template Excel e import (fase di avviamento) ──────────────────────────
  const fileRef = useRef<HTMLInputElement>(null)
  async function importa(file: File) {
    try {
      const { righe, errori } = await leggiImport(file)
      if (!righe.length) {
        toast.error(errori[0] ?? 'Il file non contiene voci di costo.', 'Import non riuscito')
        return
      }
      const r = applicaImport(albero, righe)
      setAlbero(r.albero)
      if (automatica) setAutomatica(false)
      r.ripartizioni.forEach(x => imposta(x.id, x.q))
      const scarti = errori.length ? ` ${errori.length} righe scartate: ${errori.slice(0, 2).join('; ')}${errori.length > 2 ? '…' : ''}` : ''
      toast.success(`${r.nuove} voci nuove, ${r.aggiornate} aggiornate, con la ripartizione del file.${scarti}`, 'Matrice importata')
    } catch {
      toast.error('Il file non è un Excel leggibile. Parti dal template scaricato.', 'Import non riuscito')
    }
  }

  return (
    <div className={`icc-mat ${drag ? 'icc-mat--drag' : ''}`}>
      <div className="icc-mat__bar">
        <p className="icc-mat__intro">
          Trascina ogni voce di costo nel quadrante giusto o aprila per dividerla in percentuale. Le quote si leggono
          anche nelle Liste precompilate e alimentano il Budget dei costi.
        </p>
        <div className="icc-mat__modo">
          <button type="button" className="sib-btn sib-btn--ghost sib-btn--sm"
            onClick={() => scaricaTemplate(voci.map(v => ({ percorso: v.percorso, annuo: v.annuo, rip: v.rip })))}>
            <i className="fa-regular fa-file-xls" aria-hidden="true" /> Scarica template
          </button>
          <button type="button" className="sib-btn sib-btn--secondary sib-btn--sm" onClick={() => fileRef.current?.click()}>
            <i className="fa-solid fa-file-import" aria-hidden="true" /> Importa Excel
          </button>
          <input
            ref={fileRef} type="file" hidden
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={e => { const f = e.target.files?.[0]; if (f) importa(f); e.target.value = '' }}
          />
          {!automatica && nManuali > 0 && (
            <button type="button" className="sib-btn sib-btn--ghost sib-btn--sm" onClick={async () => {
              if (await confirm({ title: 'Ripristinare la proposta del sistema?', message: `Le ${nManuali} ripartizioni impostate a mano andranno perse.`, confirmLabel: 'Ripristina' })) {
                ripristina()
                toast.success('Tutte le voci seguono di nuovo la proposta del sistema.', 'Matrice ripristinata')
              }
            }}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true" /> Ripristina proposta
            </button>
          )}
          <VistaSwitch
            ariaLabel="Modalità di ripartizione"
            value={automatica ? 'auto' : 'man'}
            onChange={v => setAutomatica(v === 'auto')}
            options={[
              { value: 'auto', label: 'Automatica', icon: 'fa-gears', hint: 'Proposta del sistema' },
              { value: 'man', label: 'Manuale', icon: 'fa-hand-pointer', hint: nManuali ? `${nManuali} voci impostate` : 'Decidi tu le quote' },
            ]}
          />
        </div>
      </div>

      <div className="icc-mat__layout">
        {/* ── Voci di costo (ultimo livello delle Liste precompilate) ───── */}
        <section className="icc-mat__lista" aria-label="Voci di costo">
          <header className="icc-mat__lista-head">
            <div className="icc-mat__lista-tit">
              <h3 className="icc-mat__tit">Voci di costo <span>{voci.length}</span></h3>
              <span className="icc-mat__lista-sub">Ultimo livello delle Liste precompilate</span>
            </div>
            <Tooltip text="Aggiungi una voce di costo">
              <button type="button" className="icc-mat__add" onClick={() => setNuova(true)} aria-label="Aggiungi una voce di costo">
                <i className="fa-solid fa-plus" aria-hidden="true" />
              </button>
            </Tooltip>
          </header>
          <SearchField name="icc-mat-cerca" value={cerca} placeholder="Cerca una voce…"
            onChange={e => setCerca(e.target.value)} onClear={() => setCerca('')} />
          <div className="icc-mat__scroll">
            {gruppi.map(g => (
              <div key={g.id} className="icc-mat__gruppo">
                <div className="icc-mat__gruppo-head">
                  <TruncatedText text={g.nome} className="icc-mat__gruppo-nome" />
                  <span>{fmtK(g.voci.reduce((s, v) => s + v.annuo, 0))}</span>
                </div>
                <ul className="icc-mat__voci">
                  {g.voci.map(v => (
                    <li key={v.id}>
                      <button
                        type="button" draggable
                        className={`icc-mat__voce ${drag?.id === v.id ? 'icc-mat__voce--drag' : ''} ${flash === v.id ? 'icc-mat__voce--flash' : ''}`}
                        onDragStart={e => inizia(e, { id: v.id })} onDragEnd={fine}
                        onClick={() => setAperta(v)} aria-label={`${v.nome}: apri la ripartizione`}
                      >
                        <i className="fa-solid fa-grip-vertical icc-mat__grip" aria-hidden="true" />
                        <span className="icc-mat__voce-main">
                          <span className="icc-mat__voce-top">
                            <TruncatedText text={v.nome} className="icc-mat__voce-nome" />
                            {v.manuale && (
                              <Tooltip text="Ripartizione impostata a mano">
                                <i className="fa-solid fa-hand-pointer icc-mat__voce-man" aria-hidden="true" />
                              </Tooltip>
                            )}
                            <span className="icc-mat__voce-imp">{fmtK(v.annuo)}</span>
                          </span>
                          <Barra rip={v.rip} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!gruppi.length && <p className="icc-mat__vuota">Nessuna voce trovata.</p>}
          </div>
        </section>

        {/* ── Matrice 2 × 2 ──────────────────────────────────────────── */}
        <section className="icc-mat__griglia" aria-label="Matrice costi">
          <span className="icc-mat__angolo">
            <span>Cost allocation <i className="fa-solid fa-arrow-right" aria-hidden="true" /></span>
            <span>Cost behavior <i className="fa-solid fa-arrow-down" aria-hidden="true" /></span>
          </span>
          {COLONNE.map(c => (
            <span key={c.id} className="icc-mat__asse">
              {c.nome} <em>{pct(totCol(c.id), totale)}%</em>
            </span>
          ))}
          {RIGHE.map(rg => (
            <React.Fragment key={rg.id}>
              <span className="icc-mat__asse icc-mat__asse--riga">
                {rg.nome} <em>{pct(totRiga(rg.id), totale)}%</em>
              </span>
              {COLONNE.map(c => {
                const q = `${rg.id}${c.id}` as Quadrante
                const dentro = voci.filter(v => v.rip[q] > 0).sort((a, b) => b.annuo * b.rip[q] - a.annuo * a.rip[q])
                const tq = totQ(q)
                const dv = drag ? voci.find(x => x.id === drag.id) : undefined
                const hint = drag?.da
                  ? (drag.da === q ? 'È già qui' : `Sposta qui il ${dv?.rip[drag.da] ?? 0}%`)
                  : 'Rilascia: 100% in questo quadrante'
                return (
                  <div
                    key={q}
                    className={`icc-mat__cella icc-mat__cella--${q} ${sopra === q ? 'icc-mat__cella--sopra' : ''}`}
                    onDragOver={e => { if (drag) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (sopra !== q) setSopra(q) } }}
                    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) setSopra(null) }}
                    onDrop={e => { e.preventDefault(); lascia(q) }}
                  >
                    <header className="icc-mat__cella-head">
                      <span className="icc-mat__cella-nome">
                        <i className="icc-mat__dot" aria-hidden="true" />
                        <strong>{NOME_Q(q)}</strong>
                        <span className="icc-mat__cella-n">{dentro.length} voci</span>
                      </span>
                      <Tooltip text={`${fmtEur(tq)} l'anno, struttura tipo`}>
                        <span className="icc-mat__cella-tot">{fmtK(tq)} <em>{pct(tq, totale)}%</em></span>
                      </Tooltip>
                    </header>
                    <span className="icc-mat__share" aria-hidden="true">
                      {/* --w = quota del quadrante sul totale (valore runtime) */}
                      <span style={{ ['--w' as any]: `${pct(tq, totale)}%` }} />
                    </span>
                    <ul className="icc-mat__chips">
                      {dentro.map(v => (
                        <li key={v.id}>
                          <button
                            type="button" draggable
                            className={`icc-mat__chip ${flash === v.id ? 'icc-mat__chip--flash' : ''} ${drag?.id === v.id && drag.da === q ? 'icc-mat__chip--drag' : ''}`}
                            onDragStart={e => inizia(e, { id: v.id, da: q })} onDragEnd={fine}
                            onClick={() => setAperta(v)}
                            aria-label={`${v.nome}: ${v.rip[q]}% nei ${NOME_Q(q).toLowerCase()}`}
                          >
                            <TruncatedText text={v.nome} className="icc-mat__chip-nome" />
                            <span className="icc-mat__chip-pct">{v.rip[q]}%</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {!dentro.length && !drag && (
                      <p className="icc-mat__drop-vuota">
                        <i className="fa-solid fa-arrow-down-to-bracket" aria-hidden="true" /> Trascina qui una voce
                      </p>
                    )}
                    {drag && <span className="icc-mat__hint">{hint}</span>}
                  </div>
                )
              })}
            </React.Fragment>
          ))}
        </section>
      </div>

      <RipartizioneModal
        voce={aperta}
        onClose={() => setAperta(null)}
        onSalva={(v, q) => { applica(v.id, q, `${v.nome}: ripartizione salvata.`); setAperta(null) }}
        onProposta={(v) => {
          rimuovi(v.id)
          setAlbero(a => impostaTipo(a, v.id, quotaFissa(propostaFoglia(v.percorso)) >= 50 ? 'fisso' : 'variabile'))
          setFlash(v.id); setAperta(null)
          toast.success(`${v.nome} segue di nuovo la proposta del sistema.`, 'Matrice costi')
        }}
        onElimina={async (v) => {
          if (await confirm({
            title: `Eliminare «${v.nome}»?`,
            message: 'La voce sparisce dalla Matrice costi e dalle Liste precompilate.',
            confirmLabel: 'Elimina', danger: true,
          })) {
            setAlbero(a => eliminaNodo(a, v.id))
            rimuovi(v.id)
            setAperta(null)
            toast.success(`${v.nome} eliminata.`, 'Matrice costi')
          }
        }}
      />

      <NuovaVoceModal
        open={nuova}
        albero={albero}
        onClose={() => setNuova(false)}
        onSalva={(padre, nome, annuo, q) => {
          const id = `n-u-${Date.now().toString(36)}`
          const tipo = quotaFissa(q) >= 50 ? 'fisso' : 'variabile'
          setAlbero(a => aggiungiFiglio(a, padre.nodo.id, { id, nome, annuo, tipo }))
          setNuova(false)
          setFlash(id)
          const percorso = [...padre.percorso, { id, nome, tipo } as Nodo]
          const proposta = propostaFoglia(percorso)
          if (QUADRANTI.some(x => proposta[x.id] !== q[x.id])) {
            applica(id, q, `${nome} aggiunta in ${padre.percorso.map(n => n.nome).join(' › ')}.`)
          } else {
            toast.success(`${nome} aggiunta in ${padre.percorso.map(n => n.nome).join(' › ')}.`, 'Nuova voce di costo')
          }
        }}
      />
    </div>
  )
}

/** Barra a quattro colori della ripartizione di una voce. */
function Barra({ rip }: { rip: Quadranti }) {
  const quote = QUADRANTI.filter(q => rip[q.id] > 0)
  return (
    <Tooltip text={quote.map(q => `${q.nome} ${rip[q.id]}%`).join(' · ') || 'Da ripartire'}>
      <span className="icc-mat__barra">
        {quote.map(q => (
          // --w = quota del quadrante (valore runtime)
          <span key={q.id} className={`icc-mat__seg icc-mat__seg--${q.id}`} style={{ ['--w' as any]: `${rip[q.id]}%` }} />
        ))}
      </span>
    </Tooltip>
  )
}

function RipartizioneModal({ voce, onClose, onSalva, onProposta, onElimina }: {
  voce: Voce | null
  onClose: () => void
  onSalva: (v: Voce, q: Quadranti) => void
  onProposta: (v: Voce) => void
  onElimina: (v: Voce) => void
}) {
  const [q, setQ] = useState<Quadranti>(VUOTA)
  useEffect(() => { if (voce) setQ(voce.rip) }, [voce])
  const somma = q.vd + q.vi + q.fd + q.fi
  if (!voce) return null
  const cambiata = QUADRANTI.some(x => q[x.id] !== voce.rip[x.id])
  return (
    <Modal open={!!voce} onClose={onClose} title={voce.nome} size="md">
      <div className="icc-mat-mod">
        <p className="icc-mat-mod__percorso">
          {voce.percorso.map(n => n.nome).join(' › ')} · <strong>{fmtEur(voce.annuo)}</strong> l'anno (struttura tipo)
        </p>

        <QuoteEditor value={q} onChange={setQ} />

        <div className="icc-mat-mod__azioni">
          <button type="button" className="sib-btn sib-btn--ghost icc-mat-mod__del" onClick={() => onElimina(voce)}>
            <i className="fa-solid fa-trash" aria-hidden="true" /> Elimina
          </button>
          <span className="icc-mat-mod__spazio" />
          {voce.manuale && (
            <Tooltip text="Torna alla ripartizione proposta dal sistema">
            <button type="button" className="sib-btn sib-btn--ghost" onClick={() => onProposta(voce)}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true" /> Proposta
            </button>
            </Tooltip>
          )}
          <button type="button" className="sib-btn sib-btn--ghost" onClick={onClose}>Annulla</button>
          <button type="button" className="sib-btn sib-btn--primary" disabled={somma !== 100 || !cambiata} onClick={() => onSalva(voce, q)}>Salva</button>
        </div>
      </div>
    </Modal>
  )
}

/** Ripartizione di una voce nei quattro quadranti: un clic = 100% in un
 *  quadrante, oppure percentuali libere che devono sommare 100. */
function QuoteEditor({ value: q, onChange }: { value: Quadranti; onChange: (q: Quadranti) => void }) {
  const setQ = (f: (x: Quadranti) => Quadranti) => onChange(f(q))
  const somma = q.vd + q.vi + q.fd + q.fi
  return (
    <>
        <div className="icc-mat-mod__sez">
          <span className="icc-mat-mod__lbl">Tutto in un quadrante</span>
          <div className="icc-mat-mod__preset">
            {QUADRANTI.map(x => (
              <button key={x.id} type="button"
                className={`icc-mat-mod__tile icc-mat-mod__tile--${x.id} ${q[x.id] === 100 ? 'is-on' : ''}`}
                onClick={() => onChange({ ...VUOTA, [x.id]: 100 })}>
                <i className="icc-mat__dot" aria-hidden="true" />
                {x.nome}
              </button>
            ))}
          </div>
        </div>

        <div className="icc-mat-mod__sez">
          <span className="icc-mat-mod__lbl">Oppure dividi in percentuale</span>
          <div className="icc-mat-mod__griglia">
            <span />
            <span className="icc-mat__asse">Diretti</span>
            <span className="icc-mat__asse">Indiretti</span>
            {(['v', 'f'] as const).map(r => (
              <React.Fragment key={r}>
                <span className="icc-mat__asse icc-mat__asse--riga">{r === 'v' ? 'Variabili' : 'Fissi'}</span>
                {(['d', 'i'] as const).map(c => {
                  const k = `${r}${c}` as Quadrante
                  return (
                    <span key={k} className={`icc-mat-mod__campo icc-mat-mod__campo--${k}`}>
                      <i className="icc-mat__dot" aria-hidden="true" />
                      <NumCell value={q[k]} min={0} max={100} step={5}
                        onChange={n => setQ(x => ({ ...x, [k]: n }))} aria-label={NOME_Q(k)} />
                      <em>%</em>
                    </span>
                  )
                })}
              </React.Fragment>
            ))}
          </div>
          <Barra rip={q} />
          <p className={`icc-mat-mod__somma ${somma === 100 ? '' : 'icc-mat-mod__somma--ko'}`}>
            {somma === 100
              ? <><i className="fa-solid fa-circle-check" aria-hidden="true" /> Fissi {q.fd + q.fi}% · Variabili {q.vd + q.vi}% · Diretti {q.fd + q.vd}% · Indiretti {q.fi + q.vi}%</>
              : <><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> Totale {somma}%: {somma < 100 ? `mancano ${100 - somma}` : `${somma - 100} in più`} punti per arrivare a 100%</>}
          </p>
        </div>

    </>
  )
}

function NuovaVoceModal({ open, albero, onClose, onSalva }: {
  open: boolean
  albero: Nodo[]
  onClose: () => void
  onSalva: (padre: { nodo: Nodo; percorso: Nodo[] }, nome: string, annuo: number, q: Quadranti) => void
}) {
  // Si aggiunge sotto una macro-categoria (L2) o un centro (L3): la voce resta
  // entro il livello 4 (L1 è Variabili / Fissi)
  const padri = useMemo(() => nodiPadre(albero).filter(p => p.percorso.length < MAX_REALE), [albero])
  const [padreId, setPadreId] = useState('')
  const [nome, setNome] = useState('')
  const [annuo, setAnnuo] = useState('')
  const [q, setQ] = useState<Quadranti>(VUOTA)
  const [toccata, setToccata] = useState(false)
  const [tentato, setTentato] = useState(false)

  useEffect(() => {
    if (!open) return
    setNome(''); setAnnuo(''); setToccata(false); setTentato(false)
    setPadreId(id => (padri.some(p => p.nodo.id === id) ? id : padri[0]?.nodo.id ?? ''))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const padre = padri.find(p => p.nodo.id === padreId)
  // Finché l'utente non tocca le quote, si parte dalla proposta del sistema
  // per il ramo scelto (fisso/variabile ereditato, diretto se il ramo è operativo)
  useEffect(() => {
    if (!open || toccata || !padre) return
    setQ(propostaFoglia([...padre.percorso, { id: 'nuova', nome: '', tipo: padre.nodo.tipo ?? 'fisso' }]))
  }, [open, padre, toccata])
  const somma = q.vd + q.vi + q.fd + q.fi
  const doppione = !!padre && (padre.nodo.figli ?? []).some(f => f.nome.trim().toLowerCase() === nome.trim().toLowerCase())
  const errNome = !nome.trim() ? 'Scrivi il nome della voce' : doppione ? 'Esiste già una voce con questo nome qui' : ''
  const livello = (padre?.percorso.length ?? 0) + 2

  function salva() {
    setTentato(true)
    if (errNome || !padre || somma !== 100) return
    onSalva(padre, nome.trim(), Math.max(0, Number(annuo.replace(/\./g, '').replace(',', '.')) || 0), q)
  }

  return (
    <Modal open={open} onClose={onClose} title="Nuova voce di costo" size="md">
      <form className="icc-mat-mod" onSubmit={e => { e.preventDefault(); salva() }}>
        <p className="icc-mat-mod__percorso">
          La voce entra nelle Liste precompilate come livello {livello}
          {padre ? <> sotto <strong>{padre.percorso.map(n => n.nome).join(' › ')}</strong></> : null}.
        </p>
        <div className="icc-mat-mod__campi">
          <InputField name="icc-nv-nome" label="Nome della voce" value={nome} required autoComplete="off"
            placeholder="Es. Lavaggio tappeti" error={tentato ? errNome : undefined}
            onChange={e => setNome(e.target.value)} />
          <SelectField name="icc-nv-padre" label="Sotto" value={padreId}
            options={padri.map(p => ({ value: p.nodo.id, label: p.percorso.map(n => n.nome).join(' › ') }))}
            onChange={e => setPadreId(e.target.value)} />
          <InputField name="icc-nv-annuo" label="Importo annuo (€)" value={annuo} iconLeft="fa-solid fa-euro-sign"
            placeholder="Facoltativo" onChange={e => setAnnuo(e.target.value)} />
        </div>
        <div className="icc-mat-mod__quote">
          <span className="icc-mat-mod__tit">Ripartizione della voce</span>
          <QuoteEditor value={q} onChange={v => { setQ(v); setToccata(true) }} />
        </div>
        <div className="icc-mat-mod__azioni">
          <span className="icc-mat-mod__spazio" />
          <button type="button" className="sib-btn sib-btn--ghost" onClick={onClose}>Annulla</button>
          <button type="submit" className="sib-btn sib-btn--primary" disabled={somma !== 100}>
            <i className="fa-solid fa-plus" aria-hidden="true" /> Aggiungi voce
          </button>
        </div>
      </form>
    </Modal>
  )
}
