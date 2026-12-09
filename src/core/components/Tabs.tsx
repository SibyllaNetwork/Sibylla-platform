import React, { useRef } from 'react'

interface Tab {
  id: string
  label: string
}

interface TabsProps {
  tabs: Tab[]
  active: string
  onChange: (id: string) => void
  className?: string
  /** Nome accessibile del gruppo di schede (es. «Sezioni della prenotazione»). */
  ariaLabel?: string
}

// Schede con il pattern ARIA tablist: Tab entra sulla scheda attiva,
// ←/→ (e Home/Fine) cambiano scheda, come nelle schede native del sistema.
const Tabs: React.FC<TabsProps> = ({ tabs, active, onChange, className = '', ariaLabel }) => {
  const listRef = useRef<HTMLDivElement>(null)

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex(t => t.id === active)
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next < 0) return
    e.preventDefault()
    onChange(tabs[next].id)
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={`flex gap-0 border-b border-line mb-4 ${className}`}
    >
      {tabs.map(t => {
        const on = active === t.id
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={`px-4 py-2.5 text-[13px] font-semibold font-opensans cursor-pointer border-b-2 transition-colors duration-150 ${
              on
                ? 'text-primary border-primary'
                : 'text-ink-muted border-transparent hover:text-ink hover:border-primary-300'
            }`}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}

export default Tabs
