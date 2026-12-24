import {useEffect, useState} from 'react'
import {addDoc, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {shrinkPhoto} from '../../lib/photos'
import {useTrip} from '../../data/TripContext'
import {errText} from './errors'

interface Photo {
  id: string
  uid: string
  name?: string
  d: string
  c?: string
}

export default function GalleryCard({onMsg}: {onMsg: (t: string, kind?: 'ok' | 'err') => void}) {
  const {state} = useTrip()
  const me = state.me!
  const [photos, setPhotos] = useState<Photo[]>([])
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState<Photo | null>(null)

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'photos'), orderBy('ts', 'desc'), limit(40)),
        (s) => setPhotos(s.docs.map((d) => ({id: d.id, ...(d.data() as Omit<Photo, 'id'>)}))),
        () => {},
      ),
    [],
  )

  const upload = async (files: File[]) => {
    let ok = 0
    for (const f of files) {
      setStatus(`מעלה ${ok + 1} מתוך ${files.length}...`)
      try {
        const d = await shrinkPhoto(f)
        if (!d) {
          setStatus('תמונה אחת גדולה מדי ודולגה')
          continue
        }
        await addDoc(collection(db, 'photos'), {uid: me.uid, name: me.name, d, c: '', ts: Date.now()})
        ok++
      } catch (x) {
        setStatus('שגיאה: ' + errText(x))
      }
    }
    if (ok) setStatus(`הועלו ${ok} תמונות`)
  }

  return (
    <div className="card" id="c-gal">
      <h2>📷 תמונות הטיול</h2>
      <p className="mut" style={{marginTop: 0}}>התמונות מכווצות ונשמרות לקבוצה בלבד. אפשר להעלות כמה ביחד.</p>
      <label className="alt" style={{display: 'inline-block', margin: 0, padding: '9px 16px', borderRadius: 8, background: '#1b3553', cursor: 'pointer', color: 'var(--txt)', fontWeight: 700}}>
        ⬆ העלאת תמונות
        <input type="file" accept="image/*" multiple className="hide" onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; void upload(fs) }} />
      </label>
      <div className="mut" style={{marginTop: 8}}>{status}</div>
      <div className="gal">
        {photos.length ? (
          photos.map((p) => (
            <div key={p.id}>
              <img src={p.d} alt={p.c || 'תמונה מהטיול'} loading="lazy" onClick={() => setOpen(p)} />
              <small>{p.name ?? ''}</small>
              {p.uid === me.uid && (
                <button className="x" title="מחיקה" onClick={async () => {
                  if (!confirm('למחוק את התמונה?')) return
                  try { await deleteDoc(doc(db, 'photos', p.id)) } catch (x) { onMsg(errText(x), 'err') }
                }}>✕</button>
              )}
            </div>
          ))
        ) : (
          <span className="mut">עוד אין תמונות.</span>
        )}
      </div>
      <div id="lb" className={open ? 'on' : ''} onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
        {open && <img src={open.d} alt="" />}
        <div className="row">
          <a className="go" href={open?.d} download="ski2027.jpg">הורדה</a>
          <button className="alt" onClick={() => setOpen(null)}>סגירה</button>
        </div>
      </div>
    </div>
  )
}
