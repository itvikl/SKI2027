import {Link} from 'react-router-dom'
import {useEffect, useState} from 'react'
import {useTrip} from '../data/TripContext'
import {loadWeather, tripDay, advice, type WeatherData} from '../lib/wx'

export default function Plan() {
  const {days} = useTrip()
  const today = tripDay()
  const [wx, setWx] = useState<WeatherData | null>(null)
  useEffect(() => {
    loadWeather().then(setWx).catch(() => {})
  }, [])
  const tip = today && wx ? advice(wx['2027-01-' + String(today).padStart(2, '0')], today) : null
  const cur = today && days.find((d) => d.n === today)

  return (
    <section className="wrap" id="plan">
      <h2>
        <small>DAY BY DAY</small>התוכנית היומית
      </h2>
      <p className="lead">לחצו על יום כדי לפתוח. התוכנית גמישה, ומזג האוויר ומצב השלג מחליטים בסוף.</p>
      {cur && (
        <div className="today">
          🔥 היום, יום {cur.w} {cur.n}.1 · {cur.t}
          <small>משימה: {cur.m}</small>
          {tip && (
            <small>
              {tip.label}
              {tip.tips[0] ? ': ' + tip.tips[0] : ''}
            </small>
          )}
        </div>
      )}
      {days.map((d) => (
        <details className="day" key={d.n} open={d.n === (today ?? days[0].n)}>
          <summary>
            <div className="dn">
              <b>{d.n}</b>
              <span>ינואר · {d.w}</span>
            </div>
            <div className="dt">
              <h3>{d.t}</h3>
              <p>{d.s}</p>
            </div>
            <div className="ico">{d.i}</div>
          </summary>
          <div className="body">
            <img className="dimg" src={`/img/d${d.n}.jpg`} alt={d.t} loading="lazy" />
            {d.st && <p className="story">{d.st}</p>}
            {d.m && (
              <div className="mission">
                <b>משימה:</b> {d.m}
              </div>
            )}
            {d.notes && (
              <div className="mission">
                <b>הערות:</b> {d.notes}
              </div>
            )}
            <Link className="chip on" to={`/map?day=${d.n}`} style={{marginTop: 10, display: 'inline-block', textDecoration: 'none'}}>
              🗺️ המסלול המדויק על המפה
            </Link>
            {d.slots.map(([t, x], i) => (
              <div className="slot" key={i}>
                <time>{t}</time>
                <div>{x}</div>
              </div>
            ))}
          </div>
        </details>
      ))}
    </section>
  )
}
