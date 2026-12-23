import type { Candle, Trend } from './types'
import { Path, mirror, rng } from './synth'

/** Secuencia completa: equal lows → sweep → displacement → MSS → FVG → retroceso. */
export interface Setup {
  dir: Trend; candles: Candle[]; decision: number // última vela visible al decidir
  level: number; eq: [number, number]; sweep: number; disp: number; mssLevel: number; mss: number
  fvg: { i: number; bottom: number; top: number }; ob: number; sweepExtreme: number; target: number; valid: boolean
}
export function reversalSetup(seed: number, dir: Trend, valid = true): Setup {
  const r = rng(seed), P = new Path(r)
  const L = 19940
  P.chop(3); P.leg(20045, 4); P.leg(19990, 4)
  P.leg(20030, 4)                              // último máximo antes del barrido
  const hiI = P.c.length - 1; P.c[hiI].h = 20036; const mssLevel = 20036
  P.leg(L + 14, 4); const e1 = P.add(L + 8, 2, P.p - 6 - (L + 8) > 0 ? 2 : 2); P.c[e1].l = L
  P.leg(20000, 4)
  P.leg(L + 16, 4); const e2 = P.add(L + 9, 2, 2); P.c[e2].l = L + .5
  P.leg(19975, 3); P.leg(L + 6, 3)
  const sweep = P.add(L + 5, 2, 2); P.c[sweep].l = L - 14 - r() * 6
  const extreme = P.c[sweep].l
  const ob = P.add(L - 1, 2, 3)               // última vela bajista antes del impulso
  let disp: number, mss: number
  if (valid) {
    P.add(L + 16, 1, 1)
    disp = P.add(L + 70, 2, 1)
    P.add(L + 82, 2, 2); P.c[P.c.length - 1].l = L + 40
    mss = P.add(20052, 3, 2)
  } else { // sin displacement ni ruptura: hay que esperar
    disp = P.add(L + 8, 4, 4); P.add(L + 16, 4, 4); P.add(L + 12, 4, 4); mss = P.add(L + 20, 4, 4)
  }
  const fvg = { i: disp, bottom: P.c[disp - 1].h, top: P.c[disp + 1].l }
  if (valid) { P.leg(20060, 2); P.leg(fvg.top + 12, 3); P.add((fvg.top + fvg.bottom) / 2 + 6, 1, 2) }
  else P.chop(4, 6)
  const decision = P.c.length - 1
  if (valid) { P.leg(20000, 2); P.leg(20110, 10); P.chop(3) } else { P.leg(L - 30, 8) }
  const s: Setup = { dir: 'up', candles: P.c, decision, level: L, eq: [e1, e2], sweep, disp, mssLevel, mss, fvg, ob, sweepExtreme: extreme, target: 20045, valid }
  return dir === 'up' ? s : mirrorSetup(s)
}
function mirrorSetup(s: Setup): Setup {
  const m = (p: number) => 40000 - p
  return { ...s, dir: 'down', candles: mirror(s.candles), level: m(s.level), mssLevel: m(s.mssLevel), fvg: { i: s.fvg.i, bottom: m(s.fvg.top), top: m(s.fvg.bottom) }, sweepExtreme: m(s.sweepExtreme), target: m(s.target) }
}

/** Continuación: tendencia con BOS, retroceso al FVG del impulso. */
export function continuationSetup(seed: number, dir: Trend, valid = true): Setup {
  const r = rng(seed), P = new Path(r, 19900)
  P.leg(19960, 6); P.leg(19930, 4); P.leg(20000, 6); P.leg(19970, 4)
  const hiI = P.c.findIndex(k => k.c === 20000); P.c[hiI].h = 20006
  const a = P.add(19972, 2, 2); P.c[a].l = 19962
  P.leg(19988, 2); const b = P.add(19973, 2, 2); P.c[b].l = 19962.4
  const sweep = P.add(19972, 2, 2); P.c[sweep].l = 19950 - r() * 6
  const extreme = P.c[sweep].l
  const ob = P.add(19962, 2, 2)
  let disp: number, mss: number
  if (valid) {
    P.add(19976, 1, 1); disp = P.add(20022, 2, 1); P.add(20032, 2, 2); P.c[P.c.length - 1].l = 19996; mss = disp + 1
  } else { disp = P.add(19972, 4, 4); P.add(19978, 4, 4); P.add(19974, 4, 4); mss = P.add(19980, 4, 4) }
  const fvg = { i: disp, bottom: P.c[disp - 1].h, top: P.c[disp + 1].l }
  if (valid) { P.leg(20044, 2); P.leg(fvg.top + 8, 3); P.add((fvg.top + fvg.bottom) / 2 + 4, 1, 1) } else P.chop(4, 6)
  const decision = P.c.length - 1
  if (valid) P.leg(20120, 12); else P.leg(19920, 8)
  const target = Math.max(...P.c.slice(0, decision + 1).map(k => k.h))
  const s: Setup = { dir: 'up', candles: P.c, decision, level: 19962, eq: [a, b], sweep, disp, mssLevel: 20006, mss, fvg, ob, sweepExtreme: extreme, target, valid }
  return dir === 'up' ? s : mirrorSetup(s)
}
