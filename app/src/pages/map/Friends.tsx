import {useEffect, useMemo, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import L from 'leaflet'
import {useShare} from '../../data/ShareContext'
import {useTrip} from '../../data/TripContext'
import {ago, fmtDist, dirName, mapsNav, mapsPlace} from '../../lib/geo'
import {isPhoto} from '../../lib/avatar'
import {Router} from '../../lib/router'
import {planRoute, type RoutePlan} from '../../lib/routeTo'
import {toMs} from '../../lib/time'
import type {LatLon, Loc, Person} from '../../lib/types'
import {isShabbat} from '../../lib/wx'
import {COL, DN, LT} from './data'

const STALE = 10 * 60e3
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]!)

interface Friend {
  p: Person
  l: Loc
  ts: number
  stale: boolean
}

const avatarCss = (p: Person) => (isPhoto(p.p) ? `background-image:url(${p.p})` : '')
const initial = (p: Person) => esc((p.k || p.n || '?').trim().charAt(0))

const friendIcon = (f: Friend, selected: boolean) =>
  L.divIcon({
    className: '',
    iconSize: [44, 58],
    iconAnchor: [22, 22],
    html: `<div class="fm${f.l.sos ? ' sos' : ''}${f.stale ? ' stale' : ''}${selected ? ' sel' : ''}"><span class="fa" style="${avatarCss(f.p)}">${isPhoto(f.p.p) ? '' : initial(f.p)}</span><b>${f.l.sos ? '🆘 ' : ''}${esc(f.p.k || f.p.n)}</b></div>`,
  })

const meIcon = L.divIcon({className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: '<div class="me-dot"><i></i></div>'})

/** Friends sharing their location on the map, with zoom helpers and a ski route to the selected friend. */
export default function Friends({map, host}: {map: L.Map | null; host: HTMLElement | null}) {
  const {state, rev, authStatus} = useTrip()
  const share = useShare()
  const [sel, setSel] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const [oneShot, setOneShot] = useState<LatLon | null>(null)
  const [geoErr, setGeoErr] = useState('')
  const [router, setRouter] = useState<Router | null>(null)
  const [routeErr, setRouteErr] = useState(false)
  const [alt, setAlt] = useState(0)
  const layer = useRef<L.LayerGroup | null>(null)
  const routeLayer = useRef<L.LayerGroup | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const fitted = useRef(false)
  void rev

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])

  const me = authStatus === 'invited' ? state.me : null
  const myPos = share.myPos ?? oneShot
  const friends: Friend[] = useMemo(
    () =>
      state.people
        .filter((p) => me && p.id !== me.pid && state.loc[p.id])
        .map((p) => {
          const l = state.loc[p.id]
          const ts = toMs(l.ts)
          return {p, l, ts, stale: now - ts > STALE}
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rev, now, me?.pid],
  )
  const selected = friends.find((f) => f.p.id === sel) ?? null

  // Layers
  useEffect(() => {
    if (!map) return
    layer.current = L.layerGroup().addTo(map)
    routeLayer.current = L.layerGroup().addTo(map)
    return () => {
      layer.current?.remove()
      routeLayer.current?.remove()
    }
  }, [map])

  // Markers, accuracy circles and my own dot.
  useEffect(() => {
    const g = layer.current
    if (!map || !g) return
    g.clearLayers()
    friends.forEach((f) => {
      const c = f.stale ? '#9aa7b4' : f.l.sos ? '#ff2d2d' : '#00b3ff'
      if (f.l.acc) L.circle([f.l.lat, f.l.lon], {radius: Math.max(f.l.acc, 5), color: c, weight: 1, fillColor: c, fillOpacity: 0.12, interactive: false}).addTo(g)
      L.marker([f.l.lat, f.l.lon], {icon: friendIcon(f, f.p.id === sel), zIndexOffset: f.l.sos ? 2000 : f.p.id === sel ? 1500 : 1000})
        .on('click', () => {
          setSel(f.p.id)
          setTimeout(() => card.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'}), 50)
        })
        .addTo(g)
    })
    if (myPos) {
      L.marker([myPos.lat, myPos.lon], {icon: meIcon, zIndexOffset: 1200, interactive: false}).addTo(g)
    }
  }, [map, friends, sel, myPos])

  // First time friends appear: show them all.
  useEffect(() => {
    if (map && friends.length && !fitted.current) {
      fitted.current = true
      fitAll()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, friends.length])

  const fitAll = () => {
    if (!map) return
    const pts: L.LatLngTuple[] = friends.map((f) => [f.l.lat, f.l.lon])
    if (myPos) pts.push([myPos.lat, myPos.lon])
    if (pts.length === 1) map.setView(pts[0], 16)
    else if (pts.length) map.fitBounds(L.latLngBounds(pts), {padding: [50, 50], maxZoom: 17})
  }
  const zoomTo = (f: Friend) => {
    setSel(f.p.id)
    map?.flyTo([f.l.lat, f.l.lon], 17, {duration: 0.8})
  }
  const locateMe = () => {
    if (myPos) return map?.flyTo([myPos.lat, myPos.lon], 17, {duration: 0.8})
    askPos(true)
  }
  const askPos = (fly = false) => {
    if (!navigator.geolocation) return setGeoErr('המכשיר לא תומך במיקום')
    setGeoErr('')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = {lat: p.coords.latitude, lon: p.coords.longitude}
        setOneShot(pos)
        if (fly) map?.flyTo([pos.lat, pos.lon], 17, {duration: 0.8})
      },
      (e) => setGeoErr(e.code === 1 ? 'לא אישרת גישה למיקום' : 'לא הצלחנו לקבל מיקום'),
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
    )
  }

  // Route to the selected friend. The graph is loaded only when someone is selected.
  useEffect(() => {
    if (sel && !router && !routeErr) Router.load().then(setRouter).catch(() => setRouteErr(true))
  }, [sel, router, routeErr])
  useEffect(() => setAlt(0), [sel])

  const plan: RoutePlan | null = useMemo(
    () => (selected && myPos && router ? planRoute(router, myPos, selected.l, selected.p.k || selected.p.n) : null),
    [selected, myPos, router],
  )

  // Draw the route (with dashed walking links at both ends).
  useEffect(() => {
    const g = routeLayer.current
    if (!g) return
    g.clearLayers()
    if (!selected || !myPos) return
    const you: L.LatLngTuple = [myPos.lat, myPos.lon]
    const them: L.LatLngTuple = [selected.l.lat, selected.l.lon]
    const cur = plan?.alts[alt]?.seg
    if (cur) {
      L.polyline(cur.coords, {color: '#003a4d', weight: 11, opacity: 0.9, lineJoin: 'round'}).addTo(g)
      L.polyline(cur.coords, {color: '#00e5ff', weight: 6, opacity: 1, lineJoin: 'round'}).addTo(g)
      L.polyline([you, cur.coords[0]], {color: '#00e5ff', weight: 3, dashArray: '4 6'}).addTo(g)
      L.polyline([cur.coords[cur.coords.length - 1], them], {color: '#00e5ff', weight: 3, dashArray: '4 6'}).addTo(g)
    } else {
      L.polyline([you, them], {color: '#00e5ff', weight: 3, dashArray: '8 8'}).addTo(g)
    }
  }, [selected, myPos, plan, alt])

  const fitRoute = () => {
    const cur = plan?.alts[alt]?.seg
    if (!map || !selected || !myPos) return
    const pts: L.LatLngTuple[] = [[myPos.lat, myPos.lon], [selected.l.lat, selected.l.lon], ...(cur?.coords ?? [])]
    map.fitBounds(L.latLngBounds(pts), {padding: [40, 40]})
  }
  // When a route appears, frame it.
  useEffect(() => {
    if (plan && selected) fitRoute()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.kind, selected?.p.id])

  if (authStatus === 'out')
    return <div className="shn" style={{marginTop: 10}}>👥 כדי לראות את החברים על המפה, <a href="/me" style={{color: '#ffd37a'}}>היכנסו לאזור האישי</a> והפעילו שיתוף מיקום.</div>
  if (authStatus !== 'invited') return null

  const cur = plan?.alts[alt]
  const cardEl = selected && (
        <div className="fcard" ref={card}>
          <div className="fhead">
            <b>{selected.l.sos ? '🆘 ' : ''}{selected.p.n}</b>
            <button className="chip" onClick={() => setSel(null)}>✕</button>
          </div>
          <div className="fmeta">
            עודכן {ago(selected.ts, now)}
            {selected.l.acc ? ` · דיוק ±${selected.l.acc} מ׳` : ''}
            {selected.l.alt != null ? ` · גובה ${selected.l.alt} מ׳` : ''}
                      </div>
          {selected.stale && <div className="fmsg err">המיקום שלו ישן (יותר מ-10 דקות). כדאי לבדוק איתו בווטסאפ.</div>}
          <div className="row2">
            <button className="chip on" onClick={() => zoomTo(selected)}>🔍 התמקד</button>
            {myPos && <button className="chip" onClick={fitRoute}>↔ הצג אותנו</button>}
            <a className="chip" href={mapsPlace(selected.l)} target="_blank" rel="noopener">מפות גוגל</a>
            <a className="chip" href={mapsNav(selected.l)} target="_blank" rel="noopener">נווט ברגל</a>
          </div>
          {!myPos && (
            <div className="fmsg">כדי לחשב איך מגיעים אליו אני צריך את המיקום שלך. <button className="chip on" onClick={() => askPos()}>📍 קבל את המיקום שלי</button></div>
          )}
          {myPos && !plan && !routeErr && <div className="fmsg">מחשב מסלול...</div>}
          {routeErr && <div className="fmsg err">לא הצלחנו לטעון את נתוני המעליות.</div>}
          {plan && (
            <div>
              <div className="fmeta"><b>{fmtDist(plan.dist)}</b> בקו אווירי, {dirName(plan.bearing)}</div>
              {plan.kind === 'near' && <div className="fmsg">אתם כמעט באותה נקודה 🙂</div>}
              {plan.kind === 'none' && <div className="fmsg">לא מצאתי מסלול סקי שמחבר ביניכם (אחד מכם כנראה בכפר, במבנה או מחוץ למסלולים). הקו המקווקו הוא קו אווירי, ואפשר ללכת ברגל עם הניווט.</div>}
              {plan.kind === 'route' && cur && (
                <>
                  <div className="chips" style={{margin: '8px 0'}}>
                    {plan.alts.map((a, i) => <button key={i} className={'chip' + (i === alt ? ' on' : '')} onClick={() => setAlt(i)}>{a.level.name}</button>)}
                  </div>
                  <div className="rtot">
                    <span>⏱ כ-{cur.seg.min} דק׳</span><span>⛷ {cur.seg.ski_km} ק״מ סקי</span><span>🚠 {cur.seg.lifts} מעליות</span>
                  </div>
                  <div className="rsteps">
                    {cur.seg.steps.map((x, i) =>
                      x.t === 'lift' ? (
                        <div className="rs" key={i}>
                          <span className="ic">{(LT[x.type ?? ''] ?? ['🚠'])[0]}</span>
                          <b>עולים במעלית {x.name}<br /><small>{(LT[x.type ?? ''] ?? ['', 'מעלית'])[1]}</small></b>
                          <small>{Math.max(1, Math.round(x.min))} דק׳</small>
                        </div>
                      ) : (
                        <div className="rs" key={i}>
                          <span className="dot" style={{background: x.d ? COL[x.d] : '#999'}} />
                          <b>יורדים בפיסטה {x.name}<br /><small>{x.d ? DN[x.d] : ''}</small></b>
                          <small>{(x.len / 1000).toFixed(1)} ק״מ</small>
                        </div>
                      ),
                    )}
                  </div>
                  <small className="mut">המסלול מחושב מהנקודה הקרובה ביותר לכל אחד מכם על הפיסטות והמעליות, לא כולל הליכה, ולא בודק אילו מעליות פתוחות כרגע.</small>
                </>
              )}
            </div>
          )}
        </div>
  )
  return (
    <div className="friends">
      <div className="fbar">
        <b>👥 חברים על המפה</b>
        <button className="chip" onClick={fitAll}>🎯 הצג את כולם</button>
        <button className="chip" onClick={locateMe}>📍 אני</button>
        <button className={'chip' + (share.sharing ? ' on' : '')} onClick={() => (share.sharing ? share.stop() : share.start())}>
          {share.sharing ? '🟢 משתף מיקום · הפסק' : '▶ התחל לשתף מיקום'}
        </button>
      </div>
      {isShabbat(now) && <div className="shn">🕯️ שבת: שיתוף המיקום מושבת.</div>}
      {share.message && <div className={'fmsg' + (share.message.error ? ' err' : '')}>{share.message.text}</div>}
      {geoErr && <div className="fmsg err">{geoErr}</div>}
      <div className="fchips">
        {friends.length ? (
          friends.map((f) => (
            <button key={f.p.id} className={'fchip' + (f.p.id === sel ? ' on' : '') + (f.l.sos ? ' sos' : '') + (f.stale ? ' stale' : '')} onClick={() => zoomTo(f)}>
              <span className="fa" style={isPhoto(f.p.p) ? {backgroundImage: `url(${f.p.p})`} : undefined}>{isPhoto(f.p.p) ? '' : (f.p.k || f.p.n).charAt(0)}</span>
              <span>{f.l.sos ? '🆘 ' : ''}{f.p.k || f.p.n}<small>{ago(f.ts, now)}</small></span>
            </button>
          ))
        ) : (
          <span className="mut">אף חבר לא משתף מיקום כרגע. כל אחד מפעיל "שיתוף מיקום" כאן או באזור האישי.</span>
        )}
      </div>

      {host && cardEl ? createPortal(cardEl, host) : null}
    </div>
  )
}
