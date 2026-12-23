import { useState } from 'react'
import { useApp, Card, Stat, Num, Sel, download } from '../ui/common'
import { computeStats, groupBy, toCsv } from '../engine/stats'
import { db, JournalTrade } from '../data/db'

function Equity({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const lo = Math.min(...values), hi = Math.max(...values), pts = values.map((v, i) => `${i / (values.length - 1) * 300},${75 - (v - lo) / (hi - lo || 1) * 70}`).join(' ')
  return <svg viewBox="0 0 300 80" className="w-full" role="img" aria-label="Curva de capital"><polyline points={pts} fill="none" stroke="#d4a843" strokeWidth="1.5" /></svg>
}
const blank = { date: new Date().toISOString().slice(0, 16), instrument: 'USTEC', session: 'Nueva York AM', timeframe: 'M5', direction: 'Compra', strategy: 'A: Reversión', liquidity: 'SSL', sweep: 'sí', mss: 'sí', fvg: 'sí', entry: '', sl: '', tp: '', pnl: '', r: '', notes: '' }
export default function Backtest() {
  const { journal, risk, reload } = useApp()
  const [form, setForm] = useState<typeof blank>(), [image, setImage] = useState<string>(), [view, setView] = useState<JournalTrade>()
  const valid = journal.filter(j => !j.tainted)
  const st = computeStats(valid, risk.capital)
  let eq = risk.capital
  const curve = [eq, ...[...valid].sort((a, b) => a.date.localeCompare(b.date)).map(t => eq += t.pnl)]
  const save = async () => {
    const f = form!
    if ([f.entry, f.sl, f.tp, f.pnl, f.r].some(x => x === '' || !Number.isFinite(Number(x)))) return alert('Completa entrada, SL, TP, resultado y R.')
    const pnl = Number(f.pnl)
    await db.journal.add({ ...f, source: 'manual', tainted: false, createdAt: Date.now(), sweep: f.sweep === 'sí', mss: f.mss === 'sí', fvg: f.fvg === 'sí', entry: +f.entry, sl: +f.sl, tp: +f.tp, pnl, r: +f.r, result: pnl > 0 ? 'ganada' : pnl < 0 ? 'perdida' : 'neutra', image })
    setForm(undefined); setImage(undefined); await reload()
  }
  const table = (title: string, key: (t: JournalTrade) => string) => <Card title={title}>{Object.entries(groupBy(valid, key)).map(([k, v]) => { const s = computeStats(v, risk.capital); return <p key={k} className="text-sm flex justify-between"><span>{k} ({s.n})</span><span className="tabular-nums">{s.winRate.toFixed(0)} % · {s.net.toFixed(2)} USD</span></p> })}</Card>
  return <div className="space-y-3">
    {st.n < 100 && <p className="text-xs text-gold">Muestra de {st.n} operaciones: con menos de 100 estas cifras no permiten concluir nada.</p>}
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <Stat label="Win rate" value={st.n ? `${st.winRate.toFixed(1)} %` : '—'} /><Stat label="Profit factor" value={st.profitFactor?.toFixed(2) ?? '—'} />
      <Stat label="Expectativa" value={st.n ? `${st.expectancy.toFixed(2)} USD` : '—'} /><Stat label="Expectativa en R" value={st.n ? `${st.expectancyR.toFixed(2)} R` : '—'} />
      <Stat label="Ganancia media" value={st.avgWin.toFixed(2)} /><Stat label="Pérdida media" value={st.avgLoss.toFixed(2)} />
      <Stat label="Máx. drawdown" value={`${st.maxDrawdown.toFixed(2)} (${st.maxDrawdownPct.toFixed(1)} %)`} /><Stat label="Neto" value={st.net.toFixed(2)} />
    </div>
    <Equity values={curve} />
    {table('Por sesión', t => t.session)}{table('Por estrategia', t => t.strategy || 'Sin estrategia')}
    <div className="flex gap-2 flex-wrap">
      <button className="btn-sm" onClick={() => setForm(form ? undefined : blank)}>Registrar manualmente</button>
      <button className="btn-sm" disabled={!journal.length} onClick={() => download('vano-operaciones.csv', '\uFEFF' + toCsv(journal.map(({ image: _, id: __, ...r }) => r)), 'text/csv')}>Exportar CSV</button>
      <button className="btn-sm" disabled={!journal.length} onClick={() => download('vano-operaciones.json', JSON.stringify(journal, null, 2), 'application/json')}>Exportar JSON con capturas</button>
    </div>
    {form && <Card title="Nuevo registro"><div className="grid grid-cols-2 gap-2">
      {(Object.keys(blank) as (keyof typeof blank)[]).map(k => {
        const label = { date: 'Fecha', instrument: 'Instrumento', session: 'Sesión', timeframe: 'Temporalidad', direction: 'Dirección', strategy: 'Estrategia', liquidity: 'Tipo de liquidez', sweep: 'Barrido', mss: 'MSS', fvg: 'FVG', entry: 'Entrada', sl: 'Stop Loss', tp: 'Take Profit', pnl: 'Resultado USD', r: 'R múltiplos', notes: 'Observaciones' }[k]
        const set = (v: string) => setForm({ ...form, [k]: v })
        if (['sweep', 'mss', 'fvg'].includes(k)) return <Sel key={k} label={label} value={form[k]} onChange={set} options={[['sí', 'Sí'], ['no', 'No']]} />
        if (['entry', 'sl', 'tp', 'pnl', 'r'].includes(k)) return <Num key={k} label={label} value={form[k]} onChange={set} />
        return <label key={k} className="text-xs text-mute">{label}<input className="input" type={k === 'date' ? 'datetime-local' : 'text'} value={form[k]} onChange={e => set(e.target.value)} /></label>
      })}
      <label className="text-xs text-mute col-span-2">Captura del gráfico<input className="input" type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => setImage(String(r.result)); r.readAsDataURL(f) }} /></label>
      <button className="btn-gold col-span-2" onClick={save}>Guardar</button></div></Card>}
    {[...journal].reverse().slice(0, 100).map(t => <Card key={t.id}>
      <button className="w-full text-left text-sm" onClick={() => setView(view?.id === t.id ? undefined : t)}>{t.date.slice(0, 10)} · {t.direction} · {t.strategy} · <span className={t.pnl > 0 ? 'text-ok' : 'text-bad'}>{t.pnl.toFixed(2)} USD ({t.r} R)</span>{t.tainted && ' · no cuenta'}</button>
      {view?.id === t.id && <div className="text-xs mt-2 space-y-1">
        <p>{t.instrument} · {t.session} · {t.timeframe} · liquidez {t.liquidity} · barrido {t.sweep ? 'sí' : 'no'} · MSS {t.mss ? 'sí' : 'no'} · FVG {t.fvg ? 'sí' : 'no'}</p>
        <p>Entrada {t.entry.toFixed(2)} · SL {t.sl.toFixed(2)} · TP {t.tp.toFixed(2)}</p>
        {t.image && <img src={t.image} alt="Captura del gráfico" className="rounded" />}
        <textarea className="input" defaultValue={t.notes} aria-label="Observaciones" onBlur={async e => { await db.journal.update(t.id!, { notes: e.target.value }); await reload() }} />
        <button className="btn-sm" onClick={async () => { if (confirm('¿Eliminar este registro? No se puede deshacer.')) { await db.journal.delete(t.id!); await reload() } }}>Eliminar</button></div>}
    </Card>)}
  </div>
}
