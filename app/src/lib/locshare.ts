import {hav} from './geo'
import type {LatLon} from './types'

export interface ShareState {
  lastWriteAt: number
  lastPos: LatLon | null
  sosOn: boolean
}

/**
 * Decides whether a new GPS fix should be written to Firestore. Keeps writes (and everyone's reads) low:
 * the first fix always, then after 90 s and 30 m of movement, otherwise a heartbeat every 5 minutes.
 * While an SOS is active it writes every 30 s.
 */
export function shouldWrite(s: ShareState, pos: LatLon, now: number): boolean {
  if (!s.lastPos) return true
  const dt = now - s.lastWriteAt
  const moved = hav(s.lastPos, pos)
  return (dt >= 90e3 && moved >= 30) || dt >= 300e3 || (s.sosOn && dt >= 30e3)
}
