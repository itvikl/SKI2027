/** Routing over the lift and piste graph built from OpenStreetMap (data/graph.json). */

export interface Graph {
  n: [number, number][] // node [lat, lon]
  e: [number, number, number, number][] // edge [from, to, cost*10 (s), feature index or -1]
  f: [number, string | number, string, number?, number?][] // feature [kind 0 lift|1 piste, type|difficulty, name]
  /** Graph node of each lodging, by key. */
  base: Record<string, number>
}

export type Difficulty = 'g' | 'b' | 'r' | 'k'
export interface Step {
  t: 'lift' | 'piste'
  name: string
  type?: string | null
  d?: Difficulty | null
  len: number
  min: number
}
export interface Segment {
  label: string
  time: string
  min: number
  ski_km: number
  lifts: number
  steps: Step[]
  coords: [number, number][]
}
export interface Level {
  k: string
  max: number
  name: string
}
export interface Alternative {
  level: Level
  seg: Segment | null
  same?: boolean
}

const DL = 'gbrk'
export const DIFF_NAME: Record<Difficulty, string> = {g: 'ירוקה', b: 'כחולה', r: 'אדומה', k: 'שחורה'}

const hav = (a: [number, number], b: [number, number]) => {
  const R = 6371000
  const r = Math.PI / 180
  const dp = (b[0] - a[0]) * r
  const dl = (b[1] - a[1]) * r
  const h = Math.sin(dp / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dl / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

class Heap {
  private a: [number, number][] = []
  push(k: number, v: number) {
    const a = this.a
    a.push([k, v])
    let i = a.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (a[p][0] <= a[i][0]) break
      ;[a[p], a[i]] = [a[i], a[p]]
      i = p
    }
  }
  pop(): [number, number] {
    const a = this.a
    const top = a[0]
    const last = a.pop()!
    if (a.length) {
      a[0] = last
      let i = 0
      for (;;) {
        let m = i
        const x = 2 * i + 1
        const y = x + 1
        if (x < a.length && a[x][0] < a[m][0]) m = x
        if (y < a.length && a[y][0] < a[m][0]) m = y
        if (m === i) break
        ;[a[m], a[i]] = [a[i], a[m]]
        i = m
      }
    }
    return top
  }
  get size() {
    return this.a.length
  }
}

interface PathEdge {
  u: number
  v: number
  i: number
  c: number
}

/** Douglas-Peucker simplification (eps in metres). */
function rdp(p: [number, number][], eps: number): [number, number][] {
  if (p.length < 3) return p
  const a = p[0]
  const b = p[p.length - 1]
  const ky = 111320
  const kx = 111320 * Math.cos((a[0] * Math.PI) / 180)
  const ax = a[1] * kx
  const ay = a[0] * ky
  const dx = b[1] * kx - ax
  const dy = b[0] * ky - ay
  const L2 = dx * dx + dy * dy
  const dist = (q: [number, number]) => {
    const px = q[1] * kx
    const py = q[0] * ky
    if (!L2) return Math.hypot(px - ax, py - ay)
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2))
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
  }
  let m = 1
  let md = -1
  for (let i = 1; i < p.length - 1; i++) {
    const d = dist(p[i])
    if (d > md) {
      md = d
      m = i
    }
  }
  if (md > eps) return rdp(p.slice(0, m + 1), eps).slice(0, -1).concat(rdp(p.slice(m), eps))
  return [a, b]
}

export const LEVELS: Level[] = [
  {k: 'blue', max: 1, name: 'קל: ירוק וכחול'},
  {k: 'red', max: 2, name: 'בינוני: עד אדום'},
  {k: 'black', max: 3, name: 'קשה: כולל שחור'},
]

export class Router {
  private adj: [number, number, number][][]
  readonly G: Graph

  constructor(G: Graph) {
    this.G = G
    this.adj = Array.from({length: G.n.length}, () => [])
    G.e.forEach((e) => this.adj[e[0]].push([e[1], e[2] / 10, e[3]]))
  }

  static async load(url = '/data/graph.json'): Promise<Router> {
    const r = await fetch(url)
    if (!r.ok) throw new Error('graph')
    return new Router((await r.json()) as Graph)
  }

  /** Named lifts with the graph node of their top station. */
  lifts(): {i: number; type: string; name: string; top: number}[] {
    return this.G.f
      .map((f, i) => ({i, kind: f[0], type: String(f[1]), name: f[2], top: f[4] ?? -1}))
      .filter((f) => f.kind === 0 && f.name && f.name !== '?')
  }

  /** Nearest graph node within maxM metres, or -1. */
  nearest(lat: number, lon: number, maxM: number): number {
    let best = -1
    let bd = 1e9
    this.G.n.forEach((p, i) => {
      const d = hav([lat, lon], p)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return bd <= maxM ? best : -1
  }

  /** Name and kind of a piste or lift touching a node, used to describe where someone is. */
  featureAt(node: number): {kind: 'lift' | 'piste'; name: string; d?: Difficulty} | null {
    const {e, f} = this.G
    const edge = e.find((x) => (x[0] === node || x[1] === node) && x[3] >= 0 && f[x[3]][2] && f[x[3]][2] !== '?')
    if (!edge) return null
    const ft = f[edge[3]]
    return ft[0] === 0 ? {kind: 'lift', name: ft[2]} : {kind: 'piste', name: ft[2], d: DL[ft[1] as number] as Difficulty}
  }

  private dij(src: number, dst: number, maxDif: number) {
    const {G, adj} = this
    const n = G.n.length
    const dist = new Float64Array(n).fill(1e18)
    const pu = new Int32Array(n).fill(-1)
    const pi = new Int32Array(n).fill(-2)
    const pc = new Float64Array(n)
    dist[src] = 0
    const q = new Heap()
    q.push(0, src)
    while (q.size) {
      const [d, u] = q.pop()
      if (u === dst) break
      if (d > dist[u]) continue
      for (const [v, c, i] of adj[u]) {
        if (i >= 0) {
          const f = G.f[i]
          if (f[0] === 1 && (f[1] as number) > maxDif) continue
        }
        const lift = i >= 0 && G.f[i][0] === 0
        const extra = lift && (pu[u] === -1 || pi[u] !== i) ? 90 : 0 // boarding penalty
        const nd = d + c + extra
        if (nd < dist[v]) {
          dist[v] = nd
          pu[v] = u
          pi[v] = i
          pc[v] = c
          q.push(nd, v)
        }
      }
    }
    if (dist[dst] >= 1e17) return null
    const path: PathEdge[] = []
    let x = dst
    while (x !== src) {
      path.push({u: pu[x], v: x, i: pi[x], c: pc[x]})
      x = pu[x]
    }
    path.reverse()
    return {cost: dist[dst], path}
  }

  /** Route through the given node indices, never using pistes harder than maxDif (1 blue, 2 red, 3 black). */
  build(stops: number[], maxDif: number, label: string, time: string): Segment | null {
    let path: PathEdge[] = []
    let tot = 0
    for (let k = 0; k < stops.length - 1; k++) {
      const r = this.dij(stops[k], stops[k + 1], maxDif)
      if (!r) return null
      tot += r.cost
      path = path.concat(r.path)
    }
    if (!path.length) return null
    const {n: N, f: F} = this.G
    type Acc = Step & {i: number}
    const steps: Acc[] = []
    const coords: [number, number][] = [N[path[0].u]]
    for (const {u, v, i, c} of path) {
      coords.push(N[v])
      const f = i >= 0 ? F[i] : null
      const d = hav(N[u], N[v])
      if (!f) {
        if (steps.length) steps[steps.length - 1].len += d
        continue
      }
      const nm = f[2]
      if (f[0] === 0) {
        const l = steps[steps.length - 1]
        if (l && l.i === i) {
          l.len += d
          l.min += c / 60
        } else steps.push({i, t: 'lift', name: nm, type: f[1] as string, len: d, min: c / 60})
      } else {
        const dl = DL[f[1] as number] as Difficulty
        const l = steps[steps.length - 1]
        if (l && l.t === 'piste' && (l.name === nm || nm === '')) {
          l.len += d
          l.min += c / 60
          if (dl === 'k' || (dl === 'r' && 'gb'.includes(l.d!))) l.d = dl
        } else if (nm === '' && l && d < 300) {
          l.len += d
          l.min += c / 60
        } else steps.push({i, t: 'piste', name: nm || 'מעבר', d: dl, len: d, min: c / 60})
      }
    }
    const out: Acc[] = []
    for (const s of steps) {
      const l = out[out.length - 1]
      if (l && l.t === 'piste' && s.t === 'piste' && l.name === s.name) {
        l.len += s.len
        l.min += s.min
      } else out.push(s)
    }
    const ski = out.filter((s) => s.t === 'piste').reduce((a, s) => a + s.len, 0) / 1000
    const pl = coords.map((p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5] as [number, number])
    return {
      label,
      time,
      min: Math.round(tot / 60),
      ski_km: Math.round(ski * 10) / 10,
      lifts: out.filter((s) => s.t === 'lift').length,
      steps: out.map((s) => ({
        t: s.t,
        name: s.name,
        type: s.type ?? null,
        d: s.d ?? null,
        len: Math.round(s.len),
        min: Math.round(s.min * 10) / 10,
      })),
      coords: rdp(pl, 4),
    }
  }

  /** Up to three alternatives by difficulty ceiling, de-duplicated. */
  alternatives(stops: number[], label: string, time: string): Alternative[] {
    const seen = new Set<string>()
    const res: Alternative[] = []
    for (const level of LEVELS) {
      const seg = this.build(stops, level.max, label, time)
      if (!seg) {
        res.push({level, seg: null})
        continue
      }
      const sig = seg.steps.map((x) => x.name).join('|')
      if (seen.has(sig)) {
        res.push({level, seg: null, same: true})
        continue
      }
      seen.add(sig)
      res.push({level, seg})
    }
    return res
  }
}
