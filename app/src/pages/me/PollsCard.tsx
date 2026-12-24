import {useState} from 'react'
import {addDoc, collection, deleteDoc, doc, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {useTrip} from '../../data/TripContext'
import {errText} from './errors'

export default function PollsCard({onMsg}: {onMsg: (t: string, kind?: 'ok' | 'err') => void}) {
  const {state} = useTrip()
  const me = state.me!
  const [q, setQ] = useState('')
  const [o, setO] = useState('')
  const polls = [...state.polls].sort((a, b) => b.ts - a.ts)
  const mine = state.votes.find((v) => v.uid === me.uid)?.v ?? {}
  const run = async (f: () => Promise<unknown>) => {
    try { await f() } catch (e) { onMsg(errText(e), 'err') }
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    const opts = o.split('\n').map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 8)
    if (!q.trim() || opts.length < 2) return onMsg('צריך שאלה ולפחות שתי אפשרויות', 'err')
    try {
      await addDoc(collection(db, 'polls'), {uid: me.uid, by: me.name, q: q.trim().slice(0, 120), opts, ts: Date.now(), closed: false})
      setQ('')
      setO('')
      onMsg('')
    } catch (x) {
      onMsg('לא נשמר: ' + errText(x), 'err')
    }
  }

  return (
    <div className="card" id="c-poll">
      <h2>🗳️ הצבעות</h2>
      <form onSubmit={create}>
        <input type="text" placeholder="השאלה (למשל: איפה אוכלים בשבת בערב?)" maxLength={120} required value={q} onChange={(e) => setQ(e.target.value)} />
        <label htmlFor="vO">אפשרויות, אחת בכל שורה (2 עד 8)</label>
        <textarea id="vO" required value={o} onChange={(e) => setO(e.target.value)} />
        <div className="row" style={{marginTop: 8}}><button>פתח הצבעה</button></div>
      </form>
      <div>
        {polls.length ? (
          polls.map((p) => {
            const c = p.opts.map(() => 0)
            state.votes.forEach((v) => {
              const i = v.v?.[p.id]
              if (i != null && c[i] != null) c[i]++
            })
            const tot = c.reduce((a, b) => a + b, 0)
            return (
              <div className="poll" key={p.id}>
                <b>{p.q}</b> <small className="mut">· {p.by}{p.closed ? ' · נסגרה' : ''}</small>
                {p.opts.map((opt, i) => (
                  <button key={i} className={'opt' + (mine[p.id] === i ? ' me' : '')} disabled={p.closed} onClick={() => run(() => setDoc(doc(db, 'myvotes', me.uid), {uid: me.uid, name: me.name, v: {...mine, [p.id]: i}}))}>
                    <i style={{width: (tot ? Math.round((c[i] / tot) * 100) : 0) + '%'}} />
                    <span>{opt} · {c[i]}</span>
                  </button>
                ))}
                {p.uid === me.uid && (
                  <div className="row" style={{marginTop: 6}}>
                    <button className="alt" onClick={() => run(() => setDoc(doc(db, 'polls', p.id), {closed: !p.closed}, {merge: true}))}>{p.closed ? 'פתח מחדש' : 'סגור הצבעה'}</button>
                    <button className="alt red" onClick={() => confirm('למחוק את ההצבעה?') && run(() => deleteDoc(doc(db, 'polls', p.id)))}>מחק</button>
                  </div>
                )}
              </div>
            )
          })
        ) : (
          <span className="mut">אין הצבעות. פתחו אחת למעלה.</span>
        )}
      </div>
    </div>
  )
}
