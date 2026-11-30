import { jsPDF } from 'jspdf'

/**
 * Documenti Cerved di un'azienda e PDF rielaborato da Sibylla.
 * Cerved non ha tutti i documenti per tutte le aziende: la disponibilità
 * dipende dal tipo di soggetto, dall'anno di costituzione e dallo stato.
 */

export interface DocCerved {
  id: string
  nome: string
  descrizione: string
  /** Costo che Sibylla paga a Cerved (€). */
  costo: number
  icona: string
}

export interface SoggettoDoc {
  id: string
  tipo: 'azienda' | 'persona'
  ragioneSociale: string
  piva: string
  sede: string
  formaGiuridica: string
  settore: string
  costituzione: string
  cessata: boolean
  rating: string
  score: number
  fatturato: number
  fatturatoTrend: number[]
  ebitdaPct: number
  utile: number
  dipendenti: number
  pfnEbitda: number
  giorniMediPagamento: number
  pagamenti: string
  eventiNegativi: { tipo: string; data: string; importo?: number }[]
}

const anno = (s: string) => Number(s.split('/').pop()) || 0

export function documentiDisponibili(s: SoggettoDoc): DocCerved[] {
  const docs: DocCerved[] = []
  if (s.tipo === 'persona') {
    docs.push({ id: 'prot', nome: 'Protesti e pregiudizievoli', descrizione: 'Verifica su protesti, ipoteche e pignoramenti', costo: 6, icona: 'fa-gavel' })
    docs.push({ id: 'cariche', nome: 'Cariche e partecipazioni', descrizione: 'Ruoli in società e quote possedute', costo: 7.5, icona: 'fa-sitemap' })
    return docs
  }
  docs.push({ id: 'visura', nome: 'Visura camerale ordinaria', descrizione: 'Dati del Registro Imprese, sede, oggetto sociale, amministratori', costo: 4.5, icona: 'fa-landmark' })
  const ultimo = s.cessata ? 2023 : 2024
  for (let a = ultimo; a >= Math.max(ultimo - 2, anno(s.costituzione) + 1); a--) {
    docs.push({ id: `bil-${a}`, nome: `Bilancio d'esercizio ${a}`, descrizione: 'Stato patrimoniale, conto economico e nota integrativa', costo: 9, icona: 'fa-file-invoice' })
  }
  if (!s.cessata) docs.push({ id: 'rating', nome: 'Report di affidabilità', descrizione: 'Rating, score e fido consigliato', costo: 18, icona: 'fa-shield-check' })
  docs.push({ id: 'prot', nome: 'Protesti e pregiudizievoli', descrizione: 'Protesti, ipoteche e pignoramenti a carico', costo: 6, icona: 'fa-gavel' })
  if (s.formaGiuridica.includes('S.r.l.') || s.formaGiuridica.includes('S.p.A.')) {
    docs.push({ id: 'soci', nome: 'Soci e partecipazioni', descrizione: 'Compagine sociale e partecipazioni detenute', costo: 7.5, icona: 'fa-sitemap' })
  }
  return docs
}

const NAVY: [number, number, number] = [32, 71, 105]
const GRIGIO: [number, number, number] = [110, 113, 117]
const eur = (n: number) => `${Math.round(n).toLocaleString('it-IT')} €`

/**
 * Genera il PDF rielaborato: carta intestata Sibylla, titolo «Elaborazione
 * attraverso Sibylla Platform», dati del documento riorganizzati e letture.
 */
export function scaricaDocumentoSibylla(s: SoggettoDoc, d: DocCerved) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = pdf.internal.pageSize.getWidth()
  const H = pdf.internal.pageSize.getHeight()
  const M = 48

  // Carta intestata
  pdf.setFillColor(...NAVY)
  pdf.rect(0, 0, W, 70, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(18)
  pdf.text('Sibylla Platform', M, 42)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.text('Sibylla Network S.r.l. · sibyllanetwork.com', W - M, 42, { align: 'right' })

  let y = 108
  pdf.setTextColor(...NAVY)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(16)
  pdf.text(d.nome, M, y)
  y += 18
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.setTextColor(...GRIGIO)
  pdf.text(`Elaborazione attraverso Sibylla Platform · ${new Date().toLocaleDateString('it-IT')}`, M, y)
  y += 30

  const riga = (k: string, v: string) => {
    pdf.setTextColor(...GRIGIO); pdf.text(k, M, y)
    pdf.setTextColor(30, 41, 59); pdf.text(v, M + 170, y)
    y += 17
  }
  const titolo = (t: string) => {
    y += 8
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(...NAVY); pdf.text(t, M, y)
    pdf.setDrawColor(...NAVY); pdf.line(M, y + 5, W - M, y + 5)
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10)
    y += 22
  }

  titolo('Soggetto')
  riga('Denominazione', s.ragioneSociale)
  riga(s.tipo === 'persona' ? 'Codice fiscale' : 'Partita IVA', s.piva)
  riga('Forma giuridica', s.formaGiuridica)
  riga('Sede', s.sede)
  riga('Settore', s.settore)
  if (s.tipo === 'azienda') riga('Costituzione', s.costituzione)
  riga('Stato', s.cessata ? 'Cessata' : 'Attiva')

  if (d.id.startsWith('bil-') || d.id === 'rating') {
    titolo(d.id === 'rating' ? 'Affidabilità' : 'Sintesi di bilancio riclassificata')
    riga('Fatturato', s.fatturato ? eur(s.fatturato) : 'n.d.')
    riga('EBITDA margin', `${s.ebitdaPct}%`)
    riga('Utile netto', s.utile ? eur(s.utile) : 'n.d.')
    riga('Dipendenti', String(s.dipendenti))
    riga('PFN / EBITDA', s.pfnEbitda ? `${s.pfnEbitda.toLocaleString('it-IT')}x` : 'n.d.')
    if (d.id === 'rating') {
      riga('Rating', `${s.rating} · score ${s.score}/100`)
      riga('Comportamento pagamenti', `${s.pagamenti}${s.giorniMediPagamento ? ` · ${s.giorniMediPagamento} gg medi` : ''}`)
    }
  }
  if (d.id === 'prot' || d.id === 'rating') {
    titolo('Protesti e pregiudizievoli')
    if (!s.eventiNegativi.length) riga('Esito', 'Nessun evento negativo rilevato')
    s.eventiNegativi.forEach(e => riga(e.data, `${e.tipo}${e.importo ? ` · ${eur(e.importo)}` : ''}`))
  }
  if (d.id === 'visura' || d.id === 'soci' || d.id === 'cariche') {
    titolo(d.id === 'visura' ? 'Registro imprese' : 'Compagine e partecipazioni')
    riga('Fonte', 'Registro Imprese tramite Cerved, riorganizzato da Sibylla')
    riga('Contenuto', d.descrizione)
  }

  // Piede
  pdf.setFontSize(8)
  pdf.setTextColor(...GRIGIO)
  pdf.text('Documento elaborato da Sibylla Platform su dati di fonte Cerved Group S.p.A. Uso riservato al cliente; vietata la rivendita.', M, H - 32)
  pdf.save(`${d.nome.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${s.ragioneSociale.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-sibylla.pdf`)
}
