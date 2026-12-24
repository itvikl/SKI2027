import {useState} from 'react'
import {signOut} from 'firebase/auth'
import {Link} from 'react-router-dom'
import {auth} from '../../lib/firebase'
import {useShare} from '../../data/ShareContext'
import {useTrip} from '../../data/TripContext'
import Avatar from './Avatar'
import ExpensesCard from './ExpensesCard'
import GalleryCard from './GalleryCard'
import LocationCard from './LocationCard'
import Login from './Login'
import PackingCards from './PackingCards'
import PushCard from './PushCard'
import PollsCard from './PollsCard'
import SkiCard from './SkiCard'
import Welcome from './Welcome'
import './me.css'
import type {Note} from './errors'

export default function Me() {
  const {authStatus, state, rev} = useTrip()
  const share = useShare()
  const [msg, setMsg] = useState<Note | null>(null)
  const onMsg = (text: string, kind?: 'ok' | 'err') => setMsg(text ? {text, kind} : null)
  void rev

  const me = state.me
  const photo = state.people.find((p) => p.id === me?.pid)?.p

  let body
  if (authStatus === 'loading') body = <p className="mut" style={{textAlign: 'center', marginTop: 40}}>טוען...</p>
  else if (authStatus === 'out') body = <Login />
  else if (authStatus === 'not-invited')
    body = (
      <section className="card" style={{maxWidth: 520, margin: '30px auto'}}>
        <h2>האימייל שלך לא ברשימה</h2>
        <p>התחברת, אבל האימייל הזה לא ברשימת המשתתפים. בקש מהאדמין להוסיף אותו.</p>
        <button onClick={() => void signOut(auth)}>התנתקות</button>
      </section>
    )
  else if (authStatus === 'error') body = <div className="msg err">שגיאה בטעינת הנתונים. נסו לרענן.</div>
  else if (!me) body = <p className="mut" style={{textAlign: 'center', marginTop: 40}}>טוען...</p>
  else
    body = (
      <>
        <Welcome name={me.name} photo={photo} />
        <PackingCards me={me} photo={photo} onError={(t) => onMsg(t, 'err')} />
        <div className="jump">
          <a href="#c-loc">📍 מיקום</a><a href="#c-exp">💶 הוצאות</a><a href="#c-poll">🗳️ הצבעות</a><a href="#c-gal">📷 תמונות</a><a href="#c-ski">⛷️ יומן גלישה</a>
        </div>
        <PushCard me={me} />
        <LocationCard />
        <ExpensesCard onMsg={onMsg} />
        <PollsCard onMsg={onMsg} />
        <GalleryCard onMsg={onMsg} />
        <SkiCard onMsg={onMsg} />
        {msg && <div className={'msg ' + (msg.kind ?? '')}>{msg.text}</div>}
        <p style={{textAlign: 'center'}}>
          <Link className="go" to="/" style={{display: 'inline-block', fontSize: 18, padding: '12px 28px'}}>🏔️ כניסה לאתר</Link>
        </p>
      </>
    )

  return (
    <div className="mepage">
      {me && authStatus === 'invited' && (
        <header className="mepage-head">
          <b>🏔️ האזור האישי · ואל טורנס 2027</b>
          <div className="row">
            <Avatar photo={photo} name={me.name} size="md" />
            <span className="mut">{me.name}</span>
            <button className="alt" onClick={() => { share.stop(); void signOut(auth) }}>התנתקות</button>
          </div>
        </header>
      )}
      <div className="mepage-main">{body}</div>
    </div>
  )
}
