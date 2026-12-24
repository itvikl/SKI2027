/**
 * Turns a raw GPS track into runs (downhill) and lifts (uphill) by following altitude change, with
 * per-segment distance, duration, vertical drop and speeds.
 */
import {hav} from './geo'

export interface TrackPoint {
  lat: number
  lon: number
  alt: number | null
  ts: number | null
  acc?: number
}

export interface Segment {
  t: 'run' | 'lift'
  km: number
  a?: number
  b?: number
  av?: number
  v: number
  h: number
  mx?: number
  mn?: number
}

interface Work {
  t: 'run' | 'lift'
  m: number
  a: number | null
  b: number | null
  up: number
  dn: number
  sp: number[]
  h: number
}

export function segments(pts: TrackPoint[]): Segment[] {
  // 1. drop inaccurate points and points closer than 12 m to the previous one
  const k: {lat: number; lon: number; alt: number; ts: number | null}[] = []
  for (const p of pts) {
    if (p.acc != null && p.acc > 35) continue
    if (p.alt == null || isNaN(p.alt)) continue
    const l = k[k.length - 1]
    if (!l || hav(l, p) >= 12) k.push({lat: p.lat, lon: p.lon, alt: p.alt, ts: p.ts ?? null})
  }
  // 2. smooth altitude over a window of 7 points
  const W = 3
  const sm = k.map((_, i) => {
    let s = 0
    let n = 0
    for (let j = Math.max(0, i - W); j <= Math.min(k.length - 1, i + W); j++) {
      s += k[j].alt
      n++
    }
    return s / n
  })
  // 3. instantaneous speed per step (km/h), averaged over 3 steps
  const st = k.map((p, i) => {
    if (!i || !p.ts || !k[i - 1].ts) return null
    const dt = (p.ts - k[i - 1].ts!) / 1000
    return dt > 0.5 ? (hav(k[i - 1], p) / dt) * 3.6 : null
  })
  const spd = st.map((_, i) => {
    const w = [st[i - 1], st[i], st[i + 1]].filter((x): x is number => x != null)
    return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null
  })
  // 4. group steps into segments by the altitude trend
  const segs: Work[] = []
  let cur: Work | null = null
  let state: 'run' | 'lift' | null = null
  for (let i = 1; i < k.length; i++) {
    const d = hav(k[i - 1], k[i])
    if (d > 400) continue
    const trend = sm[i] - sm[Math.max(0, i - 5)]
    if (trend < -2.5) state = 'run'
    else if (trend > 2.5) state = 'lift'
    else if (!state) continue
    if (!cur || cur.t !== state) {
      cur = {t: state!, m: 0, a: k[i - 1].ts, b: null, up: 0, dn: 0, sp: [], h: k[i - 1].alt}
      segs.push(cur)
    }
    cur.m += d
    cur.b = k[i].ts
    const dz = sm[i] - sm[i - 1]
    if (dz > 0) cur.up += dz
    else cur.dn -= dz
    if (k[i].alt > cur.h) cur.h = k[i].alt
    const sp = spd[i]
    if (sp != null && sp < 150) cur.sp.push(sp)
  }
  return segs
    .filter((s) => s.m >= 150)
    .map((s) => {
      const o: Segment = {t: s.t, km: Math.round(s.m / 100) / 10, v: Math.round(s.t === 'run' ? s.dn : s.up), h: Math.round(s.h)}
      if (s.a && s.b && s.b > s.a) {
        o.a = s.a
        o.b = s.b
        o.av = Math.round((s.m / ((s.b - s.a) / 1000)) * 3.6 * 10) / 10
      }
      if (s.sp.length) {
        const srt = s.sp.slice().sort((x, y) => x - y)
        const moving = srt.filter((x) => x >= 3)
        o.mx = Math.round(srt[Math.min(srt.length - 1, Math.floor(srt.length * 0.98))] * 10) / 10 // 98th percentile, against GPS spikes
        if (moving.length) o.mn = Math.round(moving[0] * 10) / 10
      }
      return o
    })
    .filter((s) => s.km > 0)
}

export function parseGPX(txt: string): TrackPoint[] {
  const d = new DOMParser().parseFromString(txt, 'application/xml')
  const out: TrackPoint[] = []
  d.querySelectorAll('trkpt').forEach((e) => {
    const ele = e.querySelector('ele')
    const tm = e.querySelector('time')
    out.push({lat: +e.getAttribute('lat')!, lon: +e.getAttribute('lon')!, alt: ele ? +ele.textContent! : null, ts: tm ? Date.parse(tm.textContent!) : null})
  })
  return out
}
