export interface SplitExpense {
  by: string
  amt: number
  w: string[]
}

export interface Transfer {
  from: string
  to: string
  amt: number
}

/** Net balance per person id. Positive means the group owes them money. */
export function balances(exps: SplitExpense[]): Record<string, number> {
  const net: Record<string, number> = {}
  for (const e of exps) {
    const w = e.w.length ? e.w : [e.by]
    const share = e.amt / w.length
    net[e.by] = (net[e.by] ?? 0) + e.amt
    for (const p of w) net[p] = (net[p] ?? 0) - share
  }
  return net
}

/** Fewest transfers that settle all balances (greedy: biggest creditor with biggest debtor). */
export function settle(net: Record<string, number>): Transfer[] {
  const entries = Object.entries(net).filter(([, v]) => Math.abs(v) >= 0.01)
  const pos = entries.filter(([, v]) => v > 0).map(([k, v]) => [k, v] as [string, number]).sort((a, b) => b[1] - a[1])
  const neg = entries.filter(([, v]) => v < 0).map(([k, v]) => [k, -v] as [string, number]).sort((a, b) => b[1] - a[1])
  const out: Transfer[] = []
  let i = 0
  let j = 0
  while (i < pos.length && j < neg.length) {
    const a = Math.min(pos[i][1], neg[j][1])
    if (a >= 0.01) out.push({from: neg[j][0], to: pos[i][0], amt: a})
    pos[i][1] -= a
    neg[j][1] -= a
    if (pos[i][1] < 0.01) i++
    if (neg[j][1] < 0.01) j++
  }
  return out
}
