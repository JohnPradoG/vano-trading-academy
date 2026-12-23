import type { Candle, TF, Dir } from './types'
import { aggregate } from './market'
import { swings, levelInteraction, structure, fvgs } from './detectors'

/** Qué había antes de la entrada (últimas 20 velas), detectado con las reglas de la app. */
export function detectContext(base: Candle[], tf: TF, dir: Dir) {
  const c = aggregate(base, tf).slice(-80), from = c.length - 20, up = dir === 'long'
  const sw = swings(c).filter(s => s.kind === (up ? 'low' : 'high'))
  let sweep = false
  for (const s of sw) for (let i = Math.max(from, s.i + 3); i < c.length; i++) if (levelInteraction(c[i], s.price, up ? 'SSL' : 'BSL') === 'sweep') sweep = true
  const d = up ? 'up' : 'down'
  return { liquidity: sweep ? (up ? 'SSL' : 'BSL') : 'No detectada', sweep, mss: structure(c).some(e => e.i >= from && e.dir === d && e.type === 'MSS'), fvg: fvgs(c).some(f => f.i >= from && f.dir === d) }
}
