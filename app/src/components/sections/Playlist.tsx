import {useEffect, useState} from 'react'
import {addDoc, collection, onSnapshot, orderBy, query, serverTimestamp} from 'firebase/firestore'
import {db} from '../../lib/firebase'

const SONGS = ['AC/DC – Thunderstruck', "Queen – Don't Stop Me Now", 'Survivor – Eye of the Tiger', 'Eminem – Lose Yourself', 'Kanye West – Stronger', 'Imagine Dragons – Believer']

/** Shared playlist. Falls back to songs stored on this device only if the shared list cannot be read. */
export default function Playlist() {
  const [shared, setShared] = useState<string[] | null>(null)
  const [mine, setMine] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('ski_songs') || '[]') } catch { return [] }
  })
  const [v, setV] = useState('')
  useEffect(() => onSnapshot(query(collection(db, 'songs'), orderBy('ts')), (s) => setShared(s.docs.map((d) => String(d.data().t))), () => setShared(null)), [])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const t = v.trim().slice(0, 100)
    if (!t) return
    setV('')
    if (shared) {
      try { await addDoc(collection(db, 'songs'), {t, ts: serverTimestamp()}); return } catch { /* fall back to local */ }
    }
    const next = [...mine, t]
    setMine(next)
    localStorage.setItem('ski_songs', JSON.stringify(next))
  }

  return (
    <section className="wrap" id="music" style={{paddingTop: 20}}>
      <h2><small>PLAYLIST</small>פלייליסט לדרך</h2>
      <p className="lead">שירי חימום לרכב ולרכבל. לחצו על שיר כדי לפתוח ביוטיוב. מוזיקה בשבת לא מתאימה, אז אין כאן שום דבר שמתנגן מעצמו.</p>
      <div className="pl">
        <ul style={{margin: 0, padding: 0}}>
          {SONGS.concat(shared ?? mine).map((x, i) => (
            <li key={i}>
              <span>{x}</span>
              <a target="_blank" rel="noopener" href={'https://www.youtube.com/results?search_query=' + encodeURIComponent(x)}>▶ YouTube</a>
            </li>
          ))}
        </ul>
        <form onSubmit={add}>
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="הוסיפו שיר (שם + אמן)" aria-label="הוספת שיר" maxLength={100} />
          <button>הוסף</button>
        </form>
      </div>
    </section>
  )
}
