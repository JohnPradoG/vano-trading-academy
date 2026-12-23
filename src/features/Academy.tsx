import { useMemo, useState } from 'react'
import Chart from '../chart/Chart'
import Exercise from './Exercise'
import { useApp, Card } from '../ui/common'
import { MODULES, Module } from '../content/modules'
import { unlocked, modulePassed, drillPassed } from '../engine/progress'
import { drill } from '../engine/drills'

const useJn = () => useApp().journal.filter(x => !x.tainted && x.source === 'sim').length
export function Academy() {
  const { attempts } = useApp(), jn = useJn()
  return <div className="space-y-2">{MODULES.map(m => {
    const open = unlocked(attempts, m.n, jn), ok = modulePassed(attempts, m.n, jn)
    return <a key={m.n} href={open ? `#/module/${m.n}` : undefined} className={`card block ${open ? '' : 'opacity-50'}`} aria-disabled={!open}>
      <span className="text-gold">Módulo {m.n}</span> {ok ? '✅' : open ? '' : '🔒'}<div className="font-medium">{m.title}</div></a>
  })}<p className="text-xs text-mute">Cada módulo se abre al aprobar el anterior: 4 de tus últimos 5 casos con 80 % o más, y la prueba de conocimientos.</p></div>
}
function Example({ id }: { id: string }) {
  const [dir, setDir] = useState<'up' | 'down'>('up'), [show, setShow] = useState(false)
  const ex = useMemo(() => drill(id).make(1234, dir, 1), [id, dir])
  const sol = show ? ex.grade({ drawings: [], selected: [] }).solution : []
  return <div>
    <div className="flex gap-1 mb-1"><button className={`btn-sm ${dir === 'up' ? 'on' : ''}`} onClick={() => setDir('up')}>Alcista</button><button className={`btn-sm ${dir === 'down' ? 'on' : ''}`} onClick={() => setDir('down')}>Bajista</button><button className={`btn-sm ${show ? 'on' : ''}`} onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Mostrar'} marcas</button></div>
    <Chart candles={ex.candles.slice(0, ex.visible + 1)} drawings={ex.preset} solution={sol} highlight={[...(ex.highlight ?? []), ...sol.filter(d => d.tool === 'select').map(d => d.i1)]} height={260} hideDates />
  </div>
}
function Quiz({ m }: { m: Module }) {
  const { record } = useApp()
  const [ans, setAns] = useState<number[]>([]), [sent, setSent] = useState(false)
  return <div className="space-y-3">{m.quiz.map((q, i) => <div key={i}><p className="text-sm mb-1">{q.q}</p><div className="grid gap-1">{q.options.map((o, k) => <button key={k} disabled={sent} className={`btn-sm text-left ${ans[i] === k ? 'on' : ''}`} onClick={() => setAns(a => { const b = [...a]; b[i] = k; return b })}>{o}</button>)}</div>
    {sent && <p className={`text-xs mt-1 ${ans[i] === q.a ? 'text-ok' : 'text-bad'}`}>{ans[i] === q.a ? 'Correcto. ' : `Era: ${q.options[q.a]}. `}{q.why}</p>}</div>)}
    {sent ? <button className="btn w-full" onClick={() => { setSent(false); setAns([]) }}>Repetir</button>
      : <button className="btn-gold w-full" disabled={m.quiz.some((_, i) => ans[i] === undefined)} onClick={async () => { setSent(true); await record(`quiz${m.n}`, m.quiz.filter((q, i) => ans[i] === q.a).length / m.quiz.length) }}>Enviar prueba</button>}
  </div>
}
export function ModulePage({ n }: { n: number }) {
  const { attempts } = useApp(), jn = useJn()
  const m = MODULES[n - 1]
  const [tab, setTab] = useState(0), [d, setD] = useState(m?.drills[0]), [lvl, setLvl] = useState(1)
  if (!m || !unlocked(attempts, n, jn)) return <p>Este módulo está bloqueado. Aprueba los anteriores.</p>
  return <div className="space-y-3">
    <h1 className="text-lg font-semibold">Módulo {n}: {m.title}</h1>
    <div className="flex gap-1">{['Idea y ejemplo', 'Práctica', 'Prueba'].map((t, i) => <button key={t} className={`btn-sm ${tab === i ? 'on' : ''}`} onClick={() => setTab(i)}>{t}</button>)}</div>
    {tab === 0 && <><Card><ul className="list-disc pl-4 text-sm space-y-1">{m.points.map(p => <li key={p}>{p}</li>)}</ul></Card>{m.drills.map(id => <Card key={id} title={drill(id).title}><Example id={id} /></Card>)}</>}
    {tab === 1 && (m.drills.length ? <>
      <div className="flex gap-1 flex-wrap">{m.drills.map(id => <button key={id} className={`btn-sm ${d === id ? 'on' : ''}`} onClick={() => setD(id)}>{drillPassed(attempts, id) ? '✅ ' : ''}{drill(id).title}</button>)}</div>
      {d?.startsWith('model') && <div className="flex gap-1">{['Fácil', 'Intermedio', 'Avanzado'].map((l, i) => <button key={l} className={`btn-sm ${lvl === i + 1 ? 'on' : ''}`} onClick={() => setLvl(i + 1)}>{l}</button>)}</div>}
      <Exercise key={d + lvl} id={d} level={d.startsWith('model') ? lvl : 2} />
    </> : <Card><p className="text-sm mb-2">Práctica de este módulo: {Math.min(jn, 20)}/20 operaciones del simulador registradas sin retroceder.</p><a className="btn-gold block text-center" href="#/sim">Abrir simulador</a></Card>)}
    {tab === 2 && <><Quiz m={m} />{n === 13 && <a className="btn block text-center" href="#/exams">Ir al examen final</a>}</>}
  </div>
}
