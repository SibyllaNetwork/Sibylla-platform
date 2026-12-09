import React, { useState, useRef, useEffect, useId, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import './Tooltip.sass'

interface TooltipProps {
  text?:     string
  content?:  React.ReactNode
  children:  React.ReactNode
  position?: 'top' | 'bottom' | 'left' | 'right'
  variant?:  'dark' | 'light'
}

export default function Tooltip({ text, content, children, position = 'top', variant = 'dark' }: TooltipProps) {
  const [visible, setVisible] = useState(false)
  const [coords,  setCoords]  = useState({ x: 0, y: 0 })
  // Rientro orizzontale quando la box uscirebbe dal viewport (celle a filo
  // destro delle tabelle): altrimenti il bordo finestra taglia il testo.
  const [shift,   setShift]   = useState(0)
  // Wrapper e box sono <span>: così il Tooltip è annidabile ovunque, anche
  // dentro testo (<p>, <h2>, celle, bottoni), senza markup non valido.
  const wrapRef = useRef<HTMLSpanElement>(null)
  const boxRef  = useRef<HTMLSpanElement>(null)
  const tipId   = useId()

  const show = () => {
    if (!wrapRef.current) return
    const r = wrapRef.current.getBoundingClientRect()
    let x = r.left + r.width / 2
    let y = r.top
    if (position === 'bottom') y = r.bottom
    if (position === 'left')  { x = r.left;  y = r.top + r.height / 2 }
    if (position === 'right') { x = r.right; y = r.top + r.height / 2 }
    setCoords({ x, y })
    setVisible(true)
  }

  const hide = () => { setVisible(false); setShift(0) }

  // Nascondi se componente viene smontato
  useEffect(() => () => setVisible(false), [])

  // Esc nasconde il tooltip aperto (senza spostare il fuoco)
  useEffect(() => {
    if (!visible) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [visible])

  useLayoutEffect(() => {
    if (!visible) return
    const el = boxRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const M = 8
    // Misure "a riposo": tolgo il rientro già applicato, così converge in un passo.
    const left = r.left - shift
    const right = r.right - shift
    let next = 0
    if (right > window.innerWidth - M) next = window.innerWidth - M - right
    if (left + next < M) next = M - left
    if (Math.abs(next - shift) > 0.5) setShift(next)
  }, [visible, coords, shift])

  const hasContent = content !== undefined && content !== null
  // Testi lunghi devono andare a capo: con `nowrap` + `maxWidth` il testo
  // sborderebbe dallo sfondo scuro (sembra "tagliato" dalla box).
  const longText = !hasContent && typeof text === 'string' && text.length > 34
  const wrap = hasContent || longText
  const light = variant === 'light'
  // Solo la geometria è inline (calcolata a runtime): l'aspetto sta in Tooltip.sass
  const boxStyle: React.CSSProperties = {
    ...(position === 'top' && {
      left:      coords.x,
      top:       coords.y - 8,
      transform: `translateX(calc(-50% + ${shift}px)) translateY(-100%)`,
    }),
    ...(position === 'bottom' && {
      left:      coords.x,
      top:       coords.y + 8,
      transform: `translateX(calc(-50% + ${shift}px))`,
    }),
    ...(position === 'left' && {
      left:      coords.x - 8,
      top:       coords.y,
      transform: `translateX(calc(-100% + ${shift}px)) translateY(-50%)`,
    }),
    ...(position === 'right' && {
      left:      coords.x + 8,
      top:       coords.y,
      transform: `translateX(${shift}px) translateY(-50%)`,
    }),
  }
  const boxCls = [
    'sib-tip',
    hasContent ? 'sib-tip--rich' : wrap ? 'sib-tip--wrap' : '',
    light ? 'sib-tip--light' : '',
  ].filter(Boolean).join(' ')

  // Chi usa un lettore di schermo sente il testo del tooltip come descrizione
  // del controllo: aria-describedby sul figlio (se è un elemento singolo e non
  // ripete già lo stesso testo come aria-label).
  const shown = visible && (hasContent || !!text)
  let anchor = children
  if (shown && React.isValidElement(children)) {
    const p = children.props as Record<string, unknown>
    if (p['aria-label'] !== text) {
      anchor = React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        'aria-describedby': [p['aria-describedby'], tipId].filter(Boolean).join(' '),
      })
    }
  }

  return (
    <>
      <span
        ref={wrapRef}
        className="sib-tip-anchor"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        {anchor}
      </span>
      {/* Portal nel body: un antenato con container-type, transform o filter
          diventerebbe il riferimento di position: fixed, spostando e tagliando la box */}
      {shown && createPortal(
        <span ref={boxRef} id={tipId} role="tooltip" className={boxCls} style={boxStyle}>{hasContent ? content : text}</span>,
        document.body,
      )}
    </>
  )
}
