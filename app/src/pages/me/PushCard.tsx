import {useEffect, useState} from 'react'
import {disablePush, enablePush, pushState, pushSupported, type PushState} from '../../lib/push'
import type {Me} from '../../lib/types'
import {isNative} from '../../lib/native'

/** Turns notifications on or off for this device: group messages and SOS arrive even when the app is closed. */
export default function PushCard({me}: {me: Me}) {
  const [st, setSt] = useState<PushState>(pushState())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => void pushSupported().then((ok) => !ok && setSt('unsupported')), [])

  const toggle = async () => {
    setBusy(true)
    setErr('')
    try {
      setSt(st === 'on' ? await disablePush() : await enablePush(me.uid, me.pid))
    } catch (e) {
      setErr('לא הצלחנו להפעיל התראות: ' + ((e as Error).message || ''))
    }
    setBusy(false)
  }

  return (
    <div className="card" id="c-push">
      <h2>🔔 התראות</h2>
      <p className="mut" style={{marginTop: 0}}>
        הודעות מהאדמין והתראת SOS מחברים יגיעו לטלפון גם כשהאתר סגור. בשבת לא נשלחות התראות רגילות, רק SOS.
        {!isNative && ' באייפון ההתראות עובדות רק אחרי "הוסף למסך הבית" ופתיחה משם.'}
      </p>
      {st === 'unsupported' ? (
        <div className="msg">הדפדפן הזה לא תומך בהתראות.</div>
      ) : st === 'denied' ? (
        <div className="msg err">ההתראות חסומות. אפשר לאשר אותן בהגדרות האתר או האפליקציה.</div>
      ) : (
        <button className={st === 'on' ? 'alt' : ''} disabled={busy} onClick={() => void toggle()}>
          {st === 'on' ? '🔕 כבה התראות במכשיר הזה' : '🔔 הפעל התראות'}
        </button>
      )}
      {st === 'on' && <span className="mut"> התראות פעילות במכשיר הזה.</span>}
      {err && <div className="msg err">{err}</div>}
    </div>
  )
}
