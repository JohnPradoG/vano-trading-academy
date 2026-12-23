import { createContext, useContext, ReactNode } from 'react'
import type { Attempt } from '../engine/progress'
import type { JournalTrade, Dataset } from '../data/db'
import type { RiskProfile, Instrument } from '../engine/risk'
export interface AppState { attempts: Attempt[]; journal: JournalTrade[]; datasets: Dataset[]; risk: RiskProfile; instrument: Instrument; reload: () => Promise<void>; record: (drill: string, score: number, errors?: string[]) => Promise<void> }
export const Ctx = createContext<AppState>(null!)
export const useApp = () => useContext(Ctx)
export const Card = ({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) => <section className={`card ${className}`}>{title && <h2 className="font-semibold text-gold mb-2">{title}</h2>}{children}</section>
export const Stat = ({ label, value }: { label: string; value: ReactNode }) => <div className="card !p-3"><div className="text-xs text-mute">{label}</div><div className="text-xl font-semibold tabular-nums">{value}</div></div>
export const Num = ({ label, value, onChange, step = 'any' }: { label: string; value: number | string; onChange: (v: string) => void; step?: string }) => <label className="text-xs text-mute block">{label}<input className="input" type="number" inputMode="decimal" step={step} value={value} onChange={e => onChange(e.target.value)} /></label>
export const Sel = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) => <label className="text-xs text-mute block">{label}<select className="input" value={value} onChange={e => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
export function download(name: string, text: string, type: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type }))
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const TOOL_LABEL: Record<string, string> = { select: 'Seleccionar vela', bsl: 'BSL', ssl: 'SSL', fvg: 'FVG', ce: 'CE', rect: 'Rectángulo', bos: 'BOS', choch: 'CHoCH', mss: 'MSS', bpr: 'BPR', ob: 'Order Block', entry: 'Entrada', sl: 'SL', tp: 'TP', hline: 'Línea', trend: 'Tendencia', swing: 'Máx/Mín', liq: 'Zona liquidez', zone: 'Zona entrada' }
export const Tools = ({ tools, tool, set }: { tools: string[]; tool?: string; set: (t: never) => void }) => <div className="flex gap-1 overflow-x-auto pb-1">{tools.map(t => <button key={t} className={`btn-sm whitespace-nowrap ${tool === t ? 'on' : ''}`} onClick={() => set(t as never)}>{TOOL_LABEL[t]}</button>)}</div>
