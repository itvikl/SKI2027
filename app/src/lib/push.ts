import {Capacitor} from '@capacitor/core'
import {PushNotifications} from '@capacitor/push-notifications'
import {deleteDoc, doc, setDoc} from 'firebase/firestore'
import {getApps} from 'firebase/app'
import {getMessaging, getToken, isSupported} from 'firebase/messaging'
import {db} from './firebase'
import {isNative} from './native'

/** Push notifications need a permission prompt and a token saved where the server can find it. */
export type PushState = 'unsupported' | 'off' | 'on' | 'denied'

const KEY = 'ski_push_token'

export async function pushSupported(): Promise<boolean> {
  if (isNative) return true
  return 'Notification' in window && 'serviceWorker' in navigator && (await isSupported().catch(() => false))
}

export function pushState(): PushState {
  if (!isNative && typeof Notification !== 'undefined' && Notification.permission === 'denied') return 'denied'
  return localStorage.getItem(KEY) ? 'on' : 'off'
}

async function saveToken(token: string, uid: string, pid: string) {
  await setDoc(doc(db, 'fcm', token), {uid, pid, ts: Date.now(), platform: Capacitor.getPlatform()})
  localStorage.setItem(KEY, token)
}

export async function enablePush(uid: string, pid: string): Promise<PushState> {
  if (isNative) {
    const p = await PushNotifications.requestPermissions()
    if (p.receive !== 'granted') return 'denied'
    const token = await new Promise<string>((ok, no) => {
      void PushNotifications.addListener('registration', (t) => ok(t.value))
      void PushNotifications.addListener('registrationError', (e) => no(new Error(e.error)))
      void PushNotifications.register()
    })
    await saveToken(token, uid, pid)
    return 'on'
  }
  if (!(await pushSupported())) return 'unsupported'
  if ((await Notification.requestPermission()) !== 'granted') return 'denied'
  const reg = await navigator.serviceWorker.ready
  const token = await getToken(getMessaging(getApps()[0]), {serviceWorkerRegistration: reg})
  await saveToken(token, uid, pid)
  return 'on'
}

export async function disablePush(): Promise<PushState> {
  const token = localStorage.getItem(KEY)
  localStorage.removeItem(KEY)
  if (token) await deleteDoc(doc(db, 'fcm', token)).catch(() => {})
  return 'off'
}
