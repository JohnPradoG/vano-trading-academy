import { useEffect, useMemo, useState } from 'react'
import Chart from '../chart/Chart'
import { drill, Drawing, Tool, Result } from '../engine/drills'
import type { Decision } from '../engine/evaluate'
import { positionSize } from '../engine/risk'
import { diagnose } from '../engine/diagnose'
import type { TF } from '../engine/types'
import { useApp, Tools, Num } from '../ui/common'

const newSeed = () => 1 + Math.floor(Math.random() * 1e9)
export default function Exercise({ id, level = 2, exam, onDone }: { id: string; level?: number; exam?: boolean; onDone?: (score: number) => void }) {
  const { record, risk, instrument } = useApp()
  const [seed, setSeed] = useState(newSeed)
  const ex = useMemo(() => drill(id).make(seed, undefined, level), [id, seed, level])
  const [drawings, setDrawings] = useState<Drawing[]>([]), [selected, setSelected] = useState<number[]>([])
  const [tool, setTool] = useState<Tool | undefined>(), [choice, setChoice] = useState<string>(), [value, setValue] = useState('')
  const [action, setAction] = useState<Decision['action']>(), [usd, setUsd] = useState(''), [result, setResult] = useState<Result>(), [tf, setTf] = useState<TF>(1), [retry, setRetry] = useState(false)
  useEffect(() => { setDrawings([]); setSelected([]); setTool(ex.tools[0]); setChoice(undefined); setValue(''); setAction(undefined); setUsd(''); setResult(undefined); setTf(ex.timeframes ? 5 : 1) }, [ex])
  const visible = useMemo(() => result ? ex.candles : ex.candles.slice(0, ex.visible + 1), [ex, result])
  const price = (t: Tool) => [...drawings].reverse().find(d => d.tool === t)?.p1
  const entry = price('entry'), sl = price('sl'), tp = price('tp')
  const sizing = ex.trade && entry !== undefined && sl !== undefined ? positionSize(instrument, entry, sl, Number(usd) || risk.riskPerTrade, tp) : undefined
  const ready = ex.trade ? !!action && (action === 'wait' || (entry !== undefined && sl !== undefined && tp !== undefined && usd !== ''))
    : ex.choices ? !!choice : ex.input ? value !== '' : drawings.length + selected.length > 0
  const submit = async () => {
    const r = ex.grade({ drawings, selected, choice, value: value === '' ? undefined : Number(value), decision: action && { action, entry, sl, tp, riskUsd: Number(usd) || 0 } }, instrument, risk)
    if (r.score < .8 && r.solution && !ex.choices && !ex.input) r.checks.push(...diagnose({ drawings, selected }, r.solution).map(text => ({ ok: false, text, weight: 0 })))
    setResult(r)
    // Repetir un caso ya corregido sirve para practicar, pero no suma al avance.
    if (!exam && !retry) await record(id, r.score, r.score < .8 ? r.checks.filter(c => !c.ok).map(c => c.text) : undefined)
    onDone?.(r.score)
  }
  const add = (d: Drawing) => setDrawings(x => [...x.filter(o => !(['entry', 'sl', 'tp', 'ce'].includes(d.tool) && o.tool === d.tool)), d])
  const show = !exam
  return (
    <div className="space-y-2">
      <p className="text-sm">{ex.prompt}</p>
      {ex.timeframes && <div className="flex gap-1">{([60, 15, 5, 1] as TF[]).map(t => <button key={t} className={`btn-sm ${tf === t ? 'on' : ''}`} onClick={() => setTf(t)}>{t === 60 ? 'H1' : `M${t}`}</button>)}</div>}
      {!result && <Tools tools={ex.tools} tool={tool} set={setTool} />}
      <Chart candles={visible} tf={ex.timeframes ? tf : undefined} drawings={[...(ex.preset ?? []), ...drawings]} solution={show ? result?.solution : []} selected={selected} highlight={ex.highlight}
        tool={result ? undefined : tool} onDraw={add} onSelect={i => setSelected(s => s.includes(i) ? s.filter(x => x !== i) : [...s, i])} hideDates={!ex.showTime} showTime={ex.showTime} />
      <p className="text-xs text-mute">Escenario sintético (simulado). {tool && !result ? 'Las herramientas de zona usan dos toques.' : ''}</p>
      {!result && <>
        {(drawings.length > 0 || selected.length > 0) && <div className="flex gap-2"><button className="btn-sm" onClick={() => setDrawings(d => d.slice(0, -1))}>Deshacer</button><button className="btn-sm" onClick={() => { setDrawings([]); setSelected([]) }}>Borrar</button></div>}
        {ex.choices && <div className="grid gap-2">{ex.choices.map(c => <button key={c.id} className={`btn ${choice === c.id ? 'on' : ''}`} onClick={() => setChoice(c.id)}>{c.label}</button>)}</div>}
        {ex.input && <Num label={ex.input} value={value} onChange={setValue} />}
        {ex.trade && <>
          <div className="grid grid-cols-3 gap-2">{([['buy', 'Comprar'], ['sell', 'Vender'], ['wait', 'Esperar']] as const).map(([a, l]) => <button key={a} className={`btn ${action === a ? 'on' : ''}`} onClick={() => setAction(a)}>{l}</button>)}</div>
          {action && action !== 'wait' && <>
            <Num label={`Riesgo en USD (máx. ${risk.riskPerTrade})`} value={usd} onChange={setUsd} />
            <p className="text-xs text-mute tabular-nums">Entrada {entry?.toFixed(2) ?? '—'} · SL {sl?.toFixed(2) ?? '—'} · TP {tp?.toFixed(2) ?? '—'}{sizing && (sizing.ok ? ` · tamaño ${sizing.size} · R:R 1:${sizing.rr.toFixed(2)}` : ` · ${sizing.reason}`)}</p>
          </>}
        </>}
        <button className="btn-gold w-full" disabled={!ready} onClick={submit}>Confirmar respuesta</button>
      </>}
      {result && <>
        {show && <div className="card">
          <p className={`font-semibold ${result.score >= .8 ? 'text-ok' : 'text-bad'}`}>{Math.round(result.score * 100)} % · {result.score >= .8 ? 'Aprobado' : 'Revisa y vuelve a intentar'}</p>
          <ul className="mt-1 text-sm space-y-1">{result.checks.map((c, i) => <li key={i}>{c.ok ? '✅' : '❌'} {c.text}</li>)}</ul>
          {ex.trade && <p className="text-xs text-mute mt-2">Ahora ves lo que pasó después. La nota evalúa tu proceso, no el resultado.</p>}
        </div>}
        {!exam && retry && <p className="text-sm text-mute">Repetición: no suma a tu avance.</p>}
        {!exam && <div className="grid grid-cols-2 gap-2"><button className="btn" onClick={() => { setRetry(true); setDrawings([]); setSelected([]); setChoice(undefined); setValue(''); setAction(undefined); setResult(undefined) }}>Repetir este caso</button><button className="btn-gold" onClick={() => { setRetry(false); setSeed(newSeed()) }}>Otro caso distinto</button></div>}
      </>}
    </div>
  )
}
