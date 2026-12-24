import type {Loc} from './types'

/** Milliseconds from a stored number or a Firestore Timestamp. */
export const toMs = (ts: Loc['ts']): number => (typeof ts === 'number' ? ts : ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0)
