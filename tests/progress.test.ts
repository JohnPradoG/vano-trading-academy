import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { drillPassed, modulePassed, unlocked, level, streak, Attempt } from '../src/engine/progress'
import { VanoDB, exportBackup, importBackup } from '../src/data/db'
const a = (drill: string, score = 1, t = Date.now()): Attempt => ({ drill, score, t })
const many = (d: string) => [a(d), a(d), a(d), a(d)]
describe('progreso', () => {
  it('exige 4 de los últimos 5', () => { expect(drillPassed(many('fvg'), 'fvg')).toBe(true); expect(drillPassed([...many('fvg'), a('fvg', 0), a('fvg', 0)], 'fvg')).toBe(false) })
  it('leer o acumular XP no desbloquea', () => { const x = Array.from({ length: 500 }, () => a('q:fund')); expect(modulePassed(x, 1, 0)).toBe(false); expect(unlocked(x, 2, 0)).toBe(false); expect(level(x, 0)).toBe(1) })
  it('práctica + prueba desbloquea', () => expect(unlocked([...['candle','wick','highlow','trend'].flatMap(many), a('q:fund')], 2, 0)).toBe(true))
  it('racha', () => { const now = new Date(2026, 0, 10, 15).getTime(), day = 86400000; expect(streak([a('x', 1, now), a('x', 1, now - day), a('x', 1, now - 3 * day)], now)).toBe(2) })
})
describe('persistencia', () => {
  it('guarda, reabre, exporta e importa', async () => {
    const d = new VanoDB('t1'); await d.attempts.add(a('fvg')); d.close()
    const d2 = new VanoDB('t1'); expect(await d2.attempts.count()).toBe(1)
    const d3 = new VanoDB('t2'); await importBackup(await exportBackup(d2), d3); expect(await d3.attempts.count()).toBe(1)
    await expect(importBackup('{"x":1}', d3)).rejects.toThrow(); expect(await d3.attempts.count()).toBe(1)
  })
})
