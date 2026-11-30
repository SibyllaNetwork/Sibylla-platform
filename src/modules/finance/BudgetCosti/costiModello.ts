import { hashNome } from '../../../core/demo/struttureDemo'

/**
 * Modello dei costi condiviso da Budget dei costi e Matrice costi (Imposta
 * centro di costo). Ogni voce di costo si ripartisce nei quattro quadranti
 * della matrice — fisso/variabile × diretto/indiretto — con percentuali che
 * sommano 100: es. le utenze sono in parte variabili e in parte fisse, ma
 * sempre indirette; la saponetta è variabile e diretta.
 *
 * Dati dimostrativi: in produzione voci e importi arrivano da Business Central,
 * la ripartizione dalla matrice (automatica = proposta di sistema, manuale =
 * quella salvata dall'utente).
 */

export type Vista = 'totali' | 'fissi' | 'variabili' | 'diretti' | 'indiretti'
export type Quadrante = 'fd' | 'fi' | 'vd' | 'vi'
export type Quadranti = Record<Quadrante, number>

export const QUADRANTI: { id: Quadrante; nome: string; breve: string }[] = [
  { id: 'vd', nome: 'Variabili diretti', breve: 'Var. diretti' },
  { id: 'vi', nome: 'Variabili indiretti', breve: 'Var. indiretti' },
  { id: 'fd', nome: 'Fissi diretti', breve: 'Fissi diretti' },
  { id: 'fi', nome: 'Fissi indiretti', breve: 'Fissi indiretti' },
]

export const NOME_VISTA: Record<Vista, string> = {
  totali: 'Costi totali', fissi: 'Costi fissi', variabili: 'Costi variabili', diretti: 'Costi diretti', indiretti: 'Costi indiretti',
}

export interface VoceCosto {
  id: string
  nome: string
  categoria: string
  /** Importo annuo di riferimento (2024, struttura media). */
  annuo: number
  /** Ripartizione proposta dal sistema (modalità automatica). */
  matrice: Quadranti
}

const q = (vd: number, vi: number, fd: number, fi: number): Quadranti => ({ vd, vi, fd, fi })

export const VOCI: VoceCosto[] = [
  { id: 'pers-op', nome: 'Personale operativo', categoria: 'Personale', annuo: 2_350_000, matrice: q(25, 0, 75, 0) },
  { id: 'pers-st', nome: 'Personale di staff', categoria: 'Personale', annuo: 820_000, matrice: q(0, 0, 0, 100) },
  { id: 'fb', nome: 'Materie prime F&B', categoria: 'Spese operative', annuo: 1_180_000, matrice: q(100, 0, 0, 0) },
  { id: 'amen', nome: 'Amenities e cortesia camera', categoria: 'Spese operative', annuo: 210_000, matrice: q(100, 0, 0, 0) },
  { id: 'lav', nome: 'Lavanderia e biancheria', categoria: 'Spese operative', annuo: 390_000, matrice: q(90, 0, 10, 0) },
  { id: 'pul', nome: 'Pulizie esterne', categoria: 'Spese operative', annuo: 260_000, matrice: q(70, 0, 30, 0) },
  { id: 'comm', nome: 'Commissioni OTA e canali', categoria: 'Commerciale', annuo: 640_000, matrice: q(100, 0, 0, 0) },
  { id: 'en', nome: 'Energia elettrica e gas', categoria: 'Utenze', annuo: 720_000, matrice: q(0, 60, 0, 40) },
  { id: 'acq', nome: 'Acqua', categoria: 'Utenze', annuo: 150_000, matrice: q(0, 70, 0, 30) },
  { id: 'man', nome: 'Manutenzioni', categoria: 'Manutenzioni', annuo: 340_000, matrice: q(0, 30, 0, 70) },
  { id: 'mkt', nome: 'Marketing e pubblicità', categoria: 'Commerciale', annuo: 280_000, matrice: q(0, 0, 40, 60) },
  { id: 'aff', nome: 'Affitti e canoni', categoria: 'Generali', annuo: 600_000, matrice: q(0, 0, 0, 100) },
  { id: 'ass', nome: 'Assicurazioni', categoria: 'Generali', annuo: 95_000, matrice: q(0, 0, 0, 100) },
  { id: 'cons', nome: 'Consulenze e amministrazione', categoria: 'Generali', annuo: 180_000, matrice: q(0, 0, 0, 100) },
  { id: 'sw', nome: 'Software e licenze', categoria: 'Generali', annuo: 70_000, matrice: q(0, 0, 20, 80) },
]

/** Quota della voce che rientra nella vista (0…1). */
export function quota(m: Quadranti, v: Vista): number {
  const t = v === 'totali' ? 100
    : v === 'fissi' ? m.fd + m.fi
      : v === 'variabili' ? m.vd + m.vi
        : v === 'diretti' ? m.fd + m.vd
          : m.fi + m.vi
  return t / 100
}

export const MESI = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC']
export const MESI_LUNGHI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
export const GIORNI_MESE = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const CAMERE_INVENTARIO = 120

/** Occupazione mensile (%) di una stagione tipo: base dei costi variabili. */
export const OCCUPANCY = [42.5, 45.8, 52.4, 61.2, 68.7, 79.3, 88.6, 92.1, 74.5, 58.2, 46.9, 50.4]
const SOMMA_OCC = OCCUPANCY.reduce((a, b) => a + b, 0)

const rnd = (seme: number, k: number) => {
  const x = Math.sin(seme * 9301 + k * 49297) * 233280
  return x - Math.floor(x)
}

/** Fattore di scala della struttura (≈0,7–1,3) e crescita annua dei costi. */
const fattore = (struttura: string) => 0.7 + (hashNome(struttura) % 60) / 100
const crescita = (anno: number) => Math.pow(1.035, anno - 2024)

/** Occupazione della struttura nell'anno (varia un po' per struttura e anno). */
export function occupancy(struttura: string, anno: number): number[] {
  const s = hashNome(struttura)
  return OCCUPANCY.map((o, i) => Math.min(97, Math.round((o * (0.92 + 0.12 * rnd(s + anno, i))) * 10) / 10))
}

/** Costi di una voce mese per mese nell'anno (tutta la voce, prima della vista). */
export function mensile(voce: VoceCosto, m: Quadranti, struttura: string, anno: number): number[] {
  const base = voce.annuo * fattore(struttura) * crescita(anno)
  const variabile = (m.vd + m.vi) / 100
  const occ = occupancy(struttura, anno)
  const sommaOcc = occ.reduce((a, b) => a + b, 0) || SOMMA_OCC
  return occ.map(o => Math.round(base * ((1 - variabile) / 12 + variabile * (o / sommaOcc))))
}

/** Consuntivo di un mese chiuso: il costo dell'anno con uno scarto realistico (−4%…+9%). */
export function consuntivo(voce: VoceCosto, m: Quadranti, struttura: string, anno: number): number[] {
  const s = hashNome(struttura) + hashNome(voce.id)
  return mensile(voce, m, struttura, anno).map((v, i) => Math.round(v * (0.96 + 0.13 * rnd(s + anno, i + 40))))
}

/** Mesi chiusi dell'anno: hanno il consuntivo dalla contabilità. */
export function meseChiuso(anno: number, mese: number, oggi = new Date()): boolean {
  return anno < oggi.getFullYear() || (anno === oggi.getFullYear() && mese < oggi.getMonth())
}

/** Camere occupate nel mese con l'occupazione data. */
export const occupate = (occ: number, mese: number) => Math.round(CAMERE_INVENTARIO * GIORNI_MESE[mese] * occ / 100)

export const fmtEur = (v: number) => `${v < 0 ? '−' : ''}${Math.round(Math.abs(v)).toLocaleString('it-IT')} €`
export const fmtPct = (v: number, dec = 1) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`
