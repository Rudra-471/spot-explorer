const R = 6371
const rad = (d) => (d * Math.PI) / 180

/** Straight-line distance between two {lat, lng} points, in km. */
export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** 0.93 -> "0.9", 13.6 -> "14" */
export const formatKm = (km) => (km < 10 ? km.toFixed(1) : String(Math.round(km)))

/** Map origin: Rourkela Junction. */
export const ORIGIN = { lat: 22.2276, lng: 84.8629 }
export const UNITS_PER_KM = 2

/** lat/lng -> [x, z] on the 3D map. North is -z. */
export function toMap({ lat, lng }) {
  const kmPerLat = 111.2
  const kmPerLng = 111.2 * Math.cos(rad(ORIGIN.lat))
  return [
    (lng - ORIGIN.lng) * kmPerLng * UNITS_PER_KM,
    -(lat - ORIGIN.lat) * kmPerLat * UNITS_PER_KM,
  ]
}
