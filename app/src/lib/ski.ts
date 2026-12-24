/** Ski log: runs count towards ski distance, lifts are recorded separately and never counted. */
import type {Segment} from './gps'

export interface SkiEntry {
  t: 'run' | 'lift'
  km: number
  n?: string
  a?: number
  b?: number
  av?: number
  v?: number
  h?: number
  mx?: number
  mn?: number
}

export type SkiDays = Record<string, SkiEntry[]>

export interface SkiSummary {
  rk: number
  rn: number
  lk: number
  ln: number
  vert: number
  first: number | null
  last: number | null
  rt: number
  lt: number
  mx: number | null
  mn: number | null
  av: number | null
  top: number
}

export function summarize(a: SkiEntry[]): SkiSummary {
  const r = a.filter((e) => e.t === 'run')
  const l = a.filter((e) => e.t === 'lift')
  const T = r.filter((e) => e.a && e.b)
  const rk = r.reduce((x, e) => x + e.km, 0)
  const rt = T.reduce((x, e) => x + (e.b! - e.a!), 0)
  const tk = T.reduce((x, e) => x + e.km, 0)
  const mx = r.filter((e) => e.mx).map((e) => e.mx!)
  const mn = r.filter((e) => e.mn).map((e) => e.mn!)
  return {
    rk,
    rn: r.length,
    lk: l.reduce((x, e) => x + e.km, 0),
    ln: l.length,
    vert: r.reduce((x, e) => x + (e.v ?? 0), 0),
    first: T.length ? Math.min(...T.map((e) => e.a!)) : null,
    last: T.length ? Math.max(...T.map((e) => e.b!)) : null,
    rt,
    lt: l.filter((e) => e.a && e.b).reduce((x, e) => x + (e.b! - e.a!), 0),
    mx: mx.length ? Math.max(...mx) : null,
    mn: mn.length ? Math.min(...mn) : null,
    av: rt > 0 ? tk / (rt / 3600000) : null,
    top: r.length ? Math.max(...r.map((e) => e.km)) : 0,
  }
}

export interface PublicDay {
  rk: number
  rn: number
  v: number
  mx: number | null
  av: number | null
  f: number | null
  l: number | null
  lk: number
  ln: number
}

/** The per-day totals that are shown on the group leaderboard (no individual entries, no e-mail). */
export function toPublic(days: SkiDays): Record<string, PublicDay> {
  const pub: Record<string, PublicDay> = {}
  for (const k of Object.keys(days)) {
    if (!days[k].length) continue
    const q = summarize(days[k])
    pub[k] = {
      rk: Math.round(q.rk * 10) / 10,
      rn: q.rn,
      v: Math.round(q.vert),
      mx: q.mx == null ? null : Math.round(q.mx),
      av: q.av == null ? null : Math.round(q.av),
      f: q.first,
      l: q.last,
      lk: Math.round(q.lk * 10) / 10,
      ln: q.ln,
    }
  }
  return pub
}

export const fromSegments = (segs: Segment[], label: string): SkiEntry[] => segs.map((s) => ({n: label, ...s}))

export const fmt1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('he-IL', {hour: '2-digit', minute: '2-digit'})
export const fmtDur = (ms: number) => {
  const m = Math.round(ms / 60000)
  return m >= 60 ? Math.floor(m / 60) + 'ש׳ ' + (m % 60) + 'ד׳' : m + ' ד׳'
}
export const dayLabel = (d: string) => {
  const [y, m, dd] = d.split('-')
  return `${dd}.${m}.${y}`
}
/** Default date in the log: today if inside the trip window, otherwise 8 January. */
export function defaultSkiDate(now = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return d >= '2027-01-07' && d <= '2027-01-17' ? d : '2027-01-08'
}
