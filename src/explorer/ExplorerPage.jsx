import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import MapScene from './MapScene.jsx'
import SceneBoundary from '../components/SceneBoundary.jsx'
import Select from './Select.jsx'
import SpotCard from './SpotCard.jsx'
import SpotDetail from './SpotDetail.jsx'
import { localities, ranges } from '../data/localities.js'
import { spots, types } from '../data/spots.js'
import { ORIGIN, distanceKm, formatKm } from '../lib/geo.js'
import { closeStudio, picture } from '../three/miniatures.js'

const COVERED_KM = 30

function useViewport() {
  const read = () => ({ w: innerWidth, portrait: innerWidth < 760 })
  const [v, set] = useState(read)
  useEffect(() => {
    const f = () => set(read())
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  }, [])
  return v
}

export default function ExplorerPage() {
  const { spotId } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { w, portrait } = useViewport()

  const range = ranges.includes(Number(params.get('range'))) ? Number(params.get('range')) : 15
  const type = types[params.get('type')] ? params.get('type') : 'all'
  const [gps, setGps] = useState(null)
  const [note, setNote] = useState('')
  const [hover, setHover] = useState(null)
  const [pictures, setPictures] = useState({})
  const [fonts, setFonts] = useState(false)
  const labels = useRef({})
  const deck = useRef(null)

  const fromId = params.get('from') ?? 'junction'
  const from = useMemo(
    () => (fromId === 'me' && gps ? { id: 'me', name: 'your location', ...gps } : localities.find((l) => l.id === fromId) ?? localities[0]),
    [fromId, gps],
  )

  const set = useCallback(
    (key, value, fallback) => {
      setParams((p) => { value === fallback ? p.delete(key) : p.set(key, value); return p }, { replace: true })
      setNote('')
    },
    [setParams],
  )

  const all = useMemo(() => spots.map((s) => ({ ...s, km: distanceKm(from, s) })).sort((a, b) => a.km - b.km), [from])
  const shown = useMemo(() => all.filter((s) => s.km <= range && (type === 'all' || s.type === type)), [all, range, type])
  const open = all.find((s) => s.id === spotId)
  const query = params.toString() ? `?${params}` : ''
  const openSpot = useCallback((id) => navigate(`/explorer/${id}${query}`), [navigate, query])
  const close = useCallback(() => navigate(`/explorer${query}`), [navigate, query])
  const at = open ? shown.findIndex((s) => s.id === open.id) : -1
  const next = shown.length > 1 ? shown[(at + 1) % shown.length] : null

  useEffect(() => {
    const done = () => setFonts(true)
    Promise.all([
      document.fonts.load('800 40px "Anek Latin Variable"', 'Rourkela 0'),
      document.fonts.load('700 40px "Anek Devanagari Variable"', 'आप यहाँ हैं'),
    ]).then(done, done)
  }, [])

  // photograph the miniatures for the cards, one per idle slot
  useEffect(() => {
    let live = true
    const queue = [...new Set(spots.filter((s) => !s.photo).map((s) => s.scene))]
    const step = () => {
      if (!live) return
      const name = queue.shift()
      if (!name) return closeStudio()
      const url = picture(name)
      setPictures((p) => ({ ...p, [name]: url }))
      setTimeout(step, 16)
    }
    const t = setTimeout(step, 60)
    return () => { live = false; clearTimeout(t) }
  }, [])

  // turn cards towards the middle of the row, like stones around a bend
  const curve = useCallback(() => {
    const el = deck.current
    if (!el) return
    const mid = innerWidth / 2
    for (const c of el.children) {
      const b = c.getBoundingClientRect()
      c.style.setProperty('--turn', Math.max(-1, Math.min(1, (b.left + b.width / 2 - mid) / mid)).toFixed(3))
    }
  }, [])
  useEffect(() => {
    const t = setTimeout(curve, 60)
    return () => clearTimeout(t)
  }, [shown, w, open, curve])
  useEffect(() => { deck.current?.scrollTo({ left: 0 }) }, [range, type, from])

  const locate = () => {
    if (!navigator.geolocation) return setNote('This browser can’t share a location. Pick an area from the list instead.')
    setNote('Finding you')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lat: coords.latitude, lng: coords.longitude }
        const far = distanceKm(ORIGIN, here)
        if (far > COVERED_KM) return setNote(`You’re about ${formatKm(far)} km from Rourkela, the only city covered so far. Pick an area there to look around.`)
        setGps(here)
        set('from', 'me')
      },
      (e) => setNote(e.code === 1 ? 'Location is blocked for this site. Allow it in the browser, or pick an area from the list.' : 'Couldn’t get your location. Try again, or pick an area from the list.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const bigger = ranges.find((r) => r > range && all.some((s) => s.km <= r && (type === 'all' || s.type === type)))
  const sheet = Math.min(540, w * 0.44)

  return (
    <main className={`explorer ${open ? 'is-open' : ''}`}>
      {fonts && (
        <SceneBoundary>
          <MapScene from={from} range={range} shown={shown} activeId={hover} openId={open?.id} onOpen={openSpot} onHover={setHover} labels={labels} sheet={sheet} />
        </SceneBoundary>
      )}
      <div className="labels" aria-hidden="true">
        <span className="edge" ref={(el) => { labels.current.edge = el }} />
        {shown.map((s) => (
          <span key={s.id} className={`label ${hover === s.id ? 'is-on' : ''}`} ref={(el) => { labels.current[s.id] = el }}>
            <b>{formatKm(s.km)}</b><em>{s.name}</em>
          </span>
        ))}
      </div>

      <div className="ask" inert={!!open}>
        <h1>
          Show{' '}
          <Select label="Type of spot" value={type} onChange={(v) => set('type', v, 'all')}
            options={[{ value: 'all', label: 'every spot' }, ...Object.entries(types).map(([value, l]) => ({ value, label: l.toLowerCase() }))]} />{' '}
          within{' '}
          <Select label="Distance" value={range} onChange={(v) => set('range', v, 15)}
            options={ranges.map((r) => ({ value: r, label: `${r} km`, note: `${all.filter((s) => s.km <= r && (type === 'all' || s.type === type)).length} spots` }))} />{' '}
          of{' '}
          <Select label="Starting point" value={from.id} onChange={(v) => set('from', v, 'junction')}
            options={[...(gps ? [{ value: 'me', label: 'your location' }] : []), ...localities.map((l) => ({ value: l.id, label: l.name }))]} />
        </h1>
        <div className="ask-row">
          <button type="button" className="locate" onClick={locate}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="5.5" /><path d="M10 1v4M10 15v4M1 10h4M15 10h4" /></svg>
            Use my location
          </button>
          <p role="status">{note || (shown.length ? `${shown.length} ${shown.length === 1 ? 'spot' : 'spots'}, nearest first` : '')}</p>
        </div>
      </div>

      <div className="deck-wrap" inert={!!open}>
        {shown.length ? (
          <ul className="deck" ref={deck} onScroll={curve}>
            <AnimatePresence mode="popLayout">
              {shown.map((s, i) => (
                <SpotCard key={s.id} spot={s} index={i} picture={pictures[s.scene]} active={hover === s.id} onOpen={openSpot} onHover={setHover} />
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <div className="empty">
            <h2>No {type === 'all' ? 'spots' : types[type].toLowerCase()} within {range} km</h2>
            {bigger
              ? <button type="button" className="btn btn-main" onClick={() => set('range', bigger, 15)}>Widen to {bigger} km</button>
              : <button type="button" className="btn btn-main" onClick={() => setParams({ range: 25 }, { replace: true })}>Show every spot within 25 km</button>}
          </div>
        )}
      </div>

      <AnimatePresence>
        {open && <SpotDetail key="sheet" spot={open} from={from} next={next} onClose={close} onOpen={openSpot} portrait={portrait} />}
      </AnimatePresence>
    </main>
  )
}
