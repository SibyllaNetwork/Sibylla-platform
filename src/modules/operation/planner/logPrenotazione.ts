// ─── Log prenotazione (dati demo) ─────────────────────────────────────────────
// Tutte le azioni registrate su una prenotazione, dalla nascita al check-out.
// In demo il log è generato in modo deterministico dalla prenotazione stessa
// (stesse azioni a ogni apertura); con il BE arriverà dall'audit della
// prenotazione con la stessa forma di LogVoce.
//
// «Log precedenti» = la storia che precede la prenotazione: preventivo,
// invio dell'offerta, opzione. Nascosti di default, si accendono dal toggle.

import { Pren } from './planner.types';
import { parseDt, addDays, diffDays, fmtDate } from './planner.data';

export type TipoLog =
  | 'Creazione'
  | 'Modifica'
  | 'Camera'
  | 'Pagamento'
  | 'Comunicazione'
  | 'Check-in'
  | 'Check-out'
  | 'Preventivo';

export const TIPI_LOG: TipoLog[] = [
  'Preventivo', 'Creazione', 'Modifica', 'Camera', 'Pagamento', 'Comunicazione', 'Check-in', 'Check-out',
];

export const ICONA_LOG: Record<TipoLog, string> = {
  Preventivo   : 'fa-file-invoice',
  Creazione    : 'fa-calendar-plus',
  Modifica     : 'fa-pen',
  Camera       : 'fa-door-open',
  Pagamento    : 'fa-euro-sign',
  Comunicazione: 'fa-envelope',
  'Check-in'   : 'fa-right-to-bracket',
  'Check-out'  : 'fa-right-from-bracket',
};

export interface Variazione { campo: string; prima?: string; dopo: string }
export interface Dettaglio  { k: string; v: string }

export interface LogVoce {
  id         : string;
  ts         : Date;
  tipo       : TipoLog;
  titolo     : string;
  sintesi    : string;
  camera?    : string;
  operatore  : string;
  dettagli?  : Dettaglio[];
  variazioni?: Variazione[];
  precedente?: boolean;
}

export const OPERATORE_SISTEMA = 'Sistema';
const OPERATORI = ['Matteo Pieri', 'Giulia Neri', 'Luca Ferri', 'Sara Conti'];
const POLITICHE = ['Non rimborsabile', 'Flessibile 48h', 'Politica di melissa per arrangiamento BB', 'Flessibile 7 giorni'];
const ARR = ['RO', 'BB', 'HB', 'FB'];

const eur = (v: number) => v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

/** Generatore pseudo-casuale con seme (stesso log a ogni apertura). */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const at = (d: Date, hh: number, mm: number) => { const r = new Date(d); r.setHours(hh, mm, 0, 0); return r; };
const plusMin = (d: Date, m: number) => new Date(d.getTime() + m * 60000);

export function generaLog(p: Pren): LogVoce[] {
  const r = rng(p.booking);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const op = pick(OPERATORI);
  const op2 = pick(OPERATORI);

  const inD  = parseDt(p.checkIn);
  const outD = parseDt(p.checkOut);
  const notti = Math.max(1, diffDays(inD, outD));
  const persone = p.persone ?? 2;
  const camere = p.camere ?? p.dettaglioCamere?.length ?? 1;
  const cliente = p.cliente || p.nominativo;
  const camera = p.numeroCamera;
  const importo = Math.round(notti * persone * (55 + r() * 40) / 10) * 10;
  const arrFin = p.arrangiamento ?? 'BB';
  const arrIni = ARR.filter(a => a !== arrFin)[Math.floor(r() * 3)];
  const politica = pick(POLITICHE);

  const nascita = at(addDays(inD, -(12 + Math.floor(r() * 20))), 9 + Math.floor(r() * 8), Math.floor(r() * 60));
  const v: LogVoce[] = [];
  let n = 0;
  const add = (x: Omit<LogVoce, 'id'>) => v.push({ ...x, id: `${p.booking}-${n++}` });

  // ── Precedenti: preventivo → offerta → opzione ──
  const prev = at(addDays(nascita, -3 - Math.floor(r() * 4)), 10, 12 + Math.floor(r() * 40));
  add({ ts: prev, tipo: 'Preventivo', titolo: 'Preventivo creato', operatore: op2, precedente: true,
    sintesi: `${notti} notti · ${persone} persone · ${eur(importo * 1.08)}`,
    dettagli: [{ k: 'Periodo', v: `${fmtDate(inD)} – ${fmtDate(outD)}` }, { k: 'Persone', v: String(persone) }, { k: 'Importo proposto', v: eur(importo * 1.08) }] });
  add({ ts: plusMin(prev, 6), tipo: 'Comunicazione', titolo: 'Offerta inviata al cliente', operatore: OPERATORE_SISTEMA, precedente: true,
    sintesi: `Mail con il preventivo a ${cliente}`,
    dettagli: [{ k: 'Canale', v: 'Email' }, { k: 'Template', v: 'Preventivo soggiorno' }, { k: 'Esito', v: 'Consegnata' }] });
  add({ ts: at(addDays(prev, 1), 15, 41), tipo: 'Preventivo', titolo: 'Opzione aperta', operatore: op2, precedente: true,
    sintesi: 'Camere tenute in opzione per 72 ore',
    variazioni: [{ campo: 'Stato', prima: 'Preventivo', dopo: 'Opzione' }, { campo: 'Scadenza opzione', dopo: fmtDate(addDays(prev, 4)) }] });

  // ── Vita della prenotazione ──
  add({ ts: nascita, tipo: 'Creazione', titolo: 'Prenotazione creata', operatore: op, camera,
    sintesi: `Arrivo ${fmtDate(inD)} · Partenza ${fmtDate(outD)} · Camere ${camere}`,
    dettagli: [
      { k: 'Arrivo', v: fmtDate(inD) }, { k: 'Partenza', v: fmtDate(outD) },
      { k: 'Camere', v: String(camere) }, { k: 'Persone', v: String(persone) },
      { k: 'Importo', v: eur(importo) }, { k: 'Cliente', v: cliente },
      ...(p.agenzia ? [{ k: 'Agenzia', v: p.agenzia }] : []),
      ...(p.segmento ? [{ k: 'Segmento', v: p.segmento }] : []),
    ] });
  add({ ts: plusMin(nascita, 1), tipo: 'Modifica', titolo: 'Politica di prenotazione impostata', operatore: op,
    sintesi: politica, variazioni: [{ campo: 'Politica di prenotazione', dopo: politica }] });
  add({ ts: plusMin(nascita, 3), tipo: 'Camera', titolo: `Camera ${camera} assegnata`, operatore: op, camera,
    sintesi: `Tipologia ${p.dettaglioCamere?.[0]?.tipoAssegnato ?? 'Doppia'}`,
    variazioni: [{ campo: 'Camera', prima: 'Da assegnare', dopo: camera }] });
  add({ ts: plusMin(nascita, 4), tipo: 'Comunicazione', titolo: 'Conferma inviata', operatore: OPERATORE_SISTEMA,
    sintesi: `Mail di conferma a ${cliente}`,
    dettagli: [{ k: 'Canale', v: 'Email' }, { k: 'Template', v: 'Conferma prenotazione' }, { k: 'Esito', v: 'Aperta dal cliente' }] });

  const acc = Math.round(importo * 0.3);
  add({ ts: at(addDays(nascita, 1), 11, 20 + Math.floor(r() * 30)), tipo: 'Pagamento', titolo: 'Acconto incassato', operatore: op2,
    sintesi: `${eur(acc)} · Carta di credito`,
    dettagli: [{ k: 'Importo', v: eur(acc) }, { k: 'Metodo', v: 'Carta di credito' }, { k: 'Residuo', v: eur(importo - acc) }] });

  const dMod = addDays(nascita, 2 + Math.floor(r() * 4));
  if (dMod < inD) {
    add({ ts: at(dMod, 16, 5 + Math.floor(r() * 50)), tipo: 'Modifica', titolo: 'Prenotazione modificata', operatore: pick(OPERATORI),
      sintesi: `Arrangiamento ${arrIni} → ${arrFin}`,
      variazioni: [{ campo: 'Arrangiamento', prima: arrIni, dopo: arrFin }, { campo: 'Importo', prima: eur(importo - notti * 18), dopo: eur(importo) }] });
  }

  if (['checkin', 'checkin_p', 'checkout'].includes(p.stato)) {
    const ci = at(inD, 14 + Math.floor(r() * 4), Math.floor(r() * 60));
    add({ ts: ci, tipo: 'Check-in', titolo: 'Check-in effettuato', operatore: pick(OPERATORI), camera,
      sintesi: `Camera ${camera} · ${persone} ospiti registrati`,
      dettagli: [{ k: 'Documenti', v: `${persone} acquisiti` }, { k: 'Schedine', v: 'Inviate ad Alloggiati Web' }] });
    if (p.stato === 'checkout') {
      add({ ts: at(outD, 10, 15 + Math.floor(r() * 40)), tipo: 'Pagamento', titolo: 'Saldo incassato', operatore: pick(OPERATORI),
        sintesi: `${eur(importo - acc)} · Bancomat`, dettagli: [{ k: 'Importo', v: eur(importo - acc) }, { k: 'Metodo', v: 'Bancomat' }] });
      add({ ts: at(outD, 10, 58), tipo: 'Check-out', titolo: 'Check-out effettuato', operatore: pick(OPERATORI), camera,
        sintesi: `Camera ${camera} liberata · conto chiuso` });
    }
  }

  return v.sort((a, b) => b.ts.getTime() - a.ts.getTime());
}

/** «Giovedì 5 novembre 2026» */
export const giornoEsteso = (d: Date) => {
  const s = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const ora = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export const iniziali = (nome: string) =>
  nome === OPERATORE_SISTEMA ? '' : nome.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
