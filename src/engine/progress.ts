import { MODULES } from '../content/modules'

export interface Attempt { id?: number; drill: string; score: number; t: number; errors?: string[] }
/** Antes las pruebas se guardaban por número de módulo; ahora por nombre, para no mezclar avances. */
const OLD_QUIZ = ['liq', 'liq', 'liq', 'estr', 'fvg', 'bpr', 'ob', 'prem', 'sesion', 'modelos', 'riesgo', 'estrategias', 'psico']
export function migrateAttempt(a: Attempt): Attempt {
  const m = /^quiz(\d+)$/.exec(a.drill)
  if (!m || !OLD_QUIZ[+m[1] - 1]) return a
  return { ...a, drill: `q:${OLD_QUIZ[+m[1] - 1]}`, score: a.score >= 2 / 3 - 1e-9 ? 1 : a.score }
}
export const PASS = 0.8
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function drillPassed(a: Attempt[], drill: string) { const last = a.filter(x => x.drill === drill).slice(-5); return last.filter(x => x.score >= PASS).length >= 4 }
export function modulePassed(a: Attempt[], n: number, journalCount: number) {
  const m = MODULES[n - 1]
  if (m.id === 'final') return a.some(x => x.drill === 'final' && x.score >= PASS)
  if (!m.drills.every(d => drillPassed(a, d))) return false
  if (!a.some(x => x.drill === `q:${m.id}` && x.score >= PASS - 1e-9)) return false
  return m.id !== 'estrategias' || journalCount >= 20
}
/** Parte del módulo ya demostrada, de 0 a 1. */
export function mastery(a: Attempt[], n: number, journalCount: number) {
  const m = MODULES[n - 1]
  if (modulePassed(a, n, journalCount)) return 1
  if (m.id === 'final') return 0
  const parts = [...m.drills.map(d => drillPassed(a, d) ? 1 : 0), a.some(x => x.drill === `q:${m.id}` && x.score >= PASS - 1e-9) ? 1 : 0]
  if (m.id === 'estrategias') parts.push(Math.min(journalCount, 20) / 20)
  return parts.reduce((s: number, x) => s + x, 0) / parts.length
}
export const unlocked = (a: Attempt[], n: number, j: number) => n === 1 || Array.from({ length: n - 1 }, (_, i) => i + 1).every(k => modulePassed(a, k, j))
export const LEVELS = ['Principiante', 'Analista de liquidez', 'Especialista en FVG', 'Analista de estructura', 'Operador técnico', 'Estratega ICT', 'Analista avanzado', 'Especialista en ejecución', 'Experto en backtesting', 'Trader independiente']
/** Cada nivel exige módulos aprobados, no tiempo ni XP. */
const NEEDS: number[][] = [[], [1, 2], [4, 5], [3], [6, 7, 8], [9, 10], [], [11], [12], [13]]
export function level(a: Attempt[], j: number) {
  const ok = new Set(MODULES.filter(m => modulePassed(a, m.n, j)).map(m => m.n))
  let lv = 1
  for (let i = 1; i < NEEDS.length; i++) {
    const meets = i === 6 ? a.some(x => x.drill === 'exam' && x.score >= PASS) : NEEDS[i].every(n => ok.has(n))
    if (!meets) break
    lv = i + 1
  }
  return lv
}
export const xp = (a: Attempt[]) => a.reduce((s, x) => s + (x.score >= PASS ? 10 : 0), 0)
export function streak(a: Attempt[], now: number) {
  const days = new Set(a.map(x => dayKey(x.t)))
  const d = new Date(now); d.setHours(12, 0, 0, 0)
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(dayKey(d.getTime()))) { n++; d.setDate(d.getDate() - 1) }
  return n
}
export function medals(a: Attempt[], j: number, now: number) {
  return [
    { name: 'Primer acierto', ok: a.some(x => x.score >= PASS) },
    { name: '50 ejercicios aprobados', ok: a.filter(x => x.score >= PASS).length >= 50 },
    { name: 'Ojo de FVG', ok: drillPassed(a, 'fvg') },
    { name: 'Cazador de liquidez', ok: drillPassed(a, 'liquidity') && drillPassed(a, 'sweep') },
    { name: 'Paciencia y reglas', ok: drillPassed(a, 'modelA') },
    { name: 'Racha de 7 días', ok: streak(a, now) >= 7 },
    { name: '20 operaciones registradas', ok: j >= 20 },
  ]
}
