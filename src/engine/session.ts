import type { Position, Action } from './execution'
import type { Instrument, RiskProfile } from './risk'
import { pointValue } from './risk'
import { nyMinutes } from './market'

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
export const nyDay = (t: number) => dayFmt.format(new Date(t * 1000))
export const nyClock = (t: number) => { const m = nyMinutes(t); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
/** Devuelve el motivo por el que no se puede abrir otra operación, o null. */
export function limitReason(positions: Position[], actions: Action[], now: number, newRisk: number, ins: Instrument, risk: RiskProfile): string | null {
  const today = nyDay(now)
  const todays = positions.filter(p => p.status !== 'cancelled' && p.status !== 'rejected' && actions.some(a => a.kind === 'order' && a.id === p.id && nyDay(a.at) === today))
  if (todays.length >= risk.maxTradesPerDay) return `Máximo de ${risk.maxTradesPerDay} operaciones diarias alcanzado.`
  const realized = -positions.flatMap(p => p.exits).filter(e => nyDay(e.t) === today).reduce((s, e) => s + e.pnl, 0)
  const atRisk = positions.filter(p => (p.status === 'open' || p.status === 'pending') && p.sl !== undefined).reduce((s, p) => {
    const size = p.status === 'open' ? p.open : p.size, ref = p.entry ?? p.price!
    return s + Math.max(0, (ref - p.sl!) * (p.dir === 'long' ? 1 : -1)) * pointValue(ins) * size + ins.commission * size
  }, 0)
  if (Math.max(0, realized) + atRisk + newRisk > risk.maxDailyLoss + 1e-6) return `Superarías la pérdida diaria máxima de ${risk.maxDailyLoss} USD (realizado ${Math.max(0, realized).toFixed(2)} + en riesgo ${atRisk.toFixed(2)}).`
  return null
}

/** Límites por día real del estudiante: cerrar la sesión o reiniciarla no los borra. */
export function realDayLimit(journal: { source: string; pnl: number; createdAt?: number }[], openCount: number, newRisk: number, now: number, risk: { maxTradesPerDay: number; maxDailyLoss: number }): string | null {
  const day = new Date(now).toDateString()
  const today = journal.filter(j => j.source === 'sim' && j.createdAt && new Date(j.createdAt).toDateString() === day)
  if (today.length + openCount >= risk.maxTradesPerDay) return `Límite de ${risk.maxTradesPerDay} operaciones por día alcanzado. Vuelve mañana o usa el modo Práctica.`
  const net = today.reduce((a, j) => a + j.pnl, 0)
  if (-Math.min(0, net) + newRisk > risk.maxDailyLoss + 1e-9) return `Esta operación superaría tu pérdida máxima diaria de ${risk.maxDailyLoss} USD.`
  return null
}
