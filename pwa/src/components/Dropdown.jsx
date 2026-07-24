import { useEffect, useRef, useState } from 'react'

const Chevron = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
)

const Check = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

// Custom select that matches the card design (native <select> pickers don't).
// options: [{ value, label, hint? }]
export default function Dropdown({ value, options, onChange, placeholder = 'Choose…', ariaLabel }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const selected = options.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    function onDocPress(e) {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDocPress)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDocPress)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className={`dd ${open ? 'open' : ''}`} ref={ref}>
      <button
        type="button"
        className="dd-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen(o => !o)}
      >
        <span className={`dd-value ${selected ? '' : 'dd-placeholder'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="dd-chev">{Chevron}</span>
      </button>

      {open && (
        <div className="dd-menu" role="listbox" aria-label={ariaLabel}>
          {options.map(o => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className={`dd-option ${o.value === value ? 'selected' : ''}`}
              onClick={() => { onChange(o.value); setOpen(false) }}
            >
              <span className="dd-option-text">
                <span className="dd-option-label">{o.label}</span>
                {o.hint && <span className="dd-option-hint">{o.hint}</span>}
              </span>
              {o.value === value && <span className="dd-check">{Check}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
