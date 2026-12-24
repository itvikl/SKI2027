import {useState} from 'react'
import {addDoc, collection, deleteDoc, doc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {balances, settle} from '../../lib/split'
import {useTrip} from '../../data/TripContext'
import Avatar from './Avatar'
import {errText} from './errors'

const eur = (n: number) => n.toFixed(2) + ' €'

export default function ExpensesCard({onMsg}: {onMsg: (t: string, kind?: 'ok' | 'err') => void}) {
  const {state} = useTrip()
  const me = state.me!
  const people = state.people
  const name = (id: string) => {
    const p = people.find((x) => x.id === id)
    return p ? p.k || p.n : '?'
  }
  const photoOf = (id: string) => people.find((x) => x.id === id)?.p
  const [t, setT] = useState('')
  const [a, setA] = useState('')
  const [by, setBy] = useState(me.pid)
  const [off, setOff] = useState<Set<string>>(new Set())
  const exps = [...state.exps].sort((x, y) => y.ts - x.ts)
  const net = balances(exps)
  const transfers = settle(net)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amt = Math.round(parseFloat(a) * 100) / 100
    const w = people.filter((p) => !off.has(p.id)).map((p) => p.id)
    if (!t.trim() || !(amt > 0) || !by || !w.length) return onMsg('צריך תיאור, סכום ולפחות משתתף אחד', 'err')
    try {
      await addDoc(collection(db, 'expenses'), {uid: me.uid, by, amt, t: t.trim().slice(0, 60), w, ts: Date.now()})
      setT('')
      setA('')
      onMsg('')
    } catch (x) {
      onMsg('לא נשמר: ' + errText(x), 'err')
    }
  }

  return (
    <div className="card" id="c-exp">
      <h2>💶 הוצאות משותפות</h2>
      <p className="mut" style={{marginTop: 0}}>רושמים מי שילם ועל מה, והמערכת מחשבת בסוף מי חייב למי (בין״ל, ביורו).</p>
      <form onSubmit={submit}>
        <div className="row">
          <input type="text" placeholder="על מה? (למשל: סופר, מונית)" maxLength={60} required value={t} onChange={(e) => setT(e.target.value)} style={{flex: 1, minWidth: 160}} />
          <input type="number" step="0.01" min="0.01" max="100000" placeholder="€" required value={a} onChange={(e) => setA(e.target.value)} style={{width: 110}} />
          <select aria-label="מי שילם" value={by} onChange={(e) => setBy(e.target.value)}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.k || p.n}</option>)}
          </select>
        </div>
        <div className="who">
          <span className="mut">מתחלק בין:</span>
          {people.map((p) => (
            <label key={p.id}>
              <input type="checkbox" checked={!off.has(p.id)} onChange={(e) => setOff((s) => { const n = new Set(s); if (e.target.checked) n.delete(p.id); else n.add(p.id); return n })} />
              {p.k || p.n}
            </label>
          ))}
        </div>
        <button>הוסף הוצאה</button>
      </form>
      <div style={{marginTop: 12}}>
        {exps.length ? (
          exps.map((x) => (
            <div className="ex" key={x.id}>
              <span>
                <b>{x.t}</b> · <Avatar photo={photoOf(x.by)} name={name(x.by)} />{name(x.by)} שילם {eur(x.amt)} · בין {x.w.length}
              </span>
              {x.uid === me.uid && (
                <button className="x" title="מחיקה" onClick={async () => {
                  if (!confirm('למחוק את ההוצאה?')) return
                  try { await deleteDoc(doc(db, 'expenses', x.id)) } catch (e) { onMsg(errText(e), 'err') }
                }}>✕</button>
              )}
            </div>
          ))
        ) : (
          <span className="mut">עוד לא נרשמו הוצאות.</span>
        )}
      </div>
      <h3 style={{margin: '16px 0 4px'}}>מאזן</h3>
      <div>
        {people.map((p) => {
          const v = net[p.id] || 0
          return (
            <div className="net" key={p.id}>
              <span><Avatar photo={p.p} name={p.k || p.n} />{p.k || p.n}</span>
              <span className={v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : ''}>{v > 0.005 ? 'מגיע לו ' + eur(v) : v < -0.005 ? 'חייב ' + eur(-v) : 'מאוזן'}</span>
            </div>
          )
        })}
      </div>
      {transfers.length > 0 && (
        <div>
          <h3 style={{margin: '14px 0 4px'}}>מי משלם למי</h3>
          {transfers.map((x, i) => (
            <div className="net" key={i}>
              <span><Avatar photo={photoOf(x.from)} name={name(x.from)} />{name(x.from)} ← <Avatar photo={photoOf(x.to)} name={name(x.to)} />{name(x.to)}</span>
              <b>{eur(x.amt)}</b>
            </div>
          ))}
          <small className="mut">סך הכול {eur(exps.reduce((s, x) => s + x.amt, 0))} · מינימום העברות</small>
        </div>
      )}
    </div>
  )
}
