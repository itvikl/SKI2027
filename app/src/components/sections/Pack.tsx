import {useState} from 'react'
import {useTrip} from '../../data/TripContext'
import {PACK_DEFAULT} from '../../lib/pack'

/** Public packing checklist, stored on this device only. The personal area has a synced one. */
export default function Pack() {
  const {state} = useTrip()
  const cats = state.pack?.length ? state.pack : PACK_DEFAULT
  const [saved, setSaved] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('ski_pack') || '{}') } catch { return {} }
  })
  const toggle = (k: string, on: boolean) => {
    const n = {...saved, [k]: on}
    setSaved(n)
    localStorage.setItem('ski_pack', JSON.stringify(n))
  }
  return (
    <section className="wrap" id="pack" style={{paddingTop: 20}}>
      <h2><small>PACKING</small>מה לוקחים</h2>
      <p className="lead">סמנו מה כבר ארוז. הסימונים נשמרים. רוצים רשימה אישית שאפשר להוסיף לה דברים משלכם? <a href="/me" style={{color: 'var(--ice)'}}>לאזור האישי</a></p>
      <div className="pack">
        {cats.map((c) => (
          <div className="box" key={c.n}>
            <h4>{c.n}</h4>
            {c.items.map((x) => (
              <label key={x}><input type="checkbox" checked={!!saved[x]} onChange={(e) => toggle(x, e.target.checked)} /><span>{x}</span></label>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
