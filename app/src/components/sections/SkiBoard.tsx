import {useEffect, useState} from 'react'
import {collection, onSnapshot} from 'firebase/firestore'
import {db} from '../../lib/firebase'

interface DayRec {
  rk?: number
  rn?: number
  v?: number
  mx?: number | null
  av?: number | null
  f?: number | null
  l?: number | null
  lk?: number
  ln?: number
}
export interface Pub {
  name?: string
  pid?: string
  days?: Record<string, DayRec>
}

const f1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
const dl = (d: string) => d.slice(8) + '.' + d.slice(5, 7)
const hm = (ms?: number | null) => (ms ? new Date(ms).toLocaleTimeString('he-IL', {hour: '2-digit', minute: '2-digit'}) : '')

export function usePub(): Pub[] {
  const [d, setD] = useState<Pub[]>([])
  useEffect(() => onSnapshot(collection(db, 'skipub'), (s) => setD(s.docs.map((x) => x.data() as Pub)), () => {}), [])
  return d
}

export function PersonModal({data, pid, name, onClose}: {data: Pub[]; pid: string; name: string; onClose(): void}) {
  const p = data.find((x) => pid && x.pid === pid) ?? data.find((x) => x.name === name)
  const days = p ? Object.keys(p.days ?? {}).sort().filter((k) => p.days![k].rn) : []
  const S = days.map((k) => p!.days![k])
  const sm = (k: 'rk' | 'lk' | 'rn' | 'v') => S.reduce((a, d) => a + (d[k] ?? 0), 0)
  const mx = S.reduce((a, d) => (d.mx != null && d.mx > a ? d.mx : a), 0)
  return (
    <div id="sbModal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="in">
        <div style={{display: 'flex', justifyContent: 'space-between', gap: 10}}>
          <h3>⛷️ {name || p?.name}</h3>
          <button type="button" className="sbbtn" style={{margin: 0, height: 36}} onClick={onClose}>✕ סגור</button>
        </div>
        {days.length ? (
          <>
            <div className="g">
              {[[f1(sm('rk')), 'ק"מ גלישה'], [f1(sm('lk')), 'ק"מ ברכבלים'], [sm('rn'), 'ירידות'], [Math.round(sm('v')).toLocaleString('he-IL') + ' מ׳', 'ירידה אנכית'], [mx || '-', 'מקס׳ קמ"ש'], [f1(sm('rk') / days.length), 'ממוצע ק"מ ליום']].map(([b, s]) => (
                <div key={s}><b>{b}</b><small>{s}</small></div>
              ))}
            </div>
            <table>
              <thead><tr><th>יום</th><th>ק"מ גלישה</th><th>ק"מ רכבלים</th><th>ירידות</th><th>שעות</th><th>קמ"ש מקס׳/ממוצע</th></tr></thead>
              <tbody>
                {days.map((k) => {
                  const d = p!.days![k]
                  return (
                    <tr key={k}>
                      <td dir="ltr">{dl(k)}</td><td><b>{f1(d.rk ?? 0)}</b></td><td>{f1(d.lk ?? 0)}</td><td>{d.rn ?? 0}</td>
                      <td dir="ltr">{d.f ? hm(d.f) + '–' + hm(d.l) : '-'}</td><td>{d.mx != null ? d.mx : '-'} / {d.av != null ? d.av : '-'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="sbsum">רכבלים לא נספרים בק"מ הגלישה.</p>
          </>
        ) : <p className="lead" style={{margin: '12px 0 0'}}>עוד אין נתוני גלישה למשתתף הזה.</p>}
      </div>
    </div>
  )
}

interface Row {
  pid: string
  n: string
  km: number
  lk: number
  rn: number
  v: number
  mx: number | null
  f: number | null
  l: number | null
  by: [string, number][]
}

export default function SkiBoard({data, onOpen}: {data: Pub[]; onOpen(pid: string, name: string): void}) {
  const days = [...new Set(data.flatMap((p) => Object.keys(p.days ?? {})))].sort()
  const [sel, setSel] = useState('all')
  const v = sel !== 'all' && !days.includes(sel) ? 'all' : sel

  const rows: Row[] = data
    .map((p) => {
      const ds = v === 'all' ? Object.values(p.days ?? {}) : p.days?.[v] ? [p.days[v]] : []
      const o: Row = {pid: p.pid ?? '', n: p.name ?? '', km: 0, lk: 0, rn: 0, v: 0, mx: null, f: null, l: null, by: []}
      if (v === 'all') Object.keys(p.days ?? {}).sort().forEach((k) => p.days![k].rn && o.by.push([k, p.days![k].rk ?? 0]))
      ds.forEach((d) => {
        o.km += d.rk ?? 0
        o.lk += d.lk ?? 0
        o.rn += d.rn ?? 0
        o.v += d.v ?? 0
        if (d.mx != null && (o.mx == null || d.mx > o.mx)) o.mx = d.mx
        if (d.f && (o.f == null || d.f < o.f)) o.f = d.f
        if (d.l && (o.l == null || d.l > o.l)) o.l = d.l
      })
      return o
    })
    .filter((o) => o.rn > 0)
    .sort((a, b) => b.km - a.km)

  const tot = rows.reduce((a, o) => a + o.km, 0)
  let summary = null
  if (v === 'all' && rows.length) {
    let rn = 0, vert = 0, mx = 0, mxn = ''
    rows.forEach((o) => { rn += o.rn; vert += o.v; if (o.mx != null && o.mx > mx) { mx = o.mx; mxn = o.n } })
    const per: Record<string, number> = {}
    data.forEach((p) => Object.keys(p.days ?? {}).forEach((k) => (per[k] = (per[k] ?? 0) + (p.days![k].rk ?? 0))))
    const best = Object.entries(per).sort((a, b) => b[1] - a[1])[0]
    summary = (
      <div className="sbsum" style={{margin: '0 0 14px', color: 'var(--txt)', fontSize: 16}}>
        🏔️ <b>סיכום הטיול</b>: {f1(tot)} ק"מ גלישה ב-{Object.keys(per).length} ימים · {rn} ירידות
        {vert ? ` · ${vert.toLocaleString('he-IL')} מ׳ ירידה אנכית (≈ ${(vert / 8849).toFixed(1)} אוורסטים)` : ''}
        {mx ? ` · שיא מהירות ${mx} קמ"ש (${mxn})` : ''}
        {best ? ` · היום החזק: ${dl(best[0])} עם ${f1(best[1])} ק"מ` : ''}
      </div>
    )
  }

  return (
    <section className="wrap" id="skiboard" style={{paddingTop: 20}}>
      <h2><small>LEADERBOARD</small>לוח הגלישה של הקבוצה</h2>
      <p className="lead">קילומטר גלישה של כל אחד, וכמה קילומטרים עלו ברכבלים (לא נספרים בגלישה). ב"כל הטיול" רואים גם כמה גלש כל אחד בכל יום. הנתונים מתעדכנים מהאזור האישי. <a href="/me" style={{color: 'var(--ice)'}}>רוצים להופיע כאן? לאזור האישי</a></p>
      <div className="sbchips">
        {['all', ...days].map((d) => <button key={d} type="button" className={d === v ? 'on' : ''} onClick={() => setSel(d)}>{d === 'all' ? 'כל הטיול' : dl(d)}</button>)}
      </div>
      <div>
        {rows.length ? (
          <>
            {summary}
            <div className="sbrow hd"><span /><span>גולש</span><span>ק"מ גלישה</span><span>ק"מ ברכבלים</span><span className="opt">ירידות</span><span className="opt">ירידה אנכית</span><span className="opt">מקס׳ קמ"ש</span></div>
            {rows.map((o, i) => (
              <div className="sbrow" key={o.pid || o.n} style={{cursor: 'pointer'}} onClick={() => onOpen(o.pid, o.n)}>
                <span className="sbn">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                <span>
                  <b>{o.n}</b>
                  {v !== 'all' && o.f ? <><br /><small style={{color: 'var(--mut)'}}>{hm(o.f)}–{hm(o.l)}</small></> : null}
                  {v === 'all' && o.by.length ? <><br /><small style={{color: 'var(--mut)'}}>{o.by.map(([k, n], j) => <span key={k}>{j ? ' · ' : ''}<span dir="ltr" style={{display: 'inline-block'}}>{dl(k)}: {f1(n)}</span></span>)}</small></> : null}
                </span>
                <b className="km">{f1(o.km)}</b>
                <span style={{color: 'var(--mut)'}}>{f1(o.lk)}</span>
                <span className="opt">{o.rn}</span>
                <span className="opt">{o.v ? o.v.toLocaleString('he-IL') + ' מ׳' : '-'}</span>
                <span className="opt">{o.mx != null ? o.mx : '-'}</span>
              </div>
            ))}
            <div className="sbsum">סך הקבוצה: <b style={{color: 'var(--ice)'}}>{f1(tot)}</b> ק"מ גלישה, ו-<b>{f1(rows.reduce((a, o) => a + o.lk, 0))}</b> ק"מ ברכבלים. הרכבלים לא נספרים בגלישה.</div>
          </>
        ) : <p className="lead" style={{margin: 0}}>עוד אין נתוני גלישה. הם יופיעו כאן כשיתחילו לרשום באזור האישי.</p>}
      </div>
    </section>
  )
}
