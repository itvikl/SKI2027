import {useEffect, useState} from 'react'
import {useTrip} from '../data/TripContext'
import {advice, loadWeather, parisDate, weatherInfo, type WeatherData} from '../lib/wx'

const HEB = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const inTrip = (k: string) => k >= '2027-01-07' && k <= '2027-01-14'
const COLOR = {great: '#35c27a', ok: '#ffd000', rough: '#ff6b5e'}

export default function Forecast() {
  const {days} = useTrip()
  const [wx, setWx] = useState<WeatherData | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    loadWeather().then(setWx).catch(() => setFailed(true))
  }, [])

  if (failed) return <Section>לא הצלחנו לטעון תחזית כרגע. נסו לרענן.</Section>
  if (!wx) return <Section>טוען תחזית...</Section>

  const today = parisDate()
  const keys = Object.keys(wx).sort().filter((k) => k >= today)
  const show = keys.filter((k, i) => i < 7 || inTrip(k))
  const trip = keys.filter(inTrip)
  return (
    <Section>
      <div className="wx">
        {show.map((k) => {
          const w = wx[k]
          const dt = new Date(k + 'T12:00:00')
          const [ic, nm] = weatherInfo(w.code)
          const a = advice(w, inTrip(k) ? +k.slice(8) : null)
          return (
            <div className={'wd' + (inTrip(k) ? ' trip' : '')} key={k}>
              <div>יום {HEB[dt.getDay()]}</div>
              <div>
                {dt.getDate()}/{dt.getMonth() + 1}
                {inTrip(k) ? ' · בטיול' : ''}
              </div>
              <div className="wi">{ic}</div>
              <div>{nm}</div>
              <div className="tm">
                {Math.round(w.max)}° <span>/ {Math.round(w.min)}°</span>
              </div>
              <div>❄ {w.snow.toFixed(1)} ס״מ</div>
              <div>רוח {Math.round(w.wind)} קמ״ש</div>
              {w.depth ? <div>מצע ~{w.depth} ס״מ</div> : null}
              {inTrip(k) && <div style={{color: COLOR[a.rate], fontWeight: 800}}>{a.label}</div>}
            </div>
          )
        })}
      </div>
      {trip.length > 0 && (
        <div className="advs">
          {trip.map((k) => {
            const n = +k.slice(8)
            const a = advice(wx[k], n)
            const d = days.find((x) => x.n === n)
            return (
              <div className="tip" key={k}>
                <b>
                  {d?.i} {n}.1 · {a.label}
                </b>
                <p>{a.tips.length ? a.tips.join('. ') + '.' : 'אין המלצות מיוחדות.'}</p>
              </div>
            )
          })}
        </div>
      )}
      <p className="note">
        {trip.length
          ? 'מקור: Open-Meteo, עד 16 יום קדימה. ההמלצות אוטומטיות לפי הנתונים ולא מחליפות את דוח השלג והמפולות של ההר.'
          : 'מקור: Open-Meteo. ימי הטיול ייכנסו לתחזית ביום שהם בטווח 16 הימים, ואז תופיע גם המלצה אוטומטית לכל יום.'}
      </p>
    </Section>
  )
}

function Section({children}: {children: React.ReactNode}) {
  return (
    <section className="wrap" id="weather">
      <h2>
        <small>FORECAST</small>מזג האוויר בהר
      </h2>
      <p className="lead">תחזית חיה בגובה ~2,300 מטר בואל טורנס. מתעדכנת בכל כניסה לדף.</p>
      {children}
    </section>
  )
}
