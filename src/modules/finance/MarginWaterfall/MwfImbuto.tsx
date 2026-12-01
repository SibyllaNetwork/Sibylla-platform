import React from 'react'
import { Conto, fmtCompatto, fmtPct } from './mwfData'
import { Passi, TappaDef, useRacconto } from './MwfRacconto'
import type { Sorgente } from './MwfFlusso'

/**
 * Canalizzazione a imbuto (schizzo del CEO): racconto in 2 tempi.
 *   1. i ricavi (un letto per voce: le camere vendute) cadono nell'imbuto;
 *   2. dal becco il condotto riempie insieme i tre contenitori, ognuno alla
 *      sua quota sui ricavi: costi variabili (a sinistra), costi fissi (in
 *      basso) e, a destra, il contenitore grande del Margine operativo lordo,
 *      dove il manometro ne segna la percentuale sui ricavi.
 * Coordinate fisse nel viewBox 1000×440.
 */

const PASSO_MS = 2000
const ULTIMA = 2
const COL = {
  ricavi: 'var(--chart-1)',
  costi: 'var(--chart-6)',
  utile: 'var(--color-success)',
  perdita: 'var(--color-error)',
}
const colSorgente = (i: number) => `var(--chart-${(i % 8) + 1})`

// Geometria dell'imbuto
const CX = 420
const BORDO_Y = 56
const BORDO_W = 380
const COLLO_Y = 180
const COLLO_W = 40
const BECCO_Y = 212
// Condotto principale (orizzontale, sotto il becco)
const TUBO_Y = 248
// Contenitori dei costi
const C_TOP = 330
const C_BOT = 432
const C_W = 180
const C_RASTREMA = 10
const CASSONI = { cv: 150, cf: CX }
// Contenitore del Margine operativo lordo e manometro
const MOL = { x: 680, y: 150, w: 300, h: C_BOT - 150 }
const G = { cx: MOL.x + MOL.w / 2, cy: 374, r: 104 }
/** Punto del manometro alla quota q (0 = sinistra, 1 = destra). */
const punto = (q: number, r = G.r) => {
  const a = Math.PI * (1 - q)
  return { x: G.cx + r * Math.cos(a), y: G.cy - r * Math.sin(a) }
}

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

/**
 * Condotti: prima tutti i contorni, poi tutte le anime, poi i flussi, così agli
 * innesti non resta il bordo di un tubo sopra l'altro.
 */
function Condotti({ tubi }: { tubi: { d: string; colore: string; attivo: boolean }[] }) {
  return (
    <g>
      {tubi.map((t, i) => <path key={`c${i}`} d={t.d} className="mwf-imb__tubo" />)}
      {tubi.map((t, i) => <path key={`a${i}`} d={t.d} className="mwf-imb__tubo-anima" />)}
      {tubi.map((t, i) => t.attivo && <path key={`f${i}`} d={t.d} stroke={t.colore} className="mwf-imb__tubo-flusso" />)}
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
  const qMol = Math.min(1, Math.max(0, t.utile / R))
  const fineArco = punto(qMol)
  const angolo = fase >= 2 ? -90 + 180 * qMol : -90
  const livelloMol = (MOL.h - 8) * Math.min(1, Math.max(0.04, quota(t.utile)))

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

  const tappe: TappaDef[] = [
    { titolo: 'Entrano i ricavi', valore: t.ricavi, segno: '', tono: 'ric' },
    { titolo: perdita ? 'Resta una perdita' : 'Resta il MOL', valore: t.utile, segno: perdita ? '−' : '', tono: perdita ? 'perdita' : 'utile' },
  ]
  const didascalie = [
    "L'imbuto è pronto: i ricavi stanno per entrare…",
    nuovo
      ? `Nell'imbuto entra ${nuovo.s.nome} (${fmtCompatto(nuovo.s.conto.ricavi)}): ${attive.length === 1 ? 'è la prima voce' : `ora le voci sono ${attive.length}`}, ${fmtCompatto(t.ricavi)} in tutto.`
      : `Nell'imbuto entrano ${attive.length === 1 ? 'una voce' : `${attive.length} voci`} di ricavo: ${fmtCompatto(t.ricavi)} in tutto.`,
    perdita
      ? `Dal becco il condotto riempie insieme i tre contenitori: costi variabili ${fmtCompatto(t.costiVariabili)} e fissi ${fmtCompatto(t.costiFissi)}; i ricavi non bastano e il margine operativo lordo è una perdita di ${fmtCompatto(-t.utile)}.`
      : `Dal becco il condotto riempie insieme i tre contenitori: costi variabili ${fmtCompatto(t.costiVariabili)}, fissi ${fmtCompatto(t.costiFissi)} e margine operativo lordo ${fmtCompatto(t.utile)}, cioè ${cento(t.utile)} € ogni 100 € di ricavi.`,
  ]

  const colMol = perdita ? COL.perdita : COL.utile
  const tubi = [
    { d: `M${CX},${BECCO_Y} V${TUBO_Y}`, colore: COL.ricavi, attivo: ora(2) },
    { d: `M${CX},${TUBO_Y} H${CASSONI.cv} V${C_TOP - 2}`, colore: COL.costi, attivo: ora(2) },
    { d: `M${CX},${TUBO_Y} V${C_TOP - 2}`, colore: COL.costi, attivo: ora(2) },
    { d: `M${CX},${TUBO_Y} H${MOL.x + 2}`, colore: colMol, attivo: ora(2) },
  ]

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
        aria-label={`Imbuto del margine: entrano ricavi per ${fmtCompatto(t.ricavi)}, escono costi variabili ${fmtCompatto(t.costiVariabili)} e fissi ${fmtCompatto(t.costiFissi)}, margine operativo lordo ${fmtCompatto(t.utile)} (${fmtPct(t.utile / R, 0)} dei ricavi)`}>
        <svg viewBox="0 0 1000 440" preserveAspectRatio="xMidYMid meet" className="mwf-imb__svg">
          <line x1={20} y1={C_BOT + 1} x2={980} y2={C_BOT + 1} className="mwf-imb__pavimento" />

          {/* ── Condotti (sotto l'imbuto) ────────────────────────────── */}
          <Condotti tubi={tubi} />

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
          <line x1={CX - BORDO_W / 2 - 10} y1={BORDO_Y} x2={CX + BORDO_W / 2 + 10} y2={BORDO_Y} className="mwf-imb__bordo" />

          {/* Becco */}
          <rect x={CX - COLLO_W / 2 - 4} y={BECCO_Y - 6} width={COLLO_W + 8} height={8} className="mwf-imb__bocca" />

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

          {/* ── Margine operativo lordo: contenitore grande col manometro ── */}
          <rect x={MOL.x} y={MOL.y} width={MOL.w} height={MOL.h} rx={4} className="mwf-imb__mol" />
          {/* si riempie come gli altri contenitori: livello = quota sui ricavi */}
          {fase >= 2 && (
            <rect x={MOL.x + 4} y={MOL.y + MOL.h - 4 - livelloMol} width={MOL.w - 8} height={livelloMol} rx={2}
              fill={colMol} className={`mwf-imb__livello ${ora(2) ? 'mwf-imb__riempi mwf-imb__rit' : ''}`} />
          )}
          <rect x={MOL.x - 4} y={TUBO_Y - 13} width={8} height={26} className="mwf-imb__bocca" />
          <text x={G.cx} y={MOL.y + 28} textAnchor="middle" className="mwf-imb__mol-nome">Margine operativo lordo</text>
          <text x={G.cx} y={MOL.y + 47} textAnchor="middle" className={`mwf-imb__mol-val ${ora(2) ? 'mwf-flx__appare mwf-imb__rit' : ''}`}>
            {fase >= 2 ? `${perdita ? '−' : ''}${fmtCompatto(Math.abs(t.utile))}` : 'in attesa dei ricavi'}
          </text>

          <path d={`M${G.cx - G.r},${G.cy} A${G.r},${G.r} 0 0 1 ${G.cx + G.r},${G.cy}`} className="mwf-imb__arco" />
          {fase >= 2 && qMol > 0 && (
            <path d={`M${G.cx - G.r},${G.cy} A${G.r},${G.r} 0 0 1 ${fineArco.x},${fineArco.y}`} stroke={colMol}
              className={`mwf-imb__arco-val ${ora(2) ? 'mwf-flx__appare mwf-imb__rit' : ''}`} />
          )}
          {[0, 0.25, 0.5, 0.75, 1].map(q => {
            const a = punto(q, G.r - 12)
            const b = punto(q, G.r + 6)
            return <line key={q} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="mwf-imb__tacca" />
          })}
          {[0.25, 0.5, 0.75].map(q => {
            const p = punto(q, G.r + 16)
            return <text key={q} x={p.x} y={p.y + 3} textAnchor="middle" className="mwf-imb__scala">{q * 100}%</text>
          })}
          <line x1={MOL.x + 16} y1={G.cy} x2={MOL.x + MOL.w - 16} y2={G.cy} className="mwf-imb__base" />
          <text x={G.cx - G.r} y={G.cy + 15} textAnchor="middle" className="mwf-imb__scala">0%</text>
          <text x={G.cx + G.r} y={G.cy + 15} textAnchor="middle" className="mwf-imb__scala">100%</text>
          <g transform={`translate(${G.cx} ${G.cy})`}>
            <g transform={`rotate(${angolo})`} className="mwf-imb__lancetta-rot">
              <line x1={0} y1={10} x2={0} y2={-(G.r - 16)} className="mwf-imb__lancetta" />
            </g>
            <circle r={6} className="mwf-imb__mozzo" />
          </g>
          <text x={G.cx} y={G.cy + 36} textAnchor="middle"
            className={`mwf-imb__mol-pct ${perdita && fase >= 2 ? 'mwf-imb__mol-pct--neg' : ''} ${ora(2) ? 'mwf-flx__appare mwf-imb__rit' : ''}`}>
            {fase >= 2 ? fmtPct(t.utile / R, 1) : '—'}
          </text>
          <text x={G.cx} y={G.cy + 51} textAnchor="middle" className="mwf-imb__scala">dei ricavi</text>

          {fase === 0 && (
            <>
              <text x={CASSONI.cv} y={C_TOP + 22} textAnchor="middle" className="mwf-imb__attesa">costi variabili</text>
              <text x={CASSONI.cf} y={C_TOP + 22} textAnchor="middle" className="mwf-imb__attesa">costi fissi</text>
            </>
          )}
        </svg>
      </div>
    </div>
  )
}
