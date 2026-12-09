import React from 'react'

interface Props {
  checked  : boolean
  onChange : (v: boolean) => void
  size?    : number
  disabled?: boolean
  /** Nome accessibile (obbligatorio se accanto non c'è un testo collegato). */
  ariaLabel?: string
}

// Switch compatto senza etichetta. È un <button role="switch">: si raggiunge con
// Tab e si attiva con Spazio/Invio. La dimensione passa da --ts-size (vedi
// .toggle-switch in styles/_components.sass).
export default function ToggleSwitch({ checked, onChange, size = 18, disabled = false, ariaLabel }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={[
        'toggle-switch',
        checked   ? 'toggle-switch--on'       : 'toggle-switch--off',
        disabled  ? 'toggle-switch--disabled' : '',
      ].join(' ')}
      style={{ ['--ts-size' as any]: `${size}px` }}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-switch__knob" />
    </button>
  )
}
