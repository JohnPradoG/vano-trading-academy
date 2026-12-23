import type { Candle } from './types'
/** Lee CSV exportado por MT5 (<DATE> <TIME> <OPEN>...) o "time,open,high,low,close". offsetHours = zona horaria del servidor respecto de UTC. */
const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' })
/** Desfase habitual de servidores MT5: UTC+2 en invierno y UTC+3 con horario de verano de EE.UU. */
export const mt5Offset = (serverSeconds: number) => { const u = serverSeconds - 3 * 3600; const ny = +nyFmt.format(new Date(u * 1000)); const diff = (ny - new Date(u * 1000).getUTCHours() + 24) % 24; return diff === 20 ? 3 : 2 }
export function parseCsv(text: string, offsetHours: number | 'mt5' = 0): { candles: Candle[]; skipped: number } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim())
  if (lines.length < 2) return { candles: [], skipped: 0 }
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ','
  const head = lines[0].split(sep).map(h => h.replace(/[<>"]/g, '').trim().toLowerCase())
  const col = (...n: string[]) => head.findIndex(h => n.includes(h))
  const d = col('date'), tm = col('time', 'datetime', 'timestamp'), o = col('open'), h = col('high'), l = col('low'), c = col('close'), v = col('tickvol', 'volume', 'vol')
  if ([o, h, l, c].includes(-1) || (d === -1 && tm === -1)) throw new Error('No encuentro las columnas date/time, open, high, low y close.')
  const map = new Map<number, Candle>()
  let skipped = 0
  for (const line of lines.slice(1)) {
    const f = line.split(sep).map(x => x.replace(/"/g, '').trim())
    const stamp = d !== -1 ? `${f[d]} ${tm !== -1 ? f[tm] : '00:00'}` : f[tm]
    const m = stamp?.match(/^(\d{4})[.\-/](\d\d)[.\-/](\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/)
    const raw = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) / 1000 : NaN
    const t = m ? raw - (offsetHours === 'mt5' ? mt5Offset(raw) : offsetHours) * 3600 : NaN
    const k = { t, o: +f[o], h: +f[h], l: +f[l], c: +f[c], v: v === -1 ? 0 : +f[v] }
    if (![k.t, k.o, k.h, k.l, k.c].every(Number.isFinite) || k.h < Math.max(k.o, k.c) || k.l > Math.min(k.o, k.c)) { skipped++; continue }
    map.set(t, k)
  }
  return { candles: [...map.values()].sort((a, b) => a.t - b.t), skipped }
}
