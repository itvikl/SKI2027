import {bearing, hav} from './geo'
import type {Alternative, Router} from './router'
import type {LatLon} from './types'

export interface RoutePlan {
  /** Straight-line distance in metres and compass bearing from `from` to `to`. */
  dist: number
  bearing: number
  /** near: practically the same spot. route: ski route found. none: one of you is off the piste/lift network. */
  kind: 'near' | 'route' | 'none'
  alts: (Alternative & {seg: NonNullable<Alternative['seg']>})[]
}

/** Ski route (pistes and lifts) between two positions, easiest first. Walking parts are not included. */
export function planRoute(r: Router, from: LatLon, to: LatLon, name: string): RoutePlan {
  const dist = hav(from, to)
  const base = {dist, bearing: bearing(from, to)}
  const a = r.nearest(from.lat, from.lon, 450)
  const b = r.nearest(to.lat, to.lon, 450)
  if (a < 0 || b < 0) return {...base, kind: 'none', alts: []}
  if (a === b || dist < 120) return {...base, kind: 'near', alts: []}
  const alts = r.alternatives([a, b], 'אל ' + name, '').filter((x): x is RoutePlan['alts'][number] => !!x.seg)
  return {...base, kind: alts.length ? 'route' : 'none', alts}
}
