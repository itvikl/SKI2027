import {useEffect, useRef, useState} from 'react'
import {deleteDoc, doc, onSnapshot, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {PACK_DEFAULT} from '../../lib/pack'
import type {PackCat} from '../../lib/types'
import {Msg, attempt, useFlash} from './common'

interface Draft {
  n: string
  text: string
}
const toDraft = (c: PackCat[]): Draft[] => c.map((x) => ({n: x.n, text: x.items.join('\n')}))

export default function PackTab() {
  const [cats, setCats] = useState<Draft[]>(() => toDraft(PACK_DEFAULT))
  const dirty = useRef(false)
  const [m, setM] = useFlash()
  useEffect(
    () =>
      onSnapshot(doc(db, 'trip', 'pack'), (s) => {
        if (dirty.current) return
        const d = s.data() as {cats?: PackCat[]} | undefined
        setCats(toDraft(d?.cats?.length ? d.cats : PACK_DEFAULT))
      }, () => {}),
    [],
  )
  const edit = (i: number, p: Partial<Draft>) => {
    dirty.current = true
    setCats(cats.map((c, j) => (j === i ? {...c, ...p} : c)))
  }

  return (
    <div className="card">
      <h2>רשימת ציוד לכולם</h2>
      <p><small className="mut">שורה לכל פריט. כל משתתף רואה את הרשימה באזור האישי שלו ומסמן מה הביא, ויכול להוסיף לעצמו דברים. שינוי שם של פריט מאפס את הסימון שלו אצל המשתתפים.</small></p>
      <div>
        {cats.map((c, i) => (
          <div className="seg pk" key={i}>
            <input value={c.n} placeholder="שם הקבוצה" onChange={(e) => edit(i, {n: e.target.value})} />
            <textarea style={{minHeight: 110}} value={c.text} onChange={(e) => edit(i, {text: e.target.value})} />
            <button className="alt red" onClick={() => { dirty.current = true; setCats(cats.filter((_, j) => j !== i)) }}>✕</button>
          </div>
        ))}
      </div>
      <div className="row">
        <button className="alt" onClick={() => { dirty.current = true; setCats([...cats, {n: '', text: ''}]) }}>+ קבוצה</button>
        <button onClick={() => void attempt(async () => {
          const out = cats.map((c) => ({n: c.n.trim(), items: c.text.split('\n').map((x) => x.trim()).filter(Boolean)})).filter((c) => c.n && c.items.length)
          await setDoc(doc(db, 'trip', 'pack'), {cats: out})
          dirty.current = false
        }, setM, 'נשמר. כל המשתתפים רואים את הרשימה החדשה.')}>שמור רשימה</button>
        <button className="alt red" onClick={() => confirm('לחזור לרשימה המקורית?') && void attempt(async () => { await deleteDoc(doc(db, 'trip', 'pack')); dirty.current = false }, setM, 'חזר לברירת מחדל')}>חזרה לברירת מחדל</button>
      </div>
      <Msg m={m} />
    </div>
  )
}
