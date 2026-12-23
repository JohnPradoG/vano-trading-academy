import type { Candle, Trend } from './types'
/** Generador de escenarios SINTÉTICOS con semilla. Se construye en versión alcista y se refleja para la bajista. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export class Path {
  c: Candle[] = []; p: number
  constructor(public r: () => number, start = 20000, public t0 = Date.UTC(2025, 0, 6, 13, 30) / 1000, public step = 300) { this.p = start }
  add(close: number, up = 2 + this.r() * 3, down = 2 + this.r() * 3): number {
    const o = this.p
    this.c.push({ t: this.t0 + this.c.length * this.step, o, h: Math.max(o, close) + up, l: Math.min(o, close) - down, c: close })
    this.p = close
    return this.c.length - 1
  }
  /** n velas hacia target con ruido pequeño */
  /** Índice de la última vela creada. */
  get i() { return this.c.length - 1 }
  leg(target: number, n: number) {
    const from = this.p
    n += Math.floor(this.r() * 2) // duración variable: evita memorizar la forma
    for (let k = 1; k <= n; k++) this.add(from + (target - from) * k / n + (k < n ? (this.r() - .5) * 3 : 0), 1 + this.r() * 2, 1 + this.r() * 2)
  }
  chop(n: number, amp = 5) { const mid = this.p; for (let k = 0; k < n; k++) this.add(mid + (this.r() - .5) * amp) }
}
export function mirror(c: Candle[], axis = 20000): Candle[] {
  return c.map(k => ({ ...k, o: 2 * axis - k.o, c: 2 * axis - k.c, h: 2 * axis - k.l, l: 2 * axis - k.h }))
}
export const flip = (d: Trend): Trend => d === 'up' ? 'down' : 'up'

/** Mercado sintético en M1 para el simulador: tramos con tendencia, barridos y expansiones. */
export function syntheticSession(seed: number, minutes = 1500): Candle[] {
  const r = rng(seed), out: Candle[] = []
  const t0 = Date.UTC(2025, 0, 6, 6, 0) / 1000 + (seed % 20) * 86400 * 7
  let p = 20000, drift = 0, left = 0, vol = 4
  for (let i = 0; i < minutes; i++) {
    if (left-- <= 0) { left = 15 + Math.floor(r() * 60); drift = (r() - .5) * 3; vol = 2 + r() * 6 }
    const burst = r() < .012 ? (r() < .5 ? -1 : 1) * vol * 5 : 0
    const o = p, c = o + drift + burst + (r() - .5) * vol * 2 - (o - 20000) * .001
    out.push({ t: t0 + i * 60, o, c, h: Math.max(o, c) + r() * vol, l: Math.min(o, c) - r() * vol })
    p = c
  }
  return out
}
