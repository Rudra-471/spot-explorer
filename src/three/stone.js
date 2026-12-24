import * as THREE from 'three'

export const YELLOW = '#ffc71f'
export const TAR = '#1b2430'

function arch(w, h) {
  const r = w / 2
  const s = new THREE.Shape()
  s.moveTo(-r, 0)
  s.lineTo(-r, h - r)
  s.absarc(0, h - r, r, Math.PI, 0, true)
  s.lineTo(r, 0)
  s.closePath()
  return s
}

/** Paint the face of a kilometre stone. */
function face({ number, place, hindi, cap = YELLOW }) {
  const W = 512
  const H = 800
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  g.fillStyle = '#fbfbf6'
  g.fillRect(0, 0, W, H)
  g.fillStyle = cap
  g.fillRect(0, 0, W, 268)
  // slight wear, like paint on concrete
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(60,50,40,${Math.random() * 0.06})`
    g.beginPath()
    g.arc(Math.random() * W, H - Math.random() ** 2 * H, 1 + Math.random() * 8, 0, 7)
    g.fill()
  }
  g.fillStyle = TAR
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  const fit = (text, font, size, max) => {
    do {
      g.font = font.replace('$', size)
      size -= 2
    } while (g.measureText(text).width > max && size > 20)
  }
  fit(hindi, '700 $px "Anek Devanagari Variable"', 92, 380)
  g.fillText(hindi, W / 2, 216)
  fit(place, '700 $px "Anek Latin Variable"', 78, 440)
  g.fillText(place, W / 2, 366)
  fit(number, '800 $px "Anek Latin Variable"', 330, 430)
  g.fillText(number, W / 2, 640)
  g.font = '600 70px "Anek Latin Variable"'
  g.fillText('km', W / 2, 722)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** A kilometre stone, 1 unit wide and 1.56 tall, facing +z. */
export function milestone(opts) {
  const w = 1
  const h = 1.56
  const group = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(arch(w, h), { depth: 0.26, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 28 }),
    new THREE.MeshLambertMaterial({ color: '#e9e8df' }),
  )
  body.position.z = -0.29
  const g = new THREE.ShapeGeometry(arch(w, h), 28)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h)
  const front = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: face(opts) }))
  front.position.z = 0.003
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.66), new THREE.MeshLambertMaterial({ color: '#cfccc0' }))
  foot.position.set(0, 0.02, -0.15)
  for (const m of [body, front, foot]) {
    m.castShadow = m.receiveShadow = true
    group.add(m)
  }
  return group
}

/** Overhead green direction board. rows: [[name, km], ...] */
export function gantry(rows) {
  const W = 1024
  const H = 460
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  g.fillStyle = '#0b6b45'
  g.fillRect(0, 0, W, H)
  g.strokeStyle = '#fff'
  g.lineWidth = 10
  g.beginPath()
  g.roundRect(22, 22, W - 44, H - 44, 34)
  g.stroke()
  g.fillStyle = '#fff'
  g.textBaseline = 'middle'
  rows.forEach(([name, km], i) => {
    const y = 110 + i * 122
    g.font = '600 84px "Anek Latin Variable"'
    g.textAlign = 'left'
    g.fillText(name, 76, y)
    g.textAlign = 'right'
    g.fillText(km, W - 76, y)
  })
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const group = new THREE.Group()
  const steel = new THREE.MeshLambertMaterial({ color: '#8b979c' })
  const add = (geo, x, y, z, m = steel) => {
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    group.add(mesh)
    return mesh
  }
  add(new THREE.CylinderGeometry(0.11, 0.13, 6.6, 10), -4.6, 3.3, 0)
  add(new THREE.CylinderGeometry(0.11, 0.13, 6.6, 10), 4.6, 3.3, 0)
  add(new THREE.BoxGeometry(9.2, 0.12, 0.12), 0, 6.4, 0)
  add(new THREE.BoxGeometry(9.2, 0.12, 0.12), 0, 5.5, 0)
  for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.07, 1.25, 0.07), -4.1 + i * 1.02, 5.95, 0).rotation.z = i % 2 ? 0.75 : -0.75
  add(new THREE.BoxGeometry(5.6, 2.52, 0.1), 0, 5.75, 0.12, [steel, steel, steel, steel, new THREE.MeshLambertMaterial({ map }), steel])
  return group
}
