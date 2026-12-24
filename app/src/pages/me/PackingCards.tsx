import {useEffect, useState} from 'react'
import {PACK_DEFAULT, itemKey} from '../../lib/pack'
import {hasTripForecast, suggestions} from '../../lib/packing'
import {loadWeather, type WeatherData} from '../../lib/wx'
import {useTrip} from '../../data/TripContext'
import type {Me} from '../../lib/types'
import Avatar from './Avatar'
import {useChecks} from './useChecks'

export default function PackingCards({me, photo, onError}: {me: Me; photo?: string; onError: (t: string) => void}) {
  const {state} = useTrip()
  const {st, save} = useChecks(me, onError)
  const [wx, setWx] = useState<WeatherData | null>(null)
  const [xin, setXin] = useState('')
  useEffect(() => {
    loadWeather().then(setWx).catch(() => {})
  }, [])

  const cats = state.pack && state.pack.length ? state.pack : PACK_DEFAULT
  const all = cats.flatMap((c) => c.items)
  const total = all.length + st.extra.length
  const got = all.filter((t) => st.done[itemKey(t)]).length + st.extra.filter((x) => x.d).length
  const missing = all.filter((t) => !st.done[itemKey(t)]).concat(st.extra.filter((x) => !x.d).map((x) => x.t))
  const sugg = suggestions(st.prof, cats, st.extra, wx)

  const toggle = (k: string, on: boolean) => {
    const done = {...st.done}
    if (on) done[k] = true
    else delete done[k]
    save({...st, done})
  }
  const addExtra = (t: string) => {
    if (!t.trim() || st.extra.length >= 60) return
    save({...st, extra: [...st.extra, {t: t.trim().slice(0, 60), d: false}]})
  }

  return (
    <>
      <div className="card">
        <h1>
          <Avatar photo={photo} name={me.name} size="md" />
          שלום {me.name}
        </h1>
        <div className="bar"><i style={{width: (total ? Math.round((got / total) * 100) : 0) + '%'}} /></div>
        {total > 0 && got === total ? (
          <div className="msg ok">🎉 הכול ארוז. מוכן לטיסה.</div>
        ) : (
          <div>
            <b>{got} מתוך {total}</b> ארוזים
            {missing.length > 0 && (
              <div className="mut" style={{marginTop: 6}}>
                חסר: {missing.slice(0, 8).join(', ')}
                {missing.length > 8 ? ' ועוד ' + (missing.length - 8) : ''}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h2>מה צריך להביא</h2>
        <div className="grp">
          {cats.map((c) => (
            <div className="box" key={c.n}>
              <h3>{c.n}</h3>
              {c.items.map((t) => {
                const k = itemKey(t)
                return (
                  <label key={k} className={st.done[k] ? 'done' : ''}>
                    <input type="checkbox" checked={!!st.done[k]} onChange={(e) => toggle(k, e.target.checked)} />
                    <span>{t}</span>
                  </label>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>הדברים שלי</h2>
        <p className="mut" style={{marginTop: 0}}>מוסיפים דברים משלך לרשימה. הם נראים רק לך ולאדמין.</p>
        <div className="box">
          {st.extra.length ? (
            st.extra.map((x, i) => (
              <label key={i} className={x.d ? 'done' : ''}>
                <input type="checkbox" checked={x.d} onChange={(e) => save({...st, extra: st.extra.map((y, j) => (j === i ? {...y, d: e.target.checked} : y))})} />
                <span>{x.t}</span>
                <button type="button" className="x" title="מחיקה" onClick={() => save({...st, extra: st.extra.filter((_, j) => j !== i)})}>✕</button>
              </label>
            ))
          ) : (
            <span className="mut">עוד לא הוספת כלום.</span>
          )}
        </div>
        <form className="row" style={{marginTop: 10}} onSubmit={(e) => (e.preventDefault(), addExtra(xin), setXin(''))}>
          <input type="text" value={xin} onChange={(e) => setXin(e.target.value)} placeholder="למשל: תרמיל קטן, נעלי הליכה..." maxLength={60} style={{flex: 1, minWidth: 200}} />
          <button>הוסף</button>
        </form>
      </div>

      <div className="card" id="c-prof">
        <h2>🎿 התאמה אישית</h2>
        <div className="row">
          <select aria-label="רמת סקי" value={st.prof.lvl} onChange={(e) => save({...st, prof: {...st.prof, lvl: e.target.value as typeof st.prof.lvl}})}>
            <option value="beg">מתחיל</option>
            <option value="mid">בינוני</option>
            <option value="adv">מתקדם</option>
          </select>
          <select aria-label="ציוד" value={st.prof.gear} onChange={(e) => save({...st, prof: {...st.prof, gear: e.target.value as typeof st.prof.gear}})}>
            <option value="own">ציוד משלי</option>
            <option value="rent">שוכר במקום</option>
          </select>
          <label style={{display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--txt)'}}>
            <input type="checkbox" checked={st.prof.off} onChange={(e) => save({...st, prof: {...st.prof, off: e.target.checked}})} /> יורד מחוץ למסלולים
          </label>
        </div>
        <div style={{marginTop: 10}}>
          {sugg.length ? <b>המלצות בשבילך</b> : <span className="mut">אין המלצות נוספות כרגע.</span>}
          {sugg.map((t) => (
            <div className="sug" key={t}>
              <span>{t}</span>
              <button className="alt" onClick={() => addExtra(t)}>➕ הוסף לרשימה</button>
            </div>
          ))}
          <small className="mut">
            {hasTripForecast(wx) ? 'כולל התאמה לתחזית של ימי הטיול.' : 'התחזית של ימי הטיול עוד לא זמינה, והמלצות מזג האוויר יתווספו כשתהיה.'}
          </small>
        </div>
      </div>
    </>
  )
}
