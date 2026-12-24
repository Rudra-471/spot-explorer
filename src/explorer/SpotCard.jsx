import { useRef } from 'react'
import { motion } from 'motion/react'
import { formatKm } from '../lib/geo.js'

/** A spot, carved as a kilometre stone. The slab is really thick and tilts with the pointer. */
export default function SpotCard({ spot, picture, index, active, onOpen, onHover }) {
  const slab = useRef(null)
  const tilt = (e) => {
    if (e.pointerType === 'touch') return
    const b = e.currentTarget.getBoundingClientRect()
    slab.current.style.setProperty('--tx', ((e.clientX - b.left) / b.width - 0.5).toFixed(3))
    slab.current.style.setProperty('--ty', ((e.clientY - b.top) / b.height - 0.5).toFixed(3))
  }
  const rest = () => {
    slab.current.style.setProperty('--tx', 0)
    slab.current.style.setProperty('--ty', 0)
    onHover(null)
  }
  return (
    <motion.li
      layout="position"
      className={`card ${active ? 'is-active' : ''}`}
      data-id={spot.id}
      initial={{ y: 360 }}
      animate={{ y: 0, transition: { type: 'spring', stiffness: 170, damping: 21, delay: 0.25 + index * 0.05 } }}
      exit={{ y: 360, transition: { duration: 0.22, ease: 'easeIn' } }}
    >
      <button
        type="button"
        onClick={() => onOpen(spot.id)}
        onPointerEnter={() => onHover(spot.id)}
        onPointerMove={tilt}
        onPointerLeave={rest}
        onFocus={() => onHover(spot.id)}
        onBlur={() => onHover(null)}
        aria-label={`${spot.name}, ${formatKm(spot.km)} km away. ${spot.line}`}
      >
        <span className="slab" ref={slab}>
          {[...Array(9)].map((_, i) => <i key={i} style={{ '--i': i + 1 }} />)}
          <span className="face">
            <span className="face-pic" style={{ background: spot.sky }}>
              {spot.photo ? <img className="photo" src={spot.photo} alt="" /> : picture && <img src={picture} alt="" draggable="false" />}
            </span>
            <span className="face-text">
              <strong>{spot.name}</strong>
              <span className="face-foot">
                <b>{formatKm(spot.km)}<small>km</small></b>
                <span>{spot.bestTime}</span>
              </span>
            </span>
          </span>
        </span>
      </button>
    </motion.li>
  )
}
