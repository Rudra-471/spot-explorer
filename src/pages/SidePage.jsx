import { useEffect, useState } from 'react'
import { closeStudio, picture } from '../three/miniatures.js'

/** Form on the left, one of the 3D spots on the right. */
export default function SidePage({ title, intro, scene, children }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    const t = setTimeout(() => {
      try { setSrc(picture(scene)); closeStudio() } catch { /* no WebGL: the page works without it */ }
    }, 30)
    return () => clearTimeout(t)
  }, [scene])
  return (
    <main className="side">
      <div className="side-form">
        <h1>{title}</h1>
        <p>{intro}</p>
        {children}
      </div>
      <div className="side-pic">{src && <img src={src} alt="" />}</div>
    </main>
  )
}
