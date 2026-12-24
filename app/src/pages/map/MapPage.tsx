import {useEffect, useMemo, useRef, useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {collection, onSnapshot} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {bearing as brg, hav} from '../../lib/geo'
import {COL, DAYSMAP, DN, ICON, LT, parseOverrides, type RoutesByDay, type Trail, type Venue} from './data'
import Friends from './Friends'
import OfflineMap from './OfflineMap'
import './map.css'

const divIcon = (html: string, size: number) => L.divIcon({className: '', html, iconSize: [size, size]})
const hotel = (name: string, addr: string, ll: [number, number], map: L.Map) =>
  L.marker(ll, {zIndexOffset: 900, icon: divIcon('<div class="pin" style="width:32px;height:32px;font-size:17px">🏨</div>', 32)})
    .bindPopup(`<b>${name}</b><br>${addr}`)
    .addTo(map)

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]!)

export default function MapPage() {
  const [params] = useSearchParams()
  const initial = Number(params.get('day')) || 8
  const [day, setDay] = useState(initial)
  const [seg, setSeg] = useState(0)
  const [base, setBase] = useState<RoutesByDay>({})
  const [over, setOver] = useState<RoutesByDay>({})
  const [venues, setVenues] = useState<Venue[]>([])
  const [failed, setFailed] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const routeLayer = useRef<L.LayerGroup | null>(null)
  const marks = useRef<Record<string, L.Marker>>({})
  const [ready, setReady] = useState(false)
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [mapObj, setMapObj] = useState<L.Map | null>(null)

  const routes = useMemo(() => ({...base, ...over}), [base, over])
  const segs = routes[day] ?? []
  const cur = segs[seg] ?? segs[0]

  // Map, trails and venues: created once.
  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, {zoomControl: true, scrollWheelZoom: false}).setView([45.3, 6.58], 13)
    map.current = m
    setMapObj(m)
    L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {maxZoom: 17, attribution: '© OpenStreetMap, SRTM | © OpenTopoMap (CC-BY-SA)'}).addTo(m)
    routeLayer.current = L.layerGroup().addTo(m)
    const poiLayer = L.layerGroup().addTo(m)
    hotel('Les Balcons de Val Thorens', '321 Rue des Balcons', [45.30004, 6.57844], m)
    hotel('Le Jetay', 'Rue des Oiseaux, Les Menuires', [45.32258, 6.53605], m)
    let alive = true
    Promise.all([
      fetch('/data/trails.json').then((r) => r.json() as Promise<Trail[]>),
      fetch('/data/routes.json').then((r) => r.json() as Promise<RoutesByDay>),
      fetch('/data/poi.json').then((r) => r.json() as Promise<Venue[]>),
    ])
      .then(([T, R, P]) => {
        if (!alive) return
        T.forEach((f) => {
          const pts: [number, number][] = []
          for (let i = 0; i < f.c.length; i += 2) pts.push([f.c[i], f.c[i + 1]])
          if (f.k === 'p' && f.d) L.polyline(pts, {color: COL[f.d], weight: 3, opacity: 0.65}).bindTooltip(f.n || 'מסלול').addTo(m)
          else L.polyline(pts, {color: '#222', weight: 2, opacity: 0.8, dashArray: '5 5'}).bindTooltip((f.n || '') + ' (מעלית)').addTo(m)
        })
        P.forEach((q, i) => {
          const ic = ICON[q.k]
          const key = q.k === 'fd' ? 'fd' : 'p' + i
          marks.current[key] = L.marker([q.lat, q.lon], {icon: divIcon(`<div class="poi" style="background:${ic[1]}">${ic[0]}</div>`, 22)})
            .bindPopup(`<b>${esc(q.n)}</b>${q.h ? '<br>' + esc(q.h) : ''}`)
            .addTo(poiLayer)
        })
        setBase(R)
        setVenues(P.map((q, i) => ({...q, key: q.k === 'fd' ? 'fd' : 'p' + i}) as Venue))
        setReady(true)
        setTimeout(() => m.invalidateSize(), 300)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
      m.remove()
      map.current = null
      setMapObj(null)
      marks.current = {}
    }
  }, [])

  // Admin overrides.
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'routes'),
        (s) => setOver(parseOverrides(s.docs.map((d) => ({id: d.id, json: d.data().json})))),
        () => {},
      ),
    [],
  )

  // Draw the chosen route.
  useEffect(() => {
    const m = map.current
    const layer = routeLayer.current
    if (!m || !layer || !ready) return
    layer.clearLayers()
    if (!cur) {
      m.setView(day === 9 ? [45.3226, 6.536] : [45.2995, 6.58], 16)
      return
    }
    const ll = cur.coords
    L.polyline(ll, {color: '#111', weight: 11, opacity: 0.9, lineJoin: 'round'}).addTo(layer)
    L.polyline(ll, {color: '#ffd000', weight: 6, opacity: 1, lineJoin: 'round'}).addTo(layer)
    let acc = 0
    let next = 250
    for (let i = 1; i < ll.length; i++) {
      const a = {lat: ll[i - 1][0], lon: ll[i - 1][1]}
      const b = {lat: ll[i][0], lon: ll[i][1]}
      acc += hav(a, b)
      if (acc >= next) {
        next += 350
        L.marker(ll[i], {interactive: false, icon: divIcon(`<div class="arr" style="transform:rotate(${brg(a, b)}deg)">▲</div>`, 14)}).addTo(layer)
      }
    }
    L.marker(ll[0], {icon: divIcon('<div class="pin">🏠</div>', 26)}).bindTooltip('מקום הלינה').addTo(layer)
    L.marker(ll[ll.length - 1], {icon: divIcon('<div class="pin">🏁</div>', 26)}).bindTooltip('סיום').addTo(layer)
    m.fitBounds(L.latLngBounds(ll), {padding: [30, 30]})
  }, [cur, day, ready])

  const showVenue = (key: string) => {
    const mk = marks.current[key]
    if (!mk || !map.current) return
    el.current?.scrollIntoView({behavior: 'smooth', block: 'center'})
    map.current.setView(mk.getLatLng(), 17)
    mk.openPopup()
  }

  const area = {men: '📍 Les Menuires (חמישי 7.1)', vt: '📍 Val Thorens (שאר הלילות)'}
  const kinds = {club: '🎧 מועדונים', pub: '🍺 פאבים', bar: '🍸 ברים'}

  return (
    <section className="wrap" style={{paddingTop: 20}}>
      <h2><small>REAL ROUTE MAP</small>מפת המסלולים המדויקת</h2>
      <p className="lead">מפת טופוגרפיה אמיתית של ואל טורנס ושלושת העמקים. בחרו יום כדי לראות את המסלול שלו, פיסטה אחרי פיסטה ורכבל אחרי רכבל.</p>
      <div className="fdcard">
        <b>🏨 לינה 1: Le Jetay, Les Menuires (חמישי עד מוצאי שבת)</b>
        <p>Rue des Oiseaux, Les Fontanettes, 7 עד 9.1. הרכבלים הקרובים הם Roc 1, Menuires ו-Pointe de la Masse, במרחק של כ-230 עד 470 מטר. מסלולי חמישי ושישי מחושבים משם.</p>
      </div>
      <div className="fdcard">
        <b>🏨 לינה 2: Les Balcons de Val Thorens ★4 (מוצאי שבת עד יום חמישי)</b>
        <p>321 Rue des Balcons, 73440 Val Thorens. לפי אתר הריזידנס, יש גלישה ישירה אל הפיסטות דרך Plein Sud הכחולה, והקטע האחרון שלה טכני למתחילים. שאטל חינם מהקבלה, צ'ק-אין מ-17:00 וצ'ק-אאוט עד 10:00. מקבץ ה-ESF ב-Rue du Soleil, כ-500 מטר דרך Castor et Pollux הכחולה.</p>
      </div>
      <div className="mapbox">
        <div className="chips">
          {DAYSMAP.map(([n, w]) => (
            <button key={n} className={'chip' + (n === day ? ' on' : '')} onClick={() => (setDay(n), setSeg(0))}>{n}.1 {w}</button>
          ))}
        </div>
        {segs.length > 1 && (
          <div className="chips" style={{marginTop: 8}}>
            {segs.map((s, i) => (
              <button key={i} className={'chip' + (i === seg ? ' on' : '')} onClick={() => setSeg(i)}>{s.time} · {s.label}</button>
            ))}
          </div>
        )}
        <Friends map={mapObj} host={host} />
        <div ref={el} id="lmap" dir="ltr" role="region" aria-label="מפת מסלולי סקי" />
        <div ref={setHost} />
        <OfflineMap />
        <div className="legend">
          {(['g', 'b', 'r', 'k'] as const).map((d) => <span key={d}><i style={{background: COL[d]}} />{DN[d]}</span>)}
          <span><i className="lf" />רכבל/מעלית</span>
          <span><i style={{background: '#ffd000', height: 6}} />מסלול היום</span>
        </div>
        {failed && <div className="shn">לא הצלחנו לטעון את נתוני המפה. נסו לרענן.</div>}
        {ready && !cur && (
          <div className="shn">{day === 9 ? '🕯️ שבת: בלי גלישה ובלי רכבלים. המפה מציגה את הכפר. כל טיול רגלי לפי הוראות הרב.' : '✈️ יום נסיעה: אין גלישה מתוכננת.'}</div>
        )}
        {cur && (
          <div>
            <div className="rtot">
              <span>⏱ כ-{cur.min} דק׳ תנועה</span><span>⛷ {cur.ski_km} ק״מ סקי</span><span>🚠 {cur.lifts} מעליות</span><span>🕘 יציאה {cur.time}</span>
            </div>
            <p className="mapnote" style={{margin: '0 0 8px'}}>הזמן כולל הליכה של עד כ-10 דק' ממקום הלינה אל תחתית המעלית הקרובה.</p>
            <div className="rsteps">
              {cur.steps.map((x, i) =>
                x.t === 'lift' ? (
                  <div className="rs" key={i}>
                    <span className="ic">{(LT[x.type ?? ''] ?? ['🚠'])[0]}</span>
                    <b>{x.name}<br /><small>{(LT[x.type ?? ''] ?? ['', 'מעלית'])[1]} · עולים</small></b>
                    <small>{(x.len / 1000).toFixed(1)} ק״מ · {Math.max(1, Math.round(x.min))} דק׳</small>
                  </div>
                ) : (
                  <div className="rs" key={i}>
                    <span className="dot" style={{background: x.d ? COL[x.d] : '#999'}} />
                    <b>{x.name}<br /><small>פיסטה {x.d ? DN[x.d] : ''}</small></b>
                    <small>{(x.len / 1000).toFixed(1)} ק״מ</small>
                  </div>
                ),
              )}
            </div>
          </div>
        )}
        <p className="mapnote">המסלולים מחושבים מנתוני OpenStreetMap (© תורמי OpenStreetMap, ODbL) ומרקע OpenTopoMap. האורכים והזמנים משוערים, ושעות הפעילות של המעליות ומצב הפיסטות משתנים מיום ליום. לפני כל יציאה בודקים מול מפת הפיסטות הרשמית ומול מצב הפתיחה בהר.</p>
      </div>

      <h2 style={{marginTop: 36}}><small>NIGHTLIFE</small>חיי לילה</h2>
      <div className="nightgrid">
        {(['men', 'vt'] as const).map((ar) => (
          <Area key={ar} title={area[ar]}>
            {(['club', 'pub', 'bar'] as const).map((k) => {
              const a = venues.filter((q) => q.a === ar && q.k === k)
              return a.length ? (
                <div key={k} style={{display: 'contents'}}>
                  <div className="tcat">{kinds[k]}</div>
                  {a.map((q) => {
                    const key = (q as Venue & {key: string}).key
                    return (
                      <div className="vn" key={key}>
                        <b>{q.n}</b>
                        <small>{q.h ? 'שעות לפי OSM: ' + q.h : 'שעות לא ידועות'}</small>
                        <button className="chip" onClick={() => showVenue(key)}>הראה במפה</button>
                      </div>
                    )
                  })}
                </div>
              ) : null
            })}
          </Area>
        ))}
      </div>
    </section>
  )
}

function Area({title, children}: {title: string; children: React.ReactNode}) {
  return (
    <>
      <div className="tcat" style={{fontSize: '1.15em'}}>{title}</div>
      {children}
    </>
  )
}
