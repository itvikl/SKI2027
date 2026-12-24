import {useEffect, useRef, useState} from 'react'
import {doc, onSnapshot, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {parseGPX, segments, type TrackPoint} from '../../lib/gps'
import {dayLabel, defaultSkiDate, fmt1, fmtDur, fmtTime, fromSegments, summarize, toPublic, type SkiDays, type SkiEntry, type SkiSummary} from '../../lib/ski'
import {useTrip} from '../../data/TripContext'
import {errText} from './errors'

const Cell = ({v, l, c}: {v: string | number; l: string; c?: string}) => (
  <div className={c}><b>{v}</b><small>{l}</small></div>
)

function Cards({s}: {s: SkiSummary}) {
  return (
    <>
      <div className="sk">
        <Cell v={fmt1(s.rk)} l='ק"מ גלישה' />
        <Cell v={s.rn} l="ירידות" />
        {s.vert ? <Cell v={s.vert.toLocaleString('he-IL') + ' מ׳'} l="ירידה אנכית" /> : null}
        {s.rn ? <Cell v={fmt1(s.top)} l='הירידה הארוכה (ק"מ)' /> : null}
      </div>
      {s.first && s.last ? (
        <div className="sk">
          <Cell v={fmtTime(s.first)} l="תחילת גלישה" />
          <Cell v={fmtTime(s.last)} l="סיום גלישה" />
          <Cell v={fmtDur(s.rt)} l="זמן גלישה" />
          {s.lt ? <Cell v={fmtDur(s.lt)} l="זמן במעליות" c="lf" /> : null}
        </div>
      ) : null}
      {s.mx != null || s.av != null ? (
        <div className="sk">
          {s.mx != null && <Cell v={Math.round(s.mx)} l='קמ"ש מקסימלית' />}
          {s.av != null && <Cell v={Math.round(s.av)} l='קמ"ש ממוצעת' />}
          {s.mn != null && <Cell v={Math.round(s.mn)} l='קמ"ש מינימלית (בתנועה)' />}
        </div>
      ) : null}
      <div className="sk">
        <Cell v={s.ln} l="מעליות (לא נספרות)" c="lf" />
        <Cell v={fmt1(s.lk)} l='ק"מ מעליות (לא נספרים)' c="lf" />
      </div>
    </>
  )
}

/** Ski log. Runs count towards ski kilometres, lifts are recorded separately. Saves the private log and a public summary. */
export default function SkiCard({onMsg}: {onMsg: (t: string, kind?: 'ok' | 'err') => void}) {
  const {state} = useTrip()
  const me = state.me!
  const [ski, setSki] = useState<SkiDays>({})
  const [date, setDate] = useState(defaultSkiDate())
  const [type, setType] = useState<'run' | 'lift'>('run')
  const [km, setKm] = useState('')
  const [name, setName] = useState('')
  const [pts, setPts] = useState<TrackPoint[]>(() => {
    try { return JSON.parse(localStorage.getItem('gpsPts') || '[]') } catch { return [] }
  })
  const [measuring, setMeasuring] = useState(false)
  const busy = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const watch = useRef<number | null>(null)
  const wake = useRef<WakeLockSentinel | null>(null)
  const ptsRef = useRef(pts)
  ptsRef.current = pts
  const latest = useRef(ski)
  latest.current = ski

  useEffect(
    () =>
      onSnapshot(doc(db, 'ski', me.uid), (s) => {
        if (!busy.current) setSki((s.data() as {days?: SkiDays} | undefined)?.days ?? {})
      }, () => {}),
    [me.uid],
  )
  useEffect(
    () => () => {
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
      void wake.current?.release().catch(() => {})
    },
    [],
  )
  useEffect(() => {
    const on = async () => {
      if (document.visibilityState === 'visible' && watch.current !== null && navigator.wakeLock) {
        try { wake.current = await navigator.wakeLock.request('screen') } catch { /* optional */ }
      }
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  const persist = (next: SkiDays) => {
    setSki(next)
    busy.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      try {
        const d = latest.current
        await setDoc(doc(db, 'ski', me.uid), {name: me.name, pid: me.pid, email: me.email, days: d})
        await setDoc(doc(db, 'skipub', me.uid), {name: me.name, pid: me.pid, days: toPublic(d)})
        onMsg('')
      } catch (e) {
        onMsg('לא הצלחנו לשמור: ' + errText(e), 'err')
      }
      busy.current = false
    }, 400)
  }

  const list = ski[date] ?? []
  const days = Object.keys(ski).filter((k) => ski[k].length).sort()
  const total = summarize(days.flatMap((k) => ski[k]))

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    const v = Math.round(parseFloat(km) * 10) / 10
    if (!date || !(v > 0) || v > 30) return
    if (list.length >= 60) return onMsg('יותר מדי רשומות ביום אחד', 'err')
    const n = name.trim().slice(0, 40)
    const entry: SkiEntry = n ? {t: type, km: v, n} : {t: type, km: v}
    persist({...ski, [date]: [...list, entry]})
    setKm('')
    setName('')
  }
  const remove = (i: number) => {
    const rest = list.filter((_, j) => j !== i)
    const next = {...ski}
    if (rest.length) next[date] = rest
    else delete next[date]
    persist(next)
  }

  const finish = (points: TrackPoint[], label: string) => {
    const sg = segments(points)
    if (!sg.length) return onMsg('לא זוהו ירידות או מעליות (חסר מידע גובה או שהמסלול קצר)', 'err')
    persist({...ski, [date]: [...list, ...fromSegments(sg, label)]})
    const r = sg.filter((x) => x.t === 'run')
    onMsg(`נוספו ${r.length} ירידות (${fmt1(r.reduce((s, x) => s + x.km, 0))} ק"מ) ו-${sg.length - r.length} מעליות ליום ${dayLabel(date)}`, 'ok')
  }

  const start = async () => {
    if (!navigator.geolocation) return onMsg('המכשיר לא תומך ב-GPS בדפדפן', 'err')
    try { if (navigator.wakeLock) wake.current = await navigator.wakeLock.request('screen') } catch { /* optional */ }
    watch.current = navigator.geolocation.watchPosition(
      (p) => {
        const c = p.coords
        const next = [...ptsRef.current, {lat: c.latitude, lon: c.longitude, alt: c.altitude, acc: c.accuracy, ts: p.timestamp}]
        setPts(next)
        if (next.length % 5 === 0) try { localStorage.setItem('gpsPts', JSON.stringify(next.slice(-20000))) } catch { /* full */ }
      },
      (e) => onMsg('GPS: ' + (e.code === 1 ? 'לא אישרת גישה למיקום' : e.message), 'err'),
      {enableHighAccuracy: true, maximumAge: 0, timeout: 20000},
    )
    setMeasuring(true)
  }
  const stop = () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    void wake.current?.release().catch(() => {})
    wake.current = null
    setMeasuring(false)
    finish(ptsRef.current, 'GPS')
    setPts([])
    localStorage.removeItem('gpsPts')
  }
  const file = async (f: File | undefined) => {
    if (!f) return
    try { finish(parseGPX(await f.text()), 'GPX') } catch { onMsg('קובץ לא תקין', 'err') }
  }

  const liveKm = segments(pts).filter((x) => x.t === 'run').reduce((a, x) => a + x.km, 0)

  return (
    <div className="card" id="c-ski">
      <h2>⛷️ יומן גלישה</h2>
      <p className="mut" style={{marginTop: 0}}>
        מוסיפים ירידות ומעליות. הסיכום סופר <b>רק ירידות</b> בקילומטר גלישה. מעליות נרשמות בנפרד ולא נכנסות לסכום. אפשר לראות את אורך כל ריצה ומעלית ביום במסלול באתר.
      </p>
      <form className="row" onSubmit={add}>
        <input type="date" required value={date} min="2027-01-01" max="2027-02-28" onChange={(e) => setDate(e.target.value)} />
        <button type="button" className={'alt' + (type === 'run' ? ' on' : '')} onClick={() => setType('run')}>⛷️ ירידה</button>
        <button type="button" className={'alt' + (type === 'lift' ? ' on' : '')} onClick={() => setType('lift')}>🚠 מעלית</button>
        <input type="number" step="0.1" min="0.1" max="30" placeholder='ק"מ' required value={km} onChange={(e) => setKm(e.target.value)} style={{width: 90}} />
        <input type="text" placeholder="שם (לא חובה)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} style={{flex: 1, minWidth: 120}} />
        <button>הוסף</button>
      </form>
      <div style={{margin: '14px 0', padding: 12, border: '1px dashed var(--line)', borderRadius: 12}}>
        <b>📍 מדידת GPS</b>
        <p className="mut" style={{margin: '4px 0 8px'}}>
          לוחצים "התחל" ומשאירים את הדף פתוח והמסך דלוק (ננעל אוטומטית שלא ייכבה). הירידות והמעליות מזוהות לפי שינוי הגובה, ורק ירידות נספרות. אפשר גם להעלות קובץ GPX מ-Slopes, Strava או שעון.
        </p>
        <div className="row">
          {!measuring ? <button type="button" onClick={() => void start()}>▶ התחל מדידה</button> : <button type="button" className="alt" onClick={stop}>⏹ סיים ושמור</button>}
          <label className="alt" style={{display: 'inline-block', margin: 0, padding: '9px 16px', borderRadius: 8, background: '#1b3553', cursor: 'pointer', color: 'var(--txt)', fontWeight: 700}}>
            ⬆ קובץ GPX
            <input type="file" accept=".gpx" className="hide" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void file(f) }} />
          </label>
        </div>
        {(measuring || pts.length > 0) && (
          <div className="mut" style={{marginTop: 8}}>{measuring ? '🔴 מודד · ' : ''}{pts.length} נקודות · ק"מ גלישה עד כה: {fmt1(liveKm)}</div>
        )}
      </div>
      <div>
        {date && <h3 style={{margin: '14px 0 4px'}}>{dayLabel(date)}</h3>}
        <Cards s={summarize(list)} />
        {list.length ? (
          list.map((e, i) => (
            <div key={i} className={'ent ' + e.t}>
              <span>{e.t === 'run' ? '⛷️' : '🚠'}</span>
              <span>{e.n || (e.t === 'run' ? 'ירידה' : 'מעלית')}</span>
              <small className="mut">
                {e.a ? fmtTime(e.a) + ' · ' : ''}{e.mx ? Math.round(e.mx) + ' קמ"ש מקס · ' : ''}{e.v ? e.v + ' מ׳ · ' : ''}
              </small>
              <b>{fmt1(e.km)} ק"מ</b>
              <button className="x" title="מחיקה" onClick={() => remove(i)}>✕</button>
            </div>
          ))
        ) : (
          <span className="mut">עוד לא נרשם כלום ביום הזה.</span>
        )}
      </div>
      <h2 style={{marginTop: 18}}>סיכום הטיול</h2>
      {days.length ? <Cards s={total} /> : <span className="mut">עדיין אין נתונים.</span>}
      <div>
        {days.map((k) => {
          const s = summarize(ski[k])
          return (
            <div className="dayrow" key={k} onClick={() => setDate(k)}>
              <span>{dayLabel(k)}</span>
              <span>
                <b>{fmt1(s.rk)} ק"מ גלישה</b>{' '}
                <small className="mut">
                  · {s.rn} ירידות{s.first && s.last ? ' · ' + fmtTime(s.first) + '–' + fmtTime(s.last) : ''}{s.mx != null ? ' · מקס ' + Math.round(s.mx) + ' קמ"ש' : ''} · {s.ln} מעליות (לא נספרו)
                </small>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
