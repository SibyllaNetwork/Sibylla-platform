import { firmwareDi, FIRMWARE_ULTIMO, type Totem } from '../../../store/useTotemStore'

/**
 * Telemetria dei totem (mock deterministico): il player invia ogni pochi secondi
 * i valori dei sensori; qui li simuliamo da seriale + tempo così che la pagina
 * Gestisci e diagnostica abbia valori credibili e "vivi".
 * Il back end li sostituirà con lo stream reale del dispositivo.
 */

export interface Telemetria {
  cpu: number
  ram: number
  tempCpu: number
  tempPannello: number
  ventola: number
  segnale: number
  latenza: number
  download: number
  upload: number
  perdita: number
  disco: number
  tensione: number
  ups: number
  luce: number
  presenze: number
  fps: number
  uptimeOre: number
  orePannello: number
}

const seme = (t: Pick<Totem, 'seriale'>) => Array.from(t.seriale).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 17)
const onda = (k: number, s: number, f: number) => Math.sin(k * f + s) * 0.5 + Math.sin(k * f * 2.7 + s * 1.3) * 0.25

/** Campione di telemetria al passo `k` (un passo = 2 s). */
export function campione(t: Totem, k: number): Telemetria {
  const s = seme(t)
  const n = (f: number) => onda(k, s % 97, f)
  const h = new Date().getHours()
  const giorno = h >= 8 && h <= 20
  const cpuBase = 24 + (s % 18)
  const wifi = t.connessione === 'Wi-Fi'
  const g4 = t.connessione === '4G'
  return {
    cpu: Math.round(clamp(cpuBase + n(.9) * 22, 4, 98)),
    ram: Math.round(clamp(41 + (s % 21) + n(.2) * 6, 10, 97)),
    tempCpu: Math.round(clamp(t.temperatura + 4 + n(.3) * 3, 25, 95)),
    tempPannello: Math.round(clamp(t.temperatura - 6 + n(.15) * 2, 20, 80)),
    ventola: Math.round(1400 + (t.temperatura - 35) * 60 + n(.4) * 120),
    segnale: Math.round(wifi ? -58 + n(.5) * 6 : g4 ? -84 + n(.5) * 7 : -40),
    latenza: Math.round(clamp((g4 ? 48 : wifi ? 21 : 8) + n(1.1) * (g4 ? 18 : 6), 3, 400)),
    download: Math.round(clamp((g4 ? 38 : wifi ? 92 : 480) + n(.6) * (g4 ? 12 : 25), 1, 1000)),
    upload: Math.round(clamp((g4 ? 11 : wifi ? 34 : 210) + n(.7) * 8, 1, 500)),
    perdita: +(clamp((g4 ? 0.8 : 0.1) + n(1.7) * 0.4, 0, 9)).toFixed(1),
    disco: t.spazioDisco,
    tensione: Math.round(229 + n(.8) * 3),
    ups: 100,
    luce: Math.round(clamp((giorno ? 640 : 90) + n(.25) * (giorno ? 180 : 30), 0, 2000)),
    presenze: Math.round(clamp(t.passaggiGiorno / 17 * (giorno ? 1.3 : .35) + n(.35) * 12, 0, 999)),
    fps: Math.round(clamp(60 + n(2.1) * 1.4, 50, 60)),
    uptimeOre: 26 + (s % 300) + new Date().getHours(),
    orePannello: 4200 + (s % 9000),
  }
}

function clamp(v: number, min: number, max: number) { return Math.max(min, Math.min(max, v)) }

/** Ultimi `n` campioni fino al passo `k` (per i grafici a linea). */
export const serie = (t: Totem, k: number, n: number, campo: keyof Telemetria) =>
  Array.from({ length: n }, (_, i) => campione(t, k - n + 1 + i)[campo])

export type Livello = 'ok' | 'avviso' | 'errore'
export interface VoceSalute { id: string; label: string; icona: string; livello: Livello; nota: string }

/** Controllo di salute dei componenti del totem. */
export function salute(t: Totem, tel: Telemetria | null): VoceSalute[] {
  if (t.stato === 'offline' || !tel) {
    return [{ id: 'conn', label: 'Collegamento', icona: 'plug-circle-xmark', livello: 'errore', nota: 'Nessuna risposta dal player: controlla alimentazione e rete sul posto' }]
  }
  const fw = firmwareDi(t)
  const voci: VoceSalute[] = [
    { id: 'display', label: 'Schermo', icona: 'display', livello: t.schermoSpento ? 'avviso' : 'ok',
      nota: t.schermoSpento ? 'Spento da remoto' : `${tel.fps} fps, ${tel.orePannello.toLocaleString('it-IT')} ore di accensione` },
    { id: 'temp', label: 'Temperatura', icona: 'temperature-half', livello: tel.tempCpu >= 75 ? 'errore' : tel.tempCpu >= 62 ? 'avviso' : 'ok',
      nota: `Processore ${tel.tempCpu} °C, pannello ${tel.tempPannello} °C` },
    { id: 'rete', label: 'Rete', icona: t.connessione === '4G' ? 'signal' : t.connessione === 'Wi-Fi' ? 'wifi' : 'ethernet',
      livello: tel.latenza > 120 || tel.perdita > 2 ? 'avviso' : 'ok', nota: `${t.connessione}, ${tel.latenza} ms, ${tel.download} Mbit/s` },
    { id: 'disco', label: 'Memoria spot', icona: 'hard-drive', livello: tel.disco >= 85 ? 'avviso' : 'ok',
      nota: tel.disco >= 85 ? 'Quasi piena: svuota la cache' : `${100 - tel.disco}% libera` },
    { id: 'fw', label: 'Software del player', icona: 'microchip', livello: fw === FIRMWARE_ULTIMO ? 'ok' : 'avviso',
      nota: fw === FIRMWARE_ULTIMO ? `Versione ${fw}, aggiornato` : `Versione ${fw}, disponibile la ${FIRMWARE_ULTIMO}` },
    { id: 'sensori', label: 'Sensori', icona: 'eye', livello: 'ok', nota: `Presenze ${tel.presenze}/h, luce ${tel.luce} lux` },
    { id: 'alim', label: 'Alimentazione', icona: 'bolt', livello: 'ok', nota: `${tel.tensione} V, batteria di riserva ${tel.ups}%` },
  ]
  if (t.config.touch) voci.splice(1, 0, { id: 'touch', label: 'Touch', icona: 'hand-pointer', livello: 'ok', nota: 'Calibrato, 10 punti di contatto' })
  if (t.stato === 'manutenzione') voci.unshift({ id: 'man', label: 'Manutenzione', icona: 'screwdriver-wrench', livello: 'avviso', nota: 'Palinsesto sospeso: lo schermo mostra la pagina di cortesia' })
  return voci
}

/** Indirizzo di rete locale (mock) del player. */
export const ipDi = (t: Totem) => `10.${(seme(t) % 200) + 20}.${Number(t.id.replace(/\D/g, '')) % 250}.${(seme(t) % 180) + 20}`

/** Eventi di sistema del dispositivo (mock), più recenti per primi. */
export function eventiSistema(t: Totem): { at: string; livello: Livello; testo: string }[] {
  const fa = (min: number) => new Date(Date.now() - min * 60000).toISOString()
  const base = [
    { at: fa(3), livello: 'ok' as Livello, testo: 'Palinsesto sincronizzato con Platform' },
    { at: fa(38), livello: 'ok' as Livello, testo: 'Luminosità adattata alla luce ambiente' },
    { at: fa(95), livello: 'ok' as Livello, testo: 'Scaricato un nuovo spot del palinsesto' },
    { at: fa(410), livello: 'avviso' as Livello, testo: 'Rete instabile per 40 secondi: passaggio alla connessione 4G di riserva' },
    { at: fa(1500), livello: 'ok' as Livello, testo: 'Aggiornamento di sicurezza installato' },
  ]
  if (t.stato === 'offline') return [{ at: t.ultimoPing, livello: 'errore', testo: 'Persa la connessione con il totem' }, ...base.slice(1)]
  if (t.temperatura >= 47) base.splice(1, 0, { at: fa(12), livello: 'avviso', testo: `Temperatura del processore sopra la media (${t.temperatura + 4} °C)` })
  return base
}
