import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// ─── Configurazione del servizio di invio dei preventivi ─────────────────────
//  Per struttura. Le mail partono dal servizio di posta di Sibylla (Mailgun,
//  regione UE: docs/portal-invio-mail-mailgun.md) a nome della struttura: qui
//  si sceglie come appaiono (nome, Rispondi a, copia nascosta), l'eventuale
//  dominio proprio, la pagina pubblica dei link e i pagamenti Nexi XPay.
//
//  SICUREZZA: la chiave segreta Nexi NON si salva nel browser (partialize la
//  toglie): resta in memoria per la sessione e, col backend collegato, si invia
//  al server che la conserva cifrata. Si persiste solo che è stata inserita.

/** Mittente tecnico del servizio di posta di Sibylla (Mailgun, regione UE). */
export const DOMINIO_SIBYLLA = 'mail.sibyllanetwork.com'
export const MITTENTE_SIBYLLA = `preventivi@${DOMINIO_SIBYLLA}`

export interface ConfigInvioMail {
  // Mittente (le mail partono dal servizio di posta di Sibylla a nome della struttura)
  nomeMittente: string
  rispondiA: string
  copiaNascosta: string
  // Facoltativo: spedire dal dominio della struttura, verificato nel servizio di Sibylla
  dominioProprio: boolean
  dominio: string
  emailMittente: string
  // Pagina pubblica dei link nelle mail (Accetta, Paga, Riprova)
  urlPubblico: string
  validitaLink: number
  // Pagamenti Nexi XPay
  nexiAttivo: boolean
  nexiAmbiente: 'test' | 'produzione'
  nexiAlias: string
  nexiChiave: string
  nexiChiaveImpostata: boolean
  // Stato
  aggiornato?: string
}

export const CONFIG_VUOTA: ConfigInvioMail = {
  nomeMittente: '', rispondiA: '', copiaNascosta: '',
  dominioProprio: false, dominio: '', emailMittente: '',
  urlPubblico: '', validitaLink: 30,
  nexiAttivo: false, nexiAmbiente: 'test', nexiAlias: '', nexiChiave: '', nexiChiaveImpostata: false,
}

/** Mittente con cui parte la mail: quello di Sibylla a nome della struttura (il dominio proprio vale dopo la verifica, lato server). */
export const mittenteDi = (c: ConfigInvioMail, struttura: string) => ({
  nome: `${(c.nomeMittente || struttura).trim()} via Sibylla`,
  email: MITTENTE_SIBYLLA,
})

interface ConfigInvioState {
  config: Record<string, ConfigInvioMail>
  salva: (struttura: string, c: ConfigInvioMail) => void
}

const senzaSegreti = (c: ConfigInvioMail): ConfigInvioMail => ({ ...c, nexiChiave: '' })

export const useConfigInvioMailStore = create<ConfigInvioState>()(
  persist(
    (set) => ({
      config: {},
      salva: (struttura, c) => set((s) => ({
        config: {
          ...s.config,
          [struttura]: {
            ...c,
            nexiChiaveImpostata: c.nexiChiaveImpostata || !!c.nexiChiave,
            aggiornato: new Date().toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }),
          },
        },
      })),
    }),
    {
      name: 'sibylla.config-invio-preventivi',
      // v2: invio solo dal servizio di posta di Sibylla (Mailgun): tolti casella SMTP,
      // scelta del servizio e chiavi; il dominio diventa "dominio proprio" facoltativo.
      version: 2,
      migrate: (stato, versione) => {
        const s = stato as { config?: Record<string, Record<string, unknown>> }
        if (versione >= 2 || !s?.config) return s as unknown as ConfigInvioState
        const config = Object.fromEntries(Object.entries(s.config).map(([k, v]) => {
          const dominio = typeof v.dominio === 'string' ? v.dominio : ''
          const email = typeof v.emailMittente === 'string' ? v.emailMittente : ''
          const c: ConfigInvioMail = { ...CONFIG_VUOTA }
          ;(Object.keys(CONFIG_VUOTA) as (keyof ConfigInvioMail)[]).forEach((f) => { if (f in v) (c as any)[f] = v[f] })
          c.dominioProprio = !!dominio
          c.emailMittente = dominio && email.toLowerCase().endsWith('@' + dominio.toLowerCase()) ? email : ''
          if (typeof v.aggiornato === 'string') c.aggiornato = v.aggiornato
          return [k, c]
        }))
        return { config } as unknown as ConfigInvioState
      },
      partialize: (s) => ({ config: Object.fromEntries(Object.entries(s.config).map(([k, c]) => [k, senzaSegreti(c)])) }),
    },
  ),
)

export const configDi = (struttura: string, config = useConfigInvioMailStore.getState().config): ConfigInvioMail =>
  ({ ...CONFIG_VUOTA, ...config[struttura] })
