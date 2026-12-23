import Dexie, { Table } from 'dexie'
import { Attempt, migrateAttempt } from '../engine/progress'
import type { Candle } from '../engine/types'

export interface JournalTrade {
  id?: number; source: 'sim' | 'manual'; tainted: boolean; date: string; instrument: string; session: string; timeframe: string
  direction: string; strategy: string; liquidity: string; sweep: boolean; mss: boolean; fvg: boolean
  entry: number; sl: number; tp: number; result: 'ganada' | 'perdida' | 'neutra'; pnl: number; r: number; notes: string; image?: string; createdAt?: number
}
export interface Dataset { id?: number; name: string; tfMinutes: number; candles: Candle[] }
export class VanoDB extends Dexie {
  attempts!: Table<Attempt, number>; journal!: Table<JournalTrade, number>; datasets!: Table<Dataset, number>; kv!: Table<{ key: string; value: unknown }, string>
  constructor(name = 'vano') { super(name); this.version(1).stores({ attempts: '++id, drill', journal: '++id, date', datasets: '++id', kv: 'key' })
    this.version(2).stores({}).upgrade(tx => tx.table('attempts').toCollection().modify((a: Attempt) => { a.drill = migrateAttempt(a).drill; if (a.drill.startsWith('q:') && a.score >= 2 / 3 - 1e-9) a.score = 1 }))
  }
}
export const db = new VanoDB()
export const getKv = async <T,>(key: string, def: T): Promise<T> => ((await db.kv.get(key))?.value as T) ?? def
export const setKv = (key: string, value: unknown) => db.kv.put({ key, value })
export async function exportBackup(d = db) {
  return JSON.stringify({ app: 'vano', v: 2, attempts: await d.attempts.toArray(), journal: await d.journal.toArray(), kv: await d.kv.toArray() })
}
const okImage = (x: unknown) => x === undefined || (typeof x === 'string' && x.startsWith('data:image/'))
export async function importBackup(text: string, d = db) {
  const b = JSON.parse(text)
  if (b?.app !== 'vano' || !Array.isArray(b.attempts) || !Array.isArray(b.journal) || !Array.isArray(b.kv)) throw new Error('El archivo no es un respaldo de VANO.')
  if (!b.journal.every((j: JournalTrade) => okImage(j.image) && Number.isFinite(j.pnl) && typeof j.date === 'string')) throw new Error('Respaldo con registros inválidos.')
  await d.transaction('rw', d.attempts, d.journal, d.kv, async () => {
    await Promise.all([d.attempts.clear(), d.journal.clear(), d.kv.clear()])
    await d.attempts.bulkAdd(b.v === 1 ? b.attempts.map(migrateAttempt) : b.attempts); await d.journal.bulkAdd(b.journal); await d.kv.bulkAdd(b.kv)
  })
}
