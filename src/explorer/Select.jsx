import { useEffect, useId, useRef, useState } from 'react'

/** Dropdown that reads as a word in a sentence. Full keyboard support. */
export default function Select({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const root = useRef(null)
  const list = useRef(null)
  const id = useId()
  const current = options.find((o) => o.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    setAt(Math.max(0, options.findIndex((o) => o.value === value)))
    const away = (e) => { if (!root.current.contains(e.target)) setOpen(false) }
    addEventListener('pointerdown', away)
    return () => removeEventListener('pointerdown', away)
  }, [open])
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [open, at])

  const pick = (o) => { onChange(o.value); setOpen(false) }
  const key = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setOpen(true) }
      return
    }
    const n = options.length
    if (e.key === 'ArrowDown') setAt((at + 1) % n)
    else if (e.key === 'ArrowUp') setAt((at - 1 + n) % n)
    else if (e.key === 'Home') setAt(0)
    else if (e.key === 'End') setAt(n - 1)
    else if (e.key === 'Enter' || e.key === ' ') pick(options[at])
    else if (e.key === 'Escape') setOpen(false)
    else { if (e.key === 'Tab') setOpen(false); return }
    e.preventDefault()
  }

  return (
    <span className="select" ref={root}>
      <button
        type="button"
        role="combobox"
        aria-label={`${label}: ${current.label}`}
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="listbox"
        aria-activedescendant={open ? `${id}-${at}` : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={key}
      >
        {current.label}
        <svg viewBox="0 0 16 10" aria-hidden="true"><path d="M2 2l6 6 6-6" /></svg>
      </button>
      {open && (
        <ul id={id} role="listbox" aria-label={label} ref={list}>
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={i === at ? 'at' : ''}
              onPointerEnter={() => setAt(i)}
              onClick={() => pick(o)}
            >
              {o.label}
              {o.note && <small>{o.note}</small>}
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
