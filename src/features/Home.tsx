import { useApp, Card, Stat } from '../ui/common'
import { MODULES } from '../content/modules'
import { LEVELS, level, modulePassed, unlocked, streak, xp, dayKey } from '../engine/progress'
import { computeStats } from '../engine/stats'
import { DRILLS } from '../engine/drills'

export const dailyDrill = (now: number) => DRILLS[[...dayKey(now)].reduce((s, c) => s + c.charCodeAt(0), 0) % DRILLS.length]
export default function Home() {
  const { attempts, journal, risk } = useApp()
  const j = journal.filter(x => !x.tainted), jn = j.filter(x => x.source === 'sim').length, now = Date.now()
  const passed = MODULES.filter(m => modulePassed(attempts, m.n, jn)), open = MODULES.filter(m => unlocked(attempts, m.n, jn))
  const lv = level(attempts, jn), st = computeStats(j.map(t => ({ ...t })), risk.capital)
  const next = MODULES.find(m => !passed.includes(m))
  const daily = dailyDrill(now), done = attempts.some(a => a.drill === daily.id && a.score >= .8 && dayKey(a.t) === dayKey(now))
  const avg = attempts.length ? Math.round(attempts.reduce((s, a) => s + a.score, 0) / attempts.length * 100) + ' %' : '—'
  const pct = Math.round(passed.length / MODULES.length * 100)
  return (
    <div className="space-y-3">
      <Card><div className="text-xs text-mute">Nivel {lv} · {xp(attempts)} XP</div><div className="text-xl font-semibold text-gold">{LEVELS[lv - 1]}</div>
        <div className="h-2 bg-line rounded mt-2"><div className="h-2 bg-gold rounded" style={{ width: `${pct}%` }} /></div><div className="text-xs text-mute mt-1">{pct} % del curso aprobado</div></Card>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="Módulos desbloqueados" value={`${open.length}/13`} /><Stat label="Módulos aprobados" value={passed.length} />
        <Stat label="Ejercicios pendientes" value={DRILLS.length - DRILLS.filter(d => attempts.some(a => a.drill === d.id && a.score >= .8)).length} /><Stat label="Nota media" value={avg} />
        <Stat label="Racha" value={`${streak(attempts, now)} días`} /><Stat label="Operaciones simuladas" value={jn} />
        <Stat label="Win rate" value={st.n ? `${st.winRate.toFixed(0)} %` : '—'} /><Stat label="Resultado neto" value={st.n ? `${st.net.toFixed(2)} USD` : '—'} />
      </div>
      <Card title="Próximo desafío">
        {next && <a className="btn-gold block text-center mb-2" href={`#/module/${next.n}`}>Continuar: módulo {next.n}</a>}
        <a className="btn block text-center" href={`#/drill/${daily.id}`}>{done ? '✅ ' : ''}Desafío diario: {daily.title}</a>
      </Card>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{[['academy', 'Academia'], ['lab', 'Laboratorio de gráficos'], ['sim', 'Simulador de trading'], ['exams', 'Exámenes'], ['backtest', 'Backtesting'], ['progress', 'Mi progreso'], ['risk', 'Calculadora de riesgo'], ['data', 'Datos y respaldo']].map(([h, l]) => <a key={h} href={`#/${h}`} className="btn text-center py-4">{l}</a>)}</div>
    </div>
  )
}
