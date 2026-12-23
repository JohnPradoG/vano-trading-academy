import type { Candle, Trend } from './types'

export const RULES = {
  swingSpan: 2,        // velas a cada lado
  equalTolAtr: 0.1,    // equal highs/lows
  dispBodyAtr: 1.5,    // cuerpo mínimo en ATR
  dispBodyRange: 0.6,  // cuerpo / rango
  atrLen: 14,
}

/** ATR de las velas ANTERIORES a i (no incluye la vela evaluada). */
export function atrBefore(c: Candle[], i: number, len = RULES.atrLen): number {
  const from = Math.max(0, i - len)
  let s = 0, n = 0
  for (let k = from; k < i; k++) {
    const prev = k > 0 ? c[k - 1].c : c[k].o
    s += Math.max(c[k].h - c[k].l, Math.abs(c[k].h - prev), Math.abs(c[k].l - prev)); n++
  }
  return n ? s / n : c[i].h - c[i].l
}

export interface Swing { i: number; price: number; kind: 'high' | 'low' }
export function swings(c: Candle[], span = RULES.swingSpan): Swing[] {
  const out: Swing[] = []
  for (let i = span; i < c.length - span; i++) {
    let hi = true, lo = true
    for (let k = 1; k <= span; k++) {
      if (!(c[i].h > c[i - k].h && c[i].h > c[i + k].h)) hi = false
      if (!(c[i].l < c[i - k].l && c[i].l < c[i + k].l)) lo = false
    }
    if (hi) out.push({ i, price: c[i].h, kind: 'high' })
    if (lo) out.push({ i, price: c[i].l, kind: 'low' })
  }
  return out
}

export interface FVG { i: number; dir: Trend; bottom: number; top: number; ce: number } // i = vela central
export function fvgs(c: Candle[]): FVG[] {
  const out: FVG[] = []
  for (let i = 1; i < c.length - 1; i++) {
    const a = c[i - 1], b = c[i + 1]
    if (b.l > a.h) out.push({ i, dir: 'up', bottom: a.h, top: b.l, ce: (a.h + b.l) / 2 })
    else if (b.h < a.l) out.push({ i, dir: 'down', bottom: b.h, top: a.l, ce: (a.l + b.h) / 2 })
  }
  return out
}

/** Inversión: una vela posterior CIERRA al otro lado del FVG. */
export function inversionIndex(c: Candle[], f: FVG): number {
  for (let k = f.i + 2; k < c.length; k++) if (f.dir === 'up' ? c[k].c < f.bottom : c[k].c > f.top) return k
  return -1
}

export function isDisplacement(c: Candle[], i: number): boolean {
  const k = c[i], body = Math.abs(k.c - k.o), range = k.h - k.l
  return range > 0 && body >= RULES.dispBodyAtr * atrBefore(c, i) && body / range >= RULES.dispBodyRange
}

export interface Level { price: number; side: 'BSL' | 'SSL'; idx: number[] }
/** Equal highs (BSL) y equal lows (SSL) entre swings consecutivos del mismo tipo. */
export function equalLevels(c: Candle[]): Level[] {
  const s = swings(c), out: Level[] = []
  for (const kind of ['high', 'low'] as const) {
    const list = s.filter(x => x.kind === kind)
    for (let n = 1; n < list.length; n++) {
      const a = list[n - 1], b = list[n]
      if (Math.abs(a.price - b.price) <= RULES.equalTolAtr * atrBefore(c, b.i))
        out.push({ side: kind === 'high' ? 'BSL' : 'SSL', idx: [a.i, b.i], price: kind === 'high' ? Math.max(a.price, b.price) : Math.min(a.price, b.price) })
    }
  }
  return out
}

export type Interaction = 'grab' | 'break' | 'none'
/** Grab: una sola vela cruza con la mecha y cierra de vuelta. Break: cierra al otro lado. */
export function levelInteraction(k: Candle, price: number, side: 'BSL' | 'SSL'): Interaction {
  if (side === 'BSL') return k.c > price ? 'break' : k.h > price ? 'grab' : 'none'
  return k.c < price ? 'break' : k.l < price ? 'grab' : 'none'
}

/** Índice de la primera vela que toma la liquidez del nivel desde `from`: Grab (una vela) o Sweep (2 a 4 velas cierran fuera y recuperan). */
export function liquidityTake(c: Candle[], from: number, price: number, side: 'BSL' | 'SSL'): { i: number; type: 'grab' | 'sweep' } | null {
  const beyond = (p: number) => side === 'BSL' ? p > price : p < price
  for (let i = Math.max(1, from); i < c.length; i++) {
    const x = levelInteraction(c[i], price, side)
    if (x === 'grab' && !beyond(c[i - 1].c)) return { i, type: 'grab' }
    if (x === 'break' && !beyond(c[i - 1].c)) for (let k = i + 1; k <= i + 4 && k < c.length; k++) if (!beyond(c[k].c)) { if (k - i >= 2) return { i, type: 'sweep' }; break }
  }
  return null
}

export interface StructureEvent { i: number; dir: Trend; type: 'BOS' | 'CHoCH' | 'MSS'; level: number; swing: number }
export function structure(c: Candle[]): StructureEvent[] {
  const s = swings(c), out: StructureEvent[] = []
  let trend: Trend | null = null
  let hi: Swing | null = null, lo: Swing | null = null
  let lastSweep: { up: number; down: number } = { up: -99, down: -99 }
  for (let i = 0; i < c.length; i++) {
    for (const w of s) if (w.i === i - RULES.swingSpan) { if (w.kind === 'high') hi = w; else lo = w }
    if (lo && levelInteraction(c[i], lo.price, 'SSL') !== 'none') lastSweep.up = i
    if (hi && levelInteraction(c[i], hi.price, 'BSL') !== 'none') lastSweep.down = i
    const emit = (dir: Trend, w: Swing) => {
      let type: StructureEvent['type'] = 'BOS'
      if (trend && trend !== dir) {
        const swept = i - lastSweep[dir] <= 10
        let disp = false
        for (let k = Math.max(1, i - 3); k <= i; k++) if (isDisplacement(c, k) && (dir === 'up' ? c[k].c > c[k].o : c[k].c < c[k].o)) disp = true
        type = swept && disp ? 'MSS' : 'CHoCH'
      }
      out.push({ i, dir, type, level: w.price, swing: w.i }); trend = dir
    }
    if (hi && c[i].c > hi.price) { emit('up', hi); hi = null }
    if (lo && c[i].c < lo.price) { emit('down', lo); lo = null }
  }
  return out
}
