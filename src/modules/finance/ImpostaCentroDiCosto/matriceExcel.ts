import * as XLSX from 'xlsx'
import type { Quadranti } from '../BudgetCosti/costiModello'
import { type Nodo, aggiungiFiglio, isFoglia, percorsiFoglie, quotaFissa } from './listeCentri'

// ─── MATRICE COSTI · TEMPLATE EXCEL E IMPORT ───────────────────────────────────
//  Le voci di costo di una struttura cambiano da cliente a cliente: in fase di
//  avviamento si parte dalle liste del vecchio gestionale, si compila il
//  template e lo si importa (come per le rooming list). Una riga per voce di
//  costo, con il percorso nei livelli e la ripartizione già fatta nei quattro
//  quadranti: l'import crea i rami che mancano e aggiorna le voci esistenti.

const COLONNE = [
  'Macro area (L2)', 'Centro di costo (L3)', 'Voce di costo (L4)', 'Importo annuo €',
  'Variabili diretti %', 'Variabili indiretti %', 'Fissi diretti %', 'Fissi indiretti %',
] as const

export interface VoceTemplate { percorso: Nodo[]; annuo: number; rip: Quadranti }

/** Scarica il template già compilato con le voci attuali (si modifica e si reimporta). */
export function scaricaTemplate(voci: VoceTemplate[]) {
  const righe = voci.map((v) => {
    const nomi = v.percorso.map((n) => n.nome)
    const voce = nomi[nomi.length - 1]
    const macro = nomi[0]
    const centro = nomi.length > 2 ? nomi.slice(1, -1).join(' › ') : ''
    return [macro, centro, voce, Math.round(v.annuo), v.rip.vd, v.rip.vi, v.rip.fd, v.rip.fi]
  })
  const istruzioni = [
    ['Come compilare'],
    ['Una riga per voce di costo. Il centro di costo (L3) si può lasciare vuoto se la voce sta direttamente nella macro area.'],
    ['Le quattro percentuali devono sommare 100: sono la ripartizione della voce fra Cost behavior (variabili / fissi) e Cost allocation (diretti / indiretti).'],
    ['Le voci già presenti (stesso percorso e nome) vengono aggiornate, le altre vengono create con i rami che mancano.'],
  ]
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet([[...COLONNE], ...righe])
  ws['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 34 }, { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 16 }, { wch: 18 }]
  XLSX.utils.book_append_sheet(wb, ws, 'Voci di costo')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(istruzioni), 'Istruzioni')
  XLSX.writeFile(wb, 'matrice-costi-template.xlsx')
}

export interface RigaImport {
  riga: number
  macro: string
  centro: string
  voce: string
  annuo: number
  rip: Quadranti
}

const num = (v: unknown) => {
  if (typeof v === 'number') return v
  const n = Number(String(v ?? '').replace(/[€%\s]/g, '').replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

/** Legge il primo foglio del file: righe valide + errori per riga. */
export async function leggiImport(file: File): Promise<{ righe: RigaImport[]; errori: string[] }> {
  const wb = XLSX.read(await file.arrayBuffer())
  const ws = wb.Sheets[wb.SheetNames[0]]
  const dati = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false })
  const righe: RigaImport[] = []
  const errori: string[] = []
  dati.slice(1).forEach((r, i) => {
    const n = i + 2
    const macro = String(r[0] ?? '').trim()
    const centro = String(r[1] ?? '').trim()
    const voce = String(r[2] ?? '').trim()
    if (!macro && !voce) return
    if (!macro || !voce) { errori.push(`Riga ${n}: servono macro area e voce di costo`); return }
    const rip: Quadranti = { vd: num(r[4]), vi: num(r[5]), fd: num(r[6]), fi: num(r[7]) }
    const somma = rip.vd + rip.vi + rip.fd + rip.fi
    if (Math.round(somma) !== 100) { errori.push(`Riga ${n} (${voce}): le percentuali sommano ${somma}, non 100`); return }
    righe.push({ riga: n, macro, centro, voce, annuo: Math.max(0, num(r[3])), rip })
  })
  return { righe, errori }
}

const uguale = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** Voce di costo con quel nome sotto il nodo indicato (a qualsiasi profondità). */
function trovaVoce(albero: Nodo[], padreId: string, nome: string): Nodo | undefined {
  const percorso = percorsiFoglie(albero).find((p) => uguale(p[p.length - 1].nome, nome) && p.some((n) => n.id === padreId))
  return percorso?.[percorso.length - 1]
}

let seq = 0
const nuovoId = () => `n-imp-${Date.now().toString(36)}-${(seq++).toString(36)}`

/**
 * Porta le righe nelle liste: crea macro aree e centri che mancano, aggiunge
 * le voci nuove e aggiorna l'importo di quelle esistenti. Restituisce il nuovo
 * albero e le ripartizioni da impostare (voce → quote).
 */
export function applicaImport(albero: Nodo[], righe: RigaImport[]) {
  let out = albero
  const ripartizioni: { id: string; q: Quadranti }[] = []
  let nuove = 0
  let aggiornate = 0
  for (const r of righe) {
    // Macro area (radice)
    let macro = out.find((n) => uguale(n.nome, r.macro))
    if (!macro) {
      macro = { id: nuovoId(), nome: r.macro, gruppo: true, figli: [] }
      out = [...out, macro]
    }
    // Centro di costo (facoltativo)
    let padreId = macro.id
    if (r.centro) {
      const esiste = (macro.figli ?? []).find((n) => !isFoglia(n) && uguale(n.nome, r.centro))
      if (esiste) padreId = esiste.id
      else {
        const id = nuovoId()
        out = aggiungiFiglio(out, macro.id, { id, nome: r.centro, gruppo: true, figli: [] })
        padreId = id
      }
    }
    // Voce di costo
    const voce = trovaVoce(out, padreId, r.voce)
    const tipo = quotaFissa(r.rip) >= 50 ? 'fisso' as const : 'variabile' as const
    if (voce) {
      const id = voce.id
      const annuo = r.annuo
      const tocca = (nodi: Nodo[]): Nodo[] => nodi.map((n) => (n.id === id
        ? { ...n, annuo: annuo || n.annuo, tipo }
        : n.figli ? { ...n, figli: tocca(n.figli) } : n))
      out = tocca(out)
      ripartizioni.push({ id, q: r.rip })
      aggiornate++
    } else {
      const id = nuovoId()
      out = aggiungiFiglio(out, padreId, { id, nome: r.voce, annuo: r.annuo, tipo })
      ripartizioni.push({ id, q: r.rip })
      nuove++
    }
  }
  return { albero: out, ripartizioni, nuove, aggiornate }
}
