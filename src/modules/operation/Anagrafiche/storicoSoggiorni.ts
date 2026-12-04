// ─── Storico soggiorni (dati demo) ────────────────────────────────────────────
// Tutti i soggiorni di un'anagrafica (persona o azienda) nelle strutture del
// cliente: il soggiorno reale del gestionale demo (pmsDi) più la storia
// passata, generata in modo deterministico dal nome (stessi dati a ogni
// apertura). Con il BE arriverà dallo storico ospite con la stessa forma.

import { pmsDi } from '../_data/pmsDi'
import { ARRANGIAMENTO, type PrenDemo } from '../_data/pmsDemo'

export type StatoSoggiorno = 'In arrivo' | 'In casa' | 'Concluso' | 'No show' | 'Cancellato'

export const STATI_SOGGIORNO: StatoSoggiorno[] = ['In arrivo', 'In casa', 'Concluso', 'No show', 'Cancellato']

export const ICONA_STATO: Record<StatoSoggiorno, string> = {
  'In arrivo' : 'fa-plane-arrival',
  'In casa'   : 'fa-house-user',
  Concluso    : 'fa-circle-check',
  'No show'   : 'fa-user-slash',
  Cancellato  : 'fa-ban',
}

export interface Addebito { data: Date; voce: string; reparto: string; qta: number; importo: number }
export interface Pagamento { data: Date; metodo: string; importo: number; rif: string }
export interface OspiteSogg { nome: string; fascia: string; intestatario?: boolean }

export interface Soggiorno {
  id: string
  booking: string
  struttura: string
  camera: string
  tipologia: string
  arrivo: Date
  partenza: Date
  notti: number
  arrangiamento: string
  canale: string
  azienda: string
  intestatario: string
  stato: StatoSoggiorno
  ospiti: OspiteSogg[]
  addebiti: Addebito[]
  pagamenti: Pagamento[]
  note: string
  operatore: string
  creata: Date
  politica: string
  /** Importo della prenotazione (camera + trattamento), base di acconto e saldo. */
  prenotato: number
}

const OPERATORI = ['Matteo Pieri', 'Giulia Neri', 'Luca Ferri', 'Sara Conti']
const CANALI = ['Diretto', 'Booking.com', 'Expedia', 'Sito web', 'Telefono', 'Email']
const AZIENDE = ['GAR S.R.L', 'ITALCAMEL', 'Tui Italia', 'Ovest Destination Italy', 'Imperatore Travel']
const POLITICHE = ['Non rimborsabile', 'Flessibile 48h', 'Flessibile 7 giorni']
const METODI = ['Carta di credito', 'Bancomat', 'Bonifico', 'Contanti', 'Prepagato OTA']
const COMPAGNI = ['Giulia', 'Marco', 'Sara', 'Luca', 'Elena', 'Paolo', 'Chiara', 'Andrea']
const BIMBI = ['Sofia', 'Tommaso', 'Aurora', 'Leonardo']
const NOTE = ['', '', 'Camera al piano alto', 'Ospite celiaco: colazione dedicata', 'Anniversario: bottiglia di benvenuto',
  'Arrivo in tarda serata', 'Parcheggio prenotato', 'Culla in camera', 'Late check-out alle 12:00']
const EXTRA: Array<[string, string, number]> = [
  ['Minibar', 'Camera', 9.5], ['Cena al ristorante', 'Ristorante', 38], ['Aperitivo', 'Bar', 12],
  ['Parcheggio', 'Servizi', 15], ['Lavanderia', 'Servizi', 18], ['Room service', 'Ristorante', 24],
  ['Massaggio relax', 'Spa', 65], ['Transfer aeroporto', 'Servizi', 45],
]

function rng(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const giorno = (iso: string) => new Date(iso + 'T12:00:00')
const piuGiorni = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r }
const alle = (d: Date, hh: number, mm: number) => { const r = new Date(d); r.setHours(hh, mm, 0, 0); return r }
const r2 = (n: number) => Math.round(n * 100) / 100

const statoDi = (arrivo: Date, partenza: Date): StatoSoggiorno => {
  const oggi = new Date(); oggi.setHours(12, 0, 0, 0)
  if (arrivo > oggi) return 'In arrivo'
  if (partenza > oggi) return 'In casa'
  return 'Concluso'
}

/** Conto della camera: pernottamenti, pasti, tassa di soggiorno ed extra. */
function conto(r: () => number, arrivo: Date, notti: number, tariffa: number, adulti: number, arr: string, stato: StatoSoggiorno) {
  const addebiti: Addebito[] = []
  if (stato === 'Cancellato') return addebiti
  if (stato === 'No show') {
    addebiti.push({ data: alle(arrivo, 23, 59), voce: 'Penale no show (1ª notte)', reparto: 'Camera', qta: 1, importo: tariffa })
    return addebiti
  }
  const oggi = new Date()
  const giorni = Array.from({ length: notti }, (_, i) => piuGiorni(arrivo, i)).filter(d => d <= oggi)
  giorni.forEach(d => {
    addebiti.push({ data: alle(d, 23, 30), voce: 'Pernottamento', reparto: 'Camera', qta: 1, importo: tariffa })
    if (arr === 'HB') addebiti.push({ data: alle(d, 21, 10), voce: 'Mezza pensione', reparto: 'Ristorante', qta: adulti, importo: r2(28 * adulti) })
  })
  if (giorni.length) {
    const tassa = Math.min(giorni.length, 7) * adulti
    addebiti.push({ data: alle(giorni[0], 23, 40), voce: 'Tassa di soggiorno', reparto: 'Tasse', qta: tassa, importo: r2(tassa * 3.5) })
  }
  const nExtra = giorni.length ? Math.floor(r() * 4) : 0
  for (let i = 0; i < nExtra; i++) {
    const [voce, reparto, prezzo] = EXTRA[Math.floor(r() * EXTRA.length)]
    const qta = 1 + Math.floor(r() * 2)
    const d = giorni[Math.floor(r() * giorni.length)]
    addebiti.push({ data: alle(d, 12 + Math.floor(r() * 10), Math.floor(r() * 60)), voce, reparto, qta, importo: r2(prezzo * qta) })
  }
  return addebiti.sort((a, b) => a.data.getTime() - b.data.getTime())
}

function pagamenti(r: () => number, s: Pick<Soggiorno, 'creata' | 'partenza' | 'stato' | 'canale' | 'booking'>, prenotato: number, totale: number): Pagamento[] {
  if (!totale && s.stato !== 'In arrivo' && s.stato !== 'In casa') return []
  const ota = s.canale === 'Booking.com' || s.canale === 'Expedia'
  if (ota && s.stato !== 'No show') {
    const out: Pagamento[] = [{ data: s.creata, metodo: 'Prepagato OTA', importo: prenotato, rif: `VCC ${s.canale}` }]
    if (s.stato === 'Concluso' && totale > prenotato) out.push({ data: alle(s.partenza, 10, 20), metodo: METODI[Math.floor(r() * 4)], importo: r2(totale - prenotato), rif: 'Extra al check-out' })
    return out
  }
  const acc = s.stato === 'No show' ? totale : r2(prenotato * 0.3)
  const out: Pagamento[] = [{ data: piuGiorni(s.creata, 1), metodo: 'Carta di credito', importo: acc, rif: `Acconto · ${s.booking}` }]
  if (s.stato === 'Concluso') {
    out.push({ data: alle(s.partenza, 10, 20 + Math.floor(r() * 30)), metodo: METODI[Math.floor(r() * 4)], importo: r2(totale - acc), rif: 'Saldo al check-out' })
  }
  return out
}

const tipologiaDi = (st: string, camera: string) =>
  pmsDi(st).camere.find(c => c.numero === camera) ?? pmsDi(st).camere[0]

/** Soggiorni presenti nel gestionale demo in cui compare l'anagrafica. */
function dalGestionale(nome: string, strutture: string[], azienda: boolean): Soggiorno[] {
  const out: Soggiorno[] = []
  strutture.forEach(st => {
    pmsDi(st).prenotazioni
      .filter(p => (azienda ? p.canale === nome || p.nominativo === nome : p.ospiti.some(o => o.nome === nome)))
      .slice(0, azienda ? 3 : 1)
      .forEach(p => out.push(daPren(p, st)))
  })
  return out
}

function daPren(p: PrenDemo, st: string): Soggiorno {
  const r = rng(p.booking)
  const arrivo = giorno(p.checkIn)
  const partenza = giorno(p.checkOut)
  const notti = Math.max(1, Math.round((partenza.getTime() - arrivo.getTime()) / 86400000))
  const cam = tipologiaDi(st, p.camera)
  const stato = p.stato === 'noshow' ? 'No show' : statoDi(arrivo, partenza)
  const creata = alle(piuGiorni(arrivo, -(10 + Math.floor(r() * 30))), 9 + Math.floor(r() * 9), Math.floor(r() * 60))
  const base = { booking: p.booking, creata, partenza, stato, canale: p.canale }
  const addebiti = conto(r, arrivo, notti, r2(p.importo / notti), p.adulti, p.arrangiamento, stato)
  const tot = addebiti.reduce((a, x) => a + x.importo, 0)
  return {
    id: `${st}-${p.id}`, booking: p.booking, struttura: st, camera: p.camera, tipologia: cam?.tipo ?? '',
    arrivo, partenza, notti, arrangiamento: ARRANGIAMENTO[p.arrangiamento].label, canale: p.canale,
    azienda: p.tipo === 'Gruppo' ? p.canale : '-', intestatario: p.nominativo, stato,
    ospiti: p.ospiti.map((o, i) => ({ nome: o.nome, fascia: o.fascia, intestatario: i === 0 })),
    addebiti, pagamenti: pagamenti(r, base, p.importo, r2(tot)), note: p.note, operatore: OPERATORI[Math.floor(r() * OPERATORI.length)],
    creata, politica: POLITICHE[Math.floor(r() * POLITICHE.length)], prenotato: p.importo,
  }
}

/** Storia passata generata dal nome: 4–10 soggiorni negli ultimi tre anni. */
function storiaPassata(nome: string, strutture: string[], azienda: boolean, ultimoNum: number): Soggiorno[] {
  const r = rng(nome)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const n = 4 + Math.floor(r() * 7)
  const cognome = nome.split(' ')[0]
  const out: Soggiorno[] = []
  let quando = piuGiorni(new Date(), -(40 + Math.floor(r() * 30)))
  for (let i = 0; i < n; i++) {
    const st = pick(strutture)
    const cam = pick(pmsDi(st).camere)
    if (!cam) continue
    const notti = 1 + Math.floor(r() * 5)
    const arrivo = alle(quando, 12, 0)
    const partenza = piuGiorni(arrivo, notti)
    const x = r()
    const stato: StatoSoggiorno = x < 0.07 ? 'Cancellato' : x < 0.12 ? 'No show' : 'Concluso'
    const adulti = azienda ? 1 + Math.floor(r() * 2) : 1 + Math.floor(r() * 2)
    const bimbi = !azienda && adulti === 2 && r() < 0.25 ? 1 : 0
    const intestatario = azienda ? `${pick(['Rossi', 'Bianchi', 'Conti', 'Greco', 'Leone'])} ${pick(COMPAGNI)}` : nome
    const ospiti: OspiteSogg[] = [{ nome: intestatario, fascia: 'Adulto', intestatario: true }]
    if (adulti === 2) ospiti.push({ nome: `${azienda ? intestatario.split(' ')[0] : cognome} ${pick(COMPAGNI)}`, fascia: 'Adulto' })
    if (bimbi) ospiti.push({ nome: `${cognome} ${pick(BIMBI)}`, fascia: 'Bambino' })
    const arrK = pick<'BB' | 'RO' | 'HB'>(['BB', 'BB', 'RO', 'HB'])
    const tariffa = r2(cam.tariffa * (0.85 + r() * 0.35) * (1 + 0.12 * (adulti - 1)))
    const booking = String(ultimoNum - 120 - i * (90 + Math.floor(r() * 400)))
    const canale = azienda ? nome : pick(CANALI)
    const creata = alle(piuGiorni(arrivo, -(7 + Math.floor(r() * 50))), 9 + Math.floor(r() * 9), Math.floor(r() * 60))
    const base = { booking, creata, partenza, stato, canale }
    const addebiti = conto(r, arrivo, notti, tariffa, adulti, arrK, stato)
    const tot = r2(addebiti.reduce((a, b) => a + b.importo, 0))
    out.push({
      id: `${nome}-${i}`, booking, struttura: st, camera: cam.numero, tipologia: cam.tipo,
      arrivo, partenza, notti, arrangiamento: ARRANGIAMENTO[arrK].label, canale,
      azienda: azienda ? nome : (r() < 0.2 ? pick(AZIENDE) : '-'), intestatario, stato, ospiti,
      addebiti, pagamenti: pagamenti(r, base, r2(tariffa * notti), tot), note: pick(NOTE), operatore: pick(OPERATORI),
      creata, politica: pick(POLITICHE), prenotato: r2(tariffa * notti),
    })
    quando = piuGiorni(quando, -(60 + Math.floor(r() * 180)))
  }
  return out
}

export function storicoSoggiorni(nome: string, strutture: string[], azienda = false): Soggiorno[] {
  const sts = strutture.length ? strutture : ['Struttura']
  const reali = dalGestionale(nome, sts, azienda)
  const ultimo = Math.max(16900, ...reali.map(s => Number(s.booking) || 0))
  return [...reali, ...storiaPassata(nome, sts, azienda, ultimo)].sort((a, b) => b.arrivo.getTime() - a.arrivo.getTime())
}

export const totaleAddebiti = (s: Soggiorno) => r2(s.addebiti.reduce((a, x) => a + x.importo, 0))
export const totalePagato = (s: Soggiorno) => r2(s.pagamenti.reduce((a, x) => a + x.importo, 0))

export const eur = (v: number) => v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
export const dataIt = (d: Date) => d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const dataBreve = (d: Date) => d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
export const ora = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
export const iniziali = (nome: string) => nome.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase()
