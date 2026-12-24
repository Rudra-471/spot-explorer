import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { formatKm } from '../lib/geo.js'

const compass = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
function direction(a, b) {
  const x = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180)
  return compass[Math.round(((Math.atan2(x, b.lat - a.lat) * 180) / Math.PI + 360) / 45) % 8]
}

export default function SpotDetail({ spot, from, next, onClose, onOpen, portrait }) {
  const top = useRef(null)
  useEffect(() => {
    top.current?.focus({ preventScroll: true })
    top.current?.parentElement.scrollTo(0, 0)
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [spot.id])

  const maps = `https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`
  const hidden = portrait ? { y: '100%' } : { x: '100%' }
  return (
    <motion.article
      className="sheet"
      aria-labelledby="spot-name"
      initial={hidden}
      animate={{ x: 0, y: 0, transition: { type: 'spring', stiffness: 150, damping: 24 } }}
      exit={{ ...hidden, transition: { duration: 0.28, ease: [0.5, 0, 0.9, 0.4] } }}
    >
      <button type="button" className="back" onClick={onClose}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 2L4 8l6 6" /></svg>
        Back to the map
      </button>
      {spot.photo && <img className="sheet-photo" src={spot.photo} alt={spot.name} />}
      <h1 id="spot-name" ref={top} tabIndex={-1}>{spot.name}</h1>
      <p className="sheet-hindi" lang="hi">{spot.hindi}</p>
      <div className="plate">
        <b>{formatKm(spot.km)}<small>km</small></b>
        <span>{direction(from, spot)} of {from.name}<br />straight line, the road is longer</span>
      </div>
      <p className="sheet-about">{spot.about}</p>
      <dl>
        <div><dt>Best time</dt><dd>{spot.bestTime}</dd></div>
        <div><dt>Season</dt><dd>{spot.season}</dd></div>
        <div><dt>Timings</dt><dd>{spot.timings}</dd></div>
        <div><dt>Entry</dt><dd>{spot.fee}</dd></div>
        <div><dt>Time needed</dt><dd>{spot.duration}</dd></div>
        <div><dt>You’ll find</dt><dd>{spot.has.join(', ')}</dd></div>
      </dl>
      <p className="tip"><strong>Before you go</strong>{spot.tip}</p>
      <div className="sheet-actions">
        <a className="btn btn-main" href={maps} target="_blank" rel="noreferrer">Get directions</a>
        {next && <button type="button" className="btn btn-line" onClick={() => onOpen(next.id)}>Next: {next.name}</button>}
      </div>
      <p className="fine">Timings and fees change. Check before you travel.</p>
    </motion.article>
  )
}
