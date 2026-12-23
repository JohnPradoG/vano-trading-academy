export interface TradeResult { pnl: number; r: number; date: string; session: string; strategy: string }
export interface Stats { n: number; winRate: number; profitFactor: number | null; expectancy: number; expectancyR: number; avgWin: number; avgLoss: number; net: number; maxDrawdown: number; maxDrawdownPct: number }
export function computeStats(trades: TradeResult[], capital: number): Stats {
  const n = trades.length
  const wins = trades.filter(t => t.pnl > 0), losses = trades.filter(t => t.pnl < 0)
  const gw = wins.reduce((s, t) => s + t.pnl, 0), gl = -losses.reduce((s, t) => s + t.pnl, 0)
  let eq = capital, peak = capital, dd = 0, ddPct = 0
  for (const t of [...trades].sort((a, b) => a.date.localeCompare(b.date))) {
    eq += t.pnl; peak = Math.max(peak, eq)
    if (peak - eq > dd) dd = peak - eq
    if (peak > 0) ddPct = Math.max(ddPct, (peak - eq) / peak * 100)
  }
  return {
    n, winRate: n ? wins.length / n * 100 : 0, profitFactor: gl ? gw / gl : null,
    expectancy: n ? (gw - gl) / n : 0, expectancyR: n ? trades.reduce((s, t) => s + t.r, 0) / n : 0,
    avgWin: wins.length ? gw / wins.length : 0, avgLoss: losses.length ? gl / losses.length : 0,
    net: gw - gl, maxDrawdown: dd, maxDrawdownPct: ddPct,
  }
}
export function groupBy<T>(items: T[], key: (x: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {}
  for (const x of items) (out[key(x)] ||= []).push(x)
  return out
}
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  // Neutraliza fórmulas al abrir en hojas de cálculo.
  const cell = (v: unknown) => {
    let s = String(v ?? '')
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\n')
}
