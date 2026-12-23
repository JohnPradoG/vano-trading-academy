export interface Instrument { id: string; name: string; tickSize: number; tickValue: number; minLot: number; lotStep: number; commission: number; spread: number; note: string }
export const INSTRUMENTS: Instrument[] = [
  { id: 'USTEC', name: 'USTEC CFD (verifica tu bróker)', tickSize: 0.01, tickValue: 0.01, minLot: 0.01, lotStep: 0.01, commission: 0, spread: 1.5, note: 'Valores de ejemplo: 1 lote = 1 USD por punto. Cópialos de la ficha del símbolo en MT5.' },
  { id: 'MNQ', name: 'MNQ (Micro E-mini)', tickSize: 0.25, tickValue: 0.5, minLot: 1, lotStep: 1, commission: 1.5, spread: 0.25, note: '2 USD por punto. Comisión de ejemplo.' },
  { id: 'NQ', name: 'NQ (E-mini)', tickSize: 0.25, tickValue: 5, minLot: 1, lotStep: 1, commission: 4, spread: 0.25, note: '20 USD por punto. Comisión de ejemplo.' },
]
export interface RiskProfile { capital: number; riskPerTrade: number; maxDailyLoss: number; maxTradesPerDay: number; targetRR: number }
export const DEFAULT_RISK: RiskProfile = { capital: 2000, riskPerTrade: 20, maxDailyLoss: 60, maxTradesPerDay: 3, targetRR: 2 }

export const pointValue = (i: Instrument) => i.tickValue / i.tickSize
export const roundTick = (p: number, tick: number) => Math.round(Math.round(p / tick) * tick * 1e6) / 1e6

export interface Sizing { ok: boolean; reason?: string; size: number; stopPoints: number; risk: number; reward: number; rr: number }
export function positionSize(ins: Instrument, entry: number, stop: number, riskUsd: number, takeProfit?: number): Sizing {
  const stopPoints = Math.abs(entry - stop)
  const base = { size: 0, stopPoints, risk: 0, reward: 0, rr: 0 }
  if (!(stopPoints > 0) || !(riskUsd > 0)) return { ...base, ok: false, reason: 'Falta una distancia de Stop Loss y un riesgo mayores que cero.' }
  const perLot = stopPoints * pointValue(ins) + ins.commission
  const size = Math.round(Math.floor(riskUsd / perLot / ins.lotStep + 1e-9) * ins.lotStep * 1e6) / 1e6
  const rr = takeProfit === undefined ? 0 : Math.abs(takeProfit - entry) / stopPoints
  if (size < ins.minLot) return { ...base, rr, ok: false, reason: `El tamaño mínimo (${ins.minLot}) arriesga ${(perLot * ins.minLot).toFixed(2)} USD, más que ${riskUsd} USD.` }
  const reward = takeProfit === undefined ? 0 : Math.abs(takeProfit - entry) * pointValue(ins) * size - ins.commission * size
  return { ok: true, size, stopPoints, risk: perLot * size, reward, rr }
}
export function stopSideOk(dir: 'long' | 'short', entry: number, sl?: number, tp?: number): boolean {
  const s = dir === 'long' ? 1 : -1
  return (sl === undefined || (entry - sl) * s > 0) && (tp === undefined || (tp - entry) * s > 0)
}
