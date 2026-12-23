import type { Candle, Trend } from './types'
import { Path, mirror, rng } from './synth'
import { atrBefore, isDisplacement, nyMinutes, KILL_ZONES_REF } from './refs'
import { reversalSetup, continuationSetup, Setup } from './scenarios'
import { Check, score, evaluateDecision, Decision } from './evaluate'
import { INSTRUMENTS, DEFAULT_RISK, positionSize, RiskProfile, Instrument } from './risk'

export type Tool = 'bpr' | 'ob' | 'select' | 'bsl' | 'ssl' | 'fvg' | 'ce' | 'rect' | 'bos' | 'choch' | 'mss' | 'entry' | 'sl' | 'tp' | 'hline' | 'trend' | 'swing' | 'liq' | 'zone'
export interface Drawing { id: number; tool: Tool; i1: number; p1: number; i2?: number; p2?: number }
export interface Answer { drawings: Drawing[]; selected: number[]; choice?: string; value?: number; decision?: Decision }
export interface Result { score: number; checks: Check[]; solution: Drawing[] }
export interface Exercise {
  candles: Candle[]; visible: number; prompt: string; tools: Tool[]; choices?: { id: string; label: string }[]
  input?: string; trade?: boolean; highlight?: number[]; showTime?: boolean; preset?: Drawing[]; timeframes?: boolean
  grade: (a: Answer, ins?: Instrument, risk?: RiskProfile) => Result
}
export interface Drill { id: string; module: number; title: string; make: (seed: number, dir?: Trend, level?: number) => Exercise }

let sid = 1000
const line = (tool: Tool, i1: number, p1: number, i2?: number, p2?: number): Drawing => ({ id: sid++, tool, i1, p1, i2, p2 })
const ck = (ok: boolean, text: string, weight = 1): Check => ({ ok, text, weight })
const res = (checks: Check[], solution: Drawing[] = []): Result => ({ score: score(checks), checks, solution })
const tol = (c: Candle[], i: number) => Math.max(2, atrBefore(c, i) * .35)
const dirOf = (seed: number, d?: Trend): Trend => d ?? (rng(seed + 7)() < .5 ? 'up' : 'down')
const word = (d: Trend) => d === 'up' ? 'alcista' : 'bajista'
/** ¿Hay una línea de ese tipo cerca del precio? */
const near = (a: Answer, tool: Tool, price: number, t: number) => a.drawings.some(d => d.tool === tool && Math.abs(d.p1 - price) <= t)
const picked = (a: Answer, i: number[]) => i.every(x => a.selected.includes(x)) && a.selected.length === i.length
const zoneOk = (a: Answer, tools: Tool[], bottom: number, top: number, t: number) => a.drawings.some(d => tools.includes(d.tool) && d.p2 !== undefined && Math.abs(Math.min(d.p1, d.p2) - bottom) <= t && Math.abs(Math.max(d.p1, d.p2) - top) <= t)
const choiceEx = (c: Candle[], visible: number, prompt: string, choices: [string, string][], right: string, why: string, extra: Partial<Exercise> = {}, solution: Drawing[] = [], wrong: Record<string, string> = {}): Exercise => ({
  candles: c, visible, prompt, tools: [], choices: choices.map(([id, label]) => ({ id, label })), ...extra,
  grade: a => {
    const ok = a.choice === right, mine = choices.find(x => x[0] === a.choice)?.[1]
    return res([ck(ok, why), ...(!ok && mine ? [ck(false, `Elegiste «${mine}». ${wrong[a.choice!] ?? `La respuesta correcta es «${choices.find(x => x[0] === right)![1]}».`}`, 0)] : [])], solution)
  },
})
const flipIf = (c: Candle[], d: Trend) => d === 'up' ? c : mirror(c)
const px = (p: number, d: Trend) => d === 'up' ? p : 40000 - p

const liquidity: Drill = { id: 'liquidity', module: 2, title: 'Encuentra la liquidez', make: (seed, d) => {
  const dir = dirOf(seed, d), s = reversalSetup(seed, dir), v = s.eq[1] + 3
  const side = dir === 'up' ? 'ssl' : 'bsl'
  return { candles: s.candles, visible: v, tools: ['bsl', 'ssl'],
    prompt: 'Hay un nivel tocado dos veces casi al mismo precio. Márcalo con la herramienta correcta: BSL o SSL.',
    grade: a => res([
      ck(a.drawings.some(x => x.tool === side), `Es ${side.toUpperCase()}: hay stops ${dir === 'up' ? 'de venta bajo mínimos iguales' : 'de compra sobre máximos iguales'}.`),
      ck(near(a, side, s.level, tol(s.candles, s.eq[1])), `El nivel está en ${s.level.toFixed(2)}.`),
    ], [line(side, s.eq[0], s.level)]) }
}}
const equal: Drill = { id: 'equal', module: 2, title: 'Equal Highs / Equal Lows', make: (seed, d) => {
  const dir = dirOf(seed, d), s = reversalSetup(seed, dir)
  const side = dir === 'up' ? 'ssl' : 'bsl', name = dir === 'up' ? 'Equal Lows' : 'Equal Highs'
  return { candles: s.candles, visible: s.eq[1] + 3, tools: ['select', 'bsl', 'ssl'],
    prompt: `Selecciona las 2 velas que forman los ${name} y traza el nivel como BSL o SSL.`,
    grade: a => res([ck(picked(a, s.eq), `Las dos velas resaltadas forman los ${name}.`), ck(near(a, side, s.level, tol(s.candles, s.eq[1])), `Corresponde una línea ${side.toUpperCase()} en ${s.level.toFixed(2)}.`)], [line(side, s.eq[0], s.level), line('select', s.eq[0], s.level), line('select', s.eq[1], s.level)]) }
}}
const sweepKind: Drill = { id: 'sweep', module: 2, title: 'Sweep, Grab o ruptura', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), kind = ['grab', 'sweep', 'break'][Math.floor(r() * 3)]
  const P = new Path(r); P.leg(20010, 4); P.leg(19960, 5); const a = P.add(19965, 2, 2); P.c[a].l = 19950
  P.leg(20000, 6); P.leg(19962, 5)
  if (kind === 'grab') { const k = P.add(19968, 2, 2); P.c[k].l = 19936; P.leg(19995, 4) }
  else if (kind === 'sweep') { P.add(19944, 1, 4); P.add(19940, 2, 5); P.add(19946, 3, 3); P.add(19975, 2, 1); P.leg(19998, 3) }
  else { P.add(19935, 1, 3); P.add(19925, 2, 3); P.add(19930, 3, 2); P.leg(19890, 5) }
  const c = flipIf(P.c, dir)
  return { candles: c, visible: c.length - 1, tools: [], choices: [{ id: 'grab', label: 'Liquidity Grab' }, { id: 'sweep', label: 'Liquidity Sweep' }, { id: 'break', label: 'Ruptura real' }],
    prompt: `Observa qué hizo el precio en el nivel marcado (${dir === 'up' ? 'SSL' : 'BSL'}). ¿Qué fue?`,
    grade: ans => {
      const why = { grab: 'Grab: una sola mecha cruza el nivel y la misma vela cierra de vuelta.', sweep: 'Sweep: varias velas cierran más allá y luego el precio recupera el nivel.', break: 'Ruptura: cierra al otro lado y continúa sin recuperar.' }
      const not: Record<string, string> = { grab: 'No es Grab: en un Grab solo una vela cruza y cierra de vuelta.', sweep: 'No es Sweep: en un Sweep varias velas cierran fuera y luego el precio recupera.', break: 'No es ruptura real: en una ruptura el precio se queda al otro lado y sigue.' }
      return res([ck(ans.choice === kind, why[kind as 'grab']), ...(ans.choice && ans.choice !== kind ? [ck(false, not[ans.choice], 0)] : [])], [line(dir === 'up' ? 'ssl' : 'bsl', a, px(19950, dir))])
    },
    preset: [line(dir === 'up' ? 'ssl' : 'bsl', a, px(19950, dir))] }
}}
const inducement: Drill = { id: 'inducement', module: 2, title: 'Inducement', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), P = new Path(r, 19900)
  P.leg(19890, 3); const poi = P.add(19888, 2, 2); P.leg(19990, 8); P.leg(19955, 4)
  const ind = P.add(19952, 2, 2); P.c[ind].l = 19938
  P.leg(20010, 7); P.leg(19945, 6); P.add(19925, 2, 4); P.leg(19900, 4)
  const c = flipIf(P.c, dir)
  return { candles: c, visible: c.length - 1, tools: ['select'],
    prompt: `Tendencia ${word(dir)}: la zona de origen está ${dir === 'up' ? 'abajo' : 'arriba'}. Selecciona la vela del INDUCEMENT: el swing menor que atrae entradas antes de la zona.`,
    grade: a => res([ck(picked(a, [ind]), 'El inducement es el swing intermedio que se barre antes de llegar a la zona de origen.')], [line('select', ind, c[ind].c), line('zone', poi, Math.max(c[poi].h, c[poi].l), ind, Math.min(c[poi].h, c[poi].l))]) }
}}
const struct: Drill = { id: 'structure', module: 3, title: 'BOS, CHoCH y MSS', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), kind = (['bos', 'choch', 'mss'] as const)[Math.floor(r() * 3)]
  const P = new Path(r); let brk: number, level: number, sw: number
  if (kind === 'bos') { // tendencia alcista que rompe el último máximo
    P.leg(19970, 3); P.leg(20010, 5); sw = P.c.length - 1; P.c[sw].h = level = 20018; P.leg(19985, 4); P.leg(20012, 3); brk = P.add(20028, 2, 2); P.leg(20040, 2)
  } else { // tendencia bajista y primer cierre sobre el último máximo
    P.leg(20030, 3); P.leg(19980, 4); P.leg(20005, 3); sw = P.c.length - 1; P.c[sw].h = level = 20012
    P.leg(19955, 5); P.leg(19968, 2)
    if (kind === 'mss') { sw = P.c.length - 1; P.c[sw].h = level = 19974; P.add(19962, 2, 2); P.add(19957, 2, 2); const k = P.add(19960, 2, 2); P.c[k].l = 19938; brk = P.add(20004, 2, 1) }
    else { sw = P.c.length - 1; P.c[sw].h = level = 19974; P.leg(19962, 2); P.add(19970, 2, 2); brk = P.add(19980, 2, 2) }
    P.leg(P.p + 8, 2)
  }
  const c = flipIf(P.c, dir), lv = px(level, dir)
  return { candles: c, visible: c.length - 1, tools: ['bos', 'choch', 'mss'],
    prompt: 'Elige BOS, CHoCH o MSS y toca la vela cuyo CIERRE rompe el nivel marcado.',
    grade: a => res([
      ck(a.drawings.some(x => x.tool === kind), { bos: 'Es BOS: rompe a favor de la tendencia previa.', choch: 'Es CHoCH: primer cierre contra la tendencia, sin barrido previo ni displacement.', mss: 'Es MSS: antes se tomó liquidez y la vela que rompe el último máximo o mínimo tiene displacement.' }[kind], 2),
      ck(a.drawings.some(x => x.i1 === brk), 'La ruptura es la primera vela que CIERRA más allá del nivel.'),
    ], [line(kind, brk, lv)]),
    preset: [line('hline', sw, lv)] }
}}
const displacement: Drill = { id: 'displacement', module: 3, title: 'Displacement o volatilidad', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), strong = r() < .5, P = new Path(r)
  for (let k = 0; k < 18; k++) P.add(20000 + (r() - .5) * 14, 3, 3)
  const i = strong ? P.add(P.p + 40 + r() * 20, 2, 1) : r() < .5 ? P.add(P.p + 6, 24, 22) : P.add(P.p + 11, 2, 2)
  P.chop(3)
  const c = flipIf(P.c, dir), is = isDisplacement(c, i)
  return choiceEx(c, c.length - 1, 'La vela resaltada, ¿es displacement o volatilidad normal?', [['yes', 'Displacement'], ['no', 'Volatilidad normal']], is ? 'yes' : 'no',
    is ? 'Cuerpo ≥ 1,5 × ATR y ≥ 60 % del rango: hay intención.' : 'No cumple: el cuerpo es pequeño respecto del ATR o del rango. Mecha larga no es displacement.', { highlight: [i] }, [line('select', i, c[i].c)])
}}
const fvgDrill: Drill = { id: 'fvg', module: 4, title: 'Marca el FVG completo', make: (seed, d) => {
  const dir = dirOf(seed, d), s = reversalSetup(seed, dir), f = s.fvg, t = Math.max(2, (f.top - f.bottom) * .12), idx = [f.i - 1, f.i, f.i + 1]
  return { candles: s.candles, visible: s.disp + 4, tools: ['select', 'fvg', 'ce'],
    prompt: `1) Selecciona las 3 velas del FVG ${word(dir)} principal. 2) Con FVG toca el límite inferior y luego el superior. 3) Con CE marca el punto medio.`,
    grade: a => res([
      ck(picked(a, idx), 'Las 3 velas: la previa, la de impulso y la siguiente.'),
      ck(zoneOk(a, ['fvg'], f.bottom, f.top, t), `Límites: ${f.bottom.toFixed(2)} y ${f.top.toFixed(2)} (mechas de la vela 1 y 3).`),
      ck(near(a, 'ce', (f.top + f.bottom) / 2, t), `CE = ${((f.top + f.bottom) / 2).toFixed(2)}, el 50 % del hueco.`),
    ], [line('fvg', idx[0], f.bottom, idx[2], f.top), line('ce', idx[0], (f.top + f.bottom) / 2), ...idx.map(i => line('select', i, f.bottom))]) }
}}
const ifvg: Drill = { id: 'ifvg', module: 5, title: 'Inversion FVG', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), P = new Path(r)
  P.chop(5); P.add(20008, 2, 2); P.add(20045, 2, 1); P.add(20050, 3, 2); const top = 20030; P.c[P.c.length - 1].l = top; const bottom = P.c[P.c.length - 3].h
  P.leg(20062, 3); P.leg(20025, 3); P.add(20016, 2, 2); const inv = P.add(bottom - 9, 2, 2); P.leg(bottom - 30, 3)
  const c = flipIf(P.c, dir), z = dir === 'up' ? [bottom, top] : [px(top, dir), px(bottom, dir)]
  return { candles: c, visible: c.length - 1, tools: ['select'],
    prompt: 'Selecciona la vela que INVIERTE el FVG sombreado.',
    grade: a => res([ck(picked(a, [inv]), 'Se invierte con la primera vela que CIERRA al otro lado; una mecha no basta.')], [line('select', inv, c[inv].c)]),
    preset: [line('zone', 5, z[0], inv + 2, z[1])] }
}}
const bpr: Drill = { id: 'bpr', module: 5, title: 'Balanced Price Range', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), P = new Path(r, 20060)
  P.chop(5); P.add(20050, 2, 2); const a0 = P.add(20005, 1, 2); P.add(20000, 2, 3)
  const bTop = P.c[a0 - 1].l, bBot = P.c[a0 + 1].h
  P.chop(3); const u0 = P.add(20008, 2, 2); P.add(20052, 2, 1); P.add(20056, 3, 2)
  const uBot = P.c[u0].h; P.c[u0 + 2].l = bTop - 2; const uTop = bTop - 2
  P.leg(20070, 3)
  const lo = Math.max(bBot, uBot), hi = Math.min(bTop, uTop), c = flipIf(P.c, dir)
  const z = dir === 'up' ? [lo, hi] : [px(hi, dir), px(lo, dir)]
  return { candles: c, visible: c.length - 1, tools: ['rect'],
    prompt: 'Hay un FVG en un sentido y otro en el contrario que se solapan. Dibuja con Rectángulo solo el BPR (toca borde inferior y superior).',
    grade: a => res([ck(zoneOk(a, ['rect'], z[0], z[1], Math.max(3, (z[1] - z[0]) * .15)), `El BPR es solo el solapamiento: ${z[0].toFixed(2)} a ${z[1].toFixed(2)}.`)], [line('rect', a0, z[0], u0 + 2, z[1])]) }
}}
const orderBlock: Drill = { id: 'ob', module: 6, title: 'Order Block', make: (seed, d) => {
  const dir = dirOf(seed, d), s = reversalSetup(seed, dir)
  return { candles: s.candles, visible: s.mss + 2, tools: ['select'],
    prompt: `Selecciona el Order Block ${word(dir)}: la última vela contraria antes del impulso que rompió estructura.`,
    grade: a => res([ck(picked(a, [s.ob]), 'Es la última vela de color contrario antes del displacement.')], [line('select', s.ob, s.candles[s.ob].c)]) }
}}
const breaker: Drill = { id: 'breaker', module: 6, title: 'Breaker o Mitigation', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), br = r() < .5, P = new Path(r)
  P.leg(19970, 4); P.leg(20010, 4); P.leg(19980, 4)
  const prev = P.c.length - 1
  P.leg(br ? 20025 + r() * 20 : 19992 + r() * 10, 3 + Math.floor(r() * 4)); P.leg(19915 + r() * 25, 6); P.leg(19962, 3)
  const c = flipIf(P.c, dir)
  return choiceEx(c, c.length - 1, `El soporte/resistencia roto ahora se vuelve zona de reacción. ¿Es Breaker o Mitigation Block?`, [['breaker', 'Breaker Block'], ['mitigation', 'Mitigation Block']], br ? 'breaker' : 'mitigation',
    br ? 'Breaker: antes de romper, el swing SÍ barrió el extremo anterior.' : 'Mitigation: el swing falló en superar el extremo anterior (no barrió) y luego rompió.', {}, [line('hline', prev - 1, px(20012, dir))])
}}
const range = (seed: number, dir: Trend) => {
  const r = rng(seed), P = new Path(r); P.leg(19965, 4); const lo = P.add(19955, 2, 2); P.c[lo].l = 19940
  P.leg(20050, 8); const hi = P.add(20045, 2, 2); P.c[hi].h = 20060; P.leg(20010, 4)
  return { c: flipIf(P.c, dir), lo, hi, bottom: px(19940, dir), top: px(20060, dir) }
}
const premium: Drill = { id: 'premium', module: 7, title: 'Premium y Discount', make: (seed, d) => {
  const dir = dirOf(seed, d), x = range(seed, dir), eq = (x.top + x.bottom) / 2
  return { candles: x.c, visible: x.c.length - 1, tools: ['ce'], prompt: 'El dealing range va del swing extremo inicial al final. Marca su equilibrio (50 %) con la herramienta CE.',
    grade: a => res([ck(near(a, 'ce', eq, 6), `Equilibrio en ${eq.toFixed(2)}. Arriba es premium, abajo discount.`)], [line('ce', x.lo, eq), line('hline', x.lo, x.bottom), line('hline', x.hi, x.top)]) }
}}
const ote: Drill = { id: 'ote', module: 7, title: 'Optimal Trade Entry', make: (seed, d) => {
  const dir = dirOf(seed, d), x = range(seed, dir), h = 120, s = dir === 'up' ? 1 : -1
  const end = dir === 'up' ? x.top : x.top
  const a1 = end - s * h * .62, a2 = end - s * h * .79, lo = Math.min(a1, a2), hi = Math.max(a1, a2)
  return { candles: x.c, visible: x.c.length - 1, tools: ['rect'], prompt: `Impulso ${word(dir)} de un extremo al otro. Dibuja la zona OTE (62 % a 79 % de retroceso).`,
    grade: a => res([ck(zoneOk(a, ['rect'], lo, hi, 6), `OTE entre ${lo.toFixed(2)} y ${hi.toFixed(2)}.`)], [line('rect', x.lo, lo, x.c.length - 1, hi)]),
  }
}}
const killzone: Drill = { id: 'killzone', module: 8, title: 'Temporalidad y Kill Zones', make: seed => {
  const r = rng(seed), z = KILL_ZONES_REF[Math.floor(r() * 4)]
  const P = new Path(r); P.chop(25, 20); const i = 18
  // hora UTC cuyo equivalente en Nueva York cae dentro de la zona (considera horario de verano)
  const base = Date.UTC(2025, Math.floor(r() * 12), 8) / 1000
  const mid = z.from + 45
  let t = base
  for (let k = 0; k < 48 * 4; k++) if (Math.abs(nyMinutes(base + k * 900) - mid) < 8) { t = base + k * 900; break }
  P.c.forEach((k, n) => k.t = t + (n - i) * 300)
  return choiceEx(P.c, P.c.length - 1, `La vela resaltada abrió a las ${new Date(t * 1000).toISOString().slice(11, 16)} UTC del ${new Date(t * 1000).toISOString().slice(0, 10)}. ¿Qué Kill Zone es (hora de Nueva York)?`,
    KILL_ZONES_REF.map(k => [k.id, k.name] as [string, string]), z.id, `${z.name}: convierte a hora de Nueva York, que cambia entre UTC-5 y UTC-4.`, { highlight: [i], showTime: true }, [line('select', i, P.c[i].c)])
}}
const judas: Drill = { id: 'judas', module: 8, title: 'Judas Swing', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), P = new Path(r)
  P.chop(12, 8); P.leg(19965, 4); const j = P.add(19962, 2, 2); P.c[j].l = 19948; P.leg(19990, 3); P.leg(20070, 9)
  const c = flipIf(P.c, dir)
  return { candles: c, visible: c.length - 1, tools: ['select'], prompt: 'Tras la acumulación hubo un movimiento falso. Selecciona la vela extrema del Judas Swing.',
    grade: a => res([ck(picked(a, [j]), 'El Judas Swing sale del rango contra la dirección real y toma stops.')], [line('select', j, c[j].c)]) }
}}
const po3: Drill = { id: 'po3', module: 8, title: 'Power of Three', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), phase = Math.floor(r() * 3), P = new Path(r)
  const n1 = 8 + Math.floor(r() * 9); P.chop(n1, 8); const a = P.c.length; P.leg(19950, 6); const b = P.c.length; P.leg(20080, 10 + Math.floor(r() * 6))
  const [from, to] = [[2, a - 2], [a + 2, b - 1], [b + 4, P.c.length - 2]][phase]
  const c = flipIf(P.c, dir), hl = [from + Math.floor(r() * (to - from + 1))]
  return choiceEx(c, c.length - 1, '¿A qué fase de Power of Three pertenece la vela resaltada?', [['0', 'Acumulación'], ['1', 'Manipulación'], ['2', 'Distribución']], String(phase),
    'Acumulación: rango. Manipulación: salida falsa. Distribución: expansión en la dirección real.', { highlight: hl }, hl.map(i => line('select', i, c[i].c)))
}}

/** Divide cada vela M5 en 5 velas M1 que respetan su OHLC. */
export function toM1(c: Candle[]): Candle[] {
  return c.flatMap(k => {
    const up = k.c >= k.o, a = up ? k.l : k.h, b = up ? k.h : k.l
    const pts = [k.o, (k.o + a) / 2, a, (a + b) / 2, b, k.c]
    return pts.slice(0, 5).map((o, n) => ({ t: k.t + n * 60, o, c: pts[n + 1], h: Math.max(o, pts[n + 1]), l: Math.min(o, pts[n + 1]) }))
  })
}
/** level: 1 fácil (con ayudas), 2 intermedio, 3 avanzado (sin ayudas). */
function tradeDrill(id: string, module: number, title: string, gen: (s: number, d: Trend, v: boolean) => Setup, precision = false): Drill {
  return { id, module, title, make: (seed, d, level = 2) => {
    const r = rng(seed + 99), dir = dirOf(seed, d), s = gen(seed, dir, level === 1 || r() > .3)
    let candles = s.candles, visible = s.decision, offset = 0, f = 1
    if (precision) {
      // contexto previo en M5 para que H1 y M15 tengan historia
      const P = new Path(rng(seed + 5), 19800), first = s.candles[0].o, sg = dir === 'up' ? 1 : -1
      P.p = first - sg * 200; P.leg(first + sg * 60, 30); P.leg(first - sg * 20, 18); P.leg(first + sg * 80, 30); P.leg(first, 18)
      offset = P.c.length; f = 5
      const all = [...P.c, ...s.candles].map((k, n) => ({ ...k, t: Date.UTC(2025, 0, 6, 8) / 1000 + n * 300 }))
      candles = toM1(all); visible = (offset + s.decision) * 5 + 4
    }
    const at = (i: number) => (i + offset) * f
    const liqTool: Tool = s.dir === 'up' ? 'ssl' : 'bsl'
    const preset = level === 1 ? [line(liqTool, at(s.eq[0]), s.level), line('zone', at(s.disp - 1), s.fvg.bottom, at(s.disp + 1), s.fvg.top)] : level === 2 ? [line(liqTool, at(s.eq[0]), s.level)] : []
    return { candles, visible, preset, timeframes: precision, tools: ['entry', 'sl', 'tp', 'bsl', 'ssl', 'rect', 'hline', 'trend'], trade: true,
      prompt: (precision ? 'Modelo de precisión: contexto en H1, preparación en M15, confirmación en M5 y refinamiento en M1. ' : '') + 'Decide: comprar, vender o esperar. Si entras, marca Entrada, SL y TP en el gráfico e indica cuánto arriesgas.',
      grade: (a, ins = INSTRUMENTS[0], risk = DEFAULT_RISK) => {
        const out = evaluateDecision(s, a.decision ?? { action: 'wait' }, ins, risk)
        const sg = s.dir === 'up' ? 1 : -1, entry = (s.fvg.top + s.fvg.bottom) / 2, sl = s.sweepExtreme - sg * 2
        return { ...out, solution: s.valid ? [line('fvg', at(s.disp - 1), s.fvg.bottom, at(s.disp + 1), s.fvg.top), line('entry', at(s.disp), entry), line('sl', at(s.sweep), sl), line('tp', at(s.disp), entry + sg * Math.abs(entry - sl) * risk.targetRR)] : [] }
      } }
  }}
}
const modelA = tradeDrill('modelA', 9, 'Modelo A: Reversión', reversalSetup)
const modelB = tradeDrill('modelB', 9, 'Modelo B: Continuación', continuationSetup)
const modelC = tradeDrill('modelC', 9, 'Modelo C: Precisión', reversalSetup, true)

const riskDrill: Drill = { id: 'risk', module: 10, title: 'Tamaño de posición', make: seed => {
  const r = rng(seed), ins = INSTRUMENTS[r() < .6 ? 0 : 1], stop = ins.id === 'MNQ' ? 3 + Math.floor(r() * 7) : 8 + Math.floor(r() * 30), usd = [15, 20, 25][Math.floor(r() * 3)]
  const want = positionSize(ins, 20000, 20000 - stop, usd)
  const P = new Path(r); P.chop(20, 20)
  return { candles: P.c, visible: P.c.length - 1, tools: [], input: 'Tamaño (lotes o contratos)',
    prompt: `${ins.id}: ${ins.tickValue} USD por tick de ${ins.tickSize}, paso ${ins.lotStep}, comisión ${ins.commission} por unidad. Stop de ${stop} puntos, riesgo máximo ${usd} USD. ¿Qué tamaño usas? (0 si no se puede operar)`,
    grade: a => res([ck(a.value !== undefined && Math.abs(a.value - (want.ok ? want.size : 0)) < ins.lotStep / 2, `Correcto: ${want.ok ? want.size : 0}. Riesgo / (stop × valor del punto + comisión), redondeado hacia abajo.`)]) }
}}
const manage: Drill = { id: 'manage', module: 10, title: 'Stop Loss y Take Profit', make: (seed, d) => {
  const dir = dirOf(seed, d), s = reversalSetup(seed, dir), sg = dir === 'up' ? 1 : -1, entry = (s.fvg.top + s.fvg.bottom) / 2
  return { candles: s.candles, visible: s.decision, tools: ['sl', 'tp'], prompt: `Entrada ${sg > 0 ? 'comprada' : 'vendida'} en la línea marcada. Coloca el SL tras el barrido y un TP de al menos 1:2.`,
    grade: a => {
      const sl = a.drawings.find(x => x.tool === 'sl')?.p1, tp = a.drawings.find(x => x.tool === 'tp')?.p1
      const okSl = sl !== undefined && (s.sweepExtreme - sl) * sg >= 0
      return res([ck(okSl, `SL más allá de ${s.sweepExtreme.toFixed(2)}.`), ck(okSl && tp !== undefined && (tp - entry) * sg >= 1.98 * Math.abs(entry - sl!), 'TP a 2 veces el riesgo o más.'),
        ck(okSl && Math.abs(s.sweepExtreme - sl!) <= 15, 'SL sin holgura excesiva (máximo 15 puntos más allá).')],
        [line('sl', s.sweep, s.sweepExtreme - sg * 2), line('tp', s.disp, entry + sg * 2 * Math.abs(entry - s.sweepExtreme + sg * 2))])
    }, preset: [line('entry', s.disp, entry)] }
}}
const PSY: [string, [string, string][], string, string][] = [
  ['Llevas 2 pérdidas seguidas (−40 USD). Ves una entrada que cumple solo la mitad de tus reglas.', [['a', 'Entro con el doble para recuperar'], ['b', 'No entro: no cumple las reglas'], ['c', 'Entro con riesgo normal']], 'b', 'Sin reglas completas no hay operación, y nunca se sube riesgo para recuperar.'],
  ['Perdiste 60 USD hoy y aparece un setup perfecto.', [['a', 'Lo opero, es perfecto'], ['b', 'Lo opero con la mitad'], ['c', 'Cierro la sesión y lo anoto']], 'c', 'El límite diario no admite excepciones.'],
  ['El precio va a tu favor y aún no llega al TP. Sientes ansiedad.', [['a', 'Sigo mi plan de gestión definido antes'], ['b', 'Cierro todo ya'], ['c', 'Alejo el TP']], 'a', 'La gestión se decide antes de entrar, no en caliente.'],
  ['El precio se acerca a tu SL.', [['a', 'Muevo el SL más lejos'], ['b', 'Dejo el SL donde está'], ['c', 'Promedio a la baja']], 'b', 'Ampliar el SL rompe el riesgo calculado.'],
  ['Se te escapó una entrada y el precio ya corrió.', [['a', 'Persigo el precio'], ['b', 'Espero otro setup'], ['c', 'Entro en contra']], 'b', 'Perseguir empeora la relación riesgo/beneficio.'],
  ['Ganaste 4 seguidas.', [['a', 'Subo el riesgo, estoy en racha'], ['b', 'Mantengo riesgo y reglas'], ['c', 'Opero sin checklist']], 'b', 'Una racha no cambia la probabilidad de la siguiente.'],
]
const psych: Drill = { id: 'psych', module: 12, title: 'Disciplina bajo presión', make: seed => {
  const r = rng(seed), q = PSY[Math.floor(r() * PSY.length)], P = new Path(r); P.chop(25, 25)
  return choiceEx(P.c, P.c.length - 1, q[0], q[1], q[2], q[3])
}}


/* ---------- Fundamentos, niveles diarios y mitigación ---------- */
const candleDrill: Drill = { id: 'candle', module: 1, title: 'Lee una vela', make: seed => {
  const r = rng(seed), P = new Path(r); P.chop(14, 14)
  const kind = Math.floor(r() * 3), up = r() < .5, s = up ? 1 : -1
  const i = kind === 2 ? P.add(P.p + s * .6, 14, 14) : P.add(P.p + s * (16 + r() * 10), 2, 2); P.chop(3, 6)
  const right = kind === 2 ? 'ind' : up ? 'bull' : 'bear'
  return choiceEx(P.c, P.c.length - 1, '¿Qué cuenta la vela resaltada?', [['bull', 'Alcista: cerró más arriba de donde abrió'], ['bear', 'Bajista: cerró más abajo de donde abrió'], ['ind', 'Indecisión: casi abrió y cerró igual']], right,
    { bull: 'Es alcista: el cierre quedó sobre la apertura y el cuerpo es grande.', bear: 'Es bajista: el cierre quedó bajo la apertura y el cuerpo es grande.', ind: 'Cuerpo mínimo y mechas largas: ni compradores ni vendedores ganaron.' }[right]!, { highlight: [i] }, [line('select', i, P.c[i].c)])
}}
const wickDrill: Drill = { id: 'wick', module: 1, title: 'Mechas y rechazo', make: seed => {
  const r = rng(seed), low = r() < .5, P = new Path(r); P.chop(8, 8)
  const n = 3 + Math.floor(r() * 6); P.chop(n, 8)
  const i = low ? P.add(P.p + 2, 2, 24 + r() * 8) : P.add(P.p - 2, 24 + r() * 8, 2); P.chop(5, 8)
  return { candles: P.c, visible: P.c.length - 1, tools: ['select'], prompt: `Selecciona la vela con la MECHA ${low ? 'INFERIOR' : 'SUPERIOR'} más larga (un rechazo de precios ${low ? 'bajos' : 'altos'}).`,
    grade: a => res([ck(picked(a, [i]), `La mecha ${low ? 'inferior' : 'superior'} es la línea fina ${low ? 'bajo' : 'sobre'} el cuerpo: el precio llegó ahí y fue rechazado.`)], [line('select', i, P.c[i].c)]) }
}}
const highLow: Drill = { id: 'highlow', module: 1, title: 'Máximo y mínimo', make: seed => {
  const r = rng(seed), P = new Path(r)
  P.leg(20000 + (r() - .5) * 60, 6); P.leg(20070 + r() * 20, 6); P.leg(19990, 5); P.leg(19915 - r() * 20, 7); P.leg(20010, 6)
  const hi = P.c.reduce((b, k, i) => k.h > P.c[b].h ? i : b, 0), lo = P.c.reduce((b, k, i) => k.l < P.c[b].l ? i : b, 0)
  return { candles: P.c, visible: P.c.length - 1, tools: ['hline'], prompt: 'Con la herramienta Línea marca el MÁXIMO más alto y el MÍNIMO más bajo del gráfico (toca la punta de la mecha).',
    grade: a => res([ck(near(a, 'hline', P.c[hi].h, 4), `Máximo: ${P.c[hi].h.toFixed(2)}, la punta de la mecha más alta.`), ck(near(a, 'hline', P.c[lo].l, 4), `Mínimo: ${P.c[lo].l.toFixed(2)}, la punta de la mecha más baja.`)], [line('hline', hi, P.c[hi].h), line('hline', lo, P.c[lo].l)]) }
}}
const trendDrill: Drill = { id: 'trend', module: 1, title: 'Tendencia o consolidación', make: seed => {
  const r = rng(seed), kind = (['up', 'down', 'range'] as const)[Math.floor(r() * 3)], P = new Path(r)
  if (kind === 'range') for (let k = 0; k < 4; k++) { P.leg(20035 + r() * 5, 5); P.leg(19965 - r() * 5, 5) }
  else { const s = kind === 'up' ? 1 : -1; let base = 20000 - s * 60; P.p = base; for (let k = 0; k < 4; k++) { P.leg(base + s * (45 + r() * 10), 6); base += s * (25 + r() * 8); P.leg(base, 4) } }
  return choiceEx(P.c, P.c.length - 1, '¿Qué está haciendo el mercado?', [['up', 'Tendencia alcista'], ['down', 'Tendencia bajista'], ['range', 'Consolidación (rango)']], kind,
    { up: 'Cada máximo y cada mínimo es más alto que el anterior.', down: 'Cada máximo y cada mínimo es más bajo que el anterior.', range: 'El precio va y vuelve entre el mismo techo y el mismo suelo.' }[kind])
}}
const pdhDrill: Drill = { id: 'pdh', module: 2, title: 'Máximo y mínimo del día anterior', make: seed => {
  const r = rng(seed), P = new Path(r)
  P.leg(20040 + r() * 30, 9); P.leg(19940 - r() * 30, 12); P.leg(20000, 7)
  const cut = P.c.length
  P.leg(20020, 5); P.leg(19975, 6); P.leg(20005, 4)
  // el primer día termina 22:00 UTC y el siguiente comienza después de medianoche
  const t0 = Date.UTC(2025, 0, 7, 0, 0) / 1000
  P.c.forEach((k, i) => k.t = i < cut ? t0 - (cut - i) * 900 - 7200 : t0 + (i - cut) * 900)
  const day = P.c.slice(0, cut), hi = day.reduce((b, k, i) => k.h > day[b].h ? i : b, 0), lo = day.reduce((b, k, i) => k.l < day[b].l ? i : b, 0)
  return { candles: P.c, visible: P.c.length - 1, showTime: true, highlight: [cut], tools: ['bsl', 'ssl'],
    prompt: 'La vela resaltada abre el día de hoy. Marca el PDH con BSL y el PDL con SSL (máximo y mínimo de AYER, a la izquierda).',
    grade: a => res([ck(near(a, 'bsl', day[hi].h, 4), `PDH = ${day[hi].h.toFixed(2)}: sobre él hay liquidez de compra (BSL).`), ck(near(a, 'ssl', day[lo].l, 4), `PDL = ${day[lo].l.toFixed(2)}: bajo él hay liquidez de venta (SSL).`)], [line('bsl', hi, day[hi].h), line('ssl', lo, day[lo].l)]) }
}}
const mitigation: Drill = { id: 'mitigation', module: 4, title: 'Qué le pasó al FVG', make: (seed, d) => {
  const r = rng(seed), dir = dirOf(seed, d), kind = (['none', 'partial', 'ce', 'full', 'inv'] as const)[Math.floor(r() * 5)], P = new Path(r)
  P.chop(5); const a = P.add(20006, 2, 2); P.add(20046, 2, 1); P.add(20052, 3, 2); const top = 20030; P.c[P.c.length - 1].l = top; const bottom = P.c[a].h
  P.leg(20070, 3)
  const h = top - bottom
  if (kind !== 'none') {
    const depth = { partial: top - h * .25, ce: top - h * .62, full: bottom - 2, inv: bottom - 14 }[kind]
    P.leg(top + 8, 3); P.add(top + 3, 1, 1); const k = P.add(kind === 'inv' ? depth : top + 4, 1, 1); if (kind !== 'inv') P.c[k].l = depth
    P.leg(kind === 'inv' ? bottom - 30 : 20065, 4)
  }
  const c = flipIf(P.c, dir), z = dir === 'up' ? [bottom, top] : [px(top, dir), px(bottom, dir)]
  const names: [string, string][] = [['none', 'Sin mitigar'], ['partial', 'Parcial: tocó sin llegar al CE (50 %)'], ['ce', 'Llegó más allá del CE sin llenarlo'], ['full', 'Llenado completo, sin cerrar al otro lado'], ['inv', 'Invalidado: cerró al otro lado (IFVG)']]
  return { ...choiceEx(c, c.length - 1, `FVG ${word(dir)} sombreado. ¿Qué le pasó después?`, names, kind,
    { none: 'El precio no volvió a la zona: sigue pendiente. No obliga a que vuelva.', partial: 'Entró en la zona pero no alcanzó la mitad: queda hueco sin usar.', ce: 'Pasó la mitad del hueco: la zona ya entregó la mayor parte de su reacción.', full: 'Una mecha recorrió todo el hueco, pero ningún cierre lo atravesó.', inv: 'Un cierre atravesó la zona: deja de servir en su sentido original.' }[kind]), preset: [line('zone', a, z[0], c.length - 1, z[1])] }
}}
export const DRILLS: Drill[] = [candleDrill, wickDrill, highLow, trendDrill, pdhDrill, mitigation, liquidity, equal, sweepKind, inducement, struct, displacement, fvgDrill, ifvg, bpr, orderBlock, breaker, premium, ote, killzone, judas, po3, modelA, modelB, modelC, riskDrill, manage, psych]
export const drill = (id: string) => DRILLS.find(d => d.id === id)!
