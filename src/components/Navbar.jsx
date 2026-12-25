import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import Logo from './Logo.jsx'

export default function Navbar() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [open])
  return (
    <header className={`nav ${open ? 'is-menu' : ''}`}>
      <Link to="/" className="brand" aria-label="Picnora, home"><Logo />Picnora</Link>
      <button type="button" className="menu" aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen(!open)}>
        {open ? 'Close' : 'Menu'}
      </button>
      <nav id="main-nav" aria-label="Main">
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/explorer">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" /><path d="M13 13l5 5" /></svg>
          Search
        </NavLink>
        <NavLink to="/contact">Contact Us</NavLink>
        <NavLink to="/login" className="nav-login">Login</NavLink>
      </nav>
    </header>
  )
}
