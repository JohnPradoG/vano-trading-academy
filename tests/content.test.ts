import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { DRILLS, drill } from '../src/engine/drills'
import { structure, fvgs, liquidityTake } from '../src/engine/detectors'
import { reviewDrawings, solutionFor } from '../src/engine/review'
import { diagnose } from '../src/engine/diagnose'
import { migrateAttempt, mastery, xp } from '../src/engine/progress'
import { realDayLimit } from '../src/engine/session'
import { mt5Offset } from '../src/engine/csv'
import { syntheticSession } from '../src/engine/synth'
import { MODULES } from '../src/content/modules'
import { WALKS, TEXT_WALKS } from '../src/content/lessons'
import { DEFAULT_RISK } from '../src/engine/risk'
import type { Candle } from '../src/engine/types'

const seeds = Array.from({ length: 200 }, (_, i) => i * 7 + 1)
const k = (o: number, h: number, l: number, c: number, i = 0): Candle => ({ t: i * 60, o, h, l, c })

describe('definiciones', () => {
  it('grab es una vela; sweep varias', () => {
    expect(liquidityTake([k(9, 9.5, 8, 9), k(9, 12, 8, 9, 1)], 1, 10, 'BSL')).toEqual({ i: 1, type: 'grab' })
    expect(liquidityTake([k(9, 9.5, 8, 9), k(9, 12, 8, 11, 1), k(11, 12, 10.5, 11, 2), k(11, 12, 8.5, 9, 3)], 1, 10, 'BSL')?.type).toBe('sweep')
    expect(liquidityTake([k(9, 9.5, 8, 9), k(9, 12, 8, 11, 1), k(11, 13, 10.5, 12, 2), k(12, 13, 11, 12.5, 3), k(12, 13, 11, 12, 4), k(12, 13, 11, 12, 5), k(12, 13, 11, 12, 6)], 1, 10, 'BSL')).toBeNull()
  })
  it('el ejercicio de estructura coincide con el detector', () => {
    const bad: string[] = []
    for (const s of seeds) {
      const ex = drill('structure').make(s), right = ['BOS', 'CHoCH', 'MSS', 'nada'].find(c => ex.grade({ drawings: [], selected: [], choice: c }).score === 1)
      const at = ex.highlight?.[0] ?? ex.visible
      const found = structure(ex.candles).find(e => e.i === at)?.type ?? 'nada'
      if (right && found !== right) bad.push(`${s}:${right}/${found}`)
    }
    expect(bad).toEqual([])
  })
})
describe('contenido', () => {
  it('13 módulos con lección, práctica y preguntas', () => {
    expect(MODULES).toHaveLength(13)
    for (const m of MODULES) {
      expect(!!(WALKS[m.id] || TEXT_WALKS[m.id]), m.id).toBe(true)
      for (const d of m.drills) expect(drill(d).module, d).toBe(m.n)
      if (m.id !== 'final') expect(m.quiz.length, m.id).toBeGreaterThanOrEqual(6)
      for (const q of m.quiz) expect(q.options[q.a], q.q).toBeTruthy()
    }
    expect(DRILLS.every(d => MODULES[d.module - 1].drills.includes(d.id))).toBe(true)
  })
  it('las lecciones dicen lo que los detectores ven', () => {
    const m = WALKS.estr(), br = m.steps.at(-1)!.marks[0]
    expect(structure(m.candles).find(e => e.i === br.i1)?.type).toBe('MSS')
    const md = WALKS.modelos(), mm = md.steps[2].marks[0]
    expect(structure(md.candles).find(e => e.i === mm.i1)?.type).toBe('MSS')
    const tp = md.steps.at(-1)!.marks.find(x => x.tool === 'tp')!, sl = md.steps.at(-1)!.marks.find(x => x.tool === 'sl')!, after = md.candles.slice(tp.i1 + 1)
    expect(after.some(c => c.h >= tp.p1)).toBe(true); expect(after.every(c => c.l > sl.p1)).toBe(true)
    const f = WALKS.fvg(), z = f.steps.at(-1)!.marks[0]
    expect(fvgs(f.candles).some(x => Math.abs(x.bottom - z.p1) < .01 && Math.abs(x.top - z.p2!) < .01)).toBe(true)
    const b = WALKS.bpr(), bpr = b.steps.at(-1)!.marks[0]
    expect(reviewDrawings(b.candles, [bpr])[0].ok).toBe(true)
    const o = WALKS.ob(), ob = o.steps.at(-1)!.marks[0]
    expect(reviewDrawings(o.candles, [ob])[0].ok).toBe(true)
    for (const w of Object.values(WALKS)) for (const s of w().steps) for (const mk of s.marks) expect(mk.i1).toBeLessThanOrEqual(s.until)
  })
  it('cada ejercicio de dibujo aprueba su propia solución y rechaza nada', () => {
    for (const d of DRILLS) for (const s of seeds.slice(0, 60)) {
      const ex = d.make(s)
      if (ex.choices || ex.input || ex.trade) continue
      const sol = ex.grade({ drawings: [], selected: [] })
      expect(sol.score, d.id).toBeLessThan(.8)
      const marks = sol.solution!
      expect(ex.grade({ drawings: marks.filter(x => x.tool !== 'select'), selected: marks.filter(x => x.tool === 'select').map(x => x.i1) }).score, `${d.id} ${s}`).toBeGreaterThanOrEqual(.8)
    }
  })
  it('los ejercicios de alternativas tienen una sola respuesta correcta', () => {
    for (const d of DRILLS) for (const s of seeds.slice(0, 60)) {
      const ex = d.make(s)
      if (ex.choices) expect(ex.choices.filter(c => ex.grade({ drawings: [], selected: [], choice: c.id }).score >= .8).length, `${d.id} ${s}`).toBe(1)
    }
  })
})
describe('corrección y progreso', () => {
  it('la solución del gráfico libre se corrige como correcta', () => {
    for (const s of [1, 7, 33]) { const c = syntheticSession(s); const sol = solutionFor(c); expect(sol.length).toBeGreaterThan(0); expect(reviewDrawings(c, sol).filter(v => !v.ok)).toEqual([]) }
  })
  it('explica el error', () => expect(diagnose({ drawings: [{ id: 1, tool: 'bsl', i1: 0, p1: 120 }], selected: [] }, [{ id: 2, tool: 'bsl', i1: 0, p1: 100 }])[0]).toContain('20.0 puntos por encima'))
  it('migra pruebas antiguas', () => { expect(migrateAttempt({ drill: 'quiz5', score: 2 / 3, t: 0 })).toEqual({ drill: 'q:fvg', score: 1, t: 0 }); expect(migrateAttempt({ drill: 'fvg', score: 1, t: 0 }).drill).toBe('fvg') })
  it('fallar no da XP y el dominio va de 0 a 1', () => { expect(xp([{ drill: 'fvg', score: 0, t: 0 }])).toBe(0); expect(mastery([], 1, 0)).toBe(0); expect(mastery([{ drill: 'q:fund', score: 1, t: 0 }], 1, 0)).toBeCloseTo(.2) })
  it('límite diario real', () => {
    const now = Date.now(), t = { source: 'sim', pnl: -20, createdAt: now }
    expect(realDayLimit([t, t, t], 0, 20, now, DEFAULT_RISK)).toContain('Límite')
    expect(realDayLimit([t, t], 0, 21, now, DEFAULT_RISK)).toContain('pérdida')
    expect(realDayLimit([{ ...t, createdAt: now - 2 * 86400000 }], 0, 20, now, DEFAULT_RISK)).toBeNull()
  })
  it('hora MT5 con verano de EE.UU.', () => { expect(mt5Offset(Date.UTC(2025, 0, 15, 12) / 1000)).toBe(2); expect(mt5Offset(Date.UTC(2025, 6, 15, 12) / 1000)).toBe(3) })
})
