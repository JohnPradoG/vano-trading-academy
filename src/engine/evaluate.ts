import type { Dir } from './types'
import type { Setup } from './scenarios'
import { Instrument, RiskProfile, positionSize, stopSideOk } from './risk'

export interface Check { ok: boolean; text: string; weight: number }
export interface Decision { action: 'buy' | 'sell' | 'wait'; entry?: number; sl?: number; tp?: number; riskUsd?: number }
/** Evalúa el PROCESO con lo visible al decidir. El resultado posterior no interviene. */
export function evaluateDecision(s: Setup, d: Decision, ins: Instrument, risk: RiskProfile): { score: number; checks: Check[] } {
  const checks: Check[] = []
  const add = (ok: boolean, text: string, weight = 1) => checks.push({ ok, text, weight })
  if (!s.valid) {
    add(d.action === 'wait', 'Tras el barrido no hubo displacement ni ruptura de estructura: la regla es ESPERAR.', 1)
    return { score: d.action === 'wait' ? 1 : 0, checks }
  }
  const want = s.dir === 'up' ? 'buy' : 'sell'
  add(d.action === want, `Dirección: hubo barrido de ${s.dir === 'up' ? 'SSL' : 'BSL'}, displacement ${s.dir === 'up' ? 'alcista' : 'bajista'} y ruptura. Corresponde ${want === 'buy' ? 'COMPRAR' : 'VENDER'} en el FVG.`, 2)
  if (d.action !== want || d.entry === undefined || d.sl === undefined || d.tp === undefined) {
    if (d.action === want) add(false, 'Faltan entrada, Stop Loss o Take Profit.', 3)
    return { score: score(checks), checks }
  }
  const dir: Dir = want === 'buy' ? 'long' : 'short', sg = dir === 'long' ? 1 : -1
  const h = s.fvg.top - s.fvg.bottom
  add(d.entry >= s.fvg.bottom - h * .15 && d.entry <= s.fvg.top + h * .15, `Entrada dentro del FVG (${s.fvg.bottom.toFixed(2)} a ${s.fvg.top.toFixed(2)}).`, 2)
  const side = stopSideOk(dir, d.entry, d.sl, d.tp)
  add(side, 'SL y TP en el lado correcto de la entrada.', 1)
  add(side && (s.sweepExtreme - d.sl) * sg >= 0, `SL más allá del extremo del barrido (${s.sweepExtreme.toFixed(2)}).`, 2)
  const rr = Math.abs(d.tp - d.entry) / Math.abs(d.entry - d.sl)
  add(side && rr >= risk.targetRR - 0.02, `Relación R:R de 1:${Number.isFinite(rr) ? rr.toFixed(2) : '—'} (mínimo 1:${risk.targetRR}).`, 2)
  const usd = d.riskUsd ?? 0
  add(usd > 0 && usd <= risk.riskPerTrade, `Riesgo declarado ${usd} USD (máximo ${risk.riskPerTrade} USD).`, 2)
  const size = positionSize(ins, d.entry, d.sl, Math.min(usd || risk.riskPerTrade, risk.riskPerTrade), d.tp)
  add(size.ok, size.ok ? `Tamaño posible: ${size.size} en ${ins.id}.` : size.reason!, 1)
  return { score: score(checks), checks }
}
export const score = (c: Check[]) => { const t = c.reduce((s, x) => s + x.weight, 0); return t ? c.reduce((s, x) => s + (x.ok ? x.weight : 0), 0) / t : 0 }
