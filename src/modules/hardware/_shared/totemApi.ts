// ─── TOTEM REALI (Op.Api › /totem-adv) ───────────────────────────────────────
//  Totem fisici con l'agente Windows (sibylla-op/apps/totem-agente). Platform crea
//  il totem e riceve una chiave di gestione valida solo per quel totem (header
//  X-Chiave-Totem): la conserva nello store dei totem e la usa per leggere stato e
//  telemetria e mandare i comandi. Nessun'altra credenziale: Platform non ha un
//  login verso Op.

export const TOTEM_API_URL = process.env.REACT_APP_TOTEM_API_URL || 'https://api-test.sibyllaop.it'
/** Pagina che il player apre a tutto schermo (modificabile dal pannello). */
export const PLAYER_PREDEFINITO = 'https://sibylla-network.vercel.app/?totem'
/** Pacchetto dell'agente da copiare sul totem. */
export const DOWNLOAD_AGENTE = '/download/sibylla-totem-agente.zip'

export class TotemApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message) }
}

async function chiama<T>(path: string, method = 'GET', body?: unknown, chiave?: string): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (chiave) headers.set('X-Chiave-Totem', chiave)
  let res: Response
  try {
    res = await fetch(`${TOTEM_API_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new TotemApiError(0, 'Server dei totem non raggiungibile: controlla la connessione.')
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let json: { detail?: string } | undefined
  try { json = text ? JSON.parse(text) : undefined } catch { json = undefined }
  if (!res.ok) {
    const msg = res.status === 401 ? 'Chiave del totem non valida: ricollega il totem.'
      : res.status === 429 ? 'Troppe richieste: riprova tra poco.'
      : res.status === 404 && path === '/totem-adv/pannello' ? 'Il servizio dei totem non è ancora attivo su questo server.'
      : json?.detail || `Errore ${res.status}`
    throw new TotemApiError(res.status, msg)
  }
  return json as T
}

// ─── Tipi (come i DTO di Op.Api) ──────────────────────────────────────────────
export type StatoTotemReale = 'da-abbinare' | 'online' | 'offline'

export interface TelemetriaReale {
  cpu?: number | null
  ram?: number | null
  ramTotaleGb?: number | null
  tempCpu?: number | null
  disco?: number | null
  discoLiberoGb?: number | null
  uptimeOre?: number | null
  rete?: string | null
  velocitaRete?: string | null
  segnaleWifi?: number | null
  latenza?: number | null
  ip?: string | null
  playerAttivo?: boolean
  manutenzione?: boolean
  schermoSpento?: boolean
  risoluzione?: string | null
  volume?: number | null
  luminosita?: number | null
  urlPlayer?: string | null
  sistema?: string | null
  versioneAgente?: string | null
  /** Connessione usata per uscire su Internet. */
  tipoRete?: 'wifi' | 'cavo' | '4g' | 'nessuna'
  ssid?: string | null
  bandaWifi?: string | null
  canaleWifi?: string | null
  operatore4g?: string | null
  segnale4g?: number | null
  retiSalvate?: string[]
  retiVisibili?: { ssid: string; segnale: number; sicurezza: string }[]
  scansioneIl?: string | null
  /** Rete ospiti con pagina di accesso rilevata all'ultimo distacco. */
  portaleAccesso?: boolean
}

export interface ComandoReale {
  id: string
  comando: string
  parametri: string | null
  creatoIl: string
  inviatoIl: string | null
  esitoIl: string | null
  ok: boolean | null
  messaggio: string | null
  uscita: string | null
}

export interface TotemRealeDto {
  id: string
  nome: string
  stato: StatoTotemReale
  creatoIl: string
  abbinatoIl: string | null
  ultimoContatto: string | null
  sistema: string | null
  modello: string | null
  nomeComputer: string | null
  versioneAgente: string | null
  urlPlayer: string | null
  diagnostica: TelemetriaReale | null
  diagnosticaIl: string | null
  codiceScade: string | null
  schermataIl: string | null
  comandi: ComandoReale[]
  eventi: { ora: string; tipo: string; gravita: 'info' | 'avviso' | 'errore'; testo: string | null }[]
}

export interface TotemCreato { id: string; chiave: string; codice: string; codiceScade: string }

export const totemApi = {
  crea: (nome: string, urlPlayer: string) => chiama<TotemCreato>('/totem-adv/pannello', 'POST', { nome, urlPlayer }),
  dettaglio: (id: string, chiave: string) => chiama<TotemRealeDto>(`/totem-adv/pannello/${id}`, 'GET', undefined, chiave),
  aggiorna: (id: string, chiave: string, dati: { nome?: string; urlPlayer?: string }) => chiama<void>(`/totem-adv/pannello/${id}`, 'PUT', dati, chiave),
  nuovoCodice: (id: string, chiave: string) => chiama<{ codice: string; codiceScade: string }>(`/totem-adv/pannello/${id}/codice`, 'POST', undefined, chiave),
  comando: (id: string, chiave: string, comando: string, parametri?: unknown) =>
    chiama<{ id: string }>(`/totem-adv/pannello/${id}/comandi`, 'POST', { comando, parametri }, chiave),
  schermata: (id: string, chiave: string) => chiama<{ immagine: string; ora: string }>(`/totem-adv/pannello/${id}/schermata`, 'GET', undefined, chiave),
  rimuovi: (id: string, chiave: string) => chiama<void>(`/totem-adv/pannello/${id}`, 'DELETE', undefined, chiave),
}
