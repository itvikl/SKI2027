export type Diff = 'g' | 'b' | 'r' | 'k'
export interface RouteStep {
  t: 'lift' | 'piste'
  name: string
  type: string | null
  d: Diff | null
  len: number
  min: number
}
export interface RouteSeg {
  label: string
  time: string
  min: number
  ski_km: number
  lifts: number
  steps: RouteStep[]
  coords: [number, number][]
}
export type RoutesByDay = Record<string, RouteSeg[]>
export interface Trail {
  k: 'p' | 'l'
  d?: Diff
  t?: string
  n?: string
  c: number[]
}
export interface Venue {
  k: 'fd' | 'club' | 'pub' | 'bar'
  n: string
  lat: number
  lon: number
  h: string
  a: 'men' | 'vt'
}

export const COL: Record<Diff, string> = {g: '#16a34a', b: '#2563eb', r: '#dc2626', k: '#111'}
export const DN: Record<Diff, string> = {g: 'ירוק', b: 'כחול', r: 'אדום', k: 'שחור'}
export const LT: Record<string, [string, string]> = {
  gondola: ['🚠', 'גונדולה'],
  cable_car: ['🚡', 'רכבל'],
  chair_lift: ['💺', 'מעלית כיסא'],
  platter: ['⛷️', 'מגרר'],
  drag_lift: ['⛷️', 'מגרר'],
  mixed_lift: ['💺', 'מעלית'],
}
export const DAYSMAP: [number, string][] = [[7, 'חמישי'], [8, 'שישי'], [9, 'שבת'], [10, 'ראשון'], [11, 'שני'], [12, 'שלישי'], [13, 'רביעי'], [14, 'חמישי']]
export const ICON: Record<Venue['k'], [string, string]> = {fd: ['🎉', '#ff5a4e'], club: ['🎧', '#a855f7'], pub: ['🍺', '#f59e0b'], bar: ['🍸', '#0ea5e9']}

/** Parses the JSON strings the admin saves in the `routes` collection; ignores anything that is not a list. */
export function parseOverrides(docs: {id: string; json?: unknown}[]): RoutesByDay {
  const o: RoutesByDay = {}
  for (const d of docs) {
    try {
      const a = JSON.parse(String(d.json))
      if (Array.isArray(a)) o[d.id] = a
    } catch {
      /* skip a broken override */
    }
  }
  return o
}
