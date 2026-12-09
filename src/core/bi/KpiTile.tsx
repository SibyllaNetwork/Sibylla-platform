import React from 'react'
import clsx from 'clsx'
import Tooltip from '../components/Tooltip'
import TruncatedText from '../components/TruncatedText'
import DeltaBadge from './DeltaBadge'
import Sparkline from './Sparkline'
import { useCountUp } from './useCountUp'
import { series as seriesColor } from './chartTheme'
import './KpiTile.sass'

// ─── KPI TILE ───────────────────────────────────────────────────────────────────
//  Riquadro indicatore della fascia in cima alle pagine BI: etichetta, valore
//  grande (contato in animazione), variazione di stato e micro-andamento.
//  NON è la vecchia "riga di stat-card" vietata dalle regole: porta valore +
//  variazione + serie storica, ed è ammessa nelle sole pagine BI (regole_ui.md §13).

export interface KpiSplitPart {
  label: string
  /** Valore già formattato (es. «2,5M €»). */
  value: string
  /** Quota già formattata (es. «61%»). */
  share?: string
  /** Andamento mese per mese di questo valore: curva piccola sotto l'importo. */
  spark?: number[]
  /** Formato del valore del mese letto passando sulla curva. */
  sparkFormat?: (n: number) => string
}

/**
 * Curva piccola di un valore del riquadro diviso (una per parte), col punto
 * sull'ultimo mese. Passando il mouse riporta l'indice del mese sotto il
 * cursore (come la curva di sfondo delle altre card) e lo segna col punto.
 */
function SplitSpark({ data, attivo, onPunto }: {
  data: number[]
  attivo: number | null
  onPunto: (i: number | null) => void
}) {
  const gid = React.useId().replace(/:/g, '')
  if (data.length < 2) return null
  const min = Math.min(...data)
  const max = Math.max(...data)
  const y = (v: number) => (max === min ? 12 : 21 - ((v - min) / (max - min)) * 18)
  const x = (i: number) => (i / (data.length - 1)) * 100
  const punti = data.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ')
  const i = attivo ?? data.length - 1
  const muovi = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = r.width ? (e.clientX - r.left) / r.width : 1
    onPunto(Math.max(0, Math.min(data.length - 1, Math.round(f * (data.length - 1)))))
  }
  return (
    <svg
      className="kpi-tile__split-spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"
      onMouseMove={muovi} onMouseLeave={() => onPunto(null)}
    >
      {/* Sfumatura sotto la curva, come la curva di sfondo delle altre card */}
      <defs>
        <linearGradient id={`kss-${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="kpi-tile__split-stop-a" />
          <stop offset="100%" className="kpi-tile__split-stop-b" />
        </linearGradient>
      </defs>
      <polygon className="kpi-tile__split-area" points={`0,24 ${punti} 100,24`} fill={`url(#kss-${gid})`} />
      {attivo !== null && <line className="kpi-tile__split-cursor" x1={x(i)} x2={x(i)} y1="0" y2="24" vectorEffect="non-scaling-stroke" />}
      <polyline points={punti} vectorEffect="non-scaling-stroke" />
      <circle cx={x(i)} cy={y(data[i])} r="2.2" />
    </svg>
  )
}

export interface KpiTileProps {
  label: string
  /** Valore numerico: viene animato da 0 e formattato con `format`. */
  value: number
  format: (n: number) => string
  /** Variazione rispetto al riferimento (YoY, budget…). */
  delta?: number
  /** Testo della variazione se diverso dal default (es. '+3,1 pt YoY'). */
  deltaLabel?: string
  /** Suffisso della variazione (default '%'; ' pt' per le percentuali). */
  deltaSuffix?: string
  /** Metrica dove salire è peggio (costi, cancellazioni). */
  invertDelta?: boolean
  /** Serie per il micro-andamento. */
  spark?: number[]
  /** 'inline' = piccolo a destra del valore (default); 'background' = occupa
   *  tutto il riquadro dietro i numeri, con la sfumatura sotto la curva. */
  sparkVariant?: 'inline' | 'background'
  /** Confronto con un riferimento (es. anno precedente): valore, etichetta e,
   *  se c'è, la sua serie tratteggiata nel micro-andamento. */
  compare?: { label: string; value: number; spark?: number[] }
  /** Etichette dei punti della serie (es. mesi): passando il mouse sulla curva
   *  il riquadro mostra il valore del punto, con la sua etichetta. */
  sparkLabels?: string[]
  /** Formattatore del valore del singolo punto (default: `format`). */
  sparkFormat?: (n: number) => string
  /** Indice dello slot categoriale usato dall'icona e dalla sparkline. */
  slot?: number
  icon?: string
  /** Testo della tooltip informativa (come si calcola, su cosa è confrontato). */
  info?: string
  /** Due valori affiancati (es. Fissi / Variabili) al posto del valore unico:
   *  ognuno con etichetta, importo e quota. */
  split?: [KpiSplitPart, KpiSplitPart]
  /** Rende il riquadro cliccabile (es. apre la pagina di dettaglio). */
  onClick?: () => void
  /** Testo dell'azione mostrato all'hover (es. 'Apri Sales overview'). */
  clickHint?: string
  /**
   * Senza riquadro né icona info (standard dalle pagine Finance): il bordo
   * compare solo se il riquadro porta a un'altra pagina, al passaggio del
   * mouse, con la sfumatura celeste. Il riquadro è il segno del collegamento.
   */
  bare?: boolean
  /** Posizione nella fila: sfasa ingresso e animazioni. */
  index?: number
  className?: string
}

export default function KpiTile({
  label, value, format, delta, deltaLabel, deltaSuffix, invertDelta, spark, sparkVariant = 'inline',
  compare, sparkLabels, sparkFormat, slot = 0, icon, info, split, onClick, clickHint, bare, index = 0, className,
}: KpiTileProps) {
  const shown = useCountUp(value)
  // Punto della curva sotto il mouse (variante di sfondo): il riquadro ne
  // mostra il valore al posto del totale, finché il mouse resta sulla curva.
  const [attivo, setAttivo] = React.useState<number | null>(null)
  // Riquadro diviso: parte e mese sotto il mouse sulla curva piccola
  const [splitAttivo, setSplitAttivo] = React.useState<{ parte: number; i: number } | null>(null)
  const puntoAttivo = attivo !== null && spark && spark[attivo] !== undefined ? attivo : null
  const color = seriesColor(slot)

  // Posizione del valore dentro il proprio minimo-massimo di periodo: dice se il
  // numero che stai leggendo è alto o basso PER TE, non solo quanto vale.
  // Sostituisce la vecchia banda colorata decorativa con un'informazione.
  const sfondo = sparkVariant === 'background'
  const range = React.useMemo(() => {
    if (sfondo || !spark || spark.length < 3) return null
    const min = Math.min(...spark)
    const max = Math.max(...spark)
    if (!Number.isFinite(min) || !Number.isFinite(max) || max === min) return null
    const ultimo = spark[spark.length - 1]
    const pos = Math.max(0, Math.min(100, ((ultimo - min) / (max - min)) * 100))
    return { min, max, pos }
  }, [spark, sfondo])

  return (
    <div
      className={clsx('kpi-tile', sfondo && 'kpi-tile--spark-bg',
        puntoAttivo !== null && 'kpi-tile--scrub', onClick && 'kpi-tile--link', bare && 'kpi-tile--bare', className)}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? clickHint ?? label : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() }
      } : undefined}
      /* --kpi-c = colore dello slot categoriale, --kpi-i = posizione per lo
         sfasamento dell'animazione d'ingresso (valori runtime, non stili) */
      style={{ ['--kpi-c' as any]: color, ['--kpi-i' as any]: index }}
    >
      {sfondo && spark && spark.length > 1 && (
        <Sparkline
          values={spark}
          color={color}
          height="100%"
          fillOpacity={0.3}
          delay={index * 90}
          endDot
          onActive={sparkLabels ? setAttivo : undefined}
          className="kpi-tile__spark-bg"
        />
      )}

      <div className="kpi-tile__head">
        {icon && (
          <span className="kpi-tile__ico">
            <i className={`fa-solid ${icon}`} aria-hidden="true" />
          </span>
        )}
        {/* Etichetta sempre su una riga: se non entra, ellipsis + tooltip */}
        <TruncatedText text={label} className="kpi-tile__label" />
        {info && !bare && (
          <Tooltip text={info}>
            <i
              className="fa-solid fa-circle-info kpi-tile__info"
              aria-hidden="true"
              onClick={onClick ? (e) => e.stopPropagation() : undefined}
            />
          </Tooltip>
        )}
        {onClick && (
          <span className="kpi-tile__go">
            {clickHint && <span className="kpi-tile__go-txt">{clickHint}</span>}
            <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </span>
        )}
      </div>

      <div className="kpi-tile__body">
        <div className="kpi-tile__figures">
          {split && puntoAttivo === null ? (
            <span className="kpi-tile__split">
              {split.map((p, n) => {
                const mese = splitAttivo?.parte === n && p.spark ? splitAttivo.i : null
                return (
                  <span className="kpi-tile__split-part" key={p.label}>
                    <span className="kpi-tile__split-lbl">
                      {p.label}
                      {mese !== null ? (
                        <span className="kpi-tile__split-mese">{sparkLabels?.[mese] ?? ''}</span>
                      ) : p.share && <span className="kpi-tile__split-share">{p.share}</span>}
                    </span>
                    <span className="kpi-tile__split-val">
                      {mese !== null && p.spark ? (p.sparkFormat ?? format)(p.spark[mese]) : p.value}
                    </span>
                    {p.spark && (
                      <SplitSpark
                        data={p.spark} attivo={mese}
                        onPunto={(i) => setSplitAttivo(i === null ? null : { parte: n, i })}
                      />
                    )}
                  </span>
                )
              })}
            </span>
          ) : (
            <span className="kpi-tile__val">
              {puntoAttivo !== null ? (sparkFormat ?? format)(spark![puntoAttivo]) : format(shown)}
            </span>
          )}
          {puntoAttivo !== null ? (
            <span className="kpi-tile__sub">
              <span className="kpi-tile__point">
                <i className="fa-solid fa-calendar-day" aria-hidden="true" />
                {sparkLabels?.[puntoAttivo]}
              </span>
            </span>
          ) : (delta !== undefined || compare) && (
            <span className="kpi-tile__sub">
              {delta !== undefined && (
                <DeltaBadge value={delta} label={deltaLabel} suffix={deltaSuffix} invert={invertDelta} size="sm" />
              )}
              {compare && (
                <span className="kpi-tile__cmp">
                  <span className="kpi-tile__cmp-lbl">{compare.label}</span>
                  <span className="kpi-tile__cmp-val">{format(compare.value)}</span>
                </span>
              )}
            </span>
          )}
        </div>
        {!sfondo && spark && spark.length > 1 && (
          <Sparkline
            values={spark}
            color={color}
            height={38}
            delay={index * 90}
            compare={compare?.spark}
            className="kpi-tile__spark"
          />
        )}
      </div>

      {range && (
        <div
          className="kpi-tile__range"
          /* --kpi-pos = posizione del valore corrente nel proprio intervallo */
          style={{ ['--kpi-pos' as any]: `${range.pos}%` }}
        >
          <span className="kpi-tile__range-track">
            <span className="kpi-tile__range-mark" />
          </span>
          <span className="kpi-tile__range-legend">
            <span>min {format(range.min)}</span>
            <span>max {format(range.max)}</span>
          </span>
        </div>
      )}
    </div>
  )
}
