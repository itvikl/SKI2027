/**
 * The trip assistant: fixed questions and keyword matching, no AI.
 * Answers are pulled from the plan, the weather and friends' live locations.
 * Pure logic with injected data, so it can be unit-tested without a browser or Firebase.
 *
 * Replies are HTML strings. Every dynamic value goes through esc(), so rendering them with
 * dangerouslySetInnerHTML is safe as long as that rule is kept when adding new intents.
 */
import type {Checks, Day, Expense, LatLon, Loc, Me, PackCat, Person, Poi, Poll, Slot, Votes} from './types'
import {ago, bearing, dirName, fmtDist, hav, mapsNav, mapsPlace} from './geo'
import {DIFF_NAME, type Router} from './router'
import {balances, settle} from './split'
import {esc, norm, pad} from './text'
import {advice, isShabbat, parisDate, phase, tripDay, weatherInfo, type WeatherData} from './wx'
import {itemKey, PACK_DEFAULT} from './pack'

export interface SkipPub {
  name: string
  days?: Record<string, {rk?: number; rn?: number; v?: number; mx?: number}>
}

export interface EngineState {
  days: Record<number, Day>
  people: Person[]
  loc: Record<string, Loc>
  me: Me | null
  pack: PackCat[] | null
  checks: Checks | null
  exps: Expense[]
  polls: Poll[]
  votes: Votes[]
}

export interface EngineDeps {
  state(): EngineState
  now(): number
  weather(): Promise<WeatherData>
  poi(): Promise<Poi[]>
  skipub(): Promise<SkipPub[]>
  router(): Promise<Router>
  myPos(): Promise<LatLon | null>
}

export type Reply = {kind: 'html'; html: string} | {kind: 'live'; render: () => Promise<string>} | null

type Pred = (s: Slot) => boolean
interface Intent {
  re: RegExp
  run(q: string): Promise<string | Reply> | string | Reply
}
interface DayPick {
  n: number | null
  explicit?: boolean
  rel?: boolean
  out?: boolean
  notStarted?: boolean
}

const html = (h: string): Reply => ({kind: 'html', html: h})
const GOT = (ts: Loc['ts']): number => (typeof ts === 'number' ? ts : ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0)
const row = (h: string | number, x: string) => `<div class="as-row"><b>${esc(h)}</b> ${esc(x)}</div>`
const dtitle = (d: Day) => `יום ${d.w} ${d.n}.1 · ${d.t}`

const NEED_LOGIN = 'כדי לראות מיקום חברים צריך להיכנס באזור האישי (עם האימייל שהאדמין רשם). <a class="as-btn" href="/me">לאזור האישי</a>'
const WD: Record<string, number> = {ראשון: 10, שני: 11, שלישי: 12, רביעי: 13, שישי: 8, שבת: 9}
const ROUTE_RE = /איך מגיעים|איך אני מגיע|איך מגיע|איך להגיע|לנווט|נווט|ניווט|להגיע אל|להגיע ל|מסלול אל|דרך אל|כיוון/
const WHERE_RE = /איפה|מיקום|נמצא|נמצאת|עכשיו|כרגע|מרחק|קרוב|רחוק/

const hourOf = (h: string): number | null => {
  const m = String(h).match(/^(\d{1,2}):(\d\d)/)
  if (m) return +m[1] + +m[2] / 60
  return ({בוקר: 8, בדרך: 10, צהריים: 13, ערב: 20} as Record<string, number>)[h] ?? null
}
const LUNCH = /צהריים|צהרים|צוהריים|צוהרים|צריף|קידוש/
const lunchPred: Pred = (s) => LUNCH.test(s[1]) || LUNCH.test(s[0])
const dinnerPred: Pred = (s) => {
  const h = hourOf(s[0])
  return /ארוחת ערב|ארוחה|סעודה|סעודת|ראקלט|פונדו|טוסט/.test(s[1]) && (h == null ? s[0] === 'ערב' : h >= 17)
}
const barPred: Pred = (s) => /ברים|(?:^| )בר(?: |$)|מועדון|אפרס|פאב|לילה/.test(s[1]) && (hourOf(s[0]) ?? 0) >= 17

export function createEngine(deps: EngineDeps) {
  const S = () => deps.state()
  const dayList = () => Object.values(S().days).sort((a, b) => a.n - b.n)
  const day = (n: number) => S().days[n]
  const personName = (pid: string, l?: Loc) => {
    const p = S().people.find((x) => x.id === pid)
    return p ? p.k || p.n : l?.name || 'חבר'
  }

  /* ---------- people and days ---------- */
  function findPerson(q: string): Person | null {
    const words = q.split(' ')
    const hit = (w: string, n: string) =>
      w === n || (w.length > n.length && w.length <= n.length + 2 && w.endsWith(n) && /^[בלהומשכ]+$/.test(w.slice(0, w.length - n.length)))
    for (const p of S().people) {
      const names = [p.k, p.n, ...String(p.n || '').split(' ')].map((x) => norm(String(x || ''))).filter((x) => x.length >= 2)
      if (names.some((n) => (n.includes(' ') ? q.includes(n) : words.some((w) => hit(w, n))))) return p
    }
    return null
  }

  function pickDay(q: string): DayPick {
    const now = deps.now()
    const t = tripDay(now)
    const ph = phase(now)
    let rel = 0
    let hasRel = false
    if (/מחרתיים/.test(q)) {
      rel = 2
      hasRel = true
    } else if (/מחר/.test(q)) {
      rel = 1
      hasRel = true
    } else if (/אתמול/.test(q)) {
      rel = -1
      hasRel = true
    } else if (/היום|עכשיו|כרגע|הערב|הבוקר/.test(q)) hasRel = true
    const m = q.match(/(?:ב-?|יום |ה-?)(1[0-4]|[7-9])(?!\d)/) || q.match(/(?:^| )(1[0-4]|[7-9]) (?:1(?: |$)|בינואר|ינואר)/)
    if (m) return {n: +m[1], explicit: true}
    for (const k of Object.keys(WD)) {
      if (
        new RegExp('(?:^| |ב|ל|מ)' + k + '(?: |$)').test(q) &&
        !/אחרי שבת|מוצאי שבת|צאת שבת|כניסת שבת|לפני שבת|זמני שבת|שבת נכנסת|שבת יוצאת/.test(q)
      )
        return {n: WD[k], explicit: true}
    }
    if (/חמישי/.test(q)) return {n: /אחרון|הביתה|חזרה|חוזרים|טסים/.test(q) ? 14 : 7, explicit: true}
    if (hasRel) {
      if (ph === 'during' && t != null) {
        const n = t + rel
        return day(n) ? {n, explicit: false, rel: true} : {n: null, out: true}
      }
      return {n: null, rel: true, notStarted: ph === 'before'}
    }
    return {n: null}
  }

  /* ---------- answer builders ---------- */
  const slotsRows = (d: Day, pred: Pred) => d.slots.filter(pred).map((s) => row(s[0], s[1])).join('')
  function dayCard(d: Day, pred?: Pred, title?: string) {
    const rows = slotsRows(d, pred ?? (() => true))
    return `<b>${esc(title || dtitle(d))}</b>${rows || '<small>אין שורות מתאימות בתוכנית של היום הזה.</small>'}`
  }
  const dayHint = (p: DayPick) =>
    p.out ? 'היום הזה לא בתוכנית הטיול (7–14 בינואר).' : p.notStarted ? 'הטיול עוד לא התחיל. הנה כל הימים:' : ''

  function byDays(q: string, pred: Pred, none: string) {
    const p = pickDay(q)
    if (p.n) return dayCard(day(p.n), pred)
    if (p.out) return esc(dayHint(p))
    const all = dayList()
      .map((d) => {
        const r = slotsRows(d, pred)
        return r ? `<div style="margin-top:8px"><b>${esc(dtitle(d))}</b>${r}</div>` : ''
      })
      .join('')
    return all || none
  }

  /* ---------- location ---------- */
  async function describeWhere(l: Loc): Promise<string[]> {
    const out: string[] = []
    const anchors: [number, number, string][] = [
      [45.30004, 6.57844, 'Les Balcons de Val Thorens'],
      [45.32258, 6.53605, 'Le Jetay'],
    ]
    for (const a of anchors) {
      const d = hav(l, {lat: a[0], lon: a[1]})
      if (d < 400) out.push(`ליד ${a[2]} (${fmtDist(d)})`)
    }
    try {
      const r = await deps.router()
      const n = r.nearest(l.lat, l.lon, 200)
      const f = n >= 0 ? r.featureAt(n) : null
      if (f) out.unshift(f.kind === 'lift' ? `ליד/על המעלית ${f.name}` : `על הפיסטה ${DIFF_NAME[f.d!] ?? ''} ${f.name}`)
    } catch {
      /* the graph is optional */
    }
    if (l.alt != null && !isNaN(l.alt)) out.push(`גובה ~${Math.round(l.alt)} מ׳`)
    return out
  }

  const noShare = (p: Person) => `${esc(personName(p.id))} לא משתף מיקום כרגע. כדי שיראו אותו, הוא צריך להפעיל "שיתוף מיקום" באזור האישי ולהשאיר את הדף פתוח.`

  async function whereHtml(p: Person): Promise<string> {
    const l = S().loc[p.id]
    if (!l) return noShare(p)
    const me = await deps.myPos()
    const age = deps.now() - GOT(l.ts)
    let h = `<b>📍 ${esc(personName(p.id))}</b>${l.sos ? ' <b style="color:#ff6b5e">🆘 SOS</b>' : ''}<br>עודכן ${ago(GOT(l.ts), deps.now())}${age > 20 * 60e3 ? ' <b style="color:#ff8d84">(ישן, ייתכן שכבר זז)</b>' : ''}`
    const w = await describeWhere(l)
    if (w.length) h += '<br>' + w.map(esc).join(' · ')
    if (me) h += `<br>מרחק ממך: <b>${fmtDist(hav(me, l))}</b> ${dirName(bearing(me, l))}`
    h += `<br><a class="as-btn" href="${mapsPlace(l)}" target="_blank" rel="noopener">פתח במפות</a><a class="as-btn" href="${mapsNav(l)}" target="_blank" rel="noopener">נווט בהליכה</a><button class="as-btn" data-route="${esc(p.id)}">איך מגיעים בסקי</button>`
    return h
  }

  const LIFT_ICON: Record<string, string> = {gondola: '🚠', cable_car: '🚡', chair_lift: '💺', platter: '⛷️', drag_lift: '⛷️', mixed_lift: '💺'}

  async function routeHtml(p: Person): Promise<string> {
    const l = S().loc[p.id]
    if (!l) return noShare(p)
    const me = await deps.myPos()
    if (!me) return 'אני צריך את המיקום שלך כדי לחשב מסלול. אשרו גישה למיקום בדפדפן ונסו שוב.'
    const nm = personName(p.id)
    const d = hav(me, l)
    const age = deps.now() - GOT(l.ts)
    let h = `<b>🧭 המסלול אל ${esc(nm)}</b><br>מרחק בקו אווירי: <b>${fmtDist(d)}</b> ${dirName(bearing(me, l))} · מיקומו עודכן ${ago(GOT(l.ts), deps.now())}`
    if (age > 20 * 60e3) h += '<br><b style="color:#ff8d84">המיקום שלו ישן, כדאי לבדוק איתו בווטסאפ.</b>'
    try {
      const r = await deps.router()
      const a = r.nearest(me.lat, me.lon, 450)
      const b = r.nearest(l.lat, l.lon, 450)
      if (a < 0 || b < 0) throw new Error('off')
      if (a === b || d < 120) return h + '<br>אתם כמעט באותה נקודה. הוא ממש לידך 🙂'
      const ok = r.alternatives([a, b], 'אל ' + nm, '').filter((x) => x.seg)
      if (!ok.length) throw new Error('none')
      const f = ok[0]
      const s = f.seg!
      h += `<br>⏱ כ-<b>${s.min}</b> דק׳ · ⛷ ${s.ski_km} ק״מ סקי · 🚠 ${s.lifts} מעליות <small>(${esc(f.level.name)})</small>`
      h += s.steps
        .map((x) =>
          x.t === 'lift'
            ? row('🚠', `${LIFT_ICON[x.type ?? ''] ?? ''} מעלית ${x.name}, עולים (${Math.max(1, Math.round(x.min))} דק׳)`)
            : row('⛷️', `פיסטה ${DIFF_NAME[x.d!]} ${x.name} (${(x.len / 1000).toFixed(1)} ק״מ)`),
        )
        .join('')
      if (ok.length > 1) h += '<small>יש גם חלופה ברמת קושי אחרת.</small>'
      h += '<small>המסלול מחושב מהנקודה הקרובה ביותר לכל אחד מכם על הפיסטות והמעליות. הוא לא כולל הליכה, ולא בודק אילו מעליות פתוחות כרגע.</small>'
    } catch {
      h += '<br>לא מצאתי מסלול סקי שמחבר ביניכם (אחד מכם כנראה בכפר, במבנה או מחוץ למסלולים). אפשר ללכת ברגל:'
    }
    return h + `<br><a class="as-btn" href="${mapsNav(l)}" target="_blank" rel="noopener">נווט בהליכה בגוגל מפות</a>`
  }

  /* ---------- intents ---------- */
  const INTENTS: Intent[] = [
    {
      re: /חירום|sos|עזרה|הצלה|פציעה|נפצעתי|נפצע|תאונה|אמבולנס|מד"?א|פצוע|ביטוח|הצלבה/,
      run: () =>
        `<b>🆘 חירום בהר</b>${row('112', 'חירום אירופי, עובד מכל סלולרי גם בלי כרטיס של המפעיל המקומי')}${row('15', 'SAMU, שירות רפואי דחוף בצרפת')}${row('18', 'כבאים והצלה (Pompiers)')}<small>בהר, הדרך הכי מהירה היא לעצור גולש אחר, או להודיע לצוות מעלית. בטלפון חייגו 112 וציינו שם פיסטה או מעלית. לפני הטיול בדקו שהביטוח מכסה סקי והצלה במסוק. ובאזור האישי יש כפתור SOS לשיתוף מיקום עם הקבוצה.</small>`,
    },
    {
      re: /איפה כולם|איפה החבר|איפה הקבוצה|מי איפה|מיקום חברים|מיקום של כולם|איפה כל/,
      run: () => {
        if (isShabbat(deps.now())) return '🕯️ שבת: אין שיתוף מיקום.'
        const s = S()
        if (!s.me) return NEED_LOGIN
        const me = s.me
        if (!s.people.some((p) => s.loc[p.id] && p.id !== me.pid))
          return 'אף אחד לא משתף מיקום כרגע. כל אחד צריך להפעיל "שיתוף מיקום" באזור האישי.'
        return {
          kind: 'live',
          render: async () => {
            const pos = await deps.myPos()
            const rows = await Promise.all(
              S().people
                .filter((p) => p.id !== me.pid)
                .map(async (p) => {
                  const l = S().loc[p.id]
                  if (!l) return row(personName(p.id), 'לא משתף מיקום')
                  const w = (await describeWhere(l))[0] ?? ''
                  return row(
                    personName(p.id),
                    (l.sos ? '🆘 ' : '') + ago(GOT(l.ts), deps.now()) + (pos ? ` · ${fmtDist(hav(pos, l))} ${dirName(bearing(pos, l))}` : '') + (w ? ' · ' + w : ''),
                  )
                }),
            )
            return '<b>📍 איפה כולם</b>' + rows.join('')
          },
        } satisfies Reply
      },
    },
    {
      re: /זמני שבת|מתי נכנסת שבת|מתי יוצאת שבת|הדלקת נרות|צאת שבת|הבדלה|כניסת שבת|מתי שבת|שבת נכנסת|שבת יוצאת/,
      run: () => {
        const d = Date.parse('2027-01-08T15:50:00Z') - deps.now()
        let h = '<b>🕯️ זמני שבת בואל טורנס</b>' + row('16:50', 'הדלקת נרות, שישי 8.1') + row('18:00', 'צאת שבת, שבת 9.1')
        if (d > 0) {
          const dd = Math.floor(d / 864e5)
          const hh = Math.floor((d % 864e5) / 36e5)
          const mm = Math.floor((d % 36e5) / 6e4)
          h += `<small>עד הדלקת נרות: ${dd ? dd + ' ימים, ' : ''}${hh} שעות ו-${mm} דקות.</small>`
        }
        return h + '<small>לפי Hebcal. ההרים חוסמים את האופק, ולכן כדאי לשאול את הרב.</small>'
      },
    },
    {
      re: /(?:^| )[בלה]?(?:מזג|תחזית|שלג|גשם|קר|חם|רוח|שמש|טמפרטורה|מעונן|ערפל|מעלות)(?: |$)/,
      run: async (q) => {
        const p = pickDay(q)
        const now = deps.now()
        const date = p.n ? '2027-01-' + pad(p.n) : parisDate(now + (/מחרתיים/.test(q) ? 2 : /מחר/.test(q) ? 1 : 0) * 864e5)
        let data: WeatherData
        try {
          data = await deps.weather()
        } catch {
          return 'לא הצלחתי לטעון תחזית כרגע.'
        }
        const keys = Object.keys(data)
        const RATE_COLOR = {great: '#35c27a', ok: '#ffd000', rough: '#ff6b5e'}
        const card = (w: WeatherData[string], n: number | null) => {
          const [ic, nm] = weatherInfo(w.code)
          const a = advice(w, n)
          return `<b>${ic} ${esc(nm)}</b> <span class="as-rate" style="background:${RATE_COLOR[a.rate]}">${a.label}</span><br>${Math.round(w.max)}° / ${Math.round(w.min)}° · ❄ ${w.snow.toFixed(0)} ס״מ חדשים${w.depth != null ? ' · מצע ~' + w.depth + ' ס״מ' : ''} · רוח ${Math.round(w.wind)} (נשיפות ${Math.round(w.gust)}) קמ״ש${a.tips.map((t) => `<div class="as-tip">${esc(t)}</div>`).join('')}`
        }
        if (p.n) {
          const w = data['2027-01-' + pad(p.n)]
          const last = keys[keys.length - 1]
          if (!w) return `התחזית ליום ${day(p.n).w} ${p.n}.1 עוד לא זמינה. היא מגיעה עד 16 יום קדימה, והיום האחרון כרגע הוא ${last.slice(8)}.${last.slice(5, 7)}.`
          return `<b>${esc(dtitle(day(p.n)))}</b><br>${card(w, p.n)}`
        }
        const w = data[date]
        if (!w) return 'אין תחזית לתאריך הזה.'
        const tn = +date.slice(8)
        const trip = date.startsWith('2027-01') && day(tn) ? tn : null
        let h = `<b>${date.slice(8)}.${date.slice(5, 7)}</b><br>${card(w, trip)}`
        if (phase(now) === 'before') {
          const td = keys.filter((k) => k >= '2027-01-07' && k <= '2027-01-14')
          h += td.length
            ? `<small>ימי הטיול שכבר בתחזית: ${td.map((k) => +k.slice(8) + '.1').join(', ')}. שאלו למשל "מה מזג האוויר ב-8".</small>`
            : '<small>ימי הטיול עוד לא נכנסו לטווח התחזית (16 יום).</small>'
        }
        return h
      },
    },
    {
      re: /מתי קמים|מתעוררים|ארוחת בוקר|מתי יוצאים|מתי מתחילים|שעת יציאה|מתי גולשים|מתי הולכים|שעת התעוררות|(?:^| )ב?בוקר/,
      run: (q) => {
        const p = pickDay(q)
        if (p.n) {
          const d = day(p.n)
          return dayCard(d, (s) => d.slots.indexOf(s) < 2, 'בוקר ב' + dtitle(d)) + '<small>בדרך כלל ישנים עד 11. רק בימי נסיעה, שבת וחזרה הביתה קמים מוקדם.</small>'
        }
        if (p.out) return esc(dayHint(p))
        return '<b>⏰ הקמה והיציאה להר</b>' + dayList().map((d) => row(d.n + '.1', d.slots[0] ? d.slots[0][0] + ' · ' + d.slots[0][1] : '')).join('') + '<small>בדרך כלל ישנים עד 11. אפשר לשאול למשל "מתי קמים מחר".</small>'
      },
    },
    {
      re: /ארוחת ערב|לאכול בערב|אוכלים בערב|מה אוכלים בערב|לארוחת ערב|סעודה|סעודת|ראקלט|פונדו|ארוחה חגיגית/,
      run: (q) => byDays(q, dinnerPred, 'לא מצאתי ארוחת ערב בתוכנית.'),
    },
    {
      re: /צהריים|צהרים|צוהריים|לאכול|אוכלים|(?:^| )אוכל(?: |$)|מסעדה|כשר|כשרות|רעב/,
      run: (q) => byDays(q, lunchPred, 'לא מצאתי ארוחת צהריים בתוכנית.') + '<small>מי שמקפיד על כשרות מביא אוכל או מזמין מראש, כמו שכתוב בתוכנית.</small>',
    },
    {
      re: /(?:^| )בר(?: |$)|ברים|מועדון|פאב|לילה|לצאת|יוצאים|אפרס|folie|פולי/,
      run: async (q) => {
        const p = pickDay(q)
        if (p.n === 8 || (p.n === 9 && /לילה|שבת/.test(q) && isShabbat(deps.now())))
          return '🕯️ בליל שבת (שישי 8.1) ובשבת עד 18:00 אין יציאות. חיי הלילה חוזרים במוצאי שבת.'
        const poi = await deps.poi().catch(() => [] as Poi[])
        const area = p.n === 7 ? 'men' : 'vt'
        const arr = poi.filter((x) => x.a === area && x.k !== 'fd').slice(0, 8)
        const ICON: Record<string, string> = {club: '🎧', pub: '🍺', bar: '🍸'}
        let h = p.n
          ? dayCard(day(p.n), barPred, 'ערב ב' + dtitle(day(p.n)))
          : '<b>🍺 חיי לילה</b>' + dayList().filter((d) => d.slots.some(barPred)).map((d) => row(d.n + '.1', d.slots.filter(barPred).map((s) => s[0] + ' ' + s[1]).join(' · '))).join('')
        h += `<br><b>${p.n === 7 ? 'Les Menuires' : 'Val Thorens'}</b>` + arr.map((x) => row(ICON[x.k] ?? '', x.n + (x.h ? ' · ' + x.h : ' · שעות לא ידועות'))).join('')
        return h + '<small>לפי OpenStreetMap. כשרות וסוגי משקאות צריך לבדוק מול כל מקום. בדף הראשי יש מפה עם כולם.</small>'
      },
    },
    {
      re: /מעלית|מעליות|רכבל|גונדולה|נסגר|מעלית אחרונה|סגירה/,
      run: () => {
        const rows = dayList()
          .map((d) => {
            const s = d.slots.filter((x) => /נסגרות|המעלית האחרונה/.test(x[1]))
            return s.length ? row(d.n + '.1', s.map((x) => x[0] + ' · ' + x[1]).join(' · ')) : ''
          })
          .join('')
        return `<b>🚠 סגירת המעליות</b><br>לפי התוכנית, המעליות נסגרות בערך ב-16:30, ולכן חייבים לחזור לעמק שלנו לפני.${rows}<small>מצב הפתיחה בזמן אמת של המעליות אינו אצלי. בודקים אותו באתרים הרשמיים: <a href="https://www.valthorens.com" target="_blank" rel="noopener">valthorens.com</a> · <a href="https://www.les3vallees.com" target="_blank" rel="noopener">les3vallees.com</a></small>`
      },
    },
    {
      re: /ישנים|לינה|מלון|דירה|כתובת|צ.?ק ?אין|צ.?ק ?אאוט|jetay|balcons|בלקונס|ז.?טה|אירוח/,
      run: (q) => {
        const now = deps.now()
        const t = tripDay(now)
        let w: 'j' | 'b' | null = /jetay|ז.?טה/.test(q) ? 'j' : /balcons|בלקונס/.test(q) ? 'b' : null
        if (!w && t != null) {
          const hour = +new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Paris', hour: '2-digit', hour12: false}).format(new Date(now))
          w = t < 9 || (t === 9 && hour < 19) ? 'j' : 'b'
        }
        const J = row('🏨 Le Jetay', 'Rue des Oiseaux, Les Fontanettes, Les Menuires. חמישי 7.1 עד מוצאי שבת. הרכבלים הקרובים (Roc 1, Menuires, Pointe de la Masse) במרחק 230 עד 470 מ׳.')
        const B = row('🏨 Les Balcons de Val Thorens ★4', '321 Rue des Balcons, 73440 Val Thorens. ממוצאי שבת 9.1 עד חמישי 14.1. קבלה 24 שעות, שאטל חינם, צ׳ק-אין מ-17:00 וצ׳ק-אאוט עד 10:00.')
        return '<b>איפה ישנים</b>' + (w === 'j' ? J : w === 'b' ? B : J + B) + (w ? '' : '<small>במוצאי שבת עוברים בין המקומות.</small>')
      },
    },
    {
      re: /ליון|טיסה|שדה תעופה|נחיתה|איך מגיעים לואל|נסיעה|הסעה|(?:^| )רכב(?: |$)|לנחות/,
      run: () => {
        const sl = (n: number, re: RegExp) =>
          day(n).slots.filter((x) => re.test(x[1]) || re.test(x[0])).map((x) => row(n + '.1 · ' + x[0], x[1])).join('')
        return '<b>✈️ טיסות ונסיעות</b>' + sl(7, /ליון|נסיעה|נחיתה|הסעה/) + sl(14, /נסיעה|טיסה|ליון/) + '<small>ליון עד לה מנוויר כ-3 עד 3.5 שעות, והחזרה 3.5 עד 4 שעות, תלוי בפקקים.</small>'
      },
    },
    {
      re: /סקי ?פס|(?:^| )פס(?: |$)|שכירות ציוד|ציוד סקי|חנות|שיעור|esf|קסדה|מפולות/,
      run: () => {
        const rows = dayList()
          .map((d) => {
            const s = d.slots.filter((x) => /פס 3|סקי פס|ציוד סקי|חנות|מחזירים ציוד|ציוד/.test(x[1]))
            return s.length ? row(d.n + '.1 · ' + s[0][0], s[0][1]) : ''
          })
          .join('')
        return '<b>🎿 פס וציוד</b>' + rows + '<small>כדאי לקנות פס 3 עמקים מראש אונליין. קסדה חובה, ואם מישהו יורד מחוץ למסלולים, ציוד מפולות הוא תנאי להצטרפות.</small>'
      },
    },
    {
      re: /מה חסר|ארוז|לארוז|רשימת ציוד|מה לקחת|מה צריך להביא|מה להביא/,
      run: () => {
        const s = S()
        const cats = s.pack?.length ? s.pack : PACK_DEFAULT
        if (!s.me) return '<b>🎒 מה לוקחים</b>' + cats.map((c) => row(c.n, c.items.join(', '))).join('') + '<small>אחרי כניסה לאזור האישי אגיד לך בדיוק מה עוד חסר לך.</small>'
        const done = s.checks?.done ?? {}
        const ex = s.checks?.extra ?? []
        const by: Record<string, string[]> = {}
        cats.forEach((c) => c.items.filter((t) => !done[itemKey(t)]).forEach((t) => (by[c.n] ??= []).push(t)))
        const mex = ex.filter((x) => !x.d).map((x) => x.t)
        if (!Object.keys(by).length && !mex.length) return '🎉 הכול ארוז. מוכן לטיסה!'
        return '<b>🎒 מה עוד חסר לך</b>' + Object.keys(by).map((c) => row(c, by[c].join(', '))).join('') + (mex.length ? row('הדברים שלי', mex.join(', ')) : '') + '<small>מסמנים באזור האישי. שם יש גם המלצות לפי הפרופיל שלך ומזג האוויר.</small>'
      },
    },
    {
      re: /חייב|חובות|הוצאות|כסף|שילמתי|מגיע לי|לשלם|חלוקת|התחשבנות|קופה/,
      run: () => {
        const s = S()
        if (!s.me) return NEED_LOGIN
        const me = s.me
        if (!s.exps.length) return 'עוד לא נרשמו הוצאות. מוסיפים באזור האישי, בכרטיס "הוצאות משותפות".'
        const net = balances(s.exps)
        const set = settle(net)
        const nm = (pid: string) => {
          const p = s.people.find((x) => x.id === pid)
          return p ? p.k || p.n : '?'
        }
        const mine = net[me.pid] ?? 0
        const total = s.exps.reduce((a, e) => a + e.amt, 0)
        let h = `<b>💶 התחשבנות</b><br>סך ההוצאות: <b>${total.toFixed(2)} €</b><br>`
        h += Math.abs(mine) < 0.01 ? 'אתה מאוזן, לא חייב ולא מגיע לך כלום.' : mine > 0 ? `מגיעים לך <b>${mine.toFixed(2)} €</b>` : `אתה חייב <b>${(-mine).toFixed(2)} €</b>`
        return h + set.filter((x) => x.from === me.pid || x.to === me.pid).map((x) => row(x.from === me.pid ? 'לשלם' : 'לקבל', (x.from === me.pid ? nm(x.to) : nm(x.from)) + ' · ' + x.amt.toFixed(2) + ' €')).join('')
      },
    },
    {
      re: /הצבעה|הצבעות|סקר|לבחור|מצביעים|הצביע/,
      run: () => {
        const s = S()
        if (!s.me) return NEED_LOGIN
        const me = s.me
        const open = s.polls.filter((p) => !p.closed)
        if (!open.length) return 'אין הצבעות פתוחות. אפשר לפתוח באזור האישי.'
        return (
          '<b>🗳️ הצבעות פתוחות</b>' +
          open
            .map((p) => {
              const c = p.opts.map(() => 0)
              s.votes.forEach((v) => {
                const i = v.v?.[p.id]
                if (i != null && c[i] != null) c[i]++
              })
              const mine = s.votes.find((v) => v.uid === me.uid)?.v?.[p.id]
              const top = c.indexOf(Math.max(...c))
              return row(p.q, (Math.max(...c) ? `מוביל: ${p.opts[top]} (${c[top]})` : 'עוד אין קולות') + (mine == null ? ' · עוד לא הצבעת' : ' · הצבעת: ' + p.opts[mine]))
            })
            .join('') +
          '<small>מצביעים באזור האישי.</small>'
        )
      },
    },
    {
      re: /מי גולש|הכי הרבה|לוח|טבלה|מקום ראשון|מוביל|מנצח|שיא|מהירות|קמ"ש|קילומטרים|סיכום הטיול/,
      run: async () => {
        let docs: SkipPub[]
        try {
          docs = await deps.skipub()
        } catch {
          return 'לא הצלחתי לטעון את לוח הגלישה.'
        }
        const rows = docs
          .map((p) => {
            let km = 0
            let rn = 0
            let mx = 0
            Object.values(p.days ?? {}).forEach((d) => {
              km += d.rk || 0
              rn += d.rn || 0
              if ((d.mx ?? 0) > mx) mx = d.mx!
            })
            return {n: p.name, km, rn, mx}
          })
          .filter((r) => r.rn > 0)
          .sort((a, b) => b.km - a.km)
        if (!rows.length) return 'עוד אין נתוני גלישה. הם מתחילים להופיע כשרושמים באזור האישי.'
        const med = ['🥇', '🥈', '🥉']
        const fast = rows.slice().sort((a, b) => b.mx - a.mx)[0]
        return '<b>🏆 לוח הגלישה</b>' + rows.slice(0, 5).map((r, i) => row(med[i] ?? i + 1, `${r.n} · ${r.km.toFixed(1)} ק״מ · ${r.rn} ירידות`)).join('') + (fast.mx ? `<small>הכי מהיר: ${esc(fast.n)} עם ${fast.mx} קמ״ש.</small>` : '')
      },
    },
    {
      re: /כמה זמן|עד הטיול|ספירה|ימים לטיול|כמה ימים|נשאר/,
      run: () => {
        const now = deps.now()
        const d = Date.parse('2027-01-07T00:00:00+01:00') - now
        if (d <= 0) return phase(now) === 'during' ? 'הטיול כבר התחיל! 🎿' : 'הטיול כבר נגמר. מתכננים את השנה הבאה?'
        return `⏳ עד הטיול: <b>${Math.floor(d / 864e5)}</b> ימים, ${Math.floor((d % 864e5) / 36e5)} שעות ו-${Math.floor((d % 36e5) / 6e4)} דקות.`
      },
    },
    {
      re: /תוכנית|לוז|לו"ז|מה עושים|מה יש|מה מתוכנן|תכנון|מה היום|מה מחר|סדר יום|מה בתוכנית/,
      run: (q) => {
        const p = pickDay(q)
        if (p.n) {
          const d = day(p.n)
          return dayCard(d) + (d.m ? `<small>🎯 משימה: ${esc(d.m)}</small>` : '') + (d.notes ? `<small>הערה: ${esc(d.notes)}</small>` : '')
        }
        if (p.out) return esc(dayHint(p))
        return (p.notStarted ? esc(dayHint(p)) + '<br>' : '') + '<b>הימים בתוכנית</b>' + dayList().map((d) => row(d.n + '.1 ' + d.w, d.t)).join('') + '<small>שאלו למשל "מה התוכנית ביום שלישי" או "מה עושים ב-12".</small>'
      },
    },
  ]

  /** Free-text search over the plan when no intent matches. */
  function fallback(q: string): string {
    const stop = new Set(['מה', 'איך', 'מתי', 'איפה', 'האם', 'יש', 'את', 'של', 'על', 'עם', 'אל', 'זה', 'זאת', 'לי', 'לנו', 'אני', 'אנחנו', 'הוא', 'היא', 'כל', 'גם', 'או', 'אם', 'לא', 'כן', 'אבל', 'רק', 'כמה'])
    const toks = q.split(' ').map((w) => w.replace(/^[בלהוכמש]+(?=.{3,})/, '')).filter((w) => w.length >= 3 && !stop.has(w))
    const hits: {sc: number; html: string}[] = []
    dayList().forEach((d) => {
      const meta = norm([d.t, d.s, d.st, d.m, d.notes].join(' '))
      const ms = toks.filter((t) => meta.includes(t)).length
      if (ms) hits.push({sc: ms * 1.5, html: `<div class="as-row"><b>${esc(dtitle(d))}</b> ${esc(d.s)}</div>`})
      d.slots.forEach((s) => {
        const t = norm(s[0] + ' ' + s[1])
        const sc = toks.filter((w) => t.includes(w)).length
        if (sc) hits.push({sc, html: row(d.n + '.1 · ' + s[0], s[1])})
      })
    })
    hits.sort((a, b) => b.sc - a.sc)
    if (!hits.length) return 'לא הבנתי 🤔 אני עונה על שאלות על התוכנית, מזג אוויר, שבת, לינה, ברים, וגם איפה החברים (אחרי כניסה לאזור האישי). נסו אחת מהשאלות למטה.'
    return '<b>מצאתי בתוכנית:</b>' + hits.slice(0, 4).map((h) => h.html).join('')
  }

  /** Route to a person: used by the "how do I get there on skis" button as well as by free text. */
  function routeReply(personId: string): Reply {
    const p = S().people.find((x) => x.id === personId)
    return p ? {kind: 'live', render: () => routeHtml(p)} : null
  }

  async function answer(raw: string): Promise<Reply> {
    const q = norm(raw)
    const person = findPerson(q)
    if (person && (ROUTE_RE.test(q) || WHERE_RE.test(q) || !INTENTS.some((i) => i.re.test(q)))) {
      if (isShabbat(deps.now())) return html('🕯️ שבת: אין שיתוף מיקום, ולכן אין לי איפה לחפש.')
      const s = S()
      if (!s.me) return html(NEED_LOGIN)
      if (s.me.pid === person.id) return html('זה אתה 🙂 המיקום שלך נראה במפות של הטלפון.')
      return {kind: 'live', render: () => (ROUTE_RE.test(q) ? routeHtml(person) : whereHtml(person))}
    }
    for (const i of INTENTS) {
      if (i.re.test(q)) {
        const r = await i.run(q)
        return typeof r === 'string' ? html(r) : r
      }
    }
    return html(fallback(q))
  }

  return {answer, routeReply, isRouteQuestion: (raw: string) => ROUTE_RE.test(norm(raw))}
}
