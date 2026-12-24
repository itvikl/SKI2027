import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {deleteDoc, doc, setDoc} from 'firebase/firestore'
import {db} from '../lib/firebase'
import {shouldWrite} from '../lib/locshare'
import type {LatLon} from '../lib/types'
import {isShabbat} from '../lib/wx'
import {useTrip} from './TripContext'

export interface ShareValue {
  sharing: boolean
  sosOn: boolean
  message: {text: string; error: boolean} | null
  /** Latest position of this device while sharing (not stored anywhere else). */
  myPos: LatLon | null
  start(): void
  stop(): void
  sos(): void
  clearSos(): void
}

const Ctx = createContext<ShareValue | null>(null)
const KEY = 'ski_share'

/**
 * Live location sharing. It lives at the app level so it keeps running when you move between screens.
 * It never runs during Shabbat, writes sparingly (see locshare.ts) and deletes your location when stopped.
 */
export function ShareProvider({children}: {children: ReactNode}) {
  const {state, authStatus, user} = useTrip()
  const me = authStatus === 'invited' ? state.me : null
  const [sharing, setSharing] = useState(false)
  const [sosOn, setSosOn] = useState(false)
  const [message, setMessage] = useState<ShareValue['message']>(null)
  const [myPos, setMyPos] = useState<LatLon | null>(null)
  const watch = useRef<number | null>(null)
  const wake = useRef<WakeLockSentinel | null>(null)
  const track = useRef({lastWriteAt: 0, lastPos: null as LatLon | null, sosOn: false})
  const meRef = useRef(me)
  meRef.current = me

  const note = (text: string, error = false) => setMessage(text ? {text, error} : null)

  const write = useCallback(async (c: GeolocationCoordinates, sos: boolean) => {
    const m = meRef.current
    if (!m) return
    track.current.lastWriteAt = Date.now()
    track.current.lastPos = {lat: c.latitude, lon: c.longitude}
    try {
      await setDoc(doc(db, 'loc', m.uid), {
        pid: m.pid,
        name: m.name,
        lat: c.latitude,
        lon: c.longitude,
        alt: c.altitude == null ? null : Math.round(c.altitude),
        acc: Math.round(c.accuracy || 0),
        ts: Date.now(),
        sos,
      })
      note(sos ? '🆘 ה-SOS נשלח לקבוצה.' : '')
    } catch (e) {
      note('לא הצלחנו לשתף: ' + ((e as {code?: string}).code ?? 'שגיאה'), true)
    }
  }, [])

  const halt = useCallback(async (deleteLoc: boolean) => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    wake.current?.release().catch(() => {})
    wake.current = null
    track.current = {lastWriteAt: 0, lastPos: null, sosOn: false}
    setSharing(false)
    setSosOn(false)
    const m = meRef.current
    if (deleteLoc && m) await deleteDoc(doc(db, 'loc', m.uid)).catch(() => {})
  }, [])

  const start = useCallback(
    (silent = false) => {
      if (isShabbat()) return silent ? undefined : note('🕯️ שבת: שיתוף המיקום מושבת עד צאת השבת.', true)
      if (!navigator.geolocation) return note('המכשיר לא תומך במיקום', true)
      if (watch.current !== null) return
      watch.current = navigator.geolocation.watchPosition(
        (p) => {
          const pos = {lat: p.coords.latitude, lon: p.coords.longitude}
          setMyPos(pos)
          if (shouldWrite(track.current, pos, Date.now())) void write(p.coords, track.current.sosOn)
        },
        (e) => {
          note(e.code === 1 ? 'לא אישרת גישה למיקום' : 'מיקום: ' + e.message, true)
          localStorage.removeItem(KEY)
          void halt(false)
        },
        {enableHighAccuracy: true, maximumAge: 5000, timeout: 30000},
      )
      navigator.wakeLock?.request('screen').then((w) => (wake.current = w)).catch(() => {})
      localStorage.setItem(KEY, '1')
      setSharing(true)
      note('🟢 משתף מיקום. השאר את הדף פתוח והמסך דלוק.')
    },
    [halt, write],
  )

  const stop = useCallback(() => {
    localStorage.removeItem(KEY)
    void halt(true)
    note('השיתוף הופסק והמיקום שלך נמחק.')
  }, [halt])

  const sos = useCallback(() => {
    if (!confirm('לשלוח SOS עם המיקום שלך לכל הקבוצה?\nזה לא מזמין עזרה רשמית. בסכנה חייגו 112.')) return
    if (!navigator.geolocation) return note('אין מיקום במכשיר', true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        track.current.sosOn = true
        setSosOn(true)
        void write(p.coords, true)
        if (watch.current === null) note('🆘 נשלח. כדי שהמיקום יתעדכן, הפעל "שיתוף מיקום".')
      },
      (e) => note('לא הצלחנו לקבל מיקום: ' + e.message, true),
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
    )
  }, [write])

  const clearSos = useCallback(() => {
    track.current.sosOn = false
    setSosOn(false)
    navigator.geolocation.getCurrentPosition(
      (p) => void write(p.coords, false),
      () => {
        const m = meRef.current
        if (m) void deleteDoc(doc(db, 'loc', m.uid)).catch(() => {})
      },
      {timeout: 8000},
    )
  }, [write])

  // resume after reload if sharing was on; stop when signing out
  useEffect(() => {
    if (me && localStorage.getItem(KEY) === '1') start(true)
    if (!me && authStatus !== 'loading') void halt(false)
  }, [me?.uid, authStatus]) // eslint-disable-line react-hooks/exhaustive-deps

  // Shabbat begins: stop and do not come back by itself
  useEffect(() => {
    const t = setInterval(() => {
      if (watch.current !== null && isShabbat()) {
        localStorage.removeItem(KEY)
        void halt(true)
        note('🕯️ נכנסה שבת: השיתוף נעצר. הוא לא יחזור לבד.', true)
      }
    }, 30000)
    return () => clearInterval(t)
  }, [halt])

  // leaving the page entirely (not just a route change): release the GPS, keep the flag for the next visit
  useEffect(() => {
    const off = () => {
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    }
    addEventListener('pagehide', off)
    return () => removeEventListener('pagehide', off)
  }, [])

  void user
  const value = useMemo<ShareValue>(
    () => ({sharing, sosOn, message, myPos, start: () => start(false), stop, sos, clearSos}),
    [sharing, sosOn, message, myPos, start, stop, sos, clearSos],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useShare(): ShareValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useShare must be used inside <ShareProvider>')
  return v
}
