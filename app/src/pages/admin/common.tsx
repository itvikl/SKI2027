import {useEffect, useState, type ReactNode} from 'react'
import {errText} from '../me/errors'

export {errText}

export interface Flash {
  text: string
  kind?: 'ok' | 'err'
}

/** A message box that disappears when text is empty. */
export function Msg({m}: {m: Flash | null}) {
  return m && m.text ? <div className={'msg ' + (m.kind ?? '')}>{m.text}</div> : null
}

export const useFlash = () => useState<Flash | null>(null)

/** Row of day buttons, 7.1 to 14.1. */
export function DayButtons({days, cur, onPick}: {days: {n: number; w: string}[]; cur: number; onPick(n: number): void}): ReactNode {
  return (
    <div className="days">
      {days.map((d) => (
        <button key={d.n} className={d.n === cur ? 'on' : ''} onClick={() => onPick(d.n)}>{d.n}.1 {d.w}</button>
      ))}
    </div>
  )
}

/** Moves item i up or down; returns a new array. */
export function move<T>(a: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir
  if (j < 0 || j >= a.length) return a
  const b = a.slice()
  ;[b[i], b[j]] = [b[j], b[i]]
  return b
}

/** Runs f, flashing the error text on failure. */
export async function attempt(f: () => Promise<unknown>, set: (m: Flash | null) => void, ok?: string) {
  try {
    await f()
    if (ok) set({text: ok, kind: 'ok'})
  } catch (e) {
    set({text: errText(e), kind: 'err'})
  }
}

export function useDocs<T>(subscribe: (cb: (v: T) => void) => () => void): T | undefined {
  const [v, setV] = useState<T>()
  useEffect(() => subscribe(setV), [subscribe])
  return v
}
