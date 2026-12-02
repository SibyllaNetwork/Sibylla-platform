// ─── Spedizione della mail del preventivo ─────────────────────────────────────
//  Un solo punto per tutte le mail della sezione (preventivo, conferma, pagamento
//  non riuscito, prova dall'editor):
//  • con il Portal configurato (REACT_APP_API_URL) la mail parte davvero:
//    `POST /Sibylla/sales/preventivi/Invia` con HTML, testo e immagini interne
//    (docs/portal-invio-mail-mailgun.md § 4: il Portal spedisce con Mailgun);
//  • senza Portal (demo su Vercel, sviluppo) si scarica il file .eml conforme,
//    da aprire e spedire dal programma di posta.
//  La mail passa sempre da `preparaMail`: se `controllaMail` trova problemi,
//  dal Portal non parte e la pagina mostra il motivo.

import { apiFetchSibylla, ApiError } from '../../../../services/api'
import type { PreventivoSoggiorno } from '../../../../store/usePreventiviSoggiornoStore'
import { configDi, mittenteDi } from '../../../../store/useConfigInvioMailStore'
import { preparaMail, scaricaEml } from './mailInvio'

export const INVIO_PORTAL = !!process.env.REACT_APP_API_URL

export interface Spedizione {
  pr: PreventivoSoggiorno
  tipo: 'preventivo' | 'conferma' | 'rifiuto'
  /** HTML da `mailHtml(..., { invio: true })`. */
  htmlInvio: string
  oggetto: string
  /** Email della struttura: Reply-To e destinazione dei pulsanti. */
  rispondiA?: string
  /** Nome del file .eml (solo senza Portal). */
  nomeFile: string
  /** Stessa chiave per i tentativi ripetuti della stessa mail: il Portal non la spedisce due volte. */
  idOperazione: string
  /** Mail di prova dall'editor dei template: il Portal non cambia lo stato del preventivo. */
  prova?: boolean
}

export interface EsitoSpedizione {
  ok: boolean
  /** `portal` = spedita; `eml` = scaricata, da spedire dal programma di posta. */
  via: 'portal' | 'eml'
  messaggio: string
  inviatoIl?: string
  /** Problemi rimasti nel file .eml (la mail si scarica comunque). */
  avvisi?: string[]
}

interface RispostaInvio { success: boolean; messaggio?: string; messageId?: string; inviatoIl?: string; duplicato?: boolean }

const NON_INVIATA = 'Mail non inviata: riprova tra qualche minuto.'

export const nuovaOperazione = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export async function spedisciMail(s: Spedizione): Promise<EsitoSpedizione> {
  const { pr } = s
  // Configura servizio della struttura: nome del mittente, Rispondi a, copia nascosta, dominio proprio.
  const cfg = configDi(pr.struttura)
  const rispondiA = cfg.rispondiA.trim() || s.rispondiA || ''
  if (!INVIO_PORTAL) {
    const avvisi = await scaricaEml(s.htmlInvio, pr.email, s.oggetto, s.nomeFile, {
      nomeA: pr.cliente, rispondiA: rispondiA || undefined, nomeRispondiA: pr.struttura, lingua: pr.lingua ?? 'it',
    })
    return { ok: true, via: 'eml', messaggio: `Mail scaricata per ${pr.email}: aprila nel programma di posta e premi Invia.`, avvisi }
  }

  const pronta = await preparaMail(s.htmlInvio)
  if (pronta.problemi.length) {
    return { ok: false, via: 'portal', messaggio: `La mail non è pronta per l'invio: ${pronta.problemi[0]}.` }
  }
  try {
    const r = await apiFetchSibylla<RispostaInvio>('sales/preventivi/Invia', {
      method: 'POST',
      redirectOn401: false,
      body: {
        idOperazione: s.idOperazione,
        preventivo: pr,
        tipo: s.tipo,
        prova: !!s.prova,
        oggetto: s.oggetto,
        html: pronta.html,
        testo: pronta.testo,
        replyTo: rispondiA || null,
        mittente: {
          nome: mittenteDi(cfg, pr.struttura).nome,
          copiaNascosta: cfg.copiaNascosta.trim() || null,
          // Dominio proprio: il Portal lo usa solo se è verificato in Mailgun, altrimenti mittente di Sibylla.
          dominio: cfg.dominioProprio && cfg.dominio ? cfg.dominio : null,
          email: cfg.dominioProprio && cfg.emailMittente ? cfg.emailMittente : null,
        },
        immagini: pronta.immagini,
      },
    })
    if (!r?.success) return { ok: false, via: 'portal', messaggio: r?.messaggio || NON_INVIATA }
    return { ok: true, via: 'portal', messaggio: `Mail inviata a ${pr.email}.`, inviatoIl: r.inviatoIl }
  } catch (e) {
    if (e instanceof ApiError) {
      const b = e.body as { messaggio?: unknown; detail?: unknown } | null
      const m = b && typeof b === 'object' ? (typeof b.messaggio === 'string' ? b.messaggio : typeof b.detail === 'string' ? b.detail : null) : null
      return { ok: false, via: 'portal', messaggio: m && m !== 'Not Found' ? m : NON_INVIATA }
    }
    return { ok: false, via: 'portal', messaggio: NON_INVIATA }
  }
}
