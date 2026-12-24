import {hav} from './geo'
import type {LatLon} from './types'

export interface ShareState {
  lastWriteAt: number
  lastPos: LatLon | null
  sosOn: boolean
}

/**
 * Decides whether a new GPS fix should be written to Firestore. Keeps writes (and everyone's reads) low:
 * the first fix always, then after 20 s and 15 m of movement (so friends see you close to live on the map),
 * otherwise a heartbeat every 2 minutes. While an SOS is active it writes every 15 s.
 */
export function shouldWrite(s: ShareState, pos: LatLon, now: number): boolean {
  if (!s.lastPos) return true
  const dt = now - s.lastWriteAt
  const moved = hav(s.lastPos, pos)
  return (dt >= 20e3 && moved >= 15) || dt >= 120e3 || (s.sosOn && dt >= 15e3)
}
