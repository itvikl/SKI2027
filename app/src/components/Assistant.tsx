import {ASK_EVENT} from '../lib/assistantBus'
import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent} from 'react'
import {fetchSkipub, useTrip} from '../data/TripContext'
import {createEngine, type Reply} from '../lib/engine'
import {Router} from '../lib/router'
import {isShabbat, loadWeather, phase} from '../lib/wx'
import type {LatLon, Poi} from '../lib/types'
import '../styles-assistant.css'

type NewMsg = {from: 'user'; text: string} | {from: 'bot'; html: string} | {from: 'bot'; live: () => Promise<string>}
type Msg = NewMsg & {id: number}

const CHIPS: [label: string, q: string][] = [
  ['🍽️ איפה אוכלים צהריים?', 'איפה אוכלים צהריים'],
  ['🌙 ארוחת ערב?', 'איפה אוכלים ארוחת ערב'],
  ['📅 מה התוכנית היום?', 'מה התוכנית היום'],
  ['⏰ מתי קמים מחר?', 'מתי קמים מחר'],
  ['🌤️ מה מזג האוויר?', 'מה מזג האוויר'],
  ['🕯️ מתי נכנסת שבת?', 'מתי נכנסת שבת'],
  ['🍺 ברים ומועדונים', 'איפה יוצאים בלילה'],
  ['🚠 מתי המעליות נסגרות?', 'מתי המעליות נסגרות'],
  ['🏨 איפה ישנים?', 'איפה ישנים'],
  ['🆘 מספרי חירום', 'מספרי חירום'],
]

let routerP: Promise<Router> | null = null
const loadRouter = () => (routerP ??= Router.load().catch((e) => ((routerP = null), Promise.reject(e))))
let poiP: Promise<Poi[]> | null = null
const loadPoi = () => (poiP ??= fetch('/data/poi.json').then((r) => r.json()))

function currentPosition(): Promise<LatLon | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({lat: p.coords.latitude, lon: p.coords.longitude}),
      () => resolve(null),
      {enableHighAccuracy: true, timeout: 9000, maximumAge: 15000},
    )
  })
}

export default function Assistant() {
  const trip = useTrip()
  const tripRef = useRef(trip)
  tripRef.current = trip

  const engine = useMemo(
    () =>
      createEngine({
        state: () => tripRef.current.state,
        now: () => Date.now(),
        weather: loadWeather,
        poi: loadPoi,
        skipub: fetchSkipub,
        router: loadRouter,
        myPos: async () => {
          const s = tripRef.current.state
          const mine = s.me && s.loc[s.me.pid]
          const ts = mine ? (typeof mine.ts === 'number' ? mine.ts : mine.ts.toMillis()) : 0
          if (mine && Date.now() - ts < 120e3) return {lat: mine.lat, lon: mine.lon}
          return currentPosition()
        },
      }),
    [],
  )

  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const nextId = useRef(1)
  const logRef = useRef<HTMLDivElement>(null)
  const greeted = useRef(false)

  const push = useCallback((m: NewMsg) => setMsgs((a) => [...a, {...m, id: nextId.current++}]), [])
  const pushReply = useCallback(
    (r: Reply) => {
      if (!r) return
      if (r.kind === 'html') push({from: 'bot', html: r.html})
      else push({from: 'bot', live: r.render})
    },
    [push],
  )

  const ask = useCallback(
    async (q: string) => {
      push({from: 'user', text: q})
      try {
        pushReply(await engine.answer(q))
      } catch {
        push({from: 'bot', html: 'משהו השתבש, נסו שוב.'})
      }
    },
    [engine, push, pushReply],
  )

  useEffect(() => {
    if (open && !greeted.current) {
      greeted.current = true
      const ph = phase()
      const days = Math.ceil((Date.parse('2027-01-07T00:00:00+01:00') - Date.now()) / 864e5)
      push({
        from: 'bot',
        html:
          'שלום! אני העוזר של הטיול. אני לא AI אמיתי: אני מכיר את התוכנית, מזג האוויר והמיקום של החברים, ועונה על שאלות קבועות. נסו אחת מהן למטה, או כתבו משלכם.' +
          (isShabbat() ? '<small>🕯️ שבת שלום. בשבת אין שיתוף מיקום.</small>' : ph === 'before' ? `<small>נשארו ${days} ימים לטיול.</small>` : ''),
      })
    }
  }, [open, push])

  useEffect(() => {
    const on = (e: Event) => {
      setOpen(true)
      void ask((e as CustomEvent<string>).detail)
    }
    addEventListener(ASK_EVENT, on)
    return () => removeEventListener(ASK_EVENT, on)
  }, [ask])

  useEffect(() => {
    logRef.current?.scrollTo({top: logRef.current.scrollHeight})
  }, [msgs])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [open])

  const signedIn = !!trip.state.me
  const chips = useMemo(() => {
    const s = trip.state
    const extra: [string, string][] = s.me
      ? [
          ['📍 איפה כולם עכשיו?', 'איפה כולם עכשיו'],
          ['🎒 מה חסר לי לארוז?', 'מה חסר לי לארוז'],
          ['💶 כמה אני חייב?', 'כמה אני חייב'],
          ['🗳️ הצבעות פתוחות', 'הצבעות פתוחות'],
          ['🏆 מי גולש הכי הרבה?', 'מי גולש הכי הרבה'],
          ...s.people.filter((p) => p.id !== s.me!.pid).slice(0, 3).map((p): [string, string] => [`🧭 איך מגיעים ל${p.k || p.n}?`, `איך מגיעים ל${p.k || p.n}`]),
        ]
      : []
    return [...extra, ...CHIPS]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, trip.rev])

  const onBubbleClick = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest('[data-route]') as HTMLElement | null
    if (!b) return
    const id = b.dataset.route!
    const p = trip.state.people.find((x) => x.id === id)
    push({from: 'user', text: `איך מגיעים ל${p?.k || p?.n || ''} בסקי?`})
    pushReply(engine.routeReply(id))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v = text.trim()
    if (v) {
      setText('')
      void ask(v)
    }
  }

  return (
    <>
      <Banners onAsk={(q) => (setOpen(true), void ask(q))} />
      <button id="as-fab" aria-expanded={open} aria-controls="as-panel" onClick={() => setOpen((o) => !o)}>
        🤖 עוזר
      </button>
      {open && (
        <div id="as-panel" role="dialog" aria-label="העוזר של הטיול">
          <div className="as-h">
            <b>🤖 העוזר של הטיול</b>
            <button aria-label="סגור" onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>
          <div id="as-log" ref={logRef} aria-live="polite" onClick={onBubbleClick}>
            {msgs.map((m) =>
              m.from === 'user' ? (
                <div key={m.id} className="as-m u">
                  {m.text}
                </div>
              ) : 'html' in m ? (
                <div key={m.id} className="as-m b" dangerouslySetInnerHTML={{__html: m.html}} />
              ) : (
                <LiveBubble key={m.id} render={m.live} rev={trip.rev} />
              ),
            )}
          </div>
          <div id="as-chips">
            {chips.map(([label, q]) => (
              <button key={q} onClick={() => void ask(q)}>
                {label}
              </button>
            ))}
          </div>
          <form id="as-f" onSubmit={submit}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="למשל: איפה אוכלים צהריים?" autoComplete="off" aria-label="שאלה לעוזר" />
            <button>שלח</button>
          </form>
        </div>
      )}
    </>
  )
}

/** An answer that recomputes itself when friends' locations change (throttled) and every 20 seconds. */
function LiveBubble({render, rev}: {render: () => Promise<string>; rev: number}) {
  const [h, setH] = useState('<small>טוען...</small>')
  const [at, setAt] = useState(0)
  const last = useRef(0)
  const run = useCallback(async () => {
    last.current = Date.now()
    try {
      setH(await render())
    } catch {
      setH('לא הצלחתי לחשב כרגע.')
    }
    setAt(Date.now())
  }, [render])
  useEffect(() => {
    if (Date.now() - last.current > 8000) void run()
  }, [rev, run])
  useEffect(() => {
    const t = setInterval(() => void run(), 20000)
    return () => clearInterval(t)
  }, [run])
  const time = at ? new Date(at).toLocaleTimeString('he-IL', {hour: '2-digit', minute: '2-digit', second: '2-digit'}) : ''
  return <div className="as-m b" dangerouslySetInnerHTML={{__html: h + (time ? `<div class="as-live">🔄 מתעדכן בזמן אמת · ${time}</div>` : '')}} />
}

/** Group notice from the admin, and SOS alerts from friends. SOS wins over a notice. */
function Banners({onAsk}: {onAsk: (q: string) => void}) {
  const {notice, state, rev} = useTrip()
  const [seen, setSeen] = useState(() => localStorage.getItem('ski_notice') ?? '')
  const notices = notice ? String(notice.id ?? notice.ts) : ''

  useEffect(() => {
    if (!notice || notices === seen || seen === '') return
    try {
      if ('Notification' in window && Notification.permission === 'granted') new Notification('ואל טורנס 2027', {body: notice.t, tag: 'ski-notice'})
    } catch {
      /* notifications unavailable */
    }
  }, [notice, notices, seen])

  const me = state.me
  const sos = me
    ? Object.entries(state.loc).filter(([pid, l]) => l.sos && pid !== me.pid && Date.now() - (typeof l.ts === 'number' ? l.ts : l.ts.toMillis()) < 4 * 3600e3)
    : []
  void rev

  if (sos.length) {
    const name = (pid: string, fallback: string) => {
      const p = state.people.find((x) => x.id === pid)
      return p ? p.k || p.n : fallback
    }
    const names = sos.map(([pid, l]) => name(pid, l.name)).join(', ')
    return (
      <div id="as-bar" className="s" role="alert">
        <span>🆘 SOS מ-{names}</span>
        <button onClick={() => onAsk('איפה ' + name(sos[0][0], sos[0][1].name))}>איפה הוא?</button>
      </div>
    )
  }
  if (notice && notices !== seen)
    return (
      <div id="as-bar" className="n" role="alert">
        <span>📢 {notice.t}</span>
        <button
          onClick={() => {
            localStorage.setItem('ski_notice', notices)
            setSeen(notices)
          }}
        >
          הבנתי
        </button>
      </div>
    )
  return null
}
