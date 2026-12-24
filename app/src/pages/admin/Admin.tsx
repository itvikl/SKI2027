import {useEffect, useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import {collection, doc, getDoc, getDocs} from 'firebase/firestore'
import {auth, db} from '../../lib/firebase'
import {Msg, errText, useFlash} from './common'
import NoticeTab from './NoticeTab'
import PackTab from './PackTab'
import PeopleTab from './PeopleTab'
import PlanTab from './PlanTab'
import RoutesTab from './RoutesTab'
import UsersTab from './UsersTab'
import './admin.css'

type View = 'loading' | 'auth' | 'verify' | 'noaccess' | 'app'
const TABS = [['plan', 'תוכנית ימים'], ['routes', 'מסלולים'], ['people', 'משתתפים'], ['pack', 'ציוד'], ['notice', 'הודעה לקבוצה']] as const
type Tab = (typeof TABS)[number][0] | 'users'

export default function Admin() {
  const [view, setView] = useState<View>('loading')
  const [user, setUser] = useState<User | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [tab, setTab] = useState<Tab>('plan')
  const [seen, setSeen] = useState<Set<Tab>>(new Set(['plan']))
  const [em, setEm] = useState('')
  const [pw, setPw] = useState('')
  const [a, setA] = useFlash()
  const [v, setV] = useFlash()
  const gen = useRef(0)

  const boot = async (u: User) => {
    const g = ++gen.current
    await u.getIdToken(true)
    let admin = false
    try {
      await getDocs(collection(db, 'users'))
      admin = true
    } catch {
      /* not an admin */
    }
    let ok = admin
    if (!ok) {
      try {
        const s = await getDoc(doc(db, 'users', (u.email ?? '').toLowerCase()))
        ok = s.exists() && s.data().role === 'editor'
      } catch {
        /* no access */
      }
    }
    if (g !== gen.current) return
    setIsAdmin(admin)
    setView(ok ? 'app' : 'noaccess')
  }

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        if (!u) {
          gen.current++
          return setView('auth')
        }
        void boot(u)
      }),
    [],
  )

  const go = (t: Tab) => {
    setTab(t)
    setSeen((s) => new Set(s).add(t))
  }
  const run = async (f: () => Promise<unknown>, set: typeof setA, ok?: string) => {
    try {
      set(null)
      await f()
      if (ok) set({text: ok, kind: 'ok'})
    } catch (e) {
      set({text: errText(e), kind: 'err'})
    }
  }

  let body
  if (view === 'loading') body = <p style={{textAlign: 'center', marginTop: 40}}>טוען...</p>
  else if (view === 'auth')
    body = (
      <section className="card" style={{maxWidth: 440, margin: '30px auto'}}>
        <h2>כניסה</h2>
        <label>אימייל</label><input type="email" autoComplete="username" dir="ltr" value={em} onChange={(e) => setEm(e.target.value)} />
        <label>סיסמה (לפחות 6 תווים)</label><input type="password" autoComplete="current-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} />
        <div className="row" style={{marginTop: 14}}>
          <button onClick={() => void run(() => signInWithEmailAndPassword(auth, em.trim(), pw), setA)}>כניסה</button>
          <button className="alt" onClick={() => void run(() => createUserWithEmailAndPassword(auth, em.trim(), pw), setA)}>הרשמה ראשונה</button>
          <button className="alt" onClick={() => em.trim() ? void run(() => sendPasswordResetEmail(auth, em.trim()), setA, 'נשלח מייל לאיפוס סיסמה') : setA({text: 'כתוב קודם את האימייל', kind: 'err'})}>שכחתי סיסמה</button>
        </div>
        <Msg m={a} />
        <p><small className="mut">הרשמה ראשונה: מי שהאדמין הוסיף לרשימה נרשם כאן עם אותו אימייל וסיסמה לבחירתו, ונכנס מיד.</small></p>
      </section>
    )
  else if (view === 'noaccess')
    body = (
      <section className="card" style={{maxWidth: 520, margin: '30px auto'}}>
        <h2>אין הרשאת עריכה</h2>
        <p>האימייל הזה עדיין לא ברשימת העורכים. בקש מהאדמין להוסיף אותו, ואז רענן.</p>
        {user && !user.emailVerified && <div className="row"><button className="alt" onClick={() => setView('verify')}>צריך לאמת אימייל?</button></div>}
      </section>
    )
  else if (view === 'verify')
    body = (
      <section className="card" style={{maxWidth: 520, margin: '30px auto'}}>
        <h2>צריך לאמת את האימייל</h2>
        <p>שלחנו קישור אימות. אחרי שלחצת עליו, לחץ "בדקתי".</p>
        <div className="row">
          <button onClick={async () => { if (!user) return; await user.reload(); setView('loading'); void boot(auth.currentUser!) }}>בדקתי</button>
          <button className="alt" onClick={() => user && void run(() => sendEmailVerification(user), setV, 'נשלח שוב')}>שלח שוב</button>
        </div>
        <Msg m={v} />
      </section>
    )
  else
    body = (
      <>
        <div className="tabs">
          {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}>{l}</button>)}
          {isAdmin && <button className={tab === 'users' ? 'on' : ''} onClick={() => go('users')}>משתמשים</button>}
        </div>
        {/* Tabs stay mounted once opened, so unsaved edits are kept when switching. */}
        {seen.has('plan') && <div className={tab === 'plan' ? '' : 'hide'}><PlanTab /></div>}
        {seen.has('routes') && <div className={tab === 'routes' ? '' : 'hide'}><RoutesTab visible={tab === 'routes'} /></div>}
        {seen.has('people') && <div className={tab === 'people' ? '' : 'hide'}><PeopleTab /></div>}
        {seen.has('pack') && <div className={tab === 'pack' ? '' : 'hide'}><PackTab /></div>}
        {seen.has('notice') && <div className={tab === 'notice' ? '' : 'hide'}><NoticeTab /></div>}
        {isAdmin && seen.has('users') && <div className={tab === 'users' ? '' : 'hide'}><UsersTab /></div>}
      </>
    )

  return (
    <div className="adminpage">
      <header>
        <b>🏔️ ניהול · ואל טורנס 2027</b>
        <div className="row">
          <span>{user?.email}</span>
          <Link to="/">לאתר</Link>
          {user && <button className="alt" onClick={() => void signOut(auth)}>התנתקות</button>}
        </div>
      </header>
      <div className="adminmain">{body}</div>
    </div>
  )
}
