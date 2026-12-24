import {createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {onAuthStateChanged, type User} from 'firebase/auth'
import {collection, doc, getDoc, getDocs, onSnapshot, type DocumentData, type Unsubscribe} from 'firebase/firestore'
import {auth, db} from '../lib/firebase'
import {DAYS_DEFAULT} from '../lib/plan'
import {strip} from '../lib/text'
import type {Checks, Day, Expense, Loc, Me, Notice, PackCat, Person, Poll, Votes} from '../lib/types'
import type {EngineState} from '../lib/engine'

export type AuthStatus = 'loading' | 'out' | 'invited' | 'not-invited' | 'error'

export interface TripValue {
  /** Firebase user, and whether their e-mail is on the invite list (only invited users get private data). */
  user: User | null
  authStatus: AuthStatus
  /** Mutable snapshot read by the assistant engine. Read it, never render from it directly. */
  state: EngineState
  /** Changes whenever state changes, so components can re-render or refresh live answers. */
  rev: number
  notice: Notice | null
  days: Day[]
}

const Ctx = createContext<TripValue | null>(null)

const defaultDays = (): Record<number, Day> =>
  Object.fromEntries(
    DAYS_DEFAULT.map((d) => [
      d.n,
      {...d, t: strip(d.t), s: strip(d.s), st: strip(d.st ?? ''), m: strip(d.m ?? ''), notes: '', slots: d.slots.map(([a, b]) => [strip(a), strip(b)] as [string, string])},
    ]),
  )

/** Subscribes to the shared Firestore data (public) and, once signed in as an invited participant, to the private data. */
export function TripProvider({children}: {children: ReactNode}) {
  const state = useRef<EngineState>({days: defaultDays(), people: [], loc: {}, me: null, pack: null, checks: null, exps: [], polls: [], votes: []})
  const [rev, setRev] = useState(0)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [session, setSession] = useState<{user: User | null; status: AuthStatus}>({user: null, status: 'loading'})
  const bump = () => setRev((r) => r + 1)

  useEffect(() => {
    const s = state.current
    const off: Unsubscribe[] = []
    const err = () => {}

    off.push(
      onSnapshot(
        collection(db, 'plan'),
        (snap) => {
          snap.forEach((x) => {
            const o = x.data()
            const d = s.days[+x.id]
            if (!d) return
            if (typeof o.t === 'string' && o.t) d.t = strip(o.t)
            if (typeof o.s === 'string' && o.s) d.s = strip(o.s)
            if (typeof o.m === 'string' && o.m) d.m = strip(o.m)
            if (typeof o.notes === 'string') d.notes = strip(o.notes)
            if (Array.isArray(o.slots) && o.slots.length)
              d.slots = o.slots.filter((z: {h?: unknown}) => z && z.h != null).map((z: {h: unknown; x: unknown}) => [strip(z.h), strip(z.x)] as [string, string])
          })
          bump()
        },
        err,
      ),
      onSnapshot(
        collection(db, 'people'),
        (snap) => {
          s.people = snap.docs.map((d) => ({id: d.id, ...d.data()}) as Person).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0))
          bump()
        },
        err,
      ),
      onSnapshot(
        doc(db, 'trip', 'notice'),
        (snap) => {
          const d = snap.data() as Notice | undefined
          setNotice(d?.t ? d : null)
        },
        err,
      ),
    )

    // Private data: only for an invited participant. Re-subscribes on every sign-in change.
    let priv: Unsubscribe[] = []
    const stopPriv = () => {
      priv.forEach((f) => f())
      priv = []
      s.me = null
      s.loc = {}
      s.checks = null
      s.exps = []
      s.polls = []
      s.votes = []
    }
    let seq = 0
    off.push(
      onAuthStateChanged(auth, async (u) => {
        const mine = ++seq
        stopPriv()
        bump()
        if (!u?.email) return setSession({user: null, status: 'out'})
        let me: Me
        try {
          const inv = await getDoc(doc(db, 'invites', u.email.toLowerCase()))
          if (mine !== seq) return
          if (!inv.exists()) return setSession({user: u, status: 'not-invited'})
          me = {uid: u.uid, pid: inv.data().pid, name: inv.data().name ?? '', email: u.email}
        } catch {
          return setSession({user: u, status: 'error'})
        }
        s.me = me
        setSession({user: u, status: 'invited'})
        const col = (name: string, fn: (docs: {id: string; data(): DocumentData}[]) => void) =>
          priv.push(onSnapshot(collection(db, name), (snap) => (fn(snap.docs), bump()), err))
        col('loc', (docs) => {
          s.loc = {}
          docs.forEach((x) => {
            const d = x.data() as Loc
            s.loc[d.pid || x.id] = d
          })
        })
        col('expenses', (docs) => (s.exps = docs.map((d) => ({id: d.id, ...d.data()}) as Expense)))
        col('polls', (docs) => (s.polls = docs.map((d) => ({id: d.id, ...d.data()}) as Poll)))
        col('myvotes', (docs) => (s.votes = docs.map((d) => d.data() as Votes)))
        priv.push(
          onSnapshot(doc(db, 'trip', 'pack'), (snap) => ((s.pack = (snap.data() as {cats?: PackCat[]} | undefined)?.cats ?? null), bump()), err),
          onSnapshot(doc(db, 'checks', u.uid), (snap) => ((s.checks = (snap.data() as Checks | undefined) ?? {}), bump()), err),
        )
        bump()
      }),
      stopPriv,
    )
    return () => off.forEach((f) => f())
  }, [])

  const value = useMemo<TripValue>(
    () => ({user: session.user, authStatus: session.status, state: state.current, rev, notice, days: Object.values(state.current.days).sort((a, b) => a.n - b.n)}),
    [rev, notice, session],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTrip(): TripValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useTrip must be used inside <TripProvider>')
  return v
}

/** One-off read of the public leaderboard summaries (the assistant asks for it only when needed). */
export async function fetchSkipub() {
  return (await getDocs(collection(db, 'skipub'))).docs.map((d) => d.data()) as {name: string; days?: Record<string, {rk?: number; rn?: number; v?: number; mx?: number}>}[]
}
