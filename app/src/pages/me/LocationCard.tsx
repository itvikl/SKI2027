import {useShare} from '../../data/ShareContext'
import {useTrip} from '../../data/TripContext'
import {ago, fmtDist, hav, mapsNav, mapsPlace} from '../../lib/geo'
import {toMs} from '../../lib/time'
import {askAssistant} from '../../lib/assistantBus'
import Avatar from './Avatar'

export default function LocationCard() {
  const {state} = useTrip()
  const sh = useShare()
  const rows = state.people.filter((p) => p.id !== state.me?.pid && state.loc[p.id])

  return (
    <div className="card" id="c-loc">
      <h2>📍 מיקום ובטיחות</h2>
      <p className="mut" style={{marginTop: 0}}>
        שיתוף מיקום עם הקבוצה בזמן אמת. רק המשתתפים רשומים רואים אותו. הוא פועל רק כשהדף פתוח והמסך דלוק, נעצר אוטומטית בשבת, ואפשר לכבות בכל רגע.
      </p>
      <div className="row">
        <button className={sh.sharing ? 'alt' : ''} onClick={() => (sh.sharing ? sh.stop() : sh.start())}>
          {sh.sharing ? '⏹ הפסק שיתוף מיקום' : '▶ התחל לשתף מיקום'}
        </button>
        <button
          className="red big"
          onClick={() => confirm('לשלוח SOS עם המיקום שלך לכל הקבוצה?\nזה לא מזמין עזרה רשמית. בסכנה חייגו 112.') && sh.sos()}
        >
          🆘 SOS
        </button>
        {sh.sosOn && <button className="alt" onClick={sh.clearSos}>✅ אני בסדר</button>}
      </div>
      <div className="mut" style={{margin: '8px 0'}}>{sh.message && <span className={sh.message.error ? 'neg' : ''}>{sh.message.text}</span>}</div>
      <div>
        {rows.length ? (
          rows.map((p) => {
            const l = state.loc[p.id]
            const d = sh.myPos ? hav(sh.myPos, l) : null
            const nm = p.k || p.n
            return (
              <div key={p.id} className={'fr' + (l.sos ? ' sos' : '')}>
                <b>
                  {l.sos ? '🆘 ' : ''}
                  <Avatar photo={p.p} name={nm} />
                  {nm}
                </b>
                <small>
                  {ago(toMs(l.ts))}
                  {d != null ? ' · ' + fmtDist(d) : ''}
                  {l.alt != null ? ' · גובה ' + l.alt + ' מ׳' : ''}
                </small>
                <a className="go" target="_blank" rel="noopener" href={mapsPlace(l)}>מפה</a>
                <a className="go" target="_blank" rel="noopener" href={mapsNav(l)}>נווט</a>
                <button className="alt" onClick={() => askAssistant('איך מגיעים ל' + nm)}>איך מגיעים?</button>
              </div>
            )
          })
        ) : (
          <span className="mut">אף חבר לא משתף מיקום כרגע.</span>
        )}
      </div>
    </div>
  )
}
