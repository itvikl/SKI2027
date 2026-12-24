import {describe, expect, it} from 'vitest'
import {createEngine, type EngineDeps, type EngineState} from '../engine'
import {DAYS_DEFAULT} from '../plan'
import {strip} from '../text'
import type {Loc, Person} from '../types'

const days = Object.fromEntries(
  DAYS_DEFAULT.map((d) => [d.n, {...d, t: strip(d.t), s: strip(d.s), st: strip(d.st ?? ''), m: strip(d.m ?? ''), slots: d.slots.map(([a, b]) => [strip(a), strip(b)] as [string, string])}]),
)
const people: Person[] = [
  {id: 'p1', n: 'דני כהן', k: 'דני'},
  {id: 'p2', n: 'בועז לוי', k: 'בובו'},
]

const BEFORE = Date.parse('2026-12-24T12:00:00+01:00')
const DURING = Date.parse('2027-01-11T10:00:00+01:00') // trip day 11
const SHABBAT = Date.parse('2027-01-08T20:00:00+01:00')

function make(now: number, state: Partial<EngineState> = {}, extra: Partial<EngineDeps> = {}) {
  const base: EngineState = {days, people, loc: {}, me: null, pack: null, checks: null, exps: [], polls: [], votes: [], ...state}
  return createEngine({
    state: () => base,
    now: () => now,
    weather: async () => ({}),
    poi: async () => [],
    skipub: async () => [],
    router: async () => {
      throw new Error('no graph')
    },
    myPos: async () => ({lat: 45.3, lon: 6.58}),
    ...extra,
  })
}

const html = async (e: ReturnType<typeof make>, q: string) => {
  const r = await e.answer(q)
  if (r?.kind === 'html') return r.html
  if (r?.kind === 'live') return r.render()
  return ''
}

describe('plan questions', () => {
  it('finds lunch for an explicit day', async () => {
    const h = await html(make(BEFORE), 'איפה אוכלים צהריים ביום שלישי')
    expect(h).toContain('צהריים בהר')
    expect(h).not.toContain('Saint-Martin')
  })

  it('answers "today" from the real trip day', async () => {
    const h = await html(make(DURING), 'מה התוכנית היום')
    expect(h).toContain('מריבל ו-Courchevel')
  })

  it('resolves "tomorrow" relative to the trip day', async () => {
    const h = await html(make(DURING), 'איפה אוכלים צהריים מחר')
    expect(h).toContain('הקרחון והגבהים')
  })

  it('does not take "ארוחת ערב" for weather (רוח inside ארוחת)', async () => {
    const h = await html(make(BEFORE), 'איפה אוכלים ארוחת ערב ביום שני')
    expect(h).toContain('ראקלט')
  })

  it('does not put the ski slot in the airport answer', async () => {
    const h = await html(make(BEFORE), 'איך מגיעים מליון')
    expect(h).toContain('נחיתה בליון')
    expect(h).not.toContain('Roc 1')
  })

  it('refuses nightlife on Friday night', async () => {
    const h = await html(make(BEFORE), 'איפה יוצאים בלילה ביום שישי')
    expect(h).toContain('אין יציאות')
  })

  it('falls back to searching the plan', async () => {
    const h = await html(make(BEFORE), 'משהו על קורשוול')
    expect(h).toContain('מצאתי בתוכנית')
    expect(h).toContain('Courchevel')
  })

  it('escapes dynamic values', async () => {
    const evil = {...days, 7: {...days[7], t: '<img src=x onerror=alert(1)>'}}
    const h = await html(make(BEFORE, {days: evil}), 'מה התוכנית ביום חמישי')
    expect(h).not.toContain('<img')
    expect(h).toContain('&lt;img')
  })
})

describe('location questions', () => {
  const loc: Record<string, Loc> = {
    p2: {pid: 'p2', name: 'בועז', lat: 45.3, lon: 6.59, alt: 2300, ts: DURING - 120000},
  }
  const me = {uid: 'u1', pid: 'p1', name: 'דני', email: 'd@x.co'}

  it('asks to sign in before showing a location', async () => {
    const h = await html(make(DURING), 'איפה בובו')
    expect(h).toContain('להיכנס באזור האישי')
  })

  it('finds a friend by nickname, with a Hebrew prefix', async () => {
    const h = await html(make(DURING, {me, loc}), 'איך מגיעים לבובו')
    expect(h).toContain('בובו')
    expect(h).toContain('מרחק בקו אווירי')
  })

  it('says so when the friend is not sharing', async () => {
    const h = await html(make(DURING, {me}), 'איפה בובו')
    expect(h).toContain('לא משתף מיקום')
  })

  it('never answers location questions during Shabbat', async () => {
    const h = await html(make(SHABBAT, {me, loc}), 'איפה בובו')
    expect(h).toContain('שבת')
    expect(h).not.toContain('מרחק')
  })

  it('does not mistake a short name inside a word for a person', async () => {
    const short: Person[] = [...people, {id: 'p3', n: 'גל', k: 'גל'}]
    const h = await html(make(BEFORE, {people: short, me}), 'מה התוכנית לגלישה ביום שלישי')
    expect(h).not.toContain('לא משתף')
    expect(h).toContain('הקרחון')
  })
})

describe('money', () => {
  it('reports what I owe', async () => {
    const me = {uid: 'u1', pid: 'p1', name: 'דני', email: 'd@x.co'}
    const exps = [{id: 'e1', uid: 'u2', by: 'p2', amt: 100, t: 'סופר', w: ['p1', 'p2'], ts: 1}]
    const h = await html(make(DURING, {me, exps}), 'כמה אני חייב')
    expect(h).toContain('אתה חייב')
    expect(h).toContain('50.00')
  })
})
