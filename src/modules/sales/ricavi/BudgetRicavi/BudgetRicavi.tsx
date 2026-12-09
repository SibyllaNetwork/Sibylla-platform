import React, { useMemo, useRef, useState } from 'react'
import PageHead from '../../../../core/components/PageHead'
import Tooltip from '../../../../core/components/Tooltip'
import TruncatedText from '../../../../core/components/TruncatedText'
import { SelectField } from '../../../../core/components/form'
import { exportTableToXls, exportElementToPdf } from '../../booking/GrigliaDisponibilita/exportGriglia'
import './BudgetRicavi.sass'
import { useStrutturaPagina } from '../../../../hooks/useStrutturaCorrente'
import { useBudgetRicaviStore } from '../../../../store/useBudgetRicaviStore'
import { toast } from '../../../../core/components/Toast/useToast'

// Budget dei ricavi — dashboard revenue per mese: Anno Precedente, Imposta
// budget (%RN/%ADR editabili, guidano il Budget), Budget e Anno Corrente con
// scostamenti vs budget. Replica `Views/Budget/BudgetR.cshtml`.

interface MeseBase {
  mese: string
  precRN: number; precADR: number   // anno precedente
  corrRN: number; corrADR: number   // anno corrente (consuntivo)
}

const MESI: MeseBase[] = [
  { mese: 'GEN', precRN: 0,  precADR: 0,      corrRN: 33,  corrADR: 245.62 },
  { mese: 'FEB', precRN: 0,  precADR: 0,      corrRN: 18,  corrADR: 258.77 },
  { mese: 'MAR', precRN: 0,  precADR: 0,      corrRN: 79,  corrADR: 198.48 },
  { mese: 'APR', precRN: 0,  precADR: 0,      corrRN: 83,  corrADR: 246.90 },
  { mese: 'MAG', precRN: 0,  precADR: 0,      corrRN: 106, corrADR: 221.68 },
  { mese: 'GIU', precRN: 0,  precADR: 0,      corrRN: 205, corrADR: 140.87 },
  { mese: 'LUG', precRN: 0,  precADR: 0,      corrRN: 73,  corrADR: 100.51 },
  { mese: 'AGO', precRN: 0,  precADR: 0,      corrRN: 6,   corrADR: 140.27 },
  { mese: 'SET', precRN: 0,  precADR: 0,      corrRN: 0,   corrADR: 0 },
  { mese: 'OTT', precRN: 13, precADR: 120.90, corrRN: 0,   corrADR: 0 },
  { mese: 'NOV', precRN: 61, precADR: 88.31,  corrRN: 0,   corrADR: 0 },
  { mese: 'DIC', precRN: 56, precADR: 101.00, corrRN: 12,  corrADR: 55.80 },
]

// Segmenti della piattaforma (gli stessi di Imposta distribuzione e del Budget complessivo)
const SEGMENTI  = ['Tutti i segmenti', 'B2C', 'B2B', 'Corporate', 'Gruppi', 'Complimentary']
const ANNI      = ['2026', '2025', '2024']
const INIT_DRN  = [2, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1]

// Dettaglio del mese (come nel Budget complessivo): ricavi delle vendite per
// segmento e ricavi e proventi diversi per servizio extra. Complimentary =
// camere omaggio: notti sì, ricavo no.
const SEG_DETT = [
  { id: 'b2c', nome: 'B2C', breve: 'B2C', rn: 0.32, rev: 0.34 },
  { id: 'b2b', nome: 'B2B', breve: 'B2B', rn: 0.24, rev: 0.24 },
  { id: 'corp', nome: 'Corporate', breve: 'Corp.', rn: 0.17, rev: 0.18 },
  { id: 'grp', nome: 'Gruppi', breve: 'Gruppi', rn: 0.23, rev: 0.24 },
  { id: 'comp', nome: 'Complimentary', breve: 'Compl.', rn: 0.04, rev: 0 },
]
const SERVIZI = [
  { id: 'spa', nome: 'SPA e benessere', breve: 'SPA', quota: 0.3 },
  { id: 'tra', nome: 'Transfer e navette', breve: 'Transfer', quota: 0.18 },
  { id: 'esc', nome: 'Escursioni ed esperienze', breve: 'Escurs.', quota: 0.2 },
  { id: 'par', nome: 'Parcheggio e garage', breve: 'Garage', quota: 0.14 },
  { id: 'lco', nome: 'Early check-in e late check-out', breve: 'Early/late', quota: 0.1 },
  { id: 'nol', nome: 'Noleggi (bici, auto)', breve: 'Noleggi', quota: 0.08 },
]
/** Peso dei proventi diversi sui ricavi camere. */
const QUOTA_PROVENTI = 0.07

/** Oscillazione deterministica (±ampiezza) per dare un po' di varietà ai mesi. */
const oscilla = (seme: number, ampiezza: number) => 1 + Math.sin(seme * 12.9898) * ampiezza

/** Quote del mese normalizzate a 1. */
function quote(base: number[], seme: number): number[] {
  const q = base.map((b, k) => b * oscilla(seme * 7 + k, 0.12))
  const t = q.reduce((a, b) => a + b, 0)
  return q.map((x) => (t ? x / t : 0))
}

/** Ripartisce un intero sulle quote col metodo dei resti maggiori (la somma torna). */
function ripartisciInt(n: number, q: number[]): number[] {
  const grezzi = q.map((x) => x * n)
  const out = grezzi.map(Math.floor)
  let resto = n - out.reduce((a, b) => a + b, 0)
  const ordine = grezzi.map((g, k) => [g - Math.floor(g), k] as const).sort((a, b) => b[0] - a[0])
  for (let j = 0; resto > 0 && j < ordine.length; j++, resto--) out[ordine[j][1]]++
  return out
}

interface Val { rn?: number; adr?: number; rev: number }
const val = (rn: number, rev: number): Val => ({ rn, rev, adr: rn ? rev / rn : 0 })
const soloRev = (rev: number): Val => ({ rev })

const eur = (n: number) => `${n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
const round = (n: number) => Math.round(n)

// Scostamento %: ∞ quando il budget è 0, -100% quando il consuntivo è 0.
function pct(curr: number, base: number): { text: string; cls: string } {
  if (base === 0 && curr === 0) return { text: '—', cls: 'bdg-ric__delta--zero' }
  if (base === 0)               return { text: '+∞%', cls: 'bdg-ric__delta--up' }
  const v = ((curr - base) / base) * 100
  const text = `${v >= 0 ? '+' : ''}${v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
  return { text, cls: v >= 0 ? 'bdg-ric__delta--up' : 'bdg-ric__delta--down' }
}

/** Nome della voce: intero, oppure abbreviato (col tooltip) quando la tabella è stretta. */
function Etichetta({ nome, breve }: { nome: string; breve: string }) {
  return (
    <>
      <span className="bdg-ric__lbl bdg-ric__lbl--full"><TruncatedText text={nome} className="bdg-ric__voce-txt" /></span>
      <span className="bdg-ric__lbl bdg-ric__lbl--breve"><TruncatedText text={breve} full={nome} className="bdg-ric__voce-txt" /></span>
    </>
  )
}

export default function BudgetRicavi({ navigate }: { navigate: (p: string) => void }) {
  // Struttura selezionata in alto, fra quelle del cliente.
  const [struttura, setStruttura, opzioniStrutture] = useStrutturaPagina()
  const [segmento, setSegmento]   = useState(SEGMENTI[0])
  const [anno, setAnno]           = useState(ANNI[0])
  const salvaBudget               = useBudgetRicaviStore((s) => s.salva)
  const [dRN, setDRN]   = useState<number[]>(INIT_DRN)
  const [dADR, setDADR] = useState<number[]>(MESI.map(() => 2))
  // Valori "applica a tutti" dell'header Imposta budget
  const [headRN, setHeadRN]   = useState(1)
  const [headADR, setHeadADR] = useState(2)
  // Macro-area "Imposta budget" a scomparsa (doppia freccia): chiusa dà più
  // spazio alle altre colonne, che si riadattano al nuovo spazio.
  const [impOpen, setImpOpen] = useState(true)
  // Toast "Suggerimento budget" (toggle dall'icona dorata in toolbar)
  const [showSugg, setShowSugg] = useState(true)
  // Mesi aperti sul dettaglio (chiusi di default); dentro, i gruppi sono aperti
  // e si chiudono dal loro baffetto.
  const [mesiAperti, setMesiAperti] = useState<number[]>([])
  const [gruppiChiusi, setGruppiChiusi] = useState<string[]>([])
  // % rapide del dettaglio: segmenti (%RN, %ADR) e servizi (% ricavi). Senza
  // valore proprio una voce segue le % del suo mese; cambiare le % del mese
  // riallinea tutte le sue voci.
  const [pctSeg, setPctSeg] = useState<Record<string, { rn: number; adr: number }>>({})
  const [pctSrv, setPctSrv] = useState<Record<string, number>>({})
  const alterna = <T,>(set: React.Dispatch<React.SetStateAction<T[]>>, x: T) =>
    set((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]))

  // Mesi già trascorsi: valori fissi (non editabili) e sbiaditi
  const now = new Date()
  const isPast = (i: number) => {
    const y = Number(anno)
    if (y < now.getFullYear()) return true
    if (y > now.getFullYear()) return false
    return i < now.getMonth()
  }

  const num = (v: string) => Number(v.replace(',', '.')) || 0
  // "Applica a tutti" tocca solo i mesi ancora da venire: il consuntivo dei mesi
  // già trascorsi non si ricalcola.
  /** Toglie le % proprie delle voci dei mesi indicati: tornano a seguire il mese. */
  const riallinea = (mesi: (i: number) => boolean) => {
    const via = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !mesi(Number(k.split('-')[0])))) as Record<string, T>
    setPctSeg(via); setPctSrv(via)
  }
  const applyAllRN  = (v: string) => { const n = num(v); setHeadRN(n);  setDRN((p) => p.map((x, i) => (isPast(i) ? x : n))); riallinea((i) => !isPast(i)) }
  const applyAllADR = (v: string) => { const n = num(v); setHeadADR(n); setDADR((p) => p.map((x, i) => (isPast(i) ? x : n))); riallinea((i) => !isPast(i)) }

  const rows = useMemo(() => MESI.map((m, i) => {
    const precRev = m.precRN * m.precADR
    const corrRev = m.corrRN * m.corrADR
    // Dettaglio: anno precedente e corrente ripartiti sui segmenti con le
    // quote del mese; il budget di ogni segmento = anno precedente rivalutato
    // con le sue % (quelle del mese se non ne ha di proprie).
    const qRnP = quote(SEG_DETT.map((g) => g.rn), i + 1)
    const qRevP = quote(SEG_DETT.map((g) => g.rev), i + 1)
    const qRnC = quote(SEG_DETT.map((g) => g.rn), i + 31)
    const qRevC = quote(SEG_DETT.map((g) => g.rev), i + 31)
    const rnP = ripartisciInt(m.precRN, qRnP)
    const rnC = ripartisciInt(m.corrRN, qRnC)
    const segmenti = SEG_DETT.map((g, k) => {
      const pc = pctSeg[`${i}-${g.id}`] ?? { rn: dRN[i], adr: dADR[i] }
      const revP = precRev * qRevP[k]
      const rnB = round(rnP[k] * (1 + pc.rn / 100))
      const revB = rnP[k] ? (revP / rnP[k]) * (1 + pc.adr / 100) * rnB : 0
      return { ...g, pc, proprie: `${i}-${g.id}` in pctSeg, prec: val(rnP[k], revP), bdg: val(rnB, revB), corr: val(rnC[k], corrRev * qRevC[k]) }
    })
    const qSrv = quote(SERVIZI.map((x) => x.quota), i + 61)
    const provP = precRev * QUOTA_PROVENTI * oscilla(i + 5, 0.15)
    const provC = corrRev * QUOTA_PROVENTI * oscilla(i + 9, 0.15)
    const servizi = SERVIZI.map((x, k) => {
      const pc = pctSrv[`${i}-${x.id}`] ?? dADR[i]
      const revP = provP * qSrv[k]
      return { ...x, pc, proprie: `${i}-${x.id}` in pctSrv, prec: soloRev(revP), bdg: soloRev(revP * (1 + pc / 100)), corr: soloRev(provC * qSrv[k]) }
    })
    const somma = (a: { rev: number; rn?: number }[], f: 'rev' | 'rn') => a.reduce((t, x) => t + (x[f] ?? 0), 0)
    // Budget del mese = somma dei segmenti (coincide col calcolo del mese
    // finché le voci seguono le % del mese)
    const prevRN = somma(segmenti.map((g) => g.bdg), 'rn')
    const prevRev = somma(segmenti.map((g) => g.bdg), 'rev')
    const prevADR = prevRN ? prevRev / prevRN : 0
    const proventi = { prec: soloRev(provP), bdg: soloRev(somma(servizi.map((x) => x.bdg), 'rev')), corr: soloRev(provC) }
    return { ...m, precRev, prevRN, prevADR, prevRev, corrRev, segmenti, servizi, proventi }
  }), [dRN, dADR, pctSeg, pctSrv])

  const tot = useMemo(() => {
    const s = (sel: (r: typeof rows[number]) => number) => rows.reduce((a, r) => a + sel(r), 0)
    const precRN = s((r) => r.precRN), precRev = s((r) => r.precRev)
    const prevRN = s((r) => r.prevRN), prevRev = s((r) => r.prevRev)
    const corrRN = s((r) => r.corrRN), corrRev = s((r) => r.corrRev)
    return {
      precRN, precRev, precADR: precRN ? precRev / precRN : 0,
      prevRN, prevRev, prevADR: prevRN ? prevRev / prevRN : 0,
      corrRN, corrRev, corrADR: corrRN ? corrRev / corrRN : 0,
    }
  }, [rows])

  // Suggerimento budget: potenziale stimato dal sistema vs previsione attesa
  // corrente (si aggiorna con le % rapide). Delta negativo = sotto potenziale.
  const suggPrevisione = tot.prevRev
  const suggPotenziale = Math.round(suggPrevisione * 1.0498)
  const suggDelta = suggPrevisione - suggPotenziale
  const suggDeltaPct = suggPotenziale ? (suggDelta / suggPotenziale) * 100 : 0

  const setD = (setter: React.Dispatch<React.SetStateAction<number[]>>, i: number, v: string) => {
    setter((p) => p.map((x, j) => (j === i ? Number(v.replace(',', '.')) || 0 : x)))
    riallinea((m) => m === i)
  }
  const setSeg = (i: number, id: string, campo: 'rn' | 'adr', v: string) => setPctSeg((p) => {
    const k = `${i}-${id}`
    const cur = p[k] ?? { rn: dRN[i], adr: dADR[i] }
    return { ...p, [k]: { ...cur, [campo]: num(v) } }
  })
  const setSrv = (i: number, id: string, v: string) => setPctSrv((p) => ({ ...p, [`${i}-${id}`]: num(v) }))

  const ripristina = () => { setDRN(INIT_DRN); setDADR(MESI.map(() => 2)); setHeadRN(1); setHeadADR(2); setPctSeg({}); setPctSrv({}) }
  const tuttiAperti = mesiAperti.length === MESI.length

  const tableRef = useRef<HTMLTableElement>(null)
  const esportaPdf = () => exportElementToPdf(tableRef.current, 'budget-ricavi.pdf', `Budget dei ricavi ${anno}`)

  const esportaXls = () => {
    const header = ['Mese', 'RN Prec.', 'ADR Prec.', 'Revenue Prec.', '%RN', '%ADR', 'RN Prev.', 'ADR Prev.', 'Revenue Prev.', 'RN', 'ADR', 'Revenue']
    const body = rows.map((r, i) => [r.mese, r.precRN, eur(r.precADR), eur(r.precRev), dRN[i], dADR[i], r.prevRN, eur(r.prevADR), eur(r.prevRev), r.corrRN, eur(r.corrADR), eur(r.corrRev)])
    exportTableToXls('budget-ricavi.xls', header, body, `Budget dei ricavi ${anno}`)
  }

  const Delta = ({ d }: { d: { text: string; cls: string } }) => <span className={`bdg-ric__delta ${d.cls}`}>{d.text}</span>

  return (
    <div className="bdg-ric">
      <PageHead title="Budget dei ricavi" subtitle="Dashboard interattiva del revenue con confronto dei dati storici e previsioni future" />

      {/* ── Toolbar ─────────────────────────────────────────────────────────── */}
      <div className="bdg-ric__bar">
        <div className="bdg-ric__filters">
          <SelectField name="struttura" label="Struttura" value={struttura} onChange={(e) => setStruttura(e.target.value)} options={opzioniStrutture} />
          <SelectField name="segmento" label="Segmenti" value={segmento} onChange={(e) => setSegmento(e.target.value)} options={SEGMENTI.map((s) => ({ value: s, label: s }))} />
          <SelectField name="anno" label="Anno" className="w-[110px]" value={anno} onChange={(e) => setAnno(e.target.value)} options={ANNI.map((a) => ({ value: a, label: a }))} />
          <Tooltip content="Configurando il budget aziendale in modalità aggregata non avrai un dettaglio analitico pesato per segmento" position="bottom">
            <i className="fa-regular fa-circle-info bdg-ric__info" />
          </Tooltip>
        </div>
        <div className="bdg-ric__actions">
          <button type="button" className="sib-btn sib-btn--secondary" onClick={ripristina}><i className="fa-light fa-eraser" /> Ripristina</button>
          <button type="button" className="sib-btn sib-btn--primary" onClick={() => { salvaBudget(struttura, anno); toast.success(`Budget dei ricavi ${anno} salvato per ${struttura}`) }}><i className="fa-light fa-floppy-disk" /> Salva</button>
          <Tooltip text="Suggerimenti budget">
            <button type="button" className={'sib-btn sib-btn--icon bdg-ric__sugg-btn' + (showSugg ? ' is-active' : '')} aria-label="Suggerimenti budget" aria-pressed={showSugg} onClick={() => setShowSugg((v) => !v)}>
              <i className="fa-solid fa-lightbulb-on" />
            </button>
          </Tooltip>
          <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('cabina-controllo')}><i className="fa-light fa-gauge-high" /> Cabina di controllo</button>
          <button type="button" className="sib-btn sib-btn--secondary" onClick={() => navigate('budget-complessivo')}><i className="fa-light fa-coins" /> Budget complessivo</button>
          <Tooltip text="Esporta in Excel">
            <button type="button" className="sib-btn sib-btn--icon" aria-label="Esporta in Excel" onClick={esportaXls}><i className="fa-regular fa-file-xls" /></button>
          </Tooltip>
          <Tooltip text="Esporta in PDF">
            <button type="button" className="sib-btn sib-btn--icon" aria-label="Esporta in PDF" onClick={esportaPdf}><i className="fa-regular fa-file-pdf" /></button>
          </Tooltip>
        </div>
      </div>

      {/* ── Tabella ─────────────────────────────────────────────────────────── */}
      <div className="sib-table-wrap">
        <table ref={tableRef} className={'sib-table bdg-ric__table' + (impOpen ? '' : ' bdg-ric__table--imp-closed')}>
          {/* Sopra-header: le 4 macro-aree con 4 sfondi differenti */}
          <thead>
            <tr className="bdg-ric__super">
              <th rowSpan={2} className="bdg-ric__mese-th">
                <span className="bdg-ric__mese-head">
                  Mese
                  <Tooltip text={tuttiAperti ? 'Chiudi tutti i mesi' : 'Apri tutti i mesi'}>
                    <button type="button" className="bdg-ric__baffo" aria-label={tuttiAperti ? 'Chiudi tutti i mesi' : 'Apri tutti i mesi'} onClick={() => setMesiAperti(tuttiAperti ? [] : MESI.map((_, i) => i))}>
                      <i className={`fa-solid fa-${tuttiAperti ? 'arrows-to-line' : 'arrows-from-line'}`} aria-hidden="true" />
                    </button>
                  </Tooltip>
                </span>
              </th>
              <th colSpan={3} className="bdg-ric__grp bdg-ric__grp--prec bdg-ric__gsep">Anno Precedente</th>
              {impOpen ? (
                <th colSpan={2} className="bdg-ric__grp bdg-ric__grp--imp bdg-ric__gsep">
                  <span className="bdg-ric__grp-imp">
                    <Tooltip text="Contrai imposta budget">
                      <button type="button" className="bdg-ric__toggle" onClick={() => setImpOpen(false)} aria-label="Contrai imposta budget">
                        <i className="fa-solid fa-angles-left" />
                      </button>
                    </Tooltip>
                    Imposta budget
                  </span>
                </th>
              ) : (
                /* Chiusa: la freccia sta nella riga delle macro-aree, così è
                   allineata ai titoli "Anno Precedente" e "Budget"; sotto, la
                   colonna è un'unica striscia bianca senza celle. */
                <th className="bdg-ric__grp bdg-ric__grp--imp bdg-ric__imp-collapsed bdg-ric__gsep">
                  <Tooltip text="Espandi imposta budget">
                    <button type="button" className="bdg-ric__toggle" onClick={() => setImpOpen(true)} aria-label="Espandi imposta budget">
                      <i className="fa-solid fa-angles-right" />
                    </button>
                  </Tooltip>
                </th>
              )}
              <th colSpan={3} className="bdg-ric__grp bdg-ric__grp--bdg bdg-ric__gsep">Budget</th>
              <th colSpan={6} className="bdg-ric__grp bdg-ric__grp--corr bdg-ric__gsep">Anno Corrente</th>
            </tr>
            {/* Leader: intestazioni colonna (sfondo azzurro) */}
            <tr className="bdg-ric__leader">
              <th className="bdg-ric__c-prec bdg-ric__gsep">RN</th><th className="bdg-ric__c-prec">ADR</th><th className="bdg-ric__c-prec">Revenue</th>
              {impOpen ? (
                <>
                  <th className="bdg-ric__imp-cell bdg-ric__gsep">
                    <span className="bdg-ric__head-imp">%RN
                      <input type="number" min={0} step={1} className="sib-input bdg-ric__imp-input" value={headRN} onChange={(e) => applyAllRN(e.target.value)} aria-label="%RN per tutti i mesi" />
                    </span>
                  </th>
                  <th className="bdg-ric__imp-cell">
                    <span className="bdg-ric__head-imp">%ADR
                      <input type="number" min={0} step={0.01} className="sib-input bdg-ric__imp-input" value={headADR} onChange={(e) => applyAllADR(e.target.value)} aria-label="%ADR per tutti i mesi" />
                    </span>
                  </th>
                </>
              ) : (
                <th className="bdg-ric__imp-collapsed bdg-ric__gsep" />
              )}
              <th className="bdg-ric__c-bdg bdg-ric__gsep">RN</th><th className="bdg-ric__c-bdg">ADR</th><th className="bdg-ric__c-bdg">Revenue</th>
              <th className="bdg-ric__corr bdg-ric__gsep">RN</th><th className="bdg-ric__corr">Δ% RN vs BDG</th><th className="bdg-ric__corr">ADR</th><th className="bdg-ric__corr">Δ% ADR vs BDG</th><th className="bdg-ric__corr">Revenue</th><th className="bdg-ric__corr">Δ% RV</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
              // Righe del corpo in una lista piatta: con "Imposta budget" chiusa
              // la striscia bianca è una sola cella con rowSpan su tutte.
              type Riga = {
                key: string; cls: string; past: boolean; label: React.ReactNode
                prec: Val; bdg: Val; corr: Val; imp?: React.ReactNode; link?: React.ReactNode
              }
              const righe: Riga[] = []
              rows.forEach((r, i) => {
                const past = isPast(i)
                const aperto = mesiAperti.includes(i)
                righe.push({
                  key: r.mese, cls: 'bdg-ric__row--mese' + (aperto ? ' bdg-ric__row--aperto' : ''), past,
                  label: (
                    // Il calendario stesso apre il dettaglio: la linguetta in basso a
                    // destra dice se è aperto (freccia in su) o chiuso
                    <Tooltip text={aperto ? 'Chiudi il dettaglio del mese' : 'Apri il dettaglio del mese'}>
                      <button type="button" className={'bdg-ric__cal' + (past ? ' bdg-ric__cal--past' : '') + (aperto ? ' is-aperto' : '')} aria-expanded={aperto} aria-label={`${r.mese} ${anno}: ${aperto ? 'chiudi' : 'apri'} il dettaglio`} onClick={() => alterna(setMesiAperti, i)}>
                        <span className="bdg-ric__cal-head">{anno}</span>
                        <span className="bdg-ric__cal-day">{r.mese}</span>
                        <span className="bdg-ric__cal-tab" aria-hidden="true"><i className="fa-solid fa-chevron-down" /></span>
                      </button>
                    </Tooltip>
                  ),
                  prec: val(r.precRN, r.precRev), bdg: val(r.prevRN, r.prevRev), corr: val(r.corrRN, r.corrRev),
                  imp: past ? (
                    <>
                      <td className="bdg-ric__imp-cell bdg-ric__imp-past bdg-ric__gsep">{dRN[i]}</td>
                      <td className="bdg-ric__imp-cell bdg-ric__imp-past">{dADR[i].toLocaleString('it-IT', { minimumFractionDigits: 2 })}</td>
                    </>
                  ) : (
                    <>
                      <td className="bdg-ric__imp-cell bdg-ric__gsep">
                        <input type="number" min={0} step={1} className="sib-input bdg-ric__imp-input" value={dRN[i]} onChange={(e) => setD(setDRN, i, e.target.value)} />
                      </td>
                      <td className="bdg-ric__imp-cell">
                        <input type="number" min={0} step={0.01} className="sib-input bdg-ric__imp-input" value={dADR[i]} onChange={(e) => setD(setDADR, i, e.target.value)} />
                      </td>
                    </>
                  ),
                })
                if (!aperto) return

                // Input di una % rapida: editabile nei mesi da venire, valore fisso in quelli trascorsi
                const inPct = (v: number, set: (x: string) => void, label: string, step: number, proprio: boolean) => (past
                  ? <span className="bdg-ric__imp-fisso">{v.toLocaleString('it-IT', { maximumFractionDigits: 2 })}</span>
                  : <input type="number" min={0} step={step} className={'sib-input bdg-ric__imp-input bdg-ric__imp-input--voce' + (proprio ? ' is-proprio' : '')} value={v} aria-label={label} onChange={(e) => set(e.target.value)} />)

                const gruppo = (id: string, nome: string, breve: string, icona: string, prec: Val, bdg: Val, corr: Val, figli: Riga[], link?: React.ReactNode) => {
                  const k = `${i}-${id}`
                  const chiuso = gruppiChiusi.includes(k)
                  righe.push({
                    key: k, cls: 'bdg-ric__row--grp', past, prec, bdg, corr,
                    label: (
                      <span className="bdg-ric__voce">
                        <Tooltip text={chiuso ? 'Mostra le voci' : 'Chiudi le voci'}>
                          <button type="button" className="bdg-ric__baffo bdg-ric__baffo--grp" aria-expanded={!chiuso} aria-label={`${nome}: ${chiuso ? 'mostra' : 'chiudi'} le voci`} onClick={() => alterna(setGruppiChiusi, k)}>
                            <i className={`fa-solid fa-chevron-${chiuso ? 'down' : 'up'}`} aria-hidden="true" />
                          </button>
                        </Tooltip>
                        <i className={`fa-solid ${icona} bdg-ric__grp-ico`} aria-hidden="true" />
                        <Etichetta nome={nome} breve={breve} />
                      </span>
                    ),
                  })
                  if (chiuso) return
                  righe.push(...figli)
                  if (link) righe.push({ key: `${k}-link`, cls: 'bdg-ric__row--link', past, label: null, prec: soloRev(0), bdg: soloRev(0), corr: soloRev(0), link })
                }
                const voce = (id: string, nome: string, breve: string, prec: Val, bdg: Val, corr: Val, imp: React.ReactNode): Riga => ({
                  key: `${i}-${id}`, cls: 'bdg-ric__row--dett', past, prec, bdg, corr, imp,
                  label: <span className="bdg-ric__voce bdg-ric__voce--l3"><Etichetta nome={nome} breve={breve} /></span>,
                })

                gruppo('vendite', 'Ricavi delle vendite e delle prestazioni', 'Vendite', 'fa-bed',
                  val(r.precRN, r.precRev), val(r.prevRN, r.prevRev), val(r.corrRN, r.corrRev),
                  r.segmenti.map((g) => voce(g.id, g.nome, g.breve, g.prec, g.bdg, g.corr, (
                    <>
                      <td className="bdg-ric__imp-cell bdg-ric__gsep">{inPct(g.pc.rn, (v) => setSeg(i, g.id, 'rn', v), `%RN ${g.nome} ${r.mese}`, 1, g.proprie)}</td>
                      <td className="bdg-ric__imp-cell">{inPct(g.pc.adr, (v) => setSeg(i, g.id, 'adr', v), `%ADR ${g.nome} ${r.mese}`, 0.01, g.proprie)}</td>
                    </>
                  ))))
                gruppo('proventi', 'Ricavi e proventi diversi', 'Diversi', 'fa-bell-concierge', r.proventi.prec, r.proventi.bdg, r.proventi.corr,
                  r.servizi.map((x) => voce(x.id, x.nome, x.breve, x.prec, x.bdg, x.corr, (
                    /* I servizi non hanno notti: una sola % sui ricavi, larga quanto le due colonne */
                    <td colSpan={2} className="bdg-ric__imp-cell bdg-ric__gsep">
                      <span className="bdg-ric__imp-rev">
                        {inPct(x.pc, (v) => setSrv(i, x.id, v), `% ricavi ${x.nome} ${r.mese}`, 0.01, x.proprie)}
                        <span className="bdg-ric__imp-rev-lbl">% ricavi</span>
                      </span>
                    </td>
                  ))),
                  <button type="button" className="bdg-ric__link" onClick={() => navigate('i-miei-servizi')}>
                    Gestione dei servizi <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                  </button>)
                // chiusura visiva del blocco aperto
                righe[righe.length - 1].cls += ' bdg-ric__row--ultima'
              })

              const notti = (v: Val) => (v.rn === undefined ? '—' : `${v.rn} Notti`)
              const adr = (v: Val) => (v.adr === undefined ? '—' : eur(v.adr))
              const dVal = (a?: number, b?: number) => (a === undefined || b === undefined ? <span className="bdg-ric__delta bdg-ric__delta--zero">—</span> : <Delta d={pct(a, b)} />)

              return righe.map((g, n) => {
                // Il tono "passato" (testi chiari) vale per la riga del mese; il
                // dettaglio aperto resta leggibile coi colori standard.
                const cls = `${g.cls}${g.past && g.cls.startsWith('bdg-ric__row--mese') ? ' bdg-ric__row--past' : ''}`
                const imp = impOpen
                  ? (g.imp ?? <><td className="bdg-ric__imp-cell bdg-ric__gsep" /><td className="bdg-ric__imp-cell" /></>)
                  : n === 0 && <td rowSpan={righe.length} className="bdg-ric__imp-collapsed bdg-ric__gsep" />
                if (g.link) {
                  return (
                    <tr key={g.key} className={cls}>
                      <td colSpan={4} className="bdg-ric__link-cell">{g.link}</td>
                      {imp}
                      <td colSpan={9} className="bdg-ric__gsep" />
                    </tr>
                  )
                }
                return (
                  <tr key={g.key} className={cls}>
                    <td className="bdg-ric__mese-cell">{g.label}</td>
                    <td className="bdg-ric__c-prec bdg-ric__gsep">{notti(g.prec)}</td>
                    <td className="bdg-ric__c-prec">{adr(g.prec)}</td>
                    <td className="bdg-ric__c-prec">{eur(g.prec.rev)}</td>
                    {imp}
                    <td className="bdg-ric__c-bdg bdg-ric__gsep">{notti(g.bdg)}</td>
                    <td className="bdg-ric__c-bdg">{adr(g.bdg)}</td>
                    <td className="bdg-ric__c-bdg">{eur(g.bdg.rev)}</td>
                    <td className="bdg-ric__corr bdg-ric__gsep">{notti(g.corr)}</td>
                    <td className="bdg-ric__corr">{dVal(g.corr.rn, g.bdg.rn)}</td>
                    <td className="bdg-ric__corr">{adr(g.corr)}</td>
                    <td className="bdg-ric__corr">{dVal(g.corr.adr, g.bdg.adr)}</td>
                    <td className="bdg-ric__corr">{eur(g.corr.rev)}</td>
                    <td className="bdg-ric__corr"><Delta d={pct(g.corr.rev, g.bdg.rev)} /></td>
                  </tr>
                )
              })
            })()}
          </tbody>
          <tfoot>
            <tr className="bdg-ric__tot">
              <td>Totale</td>
              <td className="bdg-ric__gsep">{tot.precRN} Notti</td>
              <td>{eur(tot.precADR)}</td>
              <td>{eur(tot.precRev)}</td>
              {impOpen ? (
                <>
                  <td className="bdg-ric__gsep">—</td>
                  <td>—</td>
                </>
              ) : (
                <td className="bdg-ric__imp-collapsed bdg-ric__gsep" />
              )}
              <td className="bdg-ric__gsep">{tot.prevRN} Notti</td>
              <td>{eur(tot.prevADR)}</td>
              <td>{eur(tot.prevRev)}</td>
              <td className="bdg-ric__gsep">{tot.corrRN} Notti</td>
              <td><Delta d={pct(tot.corrRN, tot.prevRN)} /></td>
              <td>{eur(tot.corrADR)}</td>
              <td><Delta d={pct(tot.corrADR, tot.prevADR)} /></td>
              <td>{eur(tot.corrRev)}</td>
              <td><Delta d={pct(tot.corrRev, tot.prevRev)} /></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ── Toast "Suggerimento budget" ─────────────────────────────────────── */}
      {showSugg && (
        <div className="bdg-ric__sugg" role="status">
          <i className="fa-solid fa-lightbulb-on bdg-ric__sugg-ico" />
          <div className="bdg-ric__sugg-body">
            <div className="bdg-ric__sugg-title">Suggerimento budget</div>
            <p className="bdg-ric__sugg-text">
              Suggerimento sistema: potenziale TY ≈ <strong>{eur(suggPotenziale)}</strong> (score TY 8 vs LY 7).
              Previsione attesa attuale: <strong>{eur(suggPrevisione)}</strong>.
            </p>
            <div className={'bdg-ric__sugg-delta ' + (suggDelta >= 0 ? 'bdg-ric__sugg-delta--up' : 'bdg-ric__sugg-delta--down')}>
              Delta: {eur(suggDelta)} ({suggDeltaPct >= 0 ? '+' : ''}{suggDeltaPct.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%)
            </div>
          </div>
          <button type="button" className="bdg-ric__sugg-close" aria-label="Chiudi suggerimento" onClick={() => setShowSugg(false)}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      )}
    </div>
  )
}
