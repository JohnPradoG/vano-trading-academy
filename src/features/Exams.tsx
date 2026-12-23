import { useState } from 'react'
import Exercise from './Exercise'
import { useApp, Card } from '../ui/common'
import { DRILLS } from '../engine/drills'

interface Run { kind: 'exam' | 'final'; ids: string[]; scores: number[]; answered: boolean }
const pick = (ids: string[], n: number) => { const bag: string[] = []; while (bag.length < n) bag.push(...[...ids].sort(() => Math.random() - .5)); return bag.slice(0, n) }
export default function Exams() {
  const { record, attempts } = useApp()
  const [run, setRun] = useState<Run>(), [saved, setSaved] = useState<number>()
  const start = (kind: Run['kind']) => { setSaved(undefined); setRun({ kind, ids: kind === 'final' ? pick(DRILLS.map(d => d.id), 20) : pick(['liquidity', 'equal', 'sweep', 'structure', 'displacement', 'fvg', 'ob', 'modelA', 'modelB'], 10), scores: [], answered: false }) }
  const next = async () => {
    if (!run) return
    if (run.scores.length === run.ids.length) { const s = run.scores.reduce((a, b) => a + b, 0) / run.ids.length; await record(run.kind, s); setSaved(s); setRun(undefined) } else setRun({ ...run, answered: false })
  }
  if (run) {
    const n = run.answered ? run.scores.length - 1 : run.scores.length
    return <div className="space-y-2"><p className="text-xs text-mute">Caso {n + 1} de {run.ids.length} · sin pistas ni corrección hasta el final</p>
      <Exercise key={n} id={run.ids[n]} level={3} exam onDone={s => setRun(r => r && { ...r, scores: [...r.scores, s], answered: true })} />
      {run.answered && <button className="btn-gold w-full" onClick={next}>{run.scores.length === run.ids.length ? 'Ver resultado' : 'Siguiente'}</button>}
      <button className="btn-sm" onClick={() => setRun(undefined)}>Abandonar</button></div>
  }
  return <div className="space-y-3">
    {saved !== undefined && <Card><p className={saved >= .8 ? 'text-ok' : 'text-bad'}>Resultado: {Math.round(saved * 100)} % ({saved >= .8 ? 'aprobado' : 'mínimo 80 %'})</p></Card>}
    <Card title="Examen técnico"><p className="text-sm mb-2">10 casos ocultos. Requisito del nivel 7.</p><button className="btn-gold w-full" onClick={() => start('exam')}>Comenzar</button></Card>
    <Card title="Examen final"><p className="text-sm mb-2">20 casos de todo el curso. Requisito del módulo 13.</p><button className="btn w-full" onClick={() => start('final')}>Comenzar</button></Card>
    <Card title="Historial">{attempts.filter(a => a.drill === 'exam' || a.drill === 'final').reverse().map(a => <p key={a.id} className="text-sm">{new Date(a.t).toLocaleString('es-CL')} · {a.drill === 'final' ? 'Final' : 'Técnico'} · {Math.round(a.score * 100)} %</p>)}</Card>
  </div>
}
