import { useState } from 'react'
import Lesson from './Lesson'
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
  })}<p className="text-xs text-mute">Cada módulo se abre al aprobar el anterior: 4 de tus últimos 5 casos con 80 % o más, y la prueba de conocimientos (80 %).</p></div>
}
const shuffle = <T,>(x: T[]) => x.map(v => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(v => v[1])
const newQuiz = (m: Module) => shuffle(m.quiz).slice(0, 5).map(q => ({ ...q, order: shuffle(q.options.map((_, i) => i)) }))
function Quiz({ m, practice }: { m: Module; practice: () => void }) {
  const { record, attempts } = useApp(), jn = useJn()
  const [qs, setQs] = useState(() => newQuiz(m)), [ans, setAns] = useState<number[]>([]), [sent, setSent] = useState(false)
  const good = qs.filter((q, i) => ans[i] === q.a).length
  return <div className="space-y-3"><p className="text-sm text-mute">{qs.length} preguntas. Necesitas {Math.ceil(qs.length * .8)} correctas.</p>
    {qs.map((q, i) => <div key={q.q}><p className="mb-1">{q.q}</p><div className="grid gap-1">{q.order.map(k => <button key={k} disabled={sent} className={`btn text-left ${ans[i] === k ? 'on' : ''}`} onClick={() => setAns(a => { const b = [...a]; b[i] = k; return b })}>{q.options[k]}</button>)}</div>
      {sent && <p className={`text-sm mt-1 ${ans[i] === q.a ? 'text-ok' : 'text-bad'}`}>{ans[i] === q.a ? 'Correcto. ' : `Elegiste «${q.options[ans[i]]}». Era: «${q.options[q.a]}». `}{q.why}</p>}</div>)}
    {sent ? <><p className={good / qs.length >= .8 ? 'text-ok' : 'text-bad'}>{good} de {qs.length}: {good / qs.length >= .8 ? 'aprobada' : 'revisa la lección y repite'}.</p>
      {good / qs.length >= .8 && m.n < MODULES.length && !unlocked(attempts, m.n + 1, jn) && <><p>Para abrir la siguiente lección falta aprobar la práctica de este módulo.</p><button className="btn-gold w-full" onClick={practice}>Ir a practicar</button></>}
      <button className="btn w-full" onClick={() => { setQs(newQuiz(m)); setSent(false); setAns([]) }}>Repetir con otras preguntas</button></>
      : <button className="btn-gold w-full" disabled={qs.some((_, i) => ans[i] === undefined)} onClick={async () => { setSent(true); await record(`q:${m.id}`, good / qs.length) }}>Enviar prueba</button>}
  </div>
}
export function ModulePage({ n }: { n: number }) {
  const { attempts } = useApp(), jn = useJn()
  const m = MODULES[n - 1]
  const [tab, setTab] = useState(0), [pickD, setD] = useState<string>(), [lvl, setLvl] = useState(1)
  const d = pickD && m?.drills.includes(pickD) ? pickD : m?.drills[0]
  if (!m || !unlocked(attempts, n, jn)) return <p>Este módulo está bloqueado. Aprueba los anteriores.</p>
  return <div className="space-y-3">
    <h1 className="text-lg font-semibold">Módulo {n}: {m.title}</h1>
    <div className="flex gap-1">{['Lección', 'Práctica', 'Prueba'].map((t, i) => <button key={t} className={`btn-sm ${tab === i ? 'on' : ''}`} onClick={() => setTab(i)}>{t}</button>)}</div>
    {tab === 0 && <><Lesson m={m} />{m.id !== 'final' && <button className="btn-gold w-full" onClick={() => { setTab(1); scrollTo(0, 0) }}>Ir a practicar</button>}</>}
    {tab === 1 && (m.drills.length ? <>
      <div className="flex gap-1 flex-wrap">{m.drills.map(id => <button key={id} className={`btn-sm ${d === id ? 'on' : ''}`} onClick={() => setD(id)}>{drillPassed(attempts, id) ? '✅ ' : ''}{drill(id).title}</button>)}</div>
      {d?.startsWith('model') && <div className="flex gap-1">{['Fácil', 'Intermedio', 'Avanzado'].map((l, i) => <button key={l} className={`btn-sm ${lvl === i + 1 ? 'on' : ''}`} onClick={() => setLvl(i + 1)}>{l}</button>)}</div>}
      <Exercise key={d + lvl} id={d} level={d.startsWith('model') ? lvl : 2} />
    </> : m.id === 'final' ? <Card><p className="mb-2">La evaluación final son 20 casos de todo el curso.</p><a className="btn-gold block text-center" href="#/exams">Ir al examen final</a></Card>
      : <Card><p className="mb-2">Práctica de este módulo: {Math.min(jn, 20)}/20 operaciones del simulador registradas sin retroceder.</p><a className="btn-gold block text-center" href="#/sim">Abrir simulador</a></Card>)}
    {tab === 2 && (m.quiz.length ? <Quiz key={m.id} m={m} practice={() => { setTab(1); scrollTo(0, 0) }} /> : <a className="btn block text-center" href="#/exams">Ir al examen final</a>)}
    {tab !== 0 && n < MODULES.length && modulePassed(attempts, n, jn) && <a className="btn-gold block text-center" href={`#/module/${n + 1}`} onClick={() => scrollTo(0, 0)}>Módulo completado · Siguiente lección ▶</a>}
  </div>
}
