import type { Answer, Drawing } from './drills'

const NAME: Record<string, string> = { bsl: 'BSL', ssl: 'SSL', fvg: 'FVG', ce: 'CE', rect: 'zona', hline: 'línea', bos: 'BOS', choch: 'CHoCH', mss: 'MSS', sl: 'Stop Loss', tp: 'Take Profit' }
const pts = (n: number) => `${Math.abs(n).toFixed(1)} puntos ${n > 0 ? 'por encima' : 'por debajo'}`
const zone = (d: Drawing) => [Math.min(d.p1, d.p2!), Math.max(d.p1, d.p2!)]

/** Explica en qué se equivocó el estudiante, comparando sus marcas con la solución. */
export function diagnose(a: Answer, solution: Drawing[], tol = 5): string[] {
  const out: string[] = []
  const want = solution.filter(d => d.tool === 'select').map(d => d.i1)
  if (want.length) {
    const extra = a.selected.filter(i => !want.includes(i)).length, miss = want.filter(i => !a.selected.includes(i)).length
    if (extra) out.push(`Seleccionaste ${extra} vela(s) que no corresponden.`)
    if (miss) out.push(`Te faltó seleccionar ${miss} vela(s).`)
  }
  const used = new Set<Drawing>()
  for (const s of solution.filter(d => d.tool !== 'select')) {
    const mine = a.drawings.filter(d => d.tool === s.tool && !used.has(d)).sort((x, y) => Math.abs(x.p1 - s.p1) - Math.abs(y.p1 - s.p1))[0]
    const name = NAME[s.tool] ?? s.tool
    if (!mine) {
      const other = a.drawings.find(d => d.tool !== s.tool && Math.abs(d.p1 - s.p1) <= tol && !solution.some(x => x.tool === d.tool))
      out.push(other ? `Marcaste ${NAME[other.tool] ?? other.tool} donde correspondía ${name}.` : `No marcaste ${name}.`)
      continue
    }
    used.add(mine)
    if (s.i2 !== undefined && mine.i2 !== undefined) {
      const [lo, hi] = zone(mine), [slo, shi] = zone(s)
      if (Math.abs(lo - slo) > tol) out.push(`El borde inferior de tu ${name} quedó ${pts(lo - slo)}.`)
      if (Math.abs(hi - shi) > tol) out.push(`El borde superior de tu ${name} quedó ${pts(hi - shi)}.`)
    } else if (Math.abs(mine.p1 - s.p1) > tol) out.push(`Tu ${name} quedó ${pts(mine.p1 - s.p1)} del lugar correcto.`)
  }
  return out
}
