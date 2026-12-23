import { useCallback, useEffect, useState } from 'react'
import { Ctx } from '../ui/common'
import { db, getKv, Dataset, JournalTrade } from '../data/db'
import { DEFAULT_RISK, INSTRUMENTS } from '../engine/risk'
import type { Attempt } from '../engine/progress'
import { DRILLS } from '../engine/drills'
import Home from '../features/Home'
import { Academy, ModulePage } from '../features/Academy'
import Lab from '../features/Lab'
import Sim from '../features/Sim'
import Exams from '../features/Exams'
import Backtest from '../features/Backtest'
import Exercise from '../features/Exercise'
import ErrorBoundary from '../ui/ErrorBoundary'
import { Progress, Risk, Data } from '../features/More'

export default function App() {
  const [route, setRoute] = useState(location.hash.slice(2))
  const [data, setData] = useState<{ attempts: Attempt[]; journal: JournalTrade[]; datasets: Dataset[]; risk: typeof DEFAULT_RISK; instrument: typeof INSTRUMENTS[0] }>()
  const reload = useCallback(async () => setData({ attempts: await db.attempts.toArray(), journal: await db.journal.toArray(), datasets: await db.datasets.toArray(), risk: await getKv('risk', DEFAULT_RISK), instrument: await getKv('instrument', INSTRUMENTS[0]) }), [])
  const record = useCallback(async (drill: string, score: number, errors?: string[]) => { await db.attempts.add({ drill, score, errors, t: Date.now() }); await reload() }, [reload])
  useEffect(() => { void reload(); void navigator.storage?.persist?.(); const f = () => { setRoute(location.hash.slice(2)); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [reload])
  if (!data) return <p className="p-4">Cargando…</p>
  const [page, arg] = route.split('/')
  const drill = DRILLS.find(d => d.id === arg)
  const nav = [['', 'Inicio'], ['academy', 'Academia'], ['lab', 'Laboratorio'], ['sim', 'Simulador'], ['progress', 'Progreso']]
  return <Ctx.Provider value={{ ...data, reload, record }}>
    <div className="max-w-3xl mx-auto px-3 pb-24 md:pl-40">
      <header className="py-3"><a href="#/" className="font-bold tracking-wide text-gold">VANO TRADING ACADEMY</a></header>
      <main><ErrorBoundary key={route}>
        {page === 'academy' ? <Academy /> : page === 'module' ? <ModulePage key={arg} n={Number(arg)} /> : page === 'lab' ? <Lab /> : page === 'sim' ? <Sim /> : page === 'exams' ? <Exams /> : page === 'backtest' ? <Backtest /> : page === 'progress' ? <Progress /> : page === 'risk' ? <Risk /> : page === 'data' ? <Data />
          : page === 'drill' && drill ? <div className="space-y-2"><h1 className="font-semibold">{drill.title}</h1><Exercise key={arg} id={arg} /></div> : <Home />}
      </ErrorBoundary></main>
    </div>
    <nav className="fixed bottom-0 inset-x-0 bg-panel border-t border-line flex md:flex-col md:top-0 md:right-auto md:w-36 md:pt-14 md:border-t-0 md:border-r">
      {nav.map(([h, l]) => <a key={h} href={`#/${h}`} className={`flex-1 md:flex-none text-center md:text-left text-xs md:text-sm py-3 md:px-4 ${page === h ? 'text-gold' : 'text-mute'}`}>{l}</a>)}
    </nav>
  </Ctx.Provider>
}
