import type {LatLon} from './types'

const rad = (x: number) => (x * Math.PI) / 180

export function hav(a: LatLon, b: LatLon): number {
  const R = 6371000
  const dp = rad(b.lat - a.lat)
  const dl = rad(b.lon - a.lon)
  const h = Math.sin(dp / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dl / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function bearing(a: LatLon, b: LatLon): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat))
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

const DIRS = ['צפונה', 'צפון-מזרחה', 'מזרחה', 'דרום-מזרחה', 'דרומה', 'דרום-מערבה', 'מערבה', 'צפון-מערבה']
export const dirName = (b: number) => DIRS[Math.round(b / 45) % 8]

/** Human distance: metres under 1 km, otherwise km with one decimal. */
export const fmtDist = (m: number) => (m < 1000 ? Math.round(m / 10) * 10 + ' מ׳' : (m / 1000).toFixed(1) + ' ק״מ')

export function ago(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 60) return 'לפני ' + s + ' שנ׳'
  if (s < 3600) return 'לפני ' + Math.round(s / 60) + ' דק׳'
  return 'לפני ' + Math.round(s / 3600) + ' שע׳'
}

export const mapsPlace = (l: LatLon) => `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lon}`
export const mapsNav = (l: LatLon) => `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${l.lat},${l.lon}`
