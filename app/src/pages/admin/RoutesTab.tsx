import {useEffect, useRef, useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {DAYS_DEFAULT} from '../../lib/plan'
import {Router, type Alternative, type Segment} from '../../lib/router'
import {COL, DN, parseOverrides, type RoutesByDay, type Trail} from '../map/data'
import {DayButtons, Msg, attempt, move, useFlash} from './common'

interface Stop {
  n: number
  name: string
}

export default function RoutesTab({visible}: {visible: boolean}) {
  const [day, setDay] = useState(10)
  const [segs, setSegs] = useState<Segment[]>([])
  const [base, setBase] = useState<RoutesByDay>({})
  const [over, setOver] = useState<RoutesByDay>({})
  const dirty = useRef(false)
  const [router, setRouter] = useState<Router | null>(null)
  const [state, setState] = useState('')
  const [m, setM] = useFlash()
  const [start, setStart] = useState('balcons')
  const [time, setTime] = useState('11:30')
  const [label, setLabel] = useState('')
  const [lift, setLift] = useState('')
  const [stops, setStops] = useState<Stop[]>([])
  const [back, setBack] = useState(true)
  const [alts, setAlts] = useState<Alternative[]>([])
  const [sel, setSel] = useState(-1)
  const [pick, setPick] = useState(false)
  const pickRef = useRef(false)
  pickRef.current = pick
  const routerRef = useRef<Router | null>(null)
  routerRef.current = router

  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const prev = useRef<L.LayerGroup | null>(null)
  const stopLayer = useRef<L.LayerGroup | null>(null)
  const segsRef = useRef<HTMLDivElement>(null)

  const load = (n: number, b = base, o = over) => {
    setSegs(JSON.parse(JSON.stringify(o[n] ?? b[n] ?? [])))
  }

  // Map and data, once.
  useEffect(() => {
    if (!el.current) return
    const mp = L.map(el.current, {scrollWheelZoom: true}).setView([45.31, 6.56], 12)
    map.current = mp
    L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {maxZoom: 17, attribution: '© OpenStreetMap, © OpenTopoMap'}).addTo(mp)
    prev.current = L.layerGroup().addTo(mp)
    stopLayer.current = L.layerGroup().addTo(mp)
    let alive = true
    setState('טוען את גרף המעליות...')
    fetch('/data/routes.json').then((r) => r.json()).then((r: RoutesByDay) => alive && (setBase(r), !dirty.current && setSegs(JSON.parse(JSON.stringify(r[10] ?? []))))).catch(() => {})
    fetch('/data/trails.json').then((r) => r.json()).then((T: Trail[]) => {
      if (!alive) return
      T.forEach((f) => {
        const p: [number, number][] = []
        for (let i = 0; i < f.c.length; i += 2) p.push([f.c[i], f.c[i + 1]])
        if (f.k === 'p' && f.d) L.polyline(p, {color: COL[f.d], weight: 2, opacity: 0.45, interactive: false}).addTo(mp)
        else L.polyline(p, {color: '#222', weight: 1.5, opacity: 0.6, dashArray: '4 4', interactive: false}).addTo(mp)
      })
    }).catch(() => {})
    Router.load().then((r) => {
      if (!alive) return
      setRouter(r)
      setState('')
      const ls = r.lifts().sort((a, b) => a.name.localeCompare(b.name))
      if (ls.length) setLift(String(ls[0].i))
    }).catch(() => alive && setState('לא הצלחנו לטעון את גרף המעליות'))
    mp.on('click', (e: L.LeafletMouseEvent) => {
      const r = routerRef.current
      if (!pickRef.current || !r) return
      const n = r.nearest(e.latlng.lat, e.latlng.lng, 400)
      if (n < 0) return setState('אין מעלית או פיסטה קרובה לנקודה הזו')
      setPick(false)
      setState('')
      setStops((s) => [...s, {n, name: 'נקודה על המפה'}])
    })
    return () => {
      alive = false
      mp.remove()
      map.current = null
    }
  }, [])

  useEffect(
    () =>
      onSnapshot(collection(db, 'routes'), (s) => {
        const o = parseOverrides(s.docs.map((d) => ({id: d.id, json: d.data().json})))
        setOver(o)
        if (!dirty.current) setSegs(JSON.parse(JSON.stringify(o[day] ?? base[day] ?? [])))
      }, () => {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [day, base],
  )

  useEffect(() => {
    if (visible) setTimeout(() => map.current?.invalidateSize(), 100)
  }, [visible])

  // Stop markers.
  useEffect(() => {
    const layer = stopLayer.current
    if (!layer || !router) return
    layer.clearLayers()
    stops.forEach((s, i) =>
      L.marker(router.G.n[s.n], {
        icon: L.divIcon({className: '', iconSize: [22, 22], html: `<div style="background:#ffd000;color:#111;border-radius:50%;width:22px;height:22px;display:grid;place-items:center;font-weight:900;border:2px solid #111">${i + 1}</div>`}),
      }).addTo(layer),
    )
  }, [stops, router])

  const changeStops = (s: Stop[]) => {
    setStops(s)
    setAlts([])
    setSel(-1)
    prev.current?.clearLayers()
  }

  const calc = () => {
    if (!router) return setState('הגרף עוד נטען')
    if (!stops.length) return setState('בחר לפחות יעד אחד')
    const b = router.G.base[start]
    const pts = [b, ...stops.map((s) => s.n)]
    if (back) pts.push(b)
    setAlts(router.alternatives(pts, label || 'מקטע חדש', time))
    setSel(-1)
    setState('')
  }

  const preview = (a: Alternative, i: number) => {
    if (!a.seg) return
    setSel(i)
    const layer = prev.current
    layer?.clearLayers()
    if (layer) {
      L.polyline(a.seg.coords, {color: '#111', weight: 9, opacity: 0.9}).addTo(layer)
      L.polyline(a.seg.coords, {color: '#ffd000', weight: 5}).addTo(layer)
    }
    map.current?.fitBounds(L.latLngBounds(a.seg.coords), {padding: [30, 30]})
  }

  const choose = (a: Alternative) => {
    if (!a.seg) return
    const s: Segment = JSON.parse(JSON.stringify(a.seg))
    s.label = label || s.label
    s.time = time
    dirty.current = true
    setSegs((x) => [...x, s])
    setStops([])
    setAlts([])
    setLabel('')
    prev.current?.clearLayers()
    setM({text: 'המקטע נוסף לרשימה. לחץ "שמור מסלולי יום" כדי לפרסם.', kind: 'ok'})
    setTimeout(() => segsRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'}), 50)
  }

  const editSeg = (i: number, p: Partial<Segment>) => {
    dirty.current = true
    setSegs((x) => x.map((s, j) => (j === i ? {...s, ...p} : s)))
  }
  const lifts = router ? router.lifts().sort((a, b) => a.name.localeCompare(b.name)) : []
  const hardest = (s: Segment) => s.steps.filter((x) => x.t === 'piste').reduce<'g' | 'b' | 'r' | 'k'>((mx, x) => ('gbrk'.indexOf(x.d!) > 'gbrk'.indexOf(mx) ? x.d! : mx), 'g')

  return (
    <div className="card">
      <h2>בניית מסלול ליום</h2>
      <DayButtons days={DAYS_DEFAULT} cur={day} onPick={(n) => { setDay(n); dirty.current = false; load(n) }} />
      <h3>המקטעים של היום</h3>
      <div ref={segsRef}>
        {segs.length ? segs.map((s, i) => (
          <div className="seg" key={i}>
            <input value={s.time} dir="ltr" onChange={(e) => editSeg(i, {time: e.target.value})} />
            <div>
              <input value={s.label} onChange={(e) => editSeg(i, {label: e.target.value})} />
              <small className="mut">{s.min} דק׳ · {s.ski_km} ק״מ סקי · {s.lifts} מעליות · {s.steps.filter((x) => x.t === 'lift').map((x) => x.name).join(' ← ')}</small>
            </div>
            <div className="row">
              <button className="alt" onClick={() => { dirty.current = true; setSegs(move(segs, i, -1)) }}>↑</button>
              <button className="alt" onClick={() => { dirty.current = true; setSegs(move(segs, i, 1)) }}>↓</button>
              <button className="alt red" onClick={() => { dirty.current = true; setSegs(segs.filter((_, j) => j !== i)) }}>✕</button>
            </div>
          </div>
        )) : <p><small className="mut">אין מקטעים. היום מוצג בלי גלישה.</small></p>}
      </div>
      <div className="row">
        <button onClick={() => void attempt(async () => { await setDoc(doc(db, 'routes', String(day)), {json: JSON.stringify(segs), upd: serverTimestamp()}); dirty.current = false }, setM, 'נשמר. האתר מתעדכן בזמן אמת.')}>שמור מסלולי יום</button>
        <button className="alt" onClick={() => { if (confirm('להגדיר את היום בלי גלישה ולמחוק את המקטעים?')) { dirty.current = true; setSegs([]) } }}>יום בלי גלישה</button>
        <button className="alt" onClick={() => confirm('לחזור למסלול ברירת המחדל של היום הזה?') && void attempt(async () => { await deleteDoc(doc(db, 'routes', String(day))); dirty.current = false }, setM, 'חזר לברירת מחדל')}>חזרה לברירת מחדל</button>
      </div>
      {over[day] ? <div className="msg ok">ליום הזה יש מסלול שמור. האתר מציג אותו.</div> : <div className="msg">מוצג מסלול ברירת המחדל.</div>}
      <Msg m={m} />
      <hr style={{border: 0, borderTop: '1px solid var(--line)', margin: '20px 0'}} />
      <h3>הוספת מקטע חדש</h3>
      <p><small className="mut">בוחרים מאיפה יוצאים ולאן רוצים להגיע (מעלית או נקודה על המפה). המערכת תחשב לבד אילו מעליות לקחת, ותציע מסלולים לפי רמת קושי.</small></p>
      <div className="row">
        <div><label>יציאה מ</label>
          <select value={start} onChange={(e) => setStart(e.target.value)}>
            <option value="balcons">Les Balcons (ואל טורנס)</option>
            <option value="jetay">Le Jetay (Les Menuires)</option>
          </select></div>
        <div><label>שעת יציאה</label><input value={time} onChange={(e) => setTime(e.target.value)} style={{width: 100}} dir="ltr" /></div>
        <div style={{flex: 1, minWidth: 200}}><label>שם המקטע</label><input value={label} placeholder="למשל: Pointe de la Masse" onChange={(e) => setLabel(e.target.value)} /></div>
      </div>
      <label>יעדים בדרך (לפי הסדר)</label>
      <div className="row">
        <select value={lift} onChange={(e) => setLift(e.target.value)} style={{flex: 1, minWidth: 220}}>
          {lifts.map((l) => <option key={l.i} value={l.i}>{l.name} ({l.type.replace('_', ' ')})</option>)}
        </select>
        <button className="alt" onClick={() => {
          const l = lifts.find((x) => String(x.i) === lift)
          if (!router || !l) return
          if (!label) setLabel(l.name)
          changeStops([...stops, {n: l.top, name: 'ראש ' + l.name}])
        }}>הוסף את ראש המעלית</button>
        <button className={'alt' + (pick ? ' red' : '')} onClick={() => { setPick(!pick); setState(!pick ? 'לחץ על המפה למטה כדי לבחור נקודה' : '') }}>בחר נקודה על המפה</button>
      </div>
      <div className="chips" style={{margin: '10px 0'}}>
        {stops.length ? stops.map((s, i) => (
          <span className="chip" key={i}>{i + 1}. {s.name}<button onClick={() => changeStops(stops.filter((_, j) => j !== i))}>✕</button></span>
        )) : <small className="mut">עוד לא נבחרו יעדים</small>}
      </div>
      <label style={{display: 'flex', gap: 8, alignItems: 'center'}}><input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} style={{width: 'auto'}} /> חוזרים בסוף למקום הלינה</label>
      <div className="row" style={{marginTop: 12}}><button onClick={calc}>חשב מסלולים</button><span>{state}</span></div>
      <div className="cards" style={{marginTop: 14}}>
        {alts.map((a, i) => {
          if (!a.seg) return <div className="alt-card" key={i} style={{opacity: 0.55, cursor: 'default'}}><h4>{a.level.name}</h4><small>{a.same ? 'אותו מסלול כמו האפשרות הקלה יותר' : 'אין מסלול ברמה הזו'}</small></div>
          const s = a.seg
          const hd = hardest(s)
          return (
            <div className={'alt-card' + (sel === i ? ' on' : '')} key={i} onClick={() => preview(a, i)}>
              <h4>{a.level.name}</h4>
              <div>⏱ {s.min} דק׳ · ⛷ {s.ski_km} ק״מ · 🚠 {s.lifts} מעליות</div>
              <div>הכי קשה בדרך: <span className="dot" style={{background: COL[hd]}} />{DN[hd]}</div>
              <small>{s.steps.map((x, k) => (
                <span key={k}>{k ? ' ← ' : ''}{x.t === 'lift' ? '🚠 ' : <span className="dot" style={{background: x.d ? COL[x.d] : '#999'}} />}{x.name}</span>
              ))}</small>
              <div style={{marginTop: 8}}><button onClick={(e) => { e.stopPropagation(); preview(a, i); choose(a) }}>בחר מסלול זה</button></div>
            </div>
          )
        })}
      </div>
      <div ref={el} id="amap" />
    </div>
  )
}
