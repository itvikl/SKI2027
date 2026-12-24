import {useTrip} from '../../data/TripContext'
import {isPhoto} from '../../lib/avatar'

const COLORS = ['#8fd3ff', '#ff8d84', '#ffd37a', '#9be7b0', '#c5a8ff', '#ffb27a', '#7ae7e0', '#f4a6d7']

export default function Crew({onOpen}: {onOpen(pid: string, name: string): void}) {
  const {state} = useTrip()
  const list = state.people.filter((p) => p.n)
  return (
    <section className="wrap" id="team" style={{paddingTop: 20}}>
      <h2><small>THE CREW</small>הקבוצה</h2>
      <p className="lead">המשתתפים בטיול. השם, התפקיד והסלוגן נערכים על ידי האדמין.</p>
      <div className="team crew">
        {list.map((c, i) => {
          const photo = isPhoto(c.p)
          return (
            <div className="p" key={c.id}>
              <div className="av" style={{background: photo ? `url(${c.p}) center/cover` : COLORS[i % COLORS.length]}}>{photo ? '' : i + 1}</div>
              <input className="nm" value={c.n} readOnly aria-label="שם" />
              <input className="nk" value={c.k ?? ''} readOnly aria-label="כינוי" />
              <input value={c.r ?? ''} readOnly aria-label="תפקיד" />
              <input value={c.q ?? ''} readOnly aria-label="סלוגן" />
              <button type="button" className="sbbtn" onClick={() => onOpen(c.id, c.n)}>⛷️ כמה גלש</button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
