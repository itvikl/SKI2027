import {useEffect, useRef, useState} from 'react'
import {saveMapArea, savedTileCount, tileUrls} from '../../lib/offline'

/** Button that stores the overview map of the trip area on the device, for use without reception. */
export default function OfflineMap() {
  const [saved, setSaved] = useState(0)
  const [prog, setProg] = useState<[number, number] | null>(null)
  const ctl = useRef<AbortController | null>(null)
  const total = tileUrls().length
  useEffect(() => void savedTileCount().then(setSaved), [])

  const start = async () => {
    ctl.current = new AbortController()
    setProg([0, total])
    await saveMapArea((d, t) => setProg([d, t]), ctl.current.signal)
    setProg(null)
    setSaved(await savedTileCount())
  }

  return (
    <div className="fmsg" style={{marginTop: 10}}>
      📴 <b>מפה בלי קליטה:</b>{' '}
      {prog ? (
        <>
          שומר... {prog[0]} מתוך {prog[1]} <button className="chip" onClick={() => ctl.current?.abort()}>עצור</button>
        </>
      ) : (
        <>
          {saved > 0 ? `נשמרו ${saved} אריחי מפה במכשיר. ` : 'המפה, התוכנית והנתונים נשמרים אוטומטית אחרי שפותחים אותם פעם אחת עם קליטה. '}
          <button className="chip on" onClick={() => void start()}>שמור את מפת האזור (כ-{total} אריחים)</button>
        </>
      )}
      <div className="mut" style={{fontSize: '.8rem', marginTop: 4}}>הזום הרחוק נשמר מראש. אזור שצפיתם בו מקרוב נשמר לבד. עדיף לשמור כשיש WiFi.</div>
    </div>
  )
}
