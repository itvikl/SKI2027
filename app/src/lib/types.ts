export type Slot = [time: string, text: string]

export interface Day {
  n: number
  w: string
  i: string
  t: string
  s: string
  slots: Slot[]
  st?: string
  m?: string
  notes?: string
}

export interface PackCat {
  n: string
  items: string[]
}

export interface Person {
  id: string
  n: string
  k?: string
  r?: string
  q?: string
  ord?: number
  /** Avatar as a data:image/jpeg;base64 URL, set from the admin. */
  p?: string
}

export interface Loc {
  pid: string
  name: string
  lat: number
  lon: number
  alt: number | null
  acc?: number
  ts: number | { toMillis(): number }
  sos?: boolean
}

export interface Expense {
  id: string
  uid: string
  by: string
  amt: number
  t: string
  w: string[]
  ts: number
}

export interface Poll {
  id: string
  uid: string
  by: string
  q: string
  opts: string[]
  ts: number
  closed: boolean
}

export interface Votes {
  uid: string
  name: string
  v: Record<string, number>
}

export interface Me {
  uid: string
  pid: string
  name: string
  email: string
}

export interface Profile {
  lvl: 'beg' | 'mid' | 'adv'
  gear: 'own' | 'rent'
  off: boolean
}

export interface Checks {
  done?: Record<string, boolean>
  extra?: { t: string; d: boolean }[]
  prof?: Profile
}

export interface Notice {
  t: string
  ts: number
  id: string
}

export interface Poi {
  k: string
  n: string
  lat: number
  lon: number
  h: string
  a: string
}

export interface LatLon {
  lat: number
  lon: number
}
