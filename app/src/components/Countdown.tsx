import {useEffect, useState} from 'react'

const TARGET = Date.parse('2027-01-07T00:00:00+01:00')

export default function Countdown() {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const s = Math.floor(Math.max(0, TARGET - now) / 1000)
  const cell = (v: number | string, l: string) => (
    <div>
      <b>{v}</b>
      <span>{l}</span>
    </div>
  )
  return (
    <div className="count" aria-label="ספירה לאחור לטיול">
      {cell(Math.floor(s / 86400), 'ימים')}
      {cell(String(Math.floor((s % 86400) / 3600)).padStart(2, '0'), 'שעות')}
      {cell(String(Math.floor((s % 3600) / 60)).padStart(2, '0'), 'דקות')}
      {cell(String(s % 60).padStart(2, '0'), 'שניות')}
    </div>
  )
}
