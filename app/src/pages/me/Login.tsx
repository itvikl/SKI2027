import {useState} from 'react'
import {createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword} from 'firebase/auth'
import {doc, getDoc} from 'firebase/firestore'
import {Link} from 'react-router-dom'
import {auth, db} from '../../lib/firebase'
import Avatar from './Avatar'
import {errText, type Note} from './errors'

/** Sign-in is only for people on the invite list: e-mail first, then password (or first-time password). */
export default function Login() {
  const [step, setStep] = useState<1 | 2>(1)
  const [email, setEmail] = useState('')
  const [who, setWho] = useState<{name: string; photo: string} | null>(null)
  const [first, setFirst] = useState(false)
  const [pw, setPw] = useState('')
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')
  const [note, setNote] = useState<Note | null>(null)
  const err = (e: unknown) => setNote({text: errText(e), kind: 'err'})

  const next = async () => {
    setNote(null)
    const em = email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(em)) return setNote({text: 'כתוב אימייל תקין', kind: 'err'})
    try {
      const inv = await getDoc(doc(db, 'invites', em))
      if (!inv.exists()) return setNote({text: 'האימייל הזה לא ברשימת המשתתפים. בקש מהאדמין להוסיף אותו.', kind: 'err'})
      let photo = ''
      try {
        photo = ((await getDoc(doc(db, 'people', inv.data().pid || 'x'))).data() as {p?: string} | undefined)?.p ?? ''
      } catch {
        /* the avatar is optional */
      }
      setEmail(em)
      setWho({name: inv.data().name ?? '', photo})
      setFirst(false)
      setStep(2)
    } catch (e) {
      err(e)
    }
  }

  const login = async () => {
    setNote(null)
    try {
      await signInWithEmailAndPassword(auth, email, pw)
    } catch (e) {
      const code = (e as {code?: string}).code
      setNote({text: errText(e) + (code === 'auth/invalid-credential' ? '. אם זו הפעם הראשונה שלך, לחץ "פעם ראשונה".' : ''), kind: 'err'})
    }
  }

  const register = async () => {
    setNote(null)
    if (pw1.length < 6) return setNote({text: 'הסיסמה קצרה מדי, לפחות 6 תווים', kind: 'err'})
    if (pw1 !== pw2) return setNote({text: 'הסיסמאות לא זהות', kind: 'err'})
    try {
      sessionStorage.setItem('ski_justreg', '1')
      await createUserWithEmailAndPassword(auth, email, pw1)
    } catch (e) {
      sessionStorage.removeItem('ski_justreg')
      const code = (e as {code?: string}).code
      setNote({text: code === 'auth/email-already-in-use' ? 'כבר נרשמת עם האימייל הזה. לחץ "כבר נרשמתי" וכנס עם הסיסמה, או "שכחתי סיסמה".' : errText(e), kind: 'err'})
    }
  }

  const forgot = async () => {
    try {
      await sendPasswordResetEmail(auth, email)
      setNote({text: 'נשלח מייל לאיפוס סיסמה', kind: 'ok'})
    } catch (e) {
      err(e)
    }
  }

  return (
    <section className="card" style={{maxWidth: 440, margin: '30px auto'}}>
      <h2>כניסה לאזור האישי</h2>
      {step === 1 ? (
        <div>
          <label htmlFor="em">האימייל שמסרת לאדמין</label>
          <input id="em" type="email" autoComplete="username" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void next()} />
          <div className="row" style={{marginTop: 14}}>
            <button onClick={() => void next()}>המשך</button>
          </div>
        </div>
      ) : (
        <div>
          <div style={{margin: '0 0 8px', fontWeight: 800, textAlign: 'center'}}>
            <Avatar photo={who?.photo} name={who?.name} size="lg" />
            <div>ברוך הבא {who?.name}</div>
          </div>
          <div className="row" style={{marginBottom: 8}}>
            <button className={'alt' + (!first ? ' on' : '')} onClick={() => (setFirst(false), setNote(null))}>
              כבר נרשמתי
            </button>
            <button className={'alt' + (first ? ' on' : '')} onClick={() => (setFirst(true), setNote(null))}>
              פעם ראשונה
            </button>
          </div>
          {!first ? (
            <div>
              <label htmlFor="pw">סיסמה</label>
              <input id="pw" type="password" autoComplete="current-password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void login()} />
              <div className="row" style={{marginTop: 14}}>
                <button onClick={() => void login()}>כניסה</button>
                <button className="alt" onClick={() => void forgot()}>
                  שכחתי סיסמה
                </button>
              </div>
            </div>
          ) : (
            <div>
              <p className="mut" style={{margin: 0}}>בחר סיסמה לעצמך (לפחות 6 תווים). בפעם הבאה תכנס איתה.</p>
              <label htmlFor="pw1">סיסמה חדשה</label>
              <input id="pw1" type="password" autoComplete="new-password" dir="ltr" value={pw1} onChange={(e) => setPw1(e.target.value)} />
              <label htmlFor="pw2">חזרה על הסיסמה</label>
              <input id="pw2" type="password" autoComplete="new-password" dir="ltr" value={pw2} onChange={(e) => setPw2(e.target.value)} />
              <div className="row" style={{marginTop: 14}}>
                <button onClick={() => void register()}>קבע סיסמה וכנס</button>
              </div>
            </div>
          )}
          <p style={{margin: '12px 0 0'}}>
            <a href="#" className="mut" onClick={(e) => (e.preventDefault(), setStep(1), setNote(null))}>
              להחליף אימייל
            </a>
          </p>
        </div>
      )}
      {note && <div className={'msg ' + (note.kind ?? '')}>{note.text}</div>}
      <p style={{margin: '14px 0 0'}}>
        <Link className="go" to="/" style={{display: 'inline-block'}}>
          🏔️ כניסה לאתר בלי להתחבר
        </Link>
      </p>
    </section>
  )
}
