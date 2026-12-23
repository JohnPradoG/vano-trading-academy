import type { Candle } from './types'
import type { Drawing } from './drills'
import { atrBefore, equalLevels, fvgs, isDisplacement, structure, swings, inversionIndex, FVG } from './detectors'

export interface Verdict { ok: boolean; text: string }
export function bprZones(f: FVG[]) {
  const out: { i1: number; i2: number; bottom: number; top: number }[] = []
  for (const a of f) for (const b of f) {
    if (a.dir === b.dir || b.i <= a.i || b.i - a.i > 20) continue
    const bottom = Math.max(a.bottom, b.bottom), top = Math.min(a.top, b.top)
    if (top > bottom) out.push({ i1: a.i, i2: b.i, bottom, top })
  }
  return out
}
/** Última vela contraria antes de un impulso con displacement que además rompe estructura. */
export function orderBlocks(c: Candle[]) {
  const ev = structure(c), out: number[] = []
  for (let i = 2; i < c.length; i++) {
    if (!isDisplacement(c, i)) continue
    const up = c[i].c > c[i].o
    if (!ev.some(e => e.i >= i && e.i <= i + 3 && e.dir === (up ? 'up' : 'down'))) continue
    for (let k = i - 1; k >= Math.max(0, i - 4); k--) if (up ? c[k].c < c[k].o : c[k].c > c[k].o) { out.push(k); break }
  }
  return [...new Set(out)]
}
/** Corrige las marcas hechas en el gráfico libre. Los índices son de las velas mostradas. */
export function reviewDrawings(c: Candle[], drawings: Drawing[]): Verdict[] {
  const sw = swings(c), f = fvgs(c), ev = structure(c), eq = equalLevels(c), bp = bprZones(f), ob = orderBlocks(c)
  const out: Verdict[] = []
  const t = (i: number) => Math.max(1, atrBefore(c, Math.max(1, i)) * .35)
  const add = (ok: boolean, text: string) => out.push({ ok, text })
  for (const d of drawings) {
    const tol = t(d.i1), lo = Math.min(d.p1, d.p2 ?? d.p1), hi = Math.max(d.p1, d.p2 ?? d.p1)
    if (d.tool === 'bsl' || d.tool === 'ssl') {
      const kind = d.tool === 'bsl' ? 'high' : 'low', s = sw.find(x => x.kind === kind && Math.abs(x.price - d.p1) <= tol && Math.abs(x.i - d.i1) <= 12)
      const e = eq.find(x => x.side === d.tool.toUpperCase() && Math.abs(x.price - d.p1) <= tol)
      add(!!s, s ? `${d.tool.toUpperCase()} en ${d.p1.toFixed(1)}: correcto, ${e ? 'hay niveles iguales' : `es un ${kind === 'high' ? 'máximo' : 'mínimo'} relevante`}.` : `${d.tool.toUpperCase()} en ${d.p1.toFixed(1)}: ahí no hay un ${kind === 'high' ? 'máximo' : 'mínimo'} claro (2 velas a cada lado).`)
    } else if (d.tool === 'swing') {
      const s = sw.find(x => Math.abs(x.price - d.p1) <= tol && Math.abs(x.i - d.i1) <= 2)
      add(!!s, s ? `Máx/Mín en ${d.p1.toFixed(1)}: correcto.` : `Máx/Mín en ${d.p1.toFixed(1)}: esa punta no tiene 2 velas menos extremas a cada lado.`)
    } else if (d.tool === 'fvg' && d.i2 !== undefined) {
      const z = f.find(x => x.i >= Math.min(d.i1, d.i2!) - 3 && x.i <= Math.max(d.i1, d.i2!) + 3 && Math.abs(x.bottom - lo) <= tol && Math.abs(x.top - hi) <= tol)
      add(!!z, z ? `FVG ${z.dir === 'up' ? 'alcista' : 'bajista'} correcto (${z.bottom.toFixed(1)} a ${z.top.toFixed(1)})${inversionIndex(c, z) >= 0 ? '; después fue invalidado' : ''}.` : `FVG ${lo.toFixed(1)} a ${hi.toFixed(1)}: no coincide con un hueco entre las mechas de la vela 1 y la 3.`)
    } else if (d.tool === 'bpr' && d.i2 !== undefined) {
      const z = bp.find(x => Math.abs(x.bottom - lo) <= tol && Math.abs(x.top - hi) <= tol)
      add(!!z, z ? 'BPR correcto: es el solape de dos FVG opuestos.' : 'BPR: ahí no se solapan un FVG alcista y uno bajista con esos límites.')
    } else if (d.tool === 'ob') {
      const ok = ob.some(i => i === d.i1)
      add(ok, ok ? 'Order Block correcto.' : 'Order Block: esa vela no es la última contraria antes de un impulso que rompa estructura.')
    } else if (d.tool === 'bos' || d.tool === 'mss' || d.tool === 'choch') {
      const e = ev.find(x => Math.abs(x.i - d.i1) <= 1)
      const name = d.tool === 'bos' ? 'BOS' : d.tool === 'mss' ? 'MSS' : 'CHoCH'
      add(e?.type === name, e?.type === name ? `${name} correcto.` : e ? `Marcaste ${name}, pero en esa vela hay un ${e.type}.` : `${name}: esa vela no cierra más allá de un máximo o mínimo relevante.`)
    }
  }
  return out
}
/** Solución educativa sobre las últimas `n` velas. */
export function solutionFor(c: Candle[], n = 80): Drawing[] {
  const from = Math.max(0, c.length - n); let id = 1
  const out: Drawing[] = []
  for (const e of equalLevels(c).filter(e => e.idx[1] >= from).slice(-3)) out.push({ id: id++, tool: e.side === 'BSL' ? 'bsl' : 'ssl', i1: e.idx[0], p1: e.price })
  for (const z of fvgs(c).filter(z => z.i >= from && inversionIndex(c, z) < 0).slice(-4)) out.push({ id: id++, tool: 'fvg', i1: z.i - 1, p1: z.bottom, i2: z.i + 1, p2: z.top })
  for (const e of structure(c).filter(e => e.i >= from).slice(-4)) out.push({ id: id++, tool: e.type === 'BOS' ? 'bos' : e.type === 'MSS' ? 'mss' : 'choch', i1: e.i, p1: e.level })
  return out
}
