import React from 'react'
import { Conto, fmtCompatto, fmtPct } from './mwfData'
import { Passi, TappaDef, useRacconto } from './MwfRacconto'
import type { Sorgente } from './MwfFlusso'

/**
 * Filiera a imbuto: lo stesso racconto in 3 tempi del Flusso.
 *   1. i ricavi (un letto per voce: le camere vendute) cadono nell'imbuto;
 *   2. dai fianchi escono i costi: variabili a sinistra, fissi a destra;
 *   3. dal becco scende l'utile (o, se i costi superano i ricavi, la perdita).
 * I tre contenitori sono identici: il livello è la quota sui ricavi.
 * Coordinate fisse nel viewBox 1000×440.
 */

const PASSO_MS = 2000
const ULTIMA = 3
const COL = {
  ricavi: 'var(--chart-1)',
  costi: 'var(--chart-6)',
  utile: 'var(--color-success)',
  perdita: 'var(--color-error)',
}
const colSorgente = (i: number) => `var(--chart-${(i % 8) + 1})`

// Geometria dell'imbuto
const CX = 500
const BORDO_Y = 70
const BORDO_W = 460
const COLLO_Y = 250
const COLLO_W = 44
const BECCO_Y = 292
const USCITA_Y = 170
// Contenitori
const C_TOP = 330
const C_BOT = 432
const C_W = 180
const C_RASTREMA = 10
const CASSONI = { cv: 150, ut: CX, cf: 850 }

/** Semilarghezza dell'imbuto alla quota y (cono fra bordo e collo). */
const semi = (y: number) => {
  const t = Math.min(1, Math.max(0, (y - BORDO_Y) / (COLLO_Y - BORDO_Y)))
  return (BORDO_W / 2) * (1 - t) + (COLLO_W / 2) * t
}
const cono = (top: number) =>
  `M${CX - semi(top)},${top} L${CX + semi(top)},${top} L${CX + COLLO_W / 2},${COLLO_Y} L${CX + COLLO_W / 2},${BECCO_Y} L${CX - COLLO_W / 2},${BECCO_Y} L${CX - COLLO_W / 2},${COLLO_Y} Z`

/** Icona letto (testiera, materasso, cuscino, pediera) larga 40 × alta 26, scalata. */
function Letto({ cx, top, scala, colore, titolo }: { cx: number; top: number; scala: number; colore: string; titolo: string }) {
  return (
    <g transform={`translate(${cx - 20 * scala},${top}) scale(${scala})`} className="mwf-imb__letto">
      <title>{titolo}</title>
      <rect x={0} y={0} width={5} height={26} rx={1.5} fill={colore} />
      <rect x={5} y={13} width={34} height={8} rx={1.5} fill={colore} />
      <rect x={7} y={8} width={10} height={5} rx={2} fill={colore} className="mwf-imb__cuscino" />
      <rect x={35} y={9} width={5} height={17} rx={1.5} fill={colore} />
    </g>
  )
}

/** Contenitore a tronco di piramide; il livello è la quota sui ricavi. */
function Contenitore({ cx, colore, nome, dettaglio, valore, quota, pieno, ora, segno = '−' }: {
  cx: number; colore: string; nome: string; dettaglio?: string; valore: string; quota: number; pieno: boolean; ora: boolean; segno?: string
}) {
  const x = cx - C_W / 2
  const lato = (y: number) => C_RASTREMA * (y - C_TOP) / (C_BOT - C_TOP)
  const fondo = C_BOT - 4
  const cima = fondo - (C_BOT - C_TOP - 8) * Math.min(1, Math.max(0.04, quota))
  return (
    <g>
      <path d={`M${x},${C_TOP} L${x + C_W},${C_TOP} L${x + C_W - C_RASTREMA},${C_BOT} L${x + C_RASTREMA},${C_BOT} Z`} className="mwf-imb__cassone" />
      {pieno && (
        <>
          <path d={`M${x + 4 + lato(cima)},${cima} L${x + C_W - 4 - lato(cima)},${cima} L${x + C_W - 4 - lato(fondo)},${fondo} L${x + 4 + lato(fondo)},${fondo} Z`}
            fill={colore} className={`mwf-imb__livello ${ora ? 'mwf-imb__riempi mwf-imb__rit' : ''}`} />
          <g className={ora ? 'mwf-flx__appare mwf-imb__rit' : ''}>
            <text x={cx} y={C_TOP + 22} textAnchor="middle" className="mwf-imb__cassone-nome">{nome}{dettaglio ? ` · ${dettaglio}` : ''}</text>
            <text x={cx} y={C_TOP + 39} textAnchor="middle" className="mwf-imb__cassone-val">{segno}{valore} · {fmtPct(quota, 0)}</text>
          </g>
        </>
      )}
    </g>
  )
}

/** Condotto: contorno + anima; quando passa il flusso l'anima scorre nel colore della voce. */
function Condotto({ d, colore, attivo }: { d: string; colore: string; attivo: boolean }) {
  return (
    <g>
      <path d={d} className="mwf-imb__tubo" />
      <path d={d} className="mwf-imb__tubo-anima" />
      {attivo && <path d={d} stroke={colore} className="mwf-imb__tubo-flusso" />}
    </g>
  )
}

export default function MwfImbuto({ sorgenti, totale, riproduci, ultimo }: {
  sorgenti: Sorgente[]; totale: Conto; riproduci: string
  /** Ultima voce caricata a mano: cade solo il suo letto, le altre sono già nell'imbuto. */
  ultimo?: string | null
}) {
  const racconto = useRacconto(riproduci, PASSO_MS, ULTIMA)
  const { still, vaiA, ricomincia } = racconto
  const attive = sorgenti.filter(s => s.conto.ricavi > 0)
  // Imbuto vuoto: resta fermo in attesa del primo ricavo
  const vuoto = !attive.length
  const fase = vuoto ? 0 : racconto.fase

  const t = totale
  const R = t.ricavi || 1
  const quota = (v: number) => Math.abs(v) / R
  const cento = (v: number) => Math.round(quota(v) * 100)
  const ora = (f: number) => fase === f && !still
  const perdita = t.utile < 0
  const costi = t.costiVariabili + t.costiFissi

  // Letti delle voci di ricavo sopra il bordo, centrati; grandezza ∝ √quota
  const scale = attive.map(s => Math.min(1.3, Math.max(0.6, 1.6 * Math.sqrt(s.conto.ricavi / R))))
  const gap = 10
  const largo = scale.reduce((a, b) => a + 40 * b, 0) + gap * (scale.length - 1)
  let cursore = CX - largo / 2
  const tutti = attive.map((s, i) => {
    const cx = cursore + 20 * scale[i]
    cursore += 40 * scale[i] + gap
    return { s, cx, scala: scale[i], idx: sorgenti.indexOf(s) }
  })
  const nuovo = tutti.find(p => p.s.id === ultimo)
  const letti = nuovo ? [{ ...nuovo, cx: CX, scala: 1.5 }] : tutti

  // Livello nell'imbuto: pieno di ricavi, poi scende alla quota che resta come utile
  const livelloUtile = COLLO_Y - (COLLO_Y - BORDO_Y - 8) * Math.min(1, Math.max(0, t.utile / R))

  const tappe: TappaDef[] = [
    { titolo: 'Entrano i ricavi', valore: t.ricavi, segno: '', tono: 'ric' },
    { titolo: 'Escono i costi', valore: costi, segno: '−', tono: 'cv' },
    { titolo: perdita ? 'Resta una perdita' : "Resta l'utile", valore: t.utile, segno: perdita ? '−' : '', tono: perdita ? 'perdita' : 'utile' },
  ]
  const didascalie = [
    "L'imbuto è pronto: i ricavi stanno per entrare…",
    nuovo
      ? `Nell'imbuto entra ${nuovo.s.nome} (${fmtCompatto(nuovo.s.conto.ricavi)}): ${attive.length === 1 ? 'è la prima voce' : `ora le voci sono ${attive.length}`}, ${fmtCompatto(t.ricavi)} in tutto.`
      : `Nell'imbuto entrano ${attive.length === 1 ? 'una voce' : `${attive.length} voci`} di ricavo: ${fmtCompatto(t.ricavi)} in tutto.`,
    `Dai fianchi escono i costi: ${fmtCompatto(t.costiVariabili)} variabili e ${fmtCompatto(t.costiFissi)} fissi, ${cento(costi)} € ogni 100 € di ricavi.`,
    perdita
      ? `I ricavi non coprono i costi: dal becco esce una perdita di ${fmtCompatto(-t.utile)}.`
      : `Dal becco scende l'utile: ${fmtCompatto(t.utile)}, cioè ${cento(t.utile)} € ogni 100 € di ricavi.`,
  ]

  const xSx = CX - semi(USCITA_Y)
  const xDx = CX + semi(USCITA_Y)
  const tubo = {
    cv: `M${xSx},${USCITA_Y} H${CASSONI.cv} V${C_TOP - 2}`,
    cf: `M${xDx},${USCITA_Y} H${CASSONI.cf} V${C_TOP - 2}`,
    ut: `M${CX},${BECCO_Y} V${C_TOP - 2}`,
  }

  return (
    <div className="mwf-flx-wrap">
      {vuoto ? (
        <p className="mwf-flx__didascalia mwf-imb__invito">
          <i className="fa-solid fa-hand-pointer" aria-hidden="true" /> L'imbuto è vuoto: trascina qui un ricavo dall'elenco o fai doppio clic su un mattoncino per caricarlo.
        </p>
      ) : (
        <Passi totale={t} nSorgenti={attive.length} fase={fase} vaiA={vaiA} ricomincia={ricomincia} tappe={tappe} didascalie={didascalie} />
      )}

      <div className="mwf-imb" role="img"
        aria-label={`Imbuto del margine: entrano ricavi per ${fmtCompatto(t.ricavi)}, escono costi variabili ${fmtCompatto(t.costiVariabili)} e fissi ${fmtCompatto(t.costiFissi)}, ${perdita ? 'perdita' : 'utile'} ${fmtCompatto(t.utile)}`}>
        <svg viewBox="0 0 1000 440" preserveAspectRatio="xMidYMid meet" className="mwf-imb__svg">
          <line x1={20} y1={C_BOT + 1} x2={980} y2={C_BOT + 1} className="mwf-imb__pavimento" />

          {/* ── Condotti (sotto l'imbuto) ────────────────────────────── */}
          <Condotto d={tubo.cv} colore={COL.costi} attivo={ora(2)} />
          <Condotto d={tubo.cf} colore={COL.costi} attivo={ora(2)} />
          <Condotto d={tubo.ut} colore={perdita ? COL.perdita : COL.utile} attivo={ora(3)} />

          {/* ── 1. I letti (ricavi) cadono nell'imbuto ───────────────── */}
          {ora(1) && letti.map(p => (
            <g key={p.s.id} className={`mwf-imb__cade mwf-flx__rit${Math.min(p.idx, 7)}`}>
              <Letto cx={p.cx} top={BORDO_Y - 8 - 26 * p.scala} scala={p.scala} colore={colSorgente(p.idx)} titolo={`${p.s.nome}: ${fmtCompatto(p.s.conto.ricavi)}`} />
            </g>
          ))}

          {/* Corpo dell'imbuto e liquido */}
          <path d={cono(BORDO_Y)} className="mwf-imb__corpo" />
          {fase === 1 && (
            <path d={cono(BORDO_Y + 8)} fill={COL.ricavi} className={`mwf-imb__liquido ${ora(1) ? 'mwf-imb__riempi mwf-imb__rit-carico' : ''}`} />
          )}
          {fase >= 2 && !perdita && (
            <path d={cono(livelloUtile)} fill={COL.ricavi} className={`mwf-imb__liquido ${ora(2) ? 'mwf-flx__appare' : ''}`} />
          )}
          <line x1={CX - BORDO_W / 2 - 10} y1={BORDO_Y} x2={CX + BORDO_W / 2 + 10} y2={BORDO_Y} className="mwf-imb__bordo" />

          {/* Bocche laterali e becco */}
          <rect x={xSx - 10} y={USCITA_Y - 12} width={10} height={24} className="mwf-imb__bocca" />
          <rect x={xDx} y={USCITA_Y - 12} width={10} height={24} className="mwf-imb__bocca" />

          {fase >= 1 && (
            <g className={ora(1) ? 'mwf-flx__appare mwf-imb__rit-carico' : ''}>
              <text x={CX + BORDO_W / 2 + 22} y={BORDO_Y + 4} className="mwf-flx__nome mwf-flx__nome--ricavi">Ricavi</text>
              <text x={CX + BORDO_W / 2 + 22} y={BORDO_Y + 21} className="mwf-flx__val">{fmtCompatto(t.ricavi)} · 100%</text>
            </g>
          )}
          {fase === 0 && (
            <g className={vuoto ? 'mwf-imb__chiama' : ''}>
              <text x={CX} y={BORDO_Y - 26} textAnchor="middle" className="mwf-imb__attesa">{vuoto ? 'trascina qui i ricavi' : 'ricavi'}</text>
              {vuoto && <path d={`M${CX - 6},${BORDO_Y - 20} L${CX + 6},${BORDO_Y - 20} L${CX},${BORDO_Y - 12} Z`} className="mwf-imb__freccia" />}
            </g>
          )}
          {fase > 1 && !vuoto && ultimo && (
            <text x={CX} y={BORDO_Y - 14} textAnchor="middle" className="mwf-imb__attesa">{attive.length} voc{attive.length === 1 ? 'e' : 'i'} caricat{attive.length === 1 ? 'a' : 'e'}</text>
          )}

          {/* ── Contenitori ──────────────────────────────────────────── */}
          <Contenitore cx={CASSONI.cv} colore={COL.costi} nome="Costi" dettaglio="variabili" valore={fmtCompatto(t.costiVariabili)}
            quota={quota(t.costiVariabili)} pieno={fase >= 2} ora={ora(2)} />
          <Contenitore cx={CASSONI.cf} colore={COL.costi} nome="Costi" dettaglio="fissi" valore={fmtCompatto(t.costiFissi)}
            quota={quota(t.costiFissi)} pieno={fase >= 2} ora={ora(2)} />
          <Contenitore cx={CASSONI.ut} colore={perdita ? COL.perdita : COL.utile} nome={perdita ? 'Perdita' : 'Utile'}
            valore={fmtCompatto(Math.abs(t.utile))} segno={perdita ? '−' : ''} quota={quota(t.utile)} pieno={fase >= 3} ora={ora(3)} />

          {fase === 0 && (
            <>
              <text x={CASSONI.cv} y={C_TOP + 22} textAnchor="middle" className="mwf-imb__attesa">costi variabili</text>
              <text x={CASSONI.ut} y={C_TOP + 22} textAnchor="middle" className="mwf-imb__attesa">utile</text>
              <text x={CASSONI.cf} y={C_TOP + 22} textAnchor="middle" className="mwf-imb__attesa">costi fissi</text>
            </>
          )}
        </svg>
      </div>
    </div>
  )
}
