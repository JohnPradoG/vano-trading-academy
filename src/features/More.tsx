import { useState } from 'react'
import { useApp, Card, Stat, Num, Sel, download } from '../ui/common'
import { LEVELS, level, medals, streak, xp, mastery } from '../engine/progress'
import { MODULES } from '../content/modules'
import { DRILLS } from '../engine/drills'
import { INSTRUMENTS, positionSize, Instrument, RiskProfile } from '../engine/risk'
import { parseCsv } from '../engine/csv'
import { db, setKv, exportBackup, importBackup } from '../data/db'

export function Progress() {
  const { attempts, journal } = useApp(), jn = journal.filter(x => !x.tainted && x.source === 'sim').length, now = Date.now(), lv = level(attempts, jn)
  return <div className="space-y-3">
    <div className="grid grid-cols-3 gap-2"><Stat label="Nivel" value={lv} /><Stat label="XP" value={xp(attempts)} /><Stat label="Racha" value={streak(attempts, now)} /></div>
    <Card title="Niveles">{LEVELS.map((l, i) => <p key={l} className={`text-sm ${i < lv ? '' : 'text-mute'}`}>{i < lv ? '✅' : '🔒'} {i + 1}. {l}</p>)}</Card>
    <Card title="Medallas">{medals(attempts, jn, now).map(m => <p key={m.name} className={`text-sm ${m.ok ? '' : 'text-mute'}`}>{m.ok ? '🏅' : '○'} {m.name}</p>)}</Card>
    <Card title="Dominio por módulo">{MODULES.map(m => { const p = Math.round(mastery(attempts, m.n, jn) * 100); return <div key={m.id} className="mb-2"><div className="flex justify-between text-sm"><span>{m.n}. {m.title}</span><span className="tabular-nums">{p} %</span></div><div className="h-2 bg-line rounded"><div className="h-2 bg-gold rounded" style={{ width: `${p}%` }} /></div></div> })}</Card>
    <Card title="Errores recientes">{attempts.filter(a => a.errors?.length).slice(-8).reverse().map(a => <div key={a.id} className="text-sm mb-2"><a className="text-gold" href={`#/drill/${a.drill}`}>{DRILLS.find(d => d.id === a.drill)?.title ?? a.drill}</a><ul className="list-disc pl-5">{a.errors!.slice(0, 3).map(e => <li key={e}>{e}</li>)}</ul></div>)}{!attempts.some(a => a.errors?.length) && <p className="text-sm text-mute">Sin errores registrados.</p>}</Card>
    <Card title="Dónde más fallas">{DRILLS.map(d => { const a = attempts.filter(x => x.drill === d.id); return { d, n: a.length, avg: a.reduce((s, x) => s + x.score, 0) / (a.length || 1) } }).filter(x => x.n).sort((a, b) => a.avg - b.avg).map(x => <a key={x.d.id} href={`#/drill/${x.d.id}`} className="text-sm flex justify-between"><span>{x.d.title}</span><span>{Math.round(x.avg * 100)} % · {x.n} intentos</span></a>)}</Card>
    <Card title="Historial reciente">{attempts.slice(-20).reverse().map(a => <p key={a.id} className="text-xs">{new Date(a.t).toLocaleString('es-CL')} · {DRILLS.find(d => d.id === a.drill)?.title ?? (a.drill.startsWith('q:') ? `Prueba: ${MODULES.find(m => `q:${m.id}` === a.drill)?.title ?? ''}` : a.drill)} · {Math.round(a.score * 100)} %</p>)}</Card>
  </div>
}
export function Risk() {
  const { risk, instrument, journal, reload } = useApp()
  const [entry, setEntry] = useState('20000'), [sl, setSl] = useState('19980'), [tp, setTp] = useState('20040')
  const s = positionSize(instrument, +entry, +sl, risk.riskPerTrade, +tp)
  const sim = journal.filter(j => !j.tainted), today = new Date().toDateString()
  let eq = risk.capital, peak = eq
  for (const t of [...sim].sort((a, b) => a.date.localeCompare(b.date))) { eq += t.pnl; peak = Math.max(peak, eq) }
  const saveRisk = async (k: keyof RiskProfile, v: string) => { await setKv('risk', { ...risk, [k]: Math.max(0, Number(v)) }); await reload() }
  const saveIns = async (v: Partial<Instrument>) => { await setKv('instrument', { ...instrument, ...v }); await reload() }
  return <div className="space-y-3">
    <Card title="Calculadora"><div className="grid grid-cols-3 gap-2"><Num label="Entrada" value={entry} onChange={setEntry} /><Num label="Stop Loss" value={sl} onChange={setSl} /><Num label="Take Profit" value={tp} onChange={setTp} /></div>
      {s.ok ? <div className="grid grid-cols-2 gap-2 mt-2"><Stat label="Tamaño" value={s.size} /><Stat label="Distancia SL (puntos)" value={s.stopPoints.toFixed(2)} /><Stat label="Riesgo USD" value={s.risk.toFixed(2)} /><Stat label="Beneficio potencial" value={s.reward.toFixed(2)} /><Stat label="R:R" value={`1:${s.rr.toFixed(2)}`} /><Stat label="Riesgo sobre capital" value={`${(s.risk / risk.capital * 100).toFixed(2)} %`} /></div> : <p className="text-bad text-sm mt-2">{s.reason}</p>}
      <div className="grid grid-cols-2 gap-2 mt-2"><Stat label="Drawdown actual" value={(peak - eq).toFixed(2)} /><Stat label="Resultado acumulado hoy" value={journal.filter(j => j.createdAt && new Date(j.createdAt).toDateString() === today).reduce((a, j) => a + j.pnl, 0).toFixed(2)} /></div></Card>
    <Card title="Mis reglas"><div className="grid grid-cols-2 gap-2"><Num label="Riesgo por operación (% del capital)" value={+(risk.riskPerTrade / (risk.capital || 1) * 100).toFixed(2)} onChange={v => saveRisk('riskPerTrade', String(+(risk.capital * Number(v) / 100).toFixed(2)))} />{([['capital', 'Capital'], ['riskPerTrade', 'Riesgo por operación'], ['maxDailyLoss', 'Pérdida diaria máx.'], ['maxTradesPerDay', 'Operaciones por día'], ['targetRR', 'Objetivo R:R (1:x)']] as const).map(([k, l]) => <Num key={k} label={l} value={risk[k]} onChange={v => saveRisk(k, v)} />)}</div></Card>
    <Card title="Instrumento"><Sel label="Tipo" value={instrument.id} onChange={v => saveIns(INSTRUMENTS.find(i => i.id === v)!)} options={INSTRUMENTS.map(i => [i.id, i.name])} />
      <div className="grid grid-cols-2 gap-2 mt-2">{([['tickSize', 'Tamaño del tick'], ['tickValue', 'Valor del tick (USD, 1 lote)'], ['minLot', 'Lote mínimo'], ['lotStep', 'Paso de lote'], ['commission', 'Comisión por lote'], ['spread', 'Spread (puntos)']] as const).map(([k, l]) => <Num key={k} label={l} value={instrument[k]} onChange={v => { if (Number(v) > 0 || k === 'commission' || k === 'spread') void saveIns({ [k]: Number(v) }) }} />)}</div>
      <p className="text-xs text-mute mt-1">{instrument.note}</p></Card>
  </div>
}
export function Data() {
  const { datasets, reload } = useApp()
  const [offset, setOffset] = useState('mt5'), [msg, setMsg] = useState('')
  const load = async (file: File) => {
    try {
      const { candles, skipped } = parseCsv(await file.text(), offset === 'mt5' ? 'mt5' : Number(offset))
      if (candles.length < 500) throw new Error(`Solo hay ${candles.length} velas válidas; se necesitan al menos 500.`)
      const gaps = candles.slice(1).map((k, i) => (k.t - candles[i].t) / 60).sort((a, b) => a - b)
      const tfMinutes = gaps[Math.floor(gaps.length / 2)]
      if (![1, 5, 15, 60].includes(tfMinutes)) throw new Error(`Temporalidad no admitida (${tfMinutes} min). Usa M1, M5, M15 o H1.`)
      await db.datasets.add({ name: file.name.replace(/\.csv$/i, ''), tfMinutes, candles }); await reload()
      setMsg(`Importadas ${candles.length} velas M${tfMinutes}${skipped ? ` (${skipped} filas descartadas)` : ''}.`)
    } catch (e) { setMsg((e as Error).message) }
  }
  return <div className="space-y-3">
    <Card title="Importar datos históricos (CSV de MT5)"><Sel label="Hora del servidor del bróker" value={offset} onChange={setOffset} options={[['mt5', 'MT5 habitual (UTC+2 / +3 en verano de EE.UU.)'], ...['0', '1', '2', '3', '-3', '-4', '-5'].map(h => [h, `UTC fijo ${Number(h) >= 0 ? '+' : ''}${h}`] as [string, string])]} />
      <input className="input mt-2" type="file" accept=".csv,.txt" aria-label="Archivo CSV" onChange={e => e.target.files?.[0] && load(e.target.files[0])} />
      <p className="text-sm text-gold">{msg}</p><p className="text-xs text-mute">No hay conexión con ningún proveedor: solo se lee el archivo que elijas, en tu equipo.</p></Card>
    <Card title="Datos cargados">{datasets.length === 0 && <p className="text-sm text-mute">Ninguno. Se usan escenarios sintéticos.</p>}{datasets.map(d => <p key={d.id} className="text-sm flex justify-between items-center">{d.name} · M{d.tfMinutes} · {d.candles.length} velas<button className="btn-sm" onClick={async () => { if (confirm(`¿Eliminar ${d.name}?`)) { await db.datasets.delete(d.id!); await reload() } }}>Eliminar</button></p>)}</Card>
    <Card title="Respaldo de progreso"><button className="btn w-full mb-2" onClick={async () => download('vano-respaldo.json', await exportBackup(), 'application/json')}>Descargar respaldo</button>
      <label className="text-xs text-mute">Restaurar (reemplaza el progreso actual)<input className="input" type="file" accept=".json" onChange={async e => { const f = e.target.files?.[0]; if (!f || !confirm('Esto reemplaza tu progreso y registros. ¿Continuar?')) return; try { await importBackup(await f.text()); await reload(); setMsg('Respaldo restaurado.') } catch (er) { alert((er as Error).message) } }} /></label></Card>
  </div>
}
