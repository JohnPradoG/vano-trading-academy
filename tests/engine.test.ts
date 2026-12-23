import { describe, it, expect } from 'vitest'
import { fvgs, swings, equalLevels, levelInteraction, isDisplacement, structure, inversionIndex } from '../src/engine/detectors'
import { positionSize, INSTRUMENTS, DEFAULT_RISK, stopSideOk } from '../src/engine/risk'
import { replay, Action } from '../src/engine/execution'
import { computeStats, toCsv } from '../src/engine/stats'
import { aggregate, nyMinutes } from '../src/engine/market'
import { parseCsv } from '../src/engine/csv'
import { reversalSetup, continuationSetup } from '../src/engine/scenarios'
import { evaluateDecision } from '../src/engine/evaluate'
import { DRILLS, Answer, Exercise } from '../src/engine/drills'
import type { Candle } from '../src/engine/types'

const k = (o: number, h: number, l: number, c: number, i = 0): Candle => ({ t: i * 60, o, h, l, c })
const seq = (a: number[][]) => a.map((x, i) => k(x[0], x[1], x[2], x[3], i))

describe('FVG', () => {
  it('alcista con límites y CE', () => expect(fvgs(seq([[1, 10, 0, 9], [9, 30, 8, 29], [29, 35, 20, 33]]))).toEqual([{ i: 1, dir: 'up', bottom: 10, top: 20, ce: 15 }]))
  it('bajista', () => expect(fvgs(seq([[30, 31, 20, 21], [21, 22, 5, 6], [6, 12, 2, 3]]))[0]).toMatchObject({ dir: 'down', bottom: 12, top: 20, ce: 16 }))
  it('mechas que se tocan no forman FVG', () => expect(fvgs(seq([[1, 10, 0, 9], [9, 30, 8, 29], [29, 35, 10, 33]]))).toEqual([]))
  it('inversión exige cierre', () => {
    const c = seq([[1, 10, 0, 9], [9, 30, 8, 29], [29, 35, 20, 33], [33, 34, 5, 12], [12, 13, 4, 8]])
    expect(inversionIndex(c, fvgs(c)[0])).toBe(4)
  })
})
describe('liquidez y estructura', () => {
  const c = seq([[10, 12, 9, 11], [11, 14, 10, 13], [13, 20, 12, 14], [14, 15, 11, 12], [12, 13, 10, 11], [11, 15, 10, 14], [14, 20.05, 13, 15], [15, 16, 12, 13], [13, 14, 11, 12]])
  it('detecta swings', () => expect(swings(c).filter(s => s.kind === 'high').map(s => s.i)).toEqual([2, 6]))
  it('equal highs = BSL', () => expect(equalLevels(c)).toEqual([{ side: 'BSL', idx: [2, 6], price: 20.05 }]))
  it('equal lows = SSL', () => expect(equalLevels(c.map(x => ({ ...x, o: 40 - x.o, c: 40 - x.c, h: 40 - x.l, l: 40 - x.h })))[0].side).toBe('SSL'))
  it('sweep frente a ruptura', () => {
    expect(levelInteraction(k(9, 12, 8, 9), 10, 'BSL')).toBe('sweep')
    expect(levelInteraction(k(9, 12, 8, 11), 10, 'BSL')).toBe('break')
    expect(levelInteraction(k(9, 9.5, 8, 9), 10, 'BSL')).toBe('none')
  })
  it('el escenario válido tiene barrido, displacement, MSS y FVG detectables', () => {
    for (let s = 1; s <= 40; s++) for (const d of ['up', 'down'] as const) {
      const x = reversalSetup(s, d), c = x.candles
      expect(levelInteraction(c[x.sweep], x.level, d === 'up' ? 'SSL' : 'BSL')).toBe('sweep')
      expect(isDisplacement(c, x.disp)).toBe(true)
      expect(fvgs(c.slice(0, x.decision + 1)).some(f => f.i === x.disp)).toBe(true)
      expect(structure(c.slice(0, x.decision + 1)).some(e => e.type === 'MSS' && e.dir === d)).toBe(true)
      const y = continuationSetup(s, d)
      expect(y.fvg.top).toBeGreaterThan(y.fvg.bottom)
    }
  })
})
describe('riesgo', () => {
  const [cfd, mnq, nq] = INSTRUMENTS
  it('tamaño CFD', () => expect(positionSize(cfd, 20000, 19980, 20, 20040)).toMatchObject({ ok: true, size: 1, risk: 20, reward: 40, rr: 2 }))
  it('redondea hacia abajo', () => expect(positionSize(cfd, 100, 70, 20).size).toBe(0.66))
  it('rechaza si el mínimo excede el riesgo', () => expect(positionSize(nq, 20000, 19990, 20).ok).toBe(false))
  it('incluye comisión', () => expect(positionSize(mnq, 20000, 19996, 20).size).toBe(2))
  it('lado del stop', () => { expect(stopSideOk('long', 10, 11)).toBe(false); expect(stopSideOk('short', 10, 11, 8)).toBe(true) })
})
describe('órdenes y cierres', () => {
  const ins = { ...INSTRUMENTS[0], spread: 0 }
  const c = seq([[100, 101, 99, 100], [100, 106, 99, 105], [105, 125, 104, 120], [120, 121, 80, 85]])
  const mk = (over: Partial<Extract<Action, { kind: 'order' }>> = {}): Action => ({ kind: 'order', id: 'a', at: 0, type: 'market', dir: 'long', size: 1, sl: 90, tp: 120, ...over })
  it('TP', () => { const p = replay(c, [mk()], ins)[0]; expect([p.status, p.pnl, p.r]).toEqual(['closed', 20, 2]) })
  it('no usa velas posteriores al cursor', () => expect(replay(c.slice(0, 2), [mk()], ins)[0]).toMatchObject({ status: 'open', floating: 5 }))
  it('SL y TP en la misma vela: SL', () => expect(replay(seq([[100, 101, 99, 100], [100, 130, 80, 100]]), [mk()], ins)[0].pnl).toBe(-10))
  it('parcial y total', () => {
    const p = replay(c.slice(0, 3), [mk({ tp: undefined }), { kind: 'close', at: 60, id: 'a', fraction: .5 }, { kind: 'close', at: 120, id: 'a', fraction: 1 }], ins)[0]
    expect([p.status, p.exits.length, p.pnl]).toEqual(['closed', 2, 12.5])
  })
  it('límite', () => expect(replay(c, [mk({ type: 'limit', price: 99, sl: 90, tp: undefined, at: 60 })], ins)[0]).toMatchObject({ entry: 99, status: 'closed' }))
  it('stop de compra con hueco llena en la apertura', () => expect(replay(seq([[100, 101, 99, 100], [110, 112, 109, 111]]), [mk({ type: 'stop', price: 105, tp: undefined })], ins)[0].entry).toBe(110))
  it('rechaza SL del lado equivocado', () => expect(replay(c, [mk({ sl: 110 })], ins)[0].status).toBe('rejected'))
  it('cancelar', () => expect(replay(c, [mk({ type: 'limit', price: 50, sl: 40, tp: undefined }), { kind: 'cancel', at: 60, id: 'a' }], ins)[0].status).toBe('cancelled'))
})
describe('estadísticas y datos', () => {
  const t = [40, -20, -20, 40].map((pnl, i) => ({ pnl, r: pnl / 20, date: `2025-01-0${i + 1}`, session: 'x', strategy: 'A' }))
  it('métricas', () => expect(computeStats(t, 2000)).toMatchObject({ n: 4, winRate: 50, profitFactor: 2, expectancy: 10, expectancyR: .5, avgWin: 40, avgLoss: 20, maxDrawdown: 40, net: 40 }))
  it('sin pérdidas no inventa profit factor', () => expect(computeStats(t.slice(0, 1), 2000).profitFactor).toBeNull())
  it('CSV neutraliza fórmulas', () => expect(toCsv([{ n: '=1+1', r: -2 }])).toBe("n,r\n'=1+1,-2"))
  it('agrega velas parciales', () => expect(aggregate(seq([[1, 3, 0, 2], [2, 5, 1, 4]]), 5)).toEqual([{ t: 0, o: 1, h: 5, l: 0, c: 4, v: 0 }]))
  it('hora de Nueva York con horario de verano', () => { expect(nyMinutes(Date.UTC(2025, 0, 6, 14, 30) / 1000)).toBe(570); expect(nyMinutes(Date.UTC(2025, 6, 7, 13, 30) / 1000)).toBe(570) })
  it('lee CSV de MT5', () => {
    const r = parseCsv('<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\n2025.01.06\t15:00:00\t1\t3\t0\t2\t9\nbasura', 2)
    expect(r.skipped).toBe(1); expect(r.candles[0]).toEqual({ t: Date.UTC(2025, 0, 6, 13) / 1000, o: 1, h: 3, l: 0, c: 2, v: 9 })
  })
})
/** Respuesta correcta construida desde la solución del propio corrector. */
function ideal(id: string, ex: Exercise): Answer {
  const empty: Answer = { drawings: [], selected: [] }
  const sol = ex.grade(empty).solution
  if (ex.choices) { for (const c of ex.choices) if (ex.grade({ ...empty, choice: c.id }).score === 1) return { ...empty, choice: c.id } }
  if (ex.input) for (let v = 1; v <= 30000; v++) for (const value of [0, v / 100, v]) if (ex.grade({ ...empty, value }).score === 1) return { ...empty, value }
  const a: Answer = { drawings: sol.filter(d => d.tool !== 'select'), selected: sol.filter(d => d.tool === 'select').map(d => d.i1) }
  if (ex.trade) {
    const g = (t: string) => sol.find(d => d.tool === t)?.p1
    if (!sol.length) a.decision = { action: 'wait' }
    else a.decision = { action: g('tp')! > g('entry')! ? 'buy' : 'sell', entry: g('entry'), sl: g('sl'), tp: g('tp'), riskUsd: 20 }
  }
  return a
}
describe('todos los ejercicios', () => {
  for (const d of DRILLS) it(`${d.id}: tiene solución y vacío no aprueba`, () => {
    for (let s = 1; s <= 60; s++) {
      const ex = d.make(s)
      expect(ex.visible).toBeLessThan(ex.candles.length)
      for (const x of ex.candles) { expect(x.h).toBeGreaterThanOrEqual(Math.max(x.o, x.c)); expect(x.l).toBeLessThanOrEqual(Math.min(x.o, x.c)) }
      expect(ex.grade(ideal(d.id, ex)).score, `${d.id} semilla ${s}`).toBe(1)
      if (!ex.trade) expect(ex.grade({ drawings: [], selected: [] }).score).toBeLessThan(.8)
    }
  })
  it('entrar cuando hay que esperar puntúa 0', () => expect(evaluateDecision(reversalSetup(1, 'up', false), { action: 'buy' }, INSTRUMENTS[0], DEFAULT_RISK).score).toBe(0))
})
