import type { Candle, Dir } from './types'
import { Instrument, pointValue, stopSideOk } from './risk'

/**
 * Las acciones se guardan con la hora de la última vela visible. El estado se recalcula
 * reproduciendo acciones sobre las velas visibles: nunca se usa una vela posterior al cursor.
 */
export type Action =
  | { kind: 'order'; id: string; at: number; type: 'market' | 'limit' | 'stop'; dir: Dir; size: number; price?: number; sl?: number; tp?: number }
  | { kind: 'close'; at: number; id: string; fraction: number }
  | { kind: 'cancel'; at: number; id: string }
  | { kind: 'modify'; at: number; id: string; sl?: number; tp?: number }

export interface Exit { t: number; price: number; size: number; reason: 'sl' | 'tp' | 'manual'; pnl: number }
export interface Position {
  id: string; dir: Dir; status: 'pending' | 'open' | 'closed' | 'cancelled' | 'rejected'
  type: 'market' | 'limit' | 'stop'; size: number; open: number; price?: number; entry?: number; entryT?: number
  sl?: number; tp?: number; initialSl?: number; exits: Exit[]; pnl: number; r: number; floating: number
}

export function replay(candles: Candle[], actions: Action[], ins: Instrument): Position[] {
  const map = new Map<string, Position>()
  const sign = (p: Position) => p.dir === 'long' ? 1 : -1
  const half = ins.spread / 2
  const exit = (p: Position, t: number, price: number, size: number, reason: Exit['reason']) => {
    size = Math.min(size, p.open)
    const pnl = (price - p.entry!) * sign(p) * pointValue(ins) * size - ins.commission * size
    p.exits.push({ t, price, size, reason, pnl }); p.pnl += pnl
    p.open = Math.round((p.open - size) * 1e6) / 1e6
    if (p.open <= 0) p.status = 'closed'
    const riskUsd = p.initialSl === undefined ? 0 : Math.abs(p.entry! - p.initialSl) * pointValue(ins) * p.size + ins.commission * p.size
    p.r = riskUsd ? p.pnl / riskUsd : 0
  }
  const fill = (p: Position, t: number, price: number) => {
    p.entry = price + sign(p) * half; p.entryT = t; p.open = p.size; p.status = 'open'; p.initialSl = p.sl
  }
  let a = 0
  const sorted = [...actions].sort((x, y) => x.at - y.at)
  for (let i = 0; i < candles.length; i++) {
    const k = candles[i]
    // 1) órdenes pendientes y SL/TP actúan sobre velas posteriores a la acción
    for (const p of map.values()) {
      let filledNow = false
      if (p.status === 'pending') {
        const want = p.price!, s = sign(p)
        const isLimit = p.type === 'limit'
        const hit = (p.dir === 'long') === isLimit ? k.l <= want : k.h >= want
        if (hit) {
          // hueco: si la vela abre más allá del precio, se llena en la apertura
          const gapped = (p.dir === 'long') === isLimit ? k.o < want : k.o > want
          fill(p, k.t, gapped ? k.o : want); filledNow = true; void s
        }
      }
      if (p.status !== 'open') continue
      const long = p.dir === 'long'
      const slHit = p.sl !== undefined && (long ? k.l <= p.sl : k.h >= p.sl)
      const tpHit = p.tp !== undefined && (long ? k.h >= p.tp : k.l <= p.tp)
      // Si ambos caen en la misma vela se asume SL. En la vela de entrada de una pendiente no se cuenta el TP.
      if (slHit) {
        const gap = !filledNow && (long ? k.o < p.sl! : k.o > p.sl!)
        exit(p, k.t, (gap ? k.o : p.sl!) - sign(p) * half, p.open, 'sl')
      } else if (tpHit && !filledNow) exit(p, k.t, p.tp! - sign(p) * half, p.open, 'tp')
    }
    // 2) acciones decididas viendo esta vela
    while (a < sorted.length && sorted[a].at <= k.t) {
      const x = sorted[a++]
      if (x.kind === 'order') {
        const p: Position = { id: x.id, dir: x.dir, type: x.type, size: x.size, open: 0, price: x.price, sl: x.sl, tp: x.tp, status: 'pending', exits: [], pnl: 0, r: 0, floating: 0 }
        const ref = x.type === 'market' ? k.c : x.price
        if (!(x.size > 0) || ref === undefined || !stopSideOk(x.dir, ref, x.sl, x.tp)) p.status = 'rejected'
        else if (x.type === 'market') fill(p, k.t, k.c)
        map.set(x.id, p)
      } else {
        const p = map.get(x.id); if (!p) continue
        if (x.kind === 'cancel' && p.status === 'pending') p.status = 'cancelled'
        if (x.kind === 'close' && p.status === 'open') {
          const size = x.fraction >= 1 ? p.open : Math.floor(p.open * x.fraction / ins.lotStep + 1e-9) * ins.lotStep
          if (size > 0) exit(p, k.t, k.c - sign(p) * half, size, 'manual')
        }
        if (x.kind === 'modify' && (p.status === 'open' || p.status === 'pending')) {
          if (x.sl !== undefined) p.sl = x.sl
          if (x.tp !== undefined) p.tp = x.tp
        }
      }
    }
  }
  const last = candles[candles.length - 1]
  for (const p of map.values()) if (p.status === 'open' && last) p.floating = (last.c - sign(p) * half - p.entry!) * sign(p) * pointValue(ins) * p.open
  return [...map.values()]
}
