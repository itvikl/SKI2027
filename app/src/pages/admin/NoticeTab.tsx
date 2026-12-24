import {useEffect, useState} from 'react'
import {doc, onSnapshot, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {Msg, attempt, useFlash} from './common'

const TPL: [string, string][] = [
  ['שינוי תוכנית', 'התוכנית של היום השתנתה, בדקו באתר'],
  ['יציאה מוקדמת', 'היציאה מוקדמת, נפגשים בלובי'],
  ['מזג אוויר', 'רוח חזקה, ייתכן ששינוי בתוכנית. עקבו אחרי ההודעות'],
  ['נקודת מפגש', 'נקודת המפגש השתנתה: '],
]

export default function NoticeTab() {
  const [text, setText] = useState('')
  const [cur, setCur] = useState('')
  const [m, setM] = useFlash()
  useEffect(() => onSnapshot(doc(db, 'trip', 'notice'), (s) => setCur((s.data() as {t?: string} | undefined)?.t ?? ''), () => {}), [])
  const put = (t: string) => setDoc(doc(db, 'trip', 'notice'), {t, ts: Date.now(), id: String(Date.now())})

  return (
    <div className="card">
      <h2>הודעה לקבוצה</h2>
      <p><small className="mut">ההודעה מופיעה כסרגל צהוב בראש האתר והאזור האישי אצל כל מי שפותח אותם, ובמכשירים שאישרו התראות גם כהתראה. היא מתעדכנת בזמן אמת, אבל כל עוד הדף סגור אין התראה לטלפון (התראת Push אמיתית דורשת שרת).</small></p>
      <div className="row" style={{marginBottom: 8}}>
        {TPL.map(([l, t]) => <button key={l} className="alt" onClick={() => setText(t)}>{l}</button>)}
      </div>
      <textarea maxLength={200} placeholder="טקסט ההודעה (עד 200 תווים)" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row" style={{marginTop: 8}}>
        <button onClick={() => {
          const t = text.trim()
          if (!t) return setM({text: 'כתוב הודעה', kind: 'err'})
          void attempt(async () => { await put(t.slice(0, 200)); setText('') }, setM, 'נשלח. כולם יראו את הסרגל.')
        }}>שלח לכולם</button>
        <button className="alt red" onClick={() => void attempt(() => put(''), setM, 'נוקה')}>נקה הודעה</button>
      </div>
      <Msg m={m} />
      <p>{cur ? <><small className="mut">ההודעה הפעילה כרגע:</small><br /><b>{cur}</b></> : <small className="mut">אין הודעה פעילה.</small>}</p>
    </div>
  )
}
