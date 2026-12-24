import {Capacitor, CapacitorHttp, registerPlugin} from '@capacitor/core'
import {getIdToken} from 'firebase/auth'
import {auth} from './firebase'

/** True inside the Android app (Capacitor), false in a normal browser. */
export const isNative = Capacitor.isNativePlatform()

export interface Fix {
  lat: number
  lon: number
  alt: number | null
  acc: number
}

interface NativeLocation {
  latitude: number
  longitude: number
  accuracy: number
  altitude: number | null
  time: number | null
}
interface BgPlugin {
  addWatcher(
    o: {backgroundMessage?: string; backgroundTitle?: string; requestPermissions?: boolean; stale?: boolean; distanceFilter?: number},
    cb: (l?: NativeLocation, e?: {code?: string; message?: string}) => void,
  ): Promise<string>
  removeWatcher(o: {id: string}): Promise<void>
  openSettings(): Promise<void>
}
const Bg = registerPlugin<BgPlugin>('BackgroundGeolocation')

/**
 * Location updates that keep arriving with the screen off (an Android foreground service with a visible
 * notification). Returns a function that stops them.
 */
export async function watchBackground(onFix: (f: Fix) => void, onError: (code: string, msg: string) => void): Promise<() => void> {
  const id = await Bg.addWatcher(
    {
      backgroundTitle: 'Val Thorens 2027 · משתף מיקום',
      backgroundMessage: 'המיקום שלך משותף עם הקבוצה. לעצירה פתחו את האפליקציה ולחצו "הפסק שיתוף".',
      requestPermissions: true,
      stale: false,
      distanceFilter: 10,
    },
    (l, e) => {
      if (e) {
        if (e.code === 'NOT_AUTHORIZED') void Bg.openSettings().catch(() => {})
        return onError(e.code ?? '', e.message ?? '')
      }
      if (l) onFix({lat: l.latitude, lon: l.longitude, alt: l.altitude == null ? null : Math.round(l.altitude), acc: Math.round(l.accuracy || 0)})
    },
  )
  return () => void Bg.removeWatcher({id}).catch(() => {})
}

const PROJECT = 'ski2027-b048d'

/**
 * Writes the user's own location document over the native HTTP stack. Android throttles network calls made
 * by the web view once the app has been in the background for a few minutes, the native stack is not throttled.
 */
export async function writeLocNative(uid: string, d: {pid: string; name: string; lat: number; lon: number; alt: number | null; acc: number; ts: number; sos: boolean}) {
  const user = auth.currentUser
  if (!user) throw new Error('auth')
  const token = await getIdToken(user)
  const f: Record<string, unknown> = {
    pid: {stringValue: d.pid},
    name: {stringValue: d.name},
    lat: {doubleValue: d.lat},
    lon: {doubleValue: d.lon},
    alt: d.alt == null ? {nullValue: null} : {integerValue: String(d.alt)},
    acc: {integerValue: String(d.acc)},
    ts: {integerValue: String(d.ts)},
    sos: {booleanValue: d.sos},
  }
  const r = await CapacitorHttp.request({
    url: `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/loc/${encodeURIComponent(uid)}`,
    method: 'PATCH',
    headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
    data: {fields: f},
  })
  if (r.status < 200 || r.status >= 300) throw Object.assign(new Error('http'), {code: 'http-' + r.status})
}
