import {useCallback, useEffect, useRef, useState} from 'react'
import {doc, onSnapshot, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import type {Me, Profile} from '../../lib/types'

export interface Extra {
  t: string
  d: boolean
}
export interface ChecksState {
  done: Record<string, boolean>
  extra: Extra[]
  prof: Profile
}

const DEFAULT_PROF: Profile = {lvl: 'mid', gear: 'own', off: false}

/**
 * Packing checks, personal extras and profile (one document per user). Edits apply immediately on screen
 * and are saved after 400 ms. Incoming changes are ignored while an edit is waiting to be saved.
 * Creates the document on first visit, so the admin can see who has started packing.
 */
export function useChecks(me: Me, onError: (text: string) => void) {
  const [st, setSt] = useState<ChecksState>({done: {}, extra: [], prof: DEFAULT_PROF})
  const [ready, setReady] = useState(false)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef(st)
  latest.current = st

  useEffect(() => {
    const ref = doc(db, 'checks', me.uid)
    return onSnapshot(
      ref,
      (snap) => {
        const d = snap.data() as Partial<ChecksState> | undefined
        if (!snap.exists()) {
          void setDoc(ref, {name: me.name, pid: me.pid, email: me.email, done: {}, extra: [], prof: DEFAULT_PROF}).catch(() => {})
        }
        if (!dirty.current) setSt({done: d?.done ?? {}, extra: d?.extra ?? [], prof: {...DEFAULT_PROF, ...d?.prof}})
        setReady(true)
      },
      () => setReady(true),
    )
  }, [me.uid, me.name, me.pid, me.email])

  const save = useCallback(
    (next: ChecksState) => {
      setSt(next)
      dirty.current = true
      clearTimeout(timer.current)
      timer.current = setTimeout(async () => {
        try {
          const s = latest.current
          await setDoc(doc(db, 'checks', me.uid), {name: me.name, pid: me.pid, email: me.email, done: s.done, extra: s.extra, prof: s.prof})
          onError('')
        } catch (e) {
          onError('לא הצלחנו לשמור: ' + ((e as {code?: string}).code ?? ''))
        }
        dirty.current = false
      }, 400)
    },
    [me.uid, me.name, me.pid, me.email, onError],
  )

  return {st, ready, save}
}
