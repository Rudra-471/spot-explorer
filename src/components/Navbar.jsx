import { useEffect, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import Stone from './Stone.jsx'

const links = [
  { to: '/', label: 'Home' },
  { to: '/explorer', label: 'Explorer' },
  // add the next two pages here
]

export default function Navbar() {
  const { pathname } = useLocation()
  const [moved, setMoved] = useState(false)
  useEffect(() => {
    const read = () => setMoved(scrollY > 40)
    read()
    addEventListener('scroll', read, { passive: true })
    return () => removeEventListener('scroll', read)
  }, [pathname])
  return (
    <header className={`nav ${moved ? 'is-solid' : ''}`}>
      <Link to="/" className="brand" aria-label="Meel, home"><Stone className="stone-logo" />Meel</Link>
      <nav aria-label="Main">
        {links.map((l) => <NavLink key={l.to} to={l.to} end={l.to === '/'}>{l.label}</NavLink>)}
      </nav>
    </header>
  )
}
