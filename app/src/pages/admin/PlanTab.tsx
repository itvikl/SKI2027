import {useEffect, useState} from 'react'
import {collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {DAYS_DEFAULT} from '../../lib/plan'
import {DayButtons, Msg, attempt, move, useFlash} from './common'

interface PlanDoc {
  t?: string
  s?: string
  st?: string
  m?: string
  notes?: string
  slots?: {h: string; x: string}[]
}
interface Slot {
  h: string
  x: string
}

export default function PlanTab() {
  const [plan, setPlan] = useState<Record<string, PlanDoc>>({})
  const [day, setDay] = useState(DAYS_DEFAULT[0].n)
  useEffect(
    () => onSnapshot(collection(db, 'plan'), (s) => setPlan(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as PlanDoc]))), () => {}),
    [],
  )
  return (
    <div className="card">
      <h2>עריכת תוכנית היום</h2>
      <DayButtons days={DAYS_DEFAULT} cur={day} onPick={setDay} />
      <DayForm key={day} n={day} saved={plan[day]} />
    </div>
  )
}

/** Form for one day. Re-created (key) when the day changes, so edits never leak between days. */
function DayForm({n, saved}: {n: number; saved?: PlanDoc}) {
  const d0 = DAYS_DEFAULT.find((x) => x.n === n)!
  const v = (f: 't' | 's' | 'st' | 'm') => (typeof saved?.[f] === 'string' && saved[f] ? saved[f]! : d0[f] ?? '')
  const [f, setF] = useState({t: v('t'), s: v('s'), st: v('st'), m: v('m'), notes: saved?.notes ?? ''})
  const [slots, setSlots] = useState<Slot[]>(
    saved?.slots?.length ? saved.slots.map((s) => ({h: s.h, x: s.x})) : d0.slots.map((s) => ({h: s[0], x: s[1]})),
  )
  const [m, setM] = useFlash()
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({...f, [k]: e.target.value})
  const edit = (i: number, p: Partial<Slot>) => setSlots(slots.map((s, j) => (j === i ? {...s, ...p} : s)))

  return (
    <div>
      {saved ? <div className="msg ok">ליום הזה יש עריכה שמורה. האתר מציג אותה.</div> : <div className="msg">אין עריכה ליום הזה. מוצגת ברירת המחדל.</div>}
      <label>כותרת</label><input value={f.t} onChange={set('t')} />
      <label>שורת משנה</label><input value={f.s} onChange={set('s')} />
      <label>סיפור</label><textarea value={f.st} onChange={set('st')} />
      <label>משימה</label><input value={f.m} onChange={set('m')} />
      <label>הערות והזנת נתונים נוספים לתכנון (מופיע בכרטיס היום)</label><textarea value={f.notes} onChange={set('notes')} />
      <h3>לוח זמנים</h3>
      <small className="mut">אפשר להשתמש ב-&lt;em&gt;הדגשה&lt;/em&gt; ו-&lt;b&gt;. תגיות אחרות יוסרו באתר.</small>
      <div style={{marginTop: 8}}>
        {slots.map((s, i) => (
          <div className="slot" key={i}>
            <input value={s.h} placeholder="שעה" dir="ltr" onChange={(e) => edit(i, {h: e.target.value})} />
            <textarea value={s.x} onChange={(e) => edit(i, {x: e.target.value})} />
            <div className="row">
              <button className="alt" onClick={() => setSlots(move(slots, i, -1))}>↑</button>
              <button className="alt" onClick={() => setSlots(move(slots, i, 1))}>↓</button>
              <button className="alt red" onClick={() => setSlots(slots.filter((_, j) => j !== i))}>✕</button>
            </div>
          </div>
        ))}
      </div>
      <div className="row">
        <button className="alt" onClick={() => setSlots([...slots, {h: '', x: ''}])}>+ שורה</button>
        <button onClick={() => void attempt(() => setDoc(doc(db, 'plan', String(n)), {t: f.t.trim(), s: f.s.trim(), st: f.st.trim(), m: f.m.trim(), notes: f.notes.trim(), slots: slots.filter((s) => s.h.trim() || s.x.trim()), upd: serverTimestamp()}), setM, 'נשמר. האתר מתעדכן בזמן אמת.')}>שמור יום</button>
        <button className="alt red" onClick={() => confirm('למחוק את העריכה של היום הזה ולחזור לברירת מחדל?') && void attempt(() => deleteDoc(doc(db, 'plan', String(n))), setM, 'אופס, חזר לברירת מחדל')}>חזרה לברירת מחדל</button>
      </div>
      <Msg m={m} />
    </div>
  )
}
