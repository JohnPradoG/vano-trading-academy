import { useEffect, useMemo, useRef, useState } from 'react'
import type { Candle, TF } from '../engine/types'
import { aggregate } from '../engine/market'
import type { Drawing, Tool } from '../engine/drills'

const COLORS: Partial<Record<Tool, string>> = { bsl: '#38bdf8', ssl: '#f472b6', fvg: '#d4a843', ce: '#d4a843', rect: '#a78bfa', bos: '#e5e7eb', choch: '#e5e7eb', mss: '#e5e7eb', entry: '#60a5fa', sl: '#f87171', tp: '#34d399', bpr: '#c084fc', ob: '#fb923c', hline: '#94a3b8', trend: '#94a3b8', liq: '#38bdf8', swing: '#fbbf24', zone: '#d4a843' }
const NAMES: Partial<Record<Tool, string>> = { hline: 'nivel', zone: 'OTE', entry: 'Entrada', rect: 'zona', choch: 'CHoCH' }
const TWO: Tool[] = ['bpr', 'fvg', 'rect', 'trend', 'zone', 'liq']
export interface Line { price: number; label: string; color: string }
interface Props {
  candles: Candle[]; tf?: TF; drawings?: Drawing[]; solution?: Drawing[]; selected?: number[]; highlight?: number[]; lines?: Line[]
  tool?: Tool; onDraw?: (d: Drawing) => void; onSelect?: (i: number) => void; height?: number; showTime?: boolean; hideDates?: boolean; canvasRef?: React.RefObject<HTMLCanvasElement | null>
  /** Velas visibles fijas (lecciones): el ejemplo ocupa todo el ancho y los niveles quedan dentro del alto. */
  fit?: number
}
/** Los índices de dibujos y selección se refieren siempre a las velas base, así sobreviven al cambio de temporalidad. */
export default function Chart({ candles, tf, drawings = [], solution = [], selected = [], highlight = [], lines = [], tool, onDraw, onSelect, height = 340, showTime, hideDates, canvasRef, fit }: Props) {
  const own = useRef<HTMLCanvasElement>(null), ref = canvasRef ?? own
  const [width, setWidth] = useState(360)
  const { data, baseToData, dataToBase } = useMemo(() => {
    const data = tf ? aggregate(candles, tf) : candles
    const baseToData: number[] = [], dataToBase: number[] = []
    let j = 0
    candles.forEach((k, i) => { while (j + 1 < data.length && data[j + 1].t <= k.t) j++; baseToData[i] = j; dataToBase[j] ??= i })
    return { data, baseToData, dataToBase }
  }, [candles, tf])
  const [view, setView] = useState({ count: fit ?? 60, back: 0, yZoom: 1, yShift: 0 })
  const [first, setFirst] = useState<{ i: number; p: number } | null>(null)
  useEffect(() => setFirst(null), [tool])
  useEffect(() => { const ro = new ResizeObserver(e => setWidth(e[0].contentRect.width)); ro.observe(ref.current!.parentElement!); return () => ro.disconnect() }, [ref])

  const AX = 70, BOT = 22, W = Math.max(100, width - AX), H = height - BOT
  // Siempre enteros: con medias velas se pedían datos inexistentes y la pantalla quedaba negra.
  const count = Math.round(Math.min(Math.max(view.count || 60, fit ? 8 : 15), 400))
  const right = Math.round(fit ? fit - 1 - view.back : data.length - 1 - view.back + 3)           // 3 huecos a la derecha
  const left = right - count + 1, step = W / count
  const vis = data.slice(Math.max(0, left), Math.max(0, right) + 1)
  let lo = Math.min(...vis.map(k => k.l)), hi = Math.max(...vis.map(k => k.h))
  if (!Number.isFinite(lo)) { lo = 0; hi = 1 }
  if (fit) for (const p of [...drawings, ...solution].flatMap(d => d.tool === 'select' ? [] : [d.p1, d.p2 ?? d.p1])) { if (p > 0) { lo = Math.min(lo, p); hi = Math.max(hi, p) } }
  const mid = (lo + hi) / 2 + view.yShift, half = ((hi - lo) / 2 || 1) * 1.12 * view.yZoom
  const y = (p: number) => H / 2 - (p - mid) / half * (H / 2)
  const price = (py: number) => mid - (py - H / 2) / (H / 2) * half
  const x = (j: number) => (j - left + .5) * step
  const bx = (i: number) => x(baseToData[Math.min(Math.max(i, 0), candles.length - 1)] ?? 0)

  useEffect(() => {
    const cv = ref.current!, dpr = window.devicePixelRatio || 1
    cv.width = width * dpr; cv.height = height * dpr
    const g = cv.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#10141d'; g.fillRect(0, 0, width, height); g.font = '12px system-ui'
    for (let n = 0; n <= 5; n++) { const py = H / 5 * n; g.strokeStyle = '#1f2633'; g.beginPath(); g.moveTo(0, py); g.lineTo(W, py); g.stroke(); g.fillStyle = '#7c8598'; g.fillText(price(py).toFixed(1), W + 4, Math.max(10, py + 3)) }
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip()
    selected.forEach(i => { g.fillStyle = 'rgba(212,168,67,.28)'; g.fillRect(bx(i) - step / 2, 0, step, H) })
    highlight.forEach(i => { g.fillStyle = 'rgba(96,165,250,.22)'; g.fillRect(bx(i) - step / 2, 0, step, H) })
    data.forEach((k, j) => {
      if (j < left - 1 || j > right) return
      const color = k.c >= k.o ? '#26a69a' : '#ef5350', w = Math.max(1, step * .68)
      g.strokeStyle = g.fillStyle = color; g.beginPath(); g.moveTo(x(j), y(k.h)); g.lineTo(x(j), y(k.l)); g.stroke()
      g.fillRect(x(j) - w / 2, y(Math.max(k.o, k.c)), w, Math.max(1, Math.abs(y(k.o) - y(k.c))))
    })
    const draw = (d: Drawing, sol: boolean) => {
      if (d.tool === 'select') return
      const col = sol ? '#4ade80' : COLORS[d.tool] ?? '#fff'
      g.strokeStyle = g.fillStyle = col; g.lineWidth = sol ? 1.8 : 1.2; g.setLineDash(sol ? [5, 3] : [])
      if (d.tool === 'trend' && d.i2 !== undefined) { g.beginPath(); g.moveTo(bx(d.i1), y(d.p1)); g.lineTo(bx(d.i2), y(d.p2!)); g.stroke() }
      else if (d.tool === 'ob' && d.i2 === undefined) { const a = bx(d.i1) - step / 2, k = candles[d.i1]; if (k) { g.strokeRect(a, y(k.h) - 2, step, y(k.l) - y(k.h) + 4); g.fillText('OB', a, y(k.h) - 6) } }
      else if (d.i2 !== undefined) {
        const a = Math.min(bx(d.i1), bx(d.i2)) - step / 2, b = Math.max(bx(d.i1), bx(d.i2)) + step / 2, t = y(Math.max(d.p1, d.p2!)), u = y(Math.min(d.p1, d.p2!))
        g.globalAlpha = .16; g.fillRect(a, t, b - a, u - t); g.globalAlpha = 1; g.strokeRect(a, t, b - a, u - t); g.fillText(NAMES[d.tool] ?? d.tool.toUpperCase(), a + 3, t - 3)
      } else { const a = Math.max(0, bx(d.i1) - step / 2); g.beginPath(); g.moveTo(a, y(d.p1)); g.lineTo(W, y(d.p1)); g.stroke(); g.fillText((sol ? '✓ ' : '') + (NAMES[d.tool] ?? d.tool.toUpperCase()), Math.min(a + 3, W - 40), y(d.p1) - 3) }
      g.setLineDash([]); g.lineWidth = 1
    }
    drawings.forEach(d => draw(d, false)); solution.forEach(d => draw(d, true))
    lines.forEach(l => { g.strokeStyle = g.fillStyle = l.color; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(0, y(l.price)); g.lineTo(W, y(l.price)); g.stroke(); g.setLineDash([]); g.fillText(l.label, W - g.measureText(l.label).width - 4, y(l.price) - 3) })
    if (first) { g.fillStyle = '#fff'; g.beginPath(); g.arc(bx(first.i), y(first.p), 4, 0, 7); g.fill() }
    g.restore()
    g.fillStyle = '#7c8598'
    for (let j = Math.max(0, left); j <= Math.min(right, data.length - 1); j += Math.max(1, Math.ceil(64 / step))) {
      const iso = new Date(data[j].t * 1000).toISOString()
      g.fillText(hideDates && !showTime ? `#${j + 1}` : iso.slice(11, 16), x(j) - 12, height - 5)
    }
  })

  // ---- gestos ----
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef({ moved: false, x: 0, y: 0, view, dist: 0 })
  const pos = (e: React.PointerEvent | React.WheelEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const dist = () => { const [a, b] = [...pts.current.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
  const clampBack = (b: number, c: number) => Math.max(-c / 2, Math.min((fit ?? data.length) - 5, b))
  const tap = (px: number, py: number) => {
    const j = Math.floor(px / step) + left
    if (px > W || j < 0 || j >= data.length) return
    const i = dataToBase[j], k = data[j]
    let p = price(py)
    const snap = [k.h, k.l, k.o, k.c].sort((a, b) => Math.abs(y(a) - py) - Math.abs(y(b) - py))[0]
    if (Math.abs(y(snap) - py) < 12) p = snap
    if (!tool) return
    if (tool === 'select') return onSelect?.(i)
    if (TWO.includes(tool)) {
      if (!first) return setFirst({ i, p })
      onDraw?.({ id: Date.now() + Math.random(), tool, i1: first.i, p1: first.p, i2: i, p2: p }); setFirst(null)
    } else onDraw?.({ id: Date.now() + Math.random(), tool, i1: i, p1: p })
  }
  return (
    <div className="w-full select-none">
      <canvas ref={ref} style={{ width: '100%', height, touchAction: 'none' }} className="rounded-lg block" aria-label="Gráfico de velas"
        onPointerDown={e => { (e.target as Element).setPointerCapture(e.pointerId); const p = pos(e); pts.current.set(e.pointerId, p); gesture.current = { moved: pts.current.size > 1, x: p.x, y: p.y, view: { ...view, count }, dist: dist() } }}
        onPointerMove={e => {
          if (!pts.current.has(e.pointerId)) return
          const p = pos(e); pts.current.set(e.pointerId, p); const s = gesture.current
          if (pts.current.size > 1) { s.moved = true; if (s.dist) setView(v => ({ ...v, count: Math.min(400, Math.max(15, s.view.count * s.dist / dist())) })); return }
          const dx = p.x - s.x, dy = p.y - s.y
          if (!s.moved && Math.hypot(dx, dy) < 8) return
          s.moved = true
          setView(v => ({ ...v, back: clampBack(Math.round(s.view.back + dx / step), count), yShift: s.view.yShift + dy / (H / 2) * half * (Math.abs(dy) > 14 ? 1 : 0) }))
        }}
        onPointerUp={e => { const p = pos(e); pts.current.delete(e.pointerId); if (!gesture.current.moved) tap(p.x, p.y) }}
        onPointerCancel={e => pts.current.delete(e.pointerId)}
        onWheel={e => setView(v => ({ ...v, count: Math.min(400, Math.max(15, count * (e.deltaY > 0 ? 1.12 : .89))) }))}
      />
      <div className="flex gap-1 mt-1 justify-end text-xs">
        {([['−', () => setView(v => ({ ...v, count: Math.min(400, count * 1.25) }))], ['+', () => setView(v => ({ ...v, count: Math.max(15, count * .8) }))],
          ['↕+', () => setView(v => ({ ...v, yZoom: v.yZoom * .8 }))], ['↕−', () => setView(v => ({ ...v, yZoom: v.yZoom * 1.25 }))],
          ['Ajustar', () => setView({ count: fit ?? 60, back: 0, yZoom: 1, yShift: 0 })]] as const).map(([l, f]) => <button key={l} className="btn-sm" onClick={f}>{l}</button>)}
      </div>
    </div>
  )
}
