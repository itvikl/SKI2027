import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {deleteDoc, doc, setDoc} from 'firebase/firestore'
import {db} from '../lib/firebase'
import {shouldWrite} from '../lib/locshare'
import type {LatLon} from '../lib/types'
import {isNative, watchBackground, writeLocNative, type Fix} from '../lib/native'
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
const fixOf = (c: GeolocationCoordinates): Fix => ({lat: c.latitude, lon: c.longitude, alt: c.altitude == null ? null : Math.round(c.altitude), acc: Math.round(c.accuracy || 0)})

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
  const nativeStop = useRef<(() => void) | null>(null)
  const starting = useRef(false)
  const wake = useRef<WakeLockSentinel | null>(null)
  const track = useRef({lastWriteAt: 0, lastPos: null as LatLon | null, sosOn: false})
  const meRef = useRef(me)
  meRef.current = me

  const note = (text: string, error = false) => setMessage(text ? {text, error} : null)

  const write = useCallback(async (c: Fix, sos: boolean) => {
    const m = meRef.current
    if (!m) return
    track.current.lastWriteAt = Date.now()
    track.current.lastPos = {lat: c.lat, lon: c.lon}
    try {
      const d = {pid: m.pid, name: m.name, lat: c.lat, lon: c.lon, alt: c.alt, acc: c.acc, ts: Date.now(), sos}
      if (isNative) await writeLocNative(m.uid, d)
      else await setDoc(doc(db, 'loc', m.uid), d)
      note(sos ? '🆘 ה-SOS נשלח לקבוצה.' : '')
    } catch (e) {
      note('לא הצלחנו לשתף: ' + ((e as {code?: string}).code ?? 'שגיאה'), true)
    }
  }, [])

  const halt = useCallback(async (deleteLoc: boolean) => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    nativeStop.current?.()
    nativeStop.current = null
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
      if (!isNative && !navigator.geolocation) return note('המכשיר לא תומך במיקום', true)
      if (watch.current !== null || nativeStop.current || starting.current) return
      const onFix = (f: Fix) => {
        const pos = {lat: f.lat, lon: f.lon}
        setMyPos(pos)
        if (shouldWrite(track.current, pos, Date.now())) void write(f, track.current.sosOn)
      }
      if (isNative) {
        starting.current = true
        watchBackground(onFix, (code, msg) => {
          note(code === 'NOT_AUTHORIZED' ? 'לא אישרת גישה למיקום. אפשר לאשר בהגדרות האפליקציה.' : 'מיקום: ' + msg, true)
          localStorage.removeItem(KEY)
          void halt(false)
        })
          .then((stopFn) => {
            nativeStop.current = stopFn
            localStorage.setItem(KEY, '1')
            setSharing(true)
            note('🟢 משתף מיקום, גם כשהמסך כבוי. בשורת ההתראות מופיעה הודעה שהשיתוף פעיל.')
          })
          .catch(() => note('לא הצלחנו להפעיל שיתוף מיקום ברקע', true))
          .finally(() => (starting.current = false))
        return
      }
      watch.current = navigator.geolocation.watchPosition(
        (p) => onFix({lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude == null ? null : Math.round(p.coords.altitude), acc: Math.round(p.coords.accuracy || 0)}),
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
        void write(fixOf(p.coords), true)
        if (watch.current === null && !nativeStop.current) note('🆘 נשלח. כדי שהמיקום יתעדכן, הפעל "שיתוף מיקום".')
      },
      (e) => note('לא הצלחנו לקבל מיקום: ' + e.message, true),
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
    )
  }, [write])

  const clearSos = useCallback(() => {
    track.current.sosOn = false
    setSosOn(false)
    navigator.geolocation.getCurrentPosition(
      (p) => void write(fixOf(p.coords), false),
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
      if ((watch.current !== null || nativeStop.current) && isShabbat()) {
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
      // The native service keeps running in the background; only the browser watch is released.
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
