import {describe, expect, it} from 'vitest'
import {segments, type TrackPoint} from '../gps'
import {summarize, toPublic, type SkiEntry} from '../ski'
import {shouldWrite} from '../locshare'
import {suggestions} from '../packing'
import {isPhoto} from '../avatar'

const run = (km: number, extra: Partial<SkiEntry> = {}): SkiEntry => ({t: 'run', km, ...extra})
const lift = (km: number): SkiEntry => ({t: 'lift', km})

describe('ski summary', () => {
  it('counts only runs as ski distance', () => {
    const s = summarize([run(2.5), run(1.5), lift(3), lift(2)])
    expect(s.rk).toBeCloseTo(4)
    expect(s.rn).toBe(2)
    expect(s.lk).toBeCloseTo(5)
    expect(s.ln).toBe(2)
    expect(s.top).toBe(2.5)
  })

  it('computes average speed over timed runs only', () => {
    const t0 = Date.parse('2027-01-08T10:00:00Z')
    const s = summarize([run(3, {a: t0, b: t0 + 360000}), run(1)])
    expect(s.av).toBeCloseTo(30) // 3 km in 6 minutes
    expect(s.first).toBe(t0)
    expect(s.last).toBe(t0 + 360000)
  })

  it('publishes totals without individual entries', () => {
    const pub = toPublic({'2027-01-08': [run(2, {v: 400, mx: 60.4}), lift(1)], '2027-01-09': []})
    expect(Object.keys(pub)).toEqual(['2027-01-08'])
    expect(pub['2027-01-08']).toMatchObject({rk: 2, rn: 1, v: 400, mx: 60, ln: 1})
    expect(JSON.stringify(pub)).not.toContain('"n"')
  })
})

describe('gps segments', () => {
  it('detects one run on a straight descent', () => {
    // 40 points, 30 m apart northwards, dropping 6 m each, 3 s apart => ~36 km/h
    const pts: TrackPoint[] = Array.from({length: 40}, (_, i) => ({lat: 45.3 + i * 0.00027, lon: 6.58, alt: 2500 - i * 6, ts: i * 3000}))
    const segs = segments(pts)
    expect(segs).toHaveLength(1)
    expect(segs[0].t).toBe('run')
    expect(segs[0].km).toBeGreaterThan(1)
    expect(segs[0].v).toBeGreaterThan(150)
  })

  it('ignores inaccurate points', () => {
    const pts: TrackPoint[] = Array.from({length: 40}, (_, i) => ({lat: 45.3 + i * 0.00027, lon: 6.58, alt: 2500 - i * 6, ts: i * 3000, acc: 80}))
    expect(segments(pts)).toEqual([])
  })
})

describe('location sharing throttle', () => {
  const here = {lat: 45.3, lon: 6.58}
  const near = {lat: 45.30001, lon: 6.58}
  const far = {lat: 45.301, lon: 6.58}
  it('writes the first fix', () => expect(shouldWrite({lastWriteAt: 0, lastPos: null, sosOn: false}, here, 1000)).toBe(true))
  it('skips small moves and quick updates', () => {
    expect(shouldWrite({lastWriteAt: 0, lastPos: here, sosOn: false}, near, 100e3)).toBe(false)
    expect(shouldWrite({lastWriteAt: 0, lastPos: here, sosOn: false}, far, 30e3)).toBe(false)
  })
  it('writes after 90 s and 30 m', () => expect(shouldWrite({lastWriteAt: 0, lastPos: here, sosOn: false}, far, 100e3)).toBe(true))
  it('sends a heartbeat every 5 minutes', () => expect(shouldWrite({lastWriteAt: 0, lastPos: here, sosOn: false}, near, 301e3)).toBe(true))
  it('writes every 30 s during an SOS', () => expect(shouldWrite({lastWriteAt: 0, lastPos: here, sosOn: true}, near, 31e3)).toBe(true))
})

describe('packing suggestions', () => {
  const prof = {lvl: 'beg', gear: 'rent', off: true} as const
  it('follows the profile', () => {
    const s = suggestions(prof, [], [], null)
    expect(s).toContain('שיעור סקי לשריין מראש (ESF)')
    expect(s).toContain('משדר מפולות')
    expect(s).not.toContain('תיק או כיסוי לציוד לטיסה')
  })
  it('does not repeat what is already packed', () => {
    const s = suggestions(prof, [{n: 'x', items: ['משדר מפולות']}], [{t: 'אתי מפולות'}], null)
    expect(s).not.toContain('משדר מפולות')
    expect(s).not.toContain('אתי מפולות')
  })
  it('adds cold-weather gear from the forecast', () => {
    const wx = {'2027-01-08': {date: '2027-01-08', code: 0, max: -5, min: -18, snow: 0, wind: 10, gust: 20, depth: null}}
    expect(suggestions({lvl: 'mid', gear: 'own', off: false}, [], [], wx)).toContain('מסכת פנים')
  })
})

describe('avatar', () => {
  it('accepts only jpeg data urls', () => {
    expect(isPhoto('data:image/jpeg;base64,/9j/4AAQ')).toBe(true)
    expect(isPhoto('javascript:alert(1)')).toBe(false)
    expect(isPhoto('data:image/jpeg;base64,abc");background:url(evil')).toBe(false)
    expect(isPhoto(undefined)).toBe(false)
  })
})
