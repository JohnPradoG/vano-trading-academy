import { useMemo, useState } from 'react'
import Chart from '../chart/Chart'
import { Card } from '../ui/common'
import { WALKS, TEXT_WALKS } from '../content/lessons'
import type { Module } from '../content/modules'

function Player({ id }: { id: string }) {
  const w = useMemo(() => WALKS[id](), [id])
  const [step, setStep] = useState(0), [bad, setBad] = useState(false)
  const s = w.steps[step], last = w.steps.length - 1
  const shown = bad ? w.candles : w.candles.slice(0, s.until + 1)
  const marks = bad ? w.wrong.marks : s.marks
  return <Card title={`Paso a paso: ${w.title}`}>
    <Chart key={`${id}${bad}`} fit={w.candles.length + 2} candles={shown} drawings={marks.filter(m => m.tool !== 'select')} highlight={marks.filter(m => m.tool === 'select').map(m => m.i1)} height={300} hideDates />
    <p className={`my-2 ${bad ? 'text-bad' : ''}`}>{bad ? `❌ Ejemplo incorrecto. ${w.wrong.text}` : `${step + 1}/${w.steps.length}. ${s.text}`}</p>
    <div className="flex gap-2 flex-wrap">
      <button className="btn-sm" disabled={bad || step === 0} onClick={() => setStep(step - 1)}>◀ Anterior</button>
      <button className="btn-sm" disabled={bad || step === last} onClick={() => setStep(step + 1)}>Siguiente ▶</button>
      <button className={`btn-sm ${bad ? 'on' : ''}`} onClick={() => setBad(!bad)}>{bad ? 'Ver el correcto' : 'Ver ejemplo incorrecto'}</button>
    </div>
    <p className="text-sm text-mute mt-2">Ejemplo de mercado simulado, construido para enseñar. No son datos reales.</p>
  </Card>
}
export default function Lesson({ m }: { m: Module }) {
  const t = TEXT_WALKS[m.id]
  return <div className="space-y-3">
    <Card title="En palabras simples">{m.simple.map(p => <p key={p} className="mb-2">{p}</p>)}</Card>
    <Card title="Nombres técnicos"><dl className="space-y-2">{m.terms.map(([k, v]) => <div key={k}><dt className="font-semibold">{k}</dt><dd className="text-mute">{v}</dd></div>)}</dl></Card>
    {WALKS[m.id] && <Player key={m.id} id={m.id} />}
    {t && <Card title="Paso a paso"><ol className="list-decimal pl-5 space-y-1">{t.steps.map(s => <li key={s}>{s}</li>)}</ol><p className="mt-2 text-ok">✅ Correcto: {t.good}</p><p className="text-bad">❌ Incorrecto: {t.bad}</p></Card>}
    <Card title="Errores comunes"><ul className="list-disc pl-5 space-y-1">{m.mistakes.map(x => <li key={x}>{x}</li>)}</ul></Card>
    <Card title="Resumen"><ul className="list-disc pl-5 space-y-1">{m.summary.map(x => <li key={x}>{x}</li>)}</ul></Card>
  </div>
}
