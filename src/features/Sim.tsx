import { useEffect, useMemo, useRef, useState } from 'react'
import Chart, { Line } from '../chart/Chart'
import { useApp, Card, Stat, Num, Sel, Tools } from '../ui/common'
import { syntheticSession } from '../engine/synth'
import { aggregate, sessionOf } from '../engine/market'
import { replay, Action, Position } from '../engine/execution'
import { positionSize, stopSideOk } from '../engine/risk'
import { limitReason, realDayLimit, nyClock } from '../engine/session'
import { detectContext } from '../engine/context'
import type { TF, Dir } from '../engine/types'
import type { Drawing, Tool } from '../engine/drills'
import { db, getKv, setKv, JournalTrade } from '../data/db'

interface Saved { src: string; seed: number; tf: TF; mode: 'practice' | 'eval'; start: number; cursor: number; max: number; actions: Action[]; tainted: string[]; logged: string[]; instrument: string; strategy: Record<string, string> }
export default function Sim() {
  const app = useApp()
  const [s, setS] = useState<Saved | null | undefined>(undefined)
  const [src, setSrc] = useState('synth'), [tf, setTf] = useState<TF>(5), [mode, setMode] = useState<'practice' | 'eval'>('eval')
  useEffect(() => { getKv<Saved | null>('sim', null).then(setS) }, [])
  const update = (n: Saved | null) => { setS(n); void setKv('sim', n) }
  const patch = (f: (p: Saved) => Partial<Saved>) => setS(p => { if (!p) return p; const n = { ...p, ...f(p) }; void setKv('sim', n); return n })
  if (s === undefined) return null
  const ds = s ? app.datasets.find(d => String(d.id) === s.src) : app.datasets.find(d => String(d.id) === src)
  if (!s) return <Card title="Iniciar sesión de simulación"><div className="space-y-2">
    <Sel label="Datos" value={src} onChange={setSrc} options={[['synth', 'Sintéticos (simulados)'], ...app.datasets.map(d => [String(d.id), `${d.name} (importado)`] as [string, string])]} />
    <Sel label="Temporalidad" value={String(tf)} onChange={v => setTf(Number(v) as TF)} options={([1, 5, 15, 60] as TF[]).filter(t => t >= (ds?.tfMinutes ?? 1)).map(t => [String(t), t === 60 ? 'H1' : `M${t}`])} />
    <Sel label="Modo" value={mode} onChange={v => setMode(v as 'eval')} options={[['eval', 'Evaluación: sin retroceder, fecha oculta'], ['practice', 'Práctica: permite retroceder']]} />
    <button className="btn-gold w-full" onClick={() => {
      const seed = 1 + Math.floor(Math.random() * 1e6)
      const len = ds ? ds.candles.length : 1500
      const warm = Math.min(Math.floor(len / 2), 400)
      const start = ds ? warm + Math.floor(Math.random() * Math.max(1, len - warm - 1500)) : warm
      update({ src, seed, tf: Math.max(tf, ds?.tfMinutes ?? 1) as TF, mode, start, cursor: start, max: start, actions: [], tainted: [], logged: [], instrument: app.instrument.id, strategy: {} })
    }}>Comenzar</button>
    <p className="text-sm text-mute">Sin dinero ni órdenes reales. En Evaluación se aplican tus límites diarios por día real; en Práctica no hay límites.</p></div></Card>
  if (s.src !== 'synth' && !ds) return <Card><p>El conjunto de datos de la sesión ya no existe.</p><button className="btn" onClick={() => update(null)}>Nueva sesión</button></Card>
  return <Running s={s} update={update} patch={patch} />
}

function Running({ s, update, patch }: { s: Saved; update: (s: Saved | null) => void; patch: (f: (p: Saved) => Partial<Saved>) => void }) {
  const { datasets, instrument, risk, journal, reload } = useApp()
  const ds = datasets.find(d => String(d.id) === s.src)
  const all = useMemo(() => ds ? ds.candles : syntheticSession(s.seed), [ds, s.seed])
  // Ventana que termina en el cursor: nada posterior llega al gráfico ni al motor.
  const from = Math.max(0, s.start - 400)
  const seen = useMemo(() => all.slice(from, s.cursor + 1), [all, from, s.cursor])
  const positions = useMemo(() => replay(seen, s.actions, instrument), [seen, s.actions, instrument])
  const last = seen[seen.length - 1], done = s.cursor >= all.length - 1
  const [play, setPlay] = useState(false), [speed, setSpeed] = useState('700')
  const [type, setType] = useState('market'), [price, setPrice] = useState(''), [sl, setSl] = useState(''), [tp, setTp] = useState(''), [usd, setUsd] = useState(String(risk.riskPerTrade)), [strategy, setStrategy] = useState('A: Reversión'), [msg, setMsg] = useState('')
  const [tool, setTool] = useState<Tool>(), [drawings, setDrawings] = useState<Drawing[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)

  /** Avanza n velas de la temporalidad elegida (hasta su cierre). */
  const forward = (n: number) => {
    let c = s.cursor, size = s.tf * 60
    for (let k = 0; k < n && c < all.length - 1; k++) {
      c++
      const bucket = Math.floor(all[c].t / size)
      while (c < all.length - 1 && Math.floor(all[c + 1].t / size) === bucket) c++
    }
    update({ ...s, cursor: c, max: Math.max(s.max, c) })
  }
  const back = () => {
    const bars = aggregate(seen, s.tf); if (bars.length < 2) return
    const t = bars[bars.length - 1].t
    let c = s.cursor; while (c > s.start && all[c].t >= t) c--
    // Se descartan las decisiones tomadas después del nuevo cursor.
    update({ ...s, cursor: c, actions: s.actions.filter(a => a.at <= all[c].t) })
  }
  const fwd = useRef(forward); fwd.current = forward
  useEffect(() => { if (!play || done) return; const id = setInterval(() => fwd.current(1), Number(speed)); return () => clearInterval(id) }, [play, speed, done])

  const act = (a: Action, extra: Partial<Saved> = {}) => update({ ...s, ...extra, actions: [...s.actions, a] })
  const submit = (dir: Dir) => {
    setMsg('')
    const entry = type === 'market' ? last.c : Number(price), stop = Number(sl), take = Number(tp)
    if (!sl || !tp || (type !== 'market' && !price)) return setMsg('Define precio (si aplica), Stop Loss y Take Profit.')
    if (!stopSideOk(dir, entry, stop, take)) return setMsg('El SL o el TP están en el lado equivocado.')
    if (Number(usd) > risk.riskPerTrade) return setMsg(`El riesgo máximo por operación es ${risk.riskPerTrade} USD.`)
    const adj = type === 'market' ? entry + (dir === 'long' ? 1 : -1) * instrument.spread / 2 : entry
    const size = positionSize(instrument, adj, stop, Number(usd), take)
    if (!size.ok) return setMsg(size.reason!)
    const openRisk = positions.filter(p => p.status !== 'closed' || !s.logged.includes(p.id))
    const why = s.mode === 'eval' ? limitReason(positions, s.actions, last.t, size.risk, instrument, risk) ?? realDayLimit(journal, openRisk.length, size.risk, Date.now(), risk) : null
    if (why) return setMsg(why)
    const id = `${Date.now()}`
    act({ kind: 'order', id, at: last.t, type: type as 'market', dir, size: size.size, price: type === 'market' ? undefined : entry, sl: stop, tp: take },
      { tainted: s.cursor < s.max ? [...s.tainted, id] : s.tainted, strategy: { ...s.strategy, [id]: strategy } })
    setMsg(`Orden enviada: ${size.size} · riesgo ${size.risk.toFixed(2)} USD · R:R 1:${size.rr.toFixed(2)}${size.rr < risk.targetRR - .02 ? ' (bajo tu objetivo)' : ''}`)
  }

  // Registro automático de operaciones cerradas.
  const busy = useRef(false)
  useEffect(() => {
    const fresh = positions.filter(p => p.status === 'closed' && !s.logged.includes(p.id))
    if (!fresh.length || busy.current) return
    busy.current = true
    void (async () => {
      for (const p of fresh) {
        const uid = `${s.seed}-${p.id}`
        if (journal.some(j => j.notes.includes(uid))) continue
        const ctx = detectContext(all.slice(Math.max(0, all.findIndex(k => k.t >= p.entryT!) - 400), all.findIndex(k => k.t >= p.entryT!) + 1), s.tf, p.dir)
        const row: JournalTrade = { source: 'sim', tainted: s.tainted.includes(p.id), date: new Date(p.entryT! * 1000).toISOString(), instrument: instrument.id + (ds ? '' : ' (sintético)'), session: sessionOf(p.entryT!), timeframe: s.tf === 60 ? 'H1' : `M${s.tf}`,
          direction: p.dir === 'long' ? 'Compra' : 'Venta', strategy: s.strategy[p.id] ?? '', ...ctx, entry: p.entry!, sl: p.initialSl ?? 0, tp: p.tp ?? 0, result: p.pnl > 0 ? 'ganada' : p.pnl < 0 ? 'perdida' : 'neutra', pnl: +p.pnl.toFixed(2), r: +p.r.toFixed(2), notes: `Ref ${uid}`, image: canvas.current?.toDataURL('image/jpeg', .7), createdAt: Date.now() }
        await db.journal.add(row)
      }
      await reload()
      busy.current = false
      patch(p => ({ logged: [...p.logged, ...fresh.map(x => x.id)] }))
    })()
  }, [positions, s.logged]) // eslint-disable-line

  const blocked = positions.some(p => p.status === 'open' || (p.status === 'closed' && !s.logged.includes(p.id)))
  const live = positions.filter(p => p.status === 'open' || p.status === 'pending')
  const lines: Line[] = live.flatMap(p => [
    { price: p.entry ?? p.price!, label: p.status === 'open' ? 'Entrada' : `Orden ${p.type}`, color: '#60a5fa' },
    ...(p.sl !== undefined ? [{ price: p.sl, label: 'SL', color: '#f87171' }] : []), ...(p.tp !== undefined ? [{ price: p.tp, label: 'TP', color: '#34d399' }] : [])])
  const pnl = positions.reduce((a, p) => a + p.pnl, 0), floating = positions.reduce((a, p) => a + p.floating, 0)
  const tap = (d: Drawing) => {
    const v = d.p1.toFixed(2)
    if (d.tool === 'sl') setSl(v); else if (d.tool === 'tp') setTp(v); else if (d.tool === 'entry') { setPrice(v); if (type === 'market') setType('limit') } else setDrawings(x => [...x, d])
  }
  const preview: Line[] = [sl && { price: +sl, label: 'SL nuevo', color: '#fca5a5' }, tp && { price: +tp, label: 'TP nuevo', color: '#6ee7b7' }, type !== 'market' && price && { price: +price, label: 'Precio', color: '#93c5fd' }].filter(Boolean) as Line[]

  return <div className="space-y-2">
    <div className="flex justify-between text-xs text-mute"><span>{ds ? ds.name : 'Sintético (simulado)'} · {s.mode === 'eval' ? 'Evaluación' : 'Práctica'}{s.mode === 'practice' && ds ? ` · ${new Date(last.t * 1000).toISOString().slice(0, 10)}` : ''}</span><span>NY {nyClock(last.t)} · {sessionOf(last.t)}</span></div>
    <Tools tools={['hline', 'trend', 'rect', 'bsl', 'ssl', 'fvg', 'entry', 'sl', 'tp']} tool={tool} set={setTool} />
    <Chart candles={seen} tf={s.tf} drawings={drawings} lines={[...lines, ...preview]} tool={tool} onDraw={tap} canvasRef={canvas} height={380} />
    <div className="flex gap-1 flex-wrap">
      <button className="btn-sm" onClick={() => setTool(undefined)}>Mover</button>
      {s.mode === 'practice' && <button className="btn-sm" onClick={() => { setPlay(false); back() }}>◀ 1</button>}
      <button className="btn-sm" disabled={done} onClick={() => forward(1)}>1 ▶</button><button className="btn-sm" disabled={done} onClick={() => forward(5)}>5 ▶▶</button>
      <button className="btn-sm" disabled={done} onClick={() => setPlay(!play)}>{play ? '⏸ Pausar' : '▶ Reproducir'}</button>
      <select className="btn-sm" value={speed} onChange={e => setSpeed(e.target.value)} aria-label="Velocidad"><option value="1400">Lento</option><option value="700">Normal</option><option value="250">Rápido</option></select>
      <select className="btn-sm" value={s.tf} onChange={e => update({ ...s, tf: Number(e.target.value) as TF })} aria-label="Temporalidad">{[1, 5, 15, 60].filter(t => t >= (ds?.tfMinutes ?? 1)).map(t => <option key={t} value={t}>{t === 60 ? 'H1' : `M${t}`}</option>)}</select>
    </div>
    <div className="grid grid-cols-3 gap-2"><Stat label="Precio" value={last.c.toFixed(1)} /><Stat label="Realizado" value={pnl.toFixed(2)} /><Stat label="Flotante" value={floating.toFixed(2)} /></div>
    <Card title="Nueva orden"><div className="grid grid-cols-2 gap-2">
      <Sel label="Tipo" value={type} onChange={setType} options={[['market', 'Mercado'], ['limit', 'Límite'], ['stop', 'Stop']]} />
      {type !== 'market' ? <Num label="Precio" value={price} onChange={setPrice} /> : <span />}
      <Num label="Stop Loss" value={sl} onChange={setSl} /><Num label="Take Profit" value={tp} onChange={setTp} />
      <Num label="Riesgo USD" value={usd} onChange={setUsd} /><Sel label="Estrategia" value={strategy} onChange={setStrategy} options={['A: Reversión', 'B: Continuación', 'C: Precisión', 'Otra'].map(x => [x, x])} />
      <button className="btn !bg-emerald-700" onClick={() => submit('long')}>Comprar</button><button className="btn !bg-red-700" onClick={() => submit('short')}>Vender</button>
    </div>{msg && <p className="text-sm mt-2 text-gold">{msg}</p>}</Card>
    {live.map((p: Position) => <Card key={p.id}><p className="text-sm">{p.dir === 'long' ? 'Compra' : 'Venta'} {p.status === 'open' ? `abierta ${p.open} @ ${p.entry!.toFixed(2)} · ${p.floating.toFixed(2)} USD` : `pendiente ${p.type} @ ${p.price}`}</p>
      <div className="flex gap-1 mt-2 flex-wrap">{p.status === 'open' ? <>
        <button className="btn-sm" onClick={() => act({ kind: 'close', at: last.t, id: p.id, fraction: .5 })}>Cerrar 50 %</button>
        <button className="btn-sm" onClick={() => act({ kind: 'close', at: last.t, id: p.id, fraction: 1 })}>Cerrar todo</button>
        <button className="btn-sm" disabled={(last.c - p.entry!) * (p.dir === 'long' ? 1 : -1) <= 0} onClick={() => act({ kind: 'modify', at: last.t, id: p.id, sl: p.entry })}>SL a entrada</button></>
        : <button className="btn-sm" onClick={() => act({ kind: 'cancel', at: last.t, id: p.id })}>Cancelar</button>}</div></Card>)}
    <Card title="Sesión"><p className="text-sm mb-2">{positions.filter(p => p.status === 'closed').length} cerradas (van al backtesting).{s.tainted.length > 0 && ' Las tomadas tras retroceder no cuentan en estadísticas.'}</p>
      <div className="grid grid-cols-2 gap-2"><button className="btn" disabled={blocked} onClick={() => { setPlay(false); setDrawings([]); setMsg('Sesión reiniciada. Como ya viste estas velas, las operaciones nuevas no contarán en estadísticas.'); update({ ...s, cursor: s.start, actions: [] }) }}>Reiniciar</button>
        <button className="btn" disabled={blocked} onClick={() => { setPlay(false); update(null) }}>Terminar sesión</button></div>
      {positions.some(p => p.status === 'open') && <p className="text-xs text-mute mt-1">Cierra las operaciones abiertas para terminar o reiniciar: todas quedan registradas.</p>}</Card>
  </div>
}
