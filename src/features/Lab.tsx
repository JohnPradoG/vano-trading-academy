import { useMemo, useState } from 'react'
import Chart from '../chart/Chart'
import { useApp, Card, Tools, Sel } from '../ui/common'
import type { Drawing, Tool } from '../engine/drills'
import { syntheticSession } from '../engine/synth'
import type { TF } from '../engine/types'

const ALL: Tool[] = ['hline', 'trend', 'rect', 'liq', 'bsl', 'ssl', 'fvg', 'ce', 'swing', 'bos', 'choch', 'mss', 'zone', 'entry', 'sl', 'tp']
export default function Lab() {
  const { datasets } = useApp()
  const [src, setSrc] = useState('synth'), [seed, setSeed] = useState(7)
  const [drawings, setDrawings] = useState<Drawing[]>([]), [tool, setTool] = useState<Tool>()
  const ds = datasets.find(d => String(d.id) === src)
  const candles = useMemo(() => ds ? ds.candles.slice(-6000) : syntheticSession(seed), [ds, seed])
  const base = ds?.tfMinutes ?? 1
  const [tf, setTf] = useState<TF>(5)
  return <div className="space-y-2">
    <Card title="Herramientas de análisis con corrección"><div className="grid grid-cols-2 gap-2">{[['liquidity', 'A · Liquidez'], ['fvg', 'B · FVG'], ['structure', 'C · Estructura'], ['displacement', 'D · Desplazamiento']].map(([id, l]) => <a key={id} className="btn text-center" href={`#/drill/${id}`}>{l}</a>)}</div></Card>
    <h2 className="font-semibold text-gold">Gráfico libre</h2>
    <Sel label="Datos" value={src} onChange={v => { setSrc(v); setDrawings([]) }} options={[['synth', 'Sintéticos (simulados)'], ...datasets.map(d => [String(d.id), `${d.name} (importado)`] as [string, string])]} />
    <div className="flex gap-1">{([1, 5, 15, 60] as TF[]).filter(t => t >= base).map(t => <button key={t} className={`btn-sm ${tf === t ? 'on' : ''}`} onClick={() => setTf(t)}>{t === 60 ? 'H1' : `M${t}`}</button>)}
      {src === 'synth' && <button className="btn-sm ml-auto" onClick={() => { setSeed(Math.floor(Math.random() * 1e6)); setDrawings([]) }}>Otro mercado</button>}</div>
    <Tools tools={ALL} tool={tool} set={setTool} />
    <Chart key={src + seed} candles={candles} tf={Math.max(tf, base) as TF} drawings={drawings} tool={tool} onDraw={d => setDrawings(x => [...x, d])} height={420} />
    <p className="text-[11px] text-mute">Sin herramienta activa puedes desplazar y hacer zoom. Horas en UTC.</p>
    <div className="flex gap-2"><button className="btn-sm" onClick={() => setTool(undefined)}>Mover</button><button className="btn-sm" onClick={() => setDrawings(d => d.slice(0, -1))}>Deshacer</button><button className="btn-sm" onClick={() => setDrawings([])}>Borrar todo</button></div>
  </div>
}
