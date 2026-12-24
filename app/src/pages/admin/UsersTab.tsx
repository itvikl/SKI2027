import {useEffect, useState} from 'react'
import {collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {Msg, attempt, useFlash} from './common'

export default function UsersTab() {
  const [rows, setRows] = useState<{id: string; role: string}[]>([])
  const [em, setEm] = useState('')
  const [m, setM] = useFlash()
  useEffect(() => onSnapshot(collection(db, 'users'), (s) => setRows(s.docs.map((d) => ({id: d.id, role: String(d.data().role ?? '')}))), () => {}), [])

  return (
    <div className="card">
      <h2>משתמשים</h2>
      <p><small className="mut">עורכים יכולים לערוך תוכנית ומסלולים. הוספה לרשימה נותנת הרשאה ברגע שהאימייל נרשם ומאומת. מחיקה מהרשימה מבטלת את ההרשאה מיד. חשבון הכניסה עצמו נשאר ב-Firebase ואין לו שום הרשאה.</small></p>
      <div className="row">
        <input type="email" placeholder="אימייל של העורך" dir="ltr" style={{width: 280}} value={em} onChange={(e) => setEm(e.target.value)} />
        <button onClick={() => {
          const a = em.trim().toLowerCase()
          if (!/^\S+@\S+\.\S+$/.test(a)) return setM({text: 'אימייל לא תקין', kind: 'err'})
          void attempt(async () => { await setDoc(doc(db, 'users', a), {email: a, role: 'editor', ts: serverTimestamp()}); setEm('') }, setM, 'נוסף. הוא נרשם בדף הזה עם אותו אימייל ובוחר סיסמה.')
        }}>הוסף עורך</button>
      </div>
      <Msg m={m} />
      <table style={{marginTop: 12}}>
        <thead><tr><th>אימייל</th><th>תפקיד</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td dir="ltr">{r.id}</td><td>{r.role}</td>
              <td><button className="alt red" onClick={() => confirm('להסיר את ' + r.id + '?') && void attempt(() => deleteDoc(doc(db, 'users', r.id)), setM)}>הסר</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
