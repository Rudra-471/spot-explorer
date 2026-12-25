import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import RoadScene from './RoadScene.jsx'
import SceneBoundary from '../components/SceneBoundary.jsx'
import Stone from '../components/Stone.jsx'

const Arrow = () => <svg className="arrow" viewBox="0 0 24 14" aria-hidden="true"><path d="M1 7h21M16 1l6 6-6 6" /></svg>

const trips = [
  { range: 5, name: 'An evening out' },
  { range: 15, name: 'Half a day' },
  { range: 25, name: 'The whole day' },
]

/* The drive explains the site in the order you use it. One board per stop. */
const steps = [
  {
    title: 'First, say where you are',
    body: <p>Use your current location or pick your area from the list. That’s kilometre zero, and every distance is counted from there.</p>,
    link: <Link to="/explorer" className="btn btn-main">Choose your area</Link>,
  },
  {
    title: 'Then, how far you’ll go',
    body: (
      <>
        <p>Free for two hours or free till night? The distance you choose draws a circle around you.</p>
        <ul>
          {trips.map((t) => (
            <li key={t.range}><Link to={`/explorer?range=${t.range}`}><b>{t.range} km</b><span>{t.name}</span></Link></li>
          ))}
        </ul>
      </>
    ),
  },
  {
    title: 'Now pick your spot',
    body: (
      <>
        <p>Everything inside your circle stands up on the map. Open any spot and you’ll know, before you leave home:</p>
        <ul className="ticks">
          <li>how far it is</li>
          <li>the best time to go</li>
          <li>timings and entry fee</li>
          <li>what to carry</li>
        </ul>
      </>
    ),
    link: <Link to="/explorer" className="btn btn-main">Open the map</Link>,
  },
]

export default function HomePage() {
  const progress = useRef(0)
  const drive = useRef(null)
  const meter = useRef(null)
  const [fonts, setFonts] = useState(false)

  useEffect(() => {
    // the kilometre stones are painted with these fonts, so wait for them
    const done = () => setFonts(true)
    Promise.all([
      document.fonts.load('800 40px "Anek Latin Variable"', 'Home 0'),
      document.fonts.load('700 40px "Anek Devanagari Variable"', 'घर'),
    ]).then(done, done)
  }, [])

  useEffect(() => {
    const read = () => {
      const el = drive.current
      if (!el) return
      // one stop every two screens
      const span = (el.offsetHeight - innerHeight) / 3
      progress.current = Math.min(3, Math.max(0, scrollY / span))
    }
    read()
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)
    return () => { removeEventListener('scroll', read); removeEventListener('resize', read) }
  }, [])

  return (
    <main>
      <div ref={drive} className="drive">
        <div className="drive-scene">
          {fonts && (
            <SceneBoundary>
              <RoadScene progress={progress} onKm={(km) => { if (meter.current) meter.current.textContent = km.toFixed(1) }} />
            </SceneBoundary>
          )}
          <p className="meter" aria-hidden="true"><b ref={meter}>0.0</b> km from home</p>
        </div>

        <section className="hero">
          <h1>Pack a picnic. Bring home <em>stories.</em></h1>
          <p>Explore Odisha’s hills and forests, share a meal and laugh together under the trees.</p>
          <div className="hero-actions">
            <Link to="/explorer" className="btn btn-main">Explore picnic spots <Arrow /></Link>
          </div>
        </section>

        {steps.map((s, i) => (
          <section key={s.title} className="leg" style={{ top: `${(i + 1) * 200}vh` }}>
            <div className="board">
              <h2>{s.title}</h2>
              {s.body}
              {s.link}
            </div>
          </section>
        ))}
      </div>

      <section className="about">
        <div className="about-text">
          <h2>Good places are nearer than the search results say</h2>
          <p>
            Search for a day out and you get famous places five hours away. The lake twenty minutes down the road never
            comes up. Picnora starts from your street and works outwards.
          </p>
        </div>
        <div className="pick">
          <h2>How far today?</h2>
          <div className="pick-stones">
            {trips.map((t) => (
              <Link key={t.range} to={`/explorer?range=${t.range}`} className="pick-stone" aria-label={`${t.name}: spots within ${t.range} km`}>
                <Stone number={t.range} />
                <span>{t.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
