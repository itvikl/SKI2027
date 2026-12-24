import {useEffect, useRef, useState} from 'react'
import {collection, deleteDoc, doc, onSnapshot, setDoc} from 'firebase/firestore'
import {db} from '../../lib/firebase'
import {isPhoto} from '../../lib/avatar'
import {PACK_DEFAULT, itemKey} from '../../lib/pack'
import type {PackCat} from '../../lib/types'
import {Msg, attempt, errText, move, useFlash} from './common'

interface Row {
  id: string
  n: string
  k: string
  r: string
  q: string
  p: string
  email: string
  /** E-mail as stored in `invites`, to delete the old doc when it changes. */
  old: string
  isNew?: boolean
}
interface Check {
  name?: string
  email?: string
  done?: Record<string, boolean>
}

/** Crops the picture to a centred square and shrinks it to a 240px JPEG data URL. */
function squarePhoto(file: File): Promise<string> {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file)
    const im = new Image()
    im.onload = () => {
      const S = 240
      const c = document.createElement('canvas')
      c.width = c.height = S
      const m = Math.min(im.width, im.height)
      c.getContext('2d')!.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, S, S)
      URL.revokeObjectURL(url)
      ok(c.toDataURL('image/jpeg', 0.8))
    }
    im.onerror = () => no(new Error('not-image'))
    im.src = url
  })
}

export default function PeopleTab() {
  const [rows, setRows] = useState<Row[]>([])
  const [inv, setInv] = useState<Record<string, string>>({})
  const [checks, setChecks] = useState<Record<string, Check>>({})
  const [cats, setCats] = useState<PackCat[]>(PACK_DEFAULT)
  const dirty = useRef(false)
  const invRef = useRef(inv)
  invRef.current = inv
  const [m, setM] = useFlash()
  const file = useRef<HTMLInputElement>(null)
  const photoFor = useRef(-1)

  useEffect(() => {
    const off = [
      onSnapshot(collection(db, 'invites'), (s) => {
        const o: Record<string, string> = {}
        s.forEach((d) => (o[d.data().pid] = d.id))
        setInv(o)
        if (!dirty.current) setRows((r) => r.map((p) => (p.isNew ? p : {...p, email: o[p.id] ?? '', old: o[p.id] ?? ''})))
      }, () => {}),
      onSnapshot(collection(db, 'checks'), (s) => setChecks(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Check]))), () => {}),
      onSnapshot(doc(db, 'trip', 'pack'), (s) => {
        const d = s.data() as {cats?: PackCat[]} | undefined
        setCats(d?.cats?.length ? d.cats : PACK_DEFAULT)
      }, () => {}),
      onSnapshot(collection(db, 'people'), (s) => {
        if (dirty.current) return
        setRows(
          s.docs
            .map((d) => ({id: d.id, ...(d.data() as Partial<Row> & {ord?: number})}))
            .sort((a, b) => (a.ord || 0) - (b.ord || 0))
            .map((d) => ({id: d.id, n: d.n ?? '', k: d.k ?? '', r: d.r ?? '', q: d.q ?? '', p: d.p ?? '', email: invRef.current[d.id] ?? '', old: invRef.current[d.id] ?? ''})),
        )
      }),
    ]
    return () => off.forEach((f) => f())
  }, [])

  const items = cats.flatMap((c) => c.items)
  const edit = (i: number, p: Partial<Row>) => {
    dirty.current = true
    setRows((r) => r.map((x, j) => (j === i ? {...x, ...p} : x)))
  }
  const status = (p: Row) => {
    if (!p.email) return 'בלי אימייל'
    const c = Object.values(checks).find((x) => (x.email || '').toLowerCase() === p.email)
    if (!c) return 'עוד לא נרשם'
    return `✔ נרשם · ארז ${items.filter((t) => c.done?.[itemKey(t)]).length}/${items.length}`
  }

  const remove = async (i: number) => {
    const p = rows[i]
    if (!confirm('להסיר את ' + (p.n || 'המשתתף') + '?')) return
    if (!p.isNew) {
      try {
        if (p.old) await deleteDoc(doc(db, 'invites', p.old))
        await deleteDoc(doc(db, 'people', p.id))
      } catch (x) {
        return setM({text: errText(x), kind: 'err'})
      }
    }
    dirty.current = true
    setRows((r) => r.filter((_, j) => j !== i))
  }

  const save = () =>
    attempt(async () => {
      const bad = rows.find((p) => p.email && !/^\S+@\S+\.\S+$/.test(p.email))
      if (bad) throw Object.assign(new Error(), {code: '', message: 'אימייל לא תקין אצל ' + (bad.n || 'משתתף')})
      const em = rows.filter((p) => p.email).map((p) => p.email)
      if (new Set(em).size !== em.length) throw new Error('אותו אימייל מופיע פעמיים')
      const named = rows.filter((p) => p.n)
      await Promise.all(
        named.map(async (p, i) => {
          await setDoc(doc(db, 'people', p.id), {n: p.n, k: p.k, r: p.r, q: p.q, p: p.p, ord: i})
          if (p.old && p.old !== p.email) await deleteDoc(doc(db, 'invites', p.old))
          if (p.email) await setDoc(doc(db, 'invites', p.email), {pid: p.id, name: p.n})
        }),
      )
      setRows(named.map((p) => ({...p, old: p.email, isNew: false})))
      dirty.current = false
    }, setM, 'נשמר. האתר מתעדכן בזמן אמת.')

  const ids = Object.keys(checks)

  return (
    <div className="card">
      <h2>משתתפים</h2>
      <p><small className="mut">מוסיפים את חברי הקבוצה. הם מופיעים באתר בחלק "הקבוצה". כותבים לכל משתתף את האימייל שלו. רק מי שהאימייל שלו כאן יכול להירשם ב-<a href="/me">האזור האישי</a> ולבחור סיסמה, והוא מקבל אוטומטית את השם שלו. ליד כל משתתף רואים אם נכנס וכמה ארז.</small></p>
      <input ref={file} type="file" accept="image/*" className="hide" onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f || photoFor.current < 0) return
        try { edit(photoFor.current, {p: await squarePhoto(f)}) } catch { setM({text: 'הקובץ לא תמונה', kind: 'err'}) }
      }} />
      <div>
        {rows.length ? rows.map((p, i) => (
          <div className="slot people" key={p.id}>
            <input value={p.n} placeholder="שם" onChange={(e) => edit(i, {n: e.target.value})} />
            <input value={p.k} placeholder="כינוי" onChange={(e) => edit(i, {k: e.target.value})} />
            <input value={p.r} placeholder="תפקיד" onChange={(e) => edit(i, {r: e.target.value})} />
            <input value={p.q} placeholder="סלוגן" onChange={(e) => edit(i, {q: e.target.value})} />
            <input value={p.email} placeholder="אימייל" dir="ltr" onChange={(e) => edit(i, {email: e.target.value.trim().toLowerCase()})} />
            <div className="row">
              <span className="ph" title="הוספת תמונה" onClick={() => { photoFor.current = i; file.current?.click() }}>
                {isPhoto(p.p) ? <img src={p.p} alt="" /> : '📷'}
              </span>
              {p.p && <button className="alt" onClick={() => edit(i, {p: ''})}>הסר תמונה</button>}
              <button className="alt" onClick={() => { dirty.current = true; setRows(move(rows, i, -1)) }}>↑</button>
              <button className="alt" onClick={() => { dirty.current = true; setRows(move(rows, i, 1)) }}>↓</button>
              <button className="alt red" onClick={() => void remove(i)}>✕</button>
              <small className="mut">{status(p)}</small>
            </div>
          </div>
        )) : <p><small className="mut">עוד אין משתתפים. לחץ "+ משתתף".</small></p>}
      </div>
      <h3 style={{marginTop: 22}}>מעקב ציוד: מי כבר ארז</h3>
      <table>
        <tbody>
          {ids.length ? (
            <>
              <tr><th>שם</th><th>אימייל</th><th>ארוז</th><th>חסר</th></tr>
              {ids.map((k) => {
                const c = checks[k]
                const miss = items.filter((t) => !c.done?.[itemKey(t)])
                return (
                  <tr key={k}>
                    <td>{c.name ?? ''}</td><td dir="ltr">{c.email ?? ''}</td>
                    <td>{items.length - miss.length}/{items.length}</td>
                    <td>{miss.length && miss.length <= 4 ? miss.join(', ') : miss.length ? miss.length + ' פריטים' : '✔'}</td>
                  </tr>
                )
              })}
            </>
          ) : <tr><td><small className="mut">עוד אף אחד לא נכנס לאזור האישי.</small></td></tr>}
        </tbody>
      </table>
      <div className="row">
        <button className="alt" onClick={() => { dirty.current = true; setRows([...rows, {id: crypto.randomUUID().replace(/-/g, '').slice(0, 12), n: '', k: '', r: '', q: '', p: '', email: '', old: '', isNew: true}]) }}>+ משתתף</button>
        <button onClick={() => void save()}>שמור משתתפים</button>
      </div>
      <Msg m={m} />
    </div>
  )
}
