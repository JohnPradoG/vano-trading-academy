import type { Candle, TF } from './types'

/** Agrega velas a una temporalidad mayor. Solo usa lo recibido: la última vela puede estar en formación. */
export function aggregate(base: Candle[], tf: TF): Candle[] {
  const out: Candle[] = []
  const size = tf * 60
  for (const k of base) {
    const t = Math.floor(k.t / size) * size
    const last = out[out.length - 1]
    if (last && last.t === t) {
      last.h = Math.max(last.h, k.h); last.l = Math.min(last.l, k.l); last.c = k.c
      last.v = (last.v ?? 0) + (k.v ?? 0)
    } else out.push({ ...k, t })
  }
  return out
}

const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export function nyMinutes(t: number): number {
  const [h, m] = nyFmt.format(new Date(t * 1000)).split(':').map(Number)
  return h * 60 + m
}
/** Kill Zones en hora de Nueva York (ajustables aquí). */
export const KILL_ZONES = [
  { id: 'asia', name: 'Asia', from: 20 * 60, to: 24 * 60 },
  { id: 'london', name: 'Londres', from: 2 * 60, to: 5 * 60 },
  { id: 'ny_am', name: 'Nueva York AM', from: 8 * 60 + 30, to: 11 * 60 },
  { id: 'ny_pm', name: 'Nueva York PM', from: 13 * 60 + 30, to: 16 * 60 },
]
export function sessionOf(t: number): string {
  const m = nyMinutes(t)
  return KILL_ZONES.find(z => m >= z.from && m < z.to)?.name ?? 'Fuera de Kill Zone'
}
