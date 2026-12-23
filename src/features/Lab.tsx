import { useMemo, useState } from 'react'
import Chart from '../chart/Chart'
import { useApp, Card, Tools, Sel } from '../ui/common'
import type { Drawing, Tool } from '../engine/drills'
import { syntheticSession } from '../engine/synth'
import type { TF } from '../engine/types'
import { aggregate } from '../engine/market'
import { reviewDrawings, solutionFor, Verdict } from '../engine/review'

const ALL: Tool[] = ['hline', 'trend', 'rect', 'liq', 'bsl', 'ssl', 'fvg', 'ce', 'bpr', 'ob', 'swing', 'bos', 'choch', 'mss', 'zone', 'entry', 'sl', 'tp']
export default function Lab() {
  const { datasets } = useApp()
  const [src, setSrc] = useState('synth'), [seed, setSeed] = useState(7)
  const [drawings, setDrawings] = useState<Drawing[]>([]), [tool, setTool] = useState<Tool>()
  const ds = datasets.find(d => String(d.id) === src)
  const candles = useMemo(() => ds ? ds.candles.slice(-6000) : syntheticSession(seed), [ds, seed])
  const base = ds?.tfMinutes ?? 1
  const [tf, setTf] = useState<TF>(5)
  const [verdicts, setVerdicts] = useState<Verdict[]>(), [solution, setSolution] = useState<Drawing[]>([])
  const view = Math.max(tf, base) as TF
  const bars = useMemo(() => aggregate(candles, view), [candles, view])
  const clear = () => { setVerdicts(undefined); setSolution([]) }
  // Las marcas usan índices de las velas base; los detectores trabajan con las velas visibles.
  const starts = () => { let k = 0; return bars.map(b => { while (k < candles.length - 1 && candles[k].t < b.t) k++; return k }) }
  const correct = () => { const s = starts(), at = (i: number) => { let j = 0; while (j + 1 < s.length && s[j + 1] <= i) j++; return j }; setVerdicts(reviewDrawings(bars, drawings.map(d => ({ ...d, i1: at(d.i1), i2: d.i2 === undefined ? undefined : at(d.i2) })))) }
  const solve = () => { const s = starts(); setSolution(solutionFor(bars).map(d => ({ ...d, i1: s[d.i1], i2: d.i2 === undefined ? undefined : s[d.i2] }))) }
  return <div className="space-y-2">
    <Card title="Herramientas de análisis con corrección"><div className="grid grid-cols-2 gap-2">{[['liquidity', 'A · Liquidez'], ['fvg', 'B · FVG'], ['structure', 'C · Estructura'], ['displacement', 'D · Desplazamiento']].map(([id, l]) => <a key={id} className="btn text-center" href={`#/drill/${id}`}>{l}</a>)}</div></Card>
    <h2 className="font-semibold text-gold">Gráfico libre</h2>
    <Sel label="Datos" value={src} onChange={v => { setSrc(v); setDrawings([]); clear() }} options={[['synth', 'Sintéticos (simulados)'], ...datasets.map(d => [String(d.id), `${d.name} (importado)`] as [string, string])]} />
    <div className="flex gap-1">{([1, 5, 15, 60] as TF[]).filter(t => t >= base).map(t => <button key={t} className={`btn-sm ${tf === t ? 'on' : ''}`} onClick={() => { setTf(t); clear() }}>{t === 60 ? 'H1' : `M${t}`}</button>)}
      {src === 'synth' && <button className="btn-sm ml-auto" onClick={() => { setSeed(Math.floor(Math.random() * 1e6)); setDrawings([]); clear() }}>Otro mercado</button>}</div>
    <Tools tools={ALL} tool={tool} set={setTool} />
    <Chart key={src + seed} candles={candles} tf={view} drawings={drawings} solution={solution} tool={tool} onDraw={d => setDrawings(x => [...x, d])} height={420} />
    <p className="text-sm text-mute">Sin herramienta activa puedes desplazar y hacer zoom. Horas en UTC.</p>
    <div className="flex gap-2"><button className="btn-sm" onClick={() => setTool(undefined)}>Mover</button><button className="btn-sm" onClick={() => setDrawings(d => d.slice(0, -1))}>Deshacer</button><button className="btn-sm" onClick={() => { setDrawings([]); clear() }}>Borrar todo</button></div>
    <div className="grid grid-cols-2 gap-2"><button className="btn-gold" disabled={!drawings.length} onClick={correct}>Corregir mis marcas</button><button className="btn" onClick={() => solution.length ? setSolution([]) : solve()}>{solution.length ? 'Ocultar solución' : 'Comparar con solución'}</button></div>
    {verdicts && <Card title="Corrección">{verdicts.length ? <ul className="space-y-1">{verdicts.map((v, i) => <li key={i} className="text-sm">{v.ok ? '✅' : '❌'} {v.text}</li>)}</ul> : <p className="text-sm">Se corrigen BSL, SSL, Máx/Mín, FVG, BPR, Order Block, BOS, CHoCH y MSS. Las demás herramientas son de apoyo.</p>}</Card>}
    <p className="text-sm text-mute">La corrección usa las reglas de la app (por ejemplo, un máximo necesita 2 velas menos altas a cada lado). Otros métodos pueden marcar distinto. La solución muestra las marcas principales de las últimas 80 velas.</p>
  </div>
}
