import { Path, rng } from '../engine/synth'
import type { Candle } from '../engine/types'
import type { Drawing, Tool } from '../engine/drills'

export interface Step { until: number; text: string; marks: Drawing[] }
export interface Walk { title: string; candles: Candle[]; steps: Step[]; wrong: { text: string; marks: Drawing[] } }
let id = 1
const d = (tool: Tool, i1: number, p1: number, i2?: number, p2?: number): Drawing => ({ id: id++, tool, i1, p1, i2, p2 })
const path = () => new Path(rng(11))

function candleWalk(): Walk {
  const P = path(); const a = P.add(20012, 4, 3); const b = P.add(20003, 10, 2); const c = P.add(20004, 9, 14); P.add(20016, 2, 3)
  return { title: 'Leer una vela', candles: P.c, steps: [
    { until: a, text: 'Vela verde: abrió abajo y cerró arriba. El cuerpo es la parte gruesa.', marks: [d('select', a, 0)] },
    { until: b, text: 'Vela roja: cerró más abajo de donde abrió. La línea fina de arriba es la mecha: llegó ahí y no se quedó.', marks: [d('select', b, 0)] },
    { until: c, text: 'Casi sin cuerpo y con mechas largas: indecisión.', marks: [d('select', c, 0)] },
  ], wrong: { text: 'Marcar el máximo en el cierre de la vela roja es incorrecto: el máximo es la punta de la mecha.', marks: [d('hline', b, P.c[b].c)] } }
}
function liquidityWalk(): Walk {
  const P = path(); P.leg(19962, 4); const a = P.i; P.c[a].l = 19950; P.leg(20000, 5); P.leg(19965, 4); const b = P.i; P.c[b].l = 19951; P.leg(19995, 4); P.leg(19960, 3)
  const s = P.add(19966, 2, 24); P.leg(20010, 5)
  return { title: 'Equal Lows y barrido de SSL', candles: P.c, steps: [
    { until: a, text: 'El precio baja y rebota: queda un primer mínimo.', marks: [d('hline', a, 19950)] },
    { until: b, text: 'Vuelve y rebota casi en el mismo precio: son Equal Lows. Bajo ellos suelen acumularse órdenes: SSL.', marks: [d('ssl', a, 19950)] },
    { until: s, text: 'Una sola vela baja con la mecha por debajo y CIERRA de vuelta arriba: Liquidity Grab.', marks: [d('ssl', a, 19950), d('select', s, 0)] },
    { until: P.i, text: 'Después sube. Es una pista, no una garantía: falta ver estructura.', marks: [d('ssl', a, 19950)] },
  ], wrong: { text: 'Marcar SSL en medio del movimiento es incorrecto: ahí no hay ningún mínimo que haya frenado al precio.', marks: [d('ssl', a, 19978)] } }
}
function mssWalk(): Walk {
  const P = path(); P.leg(20035, 3); P.leg(19985, 4); P.leg(20010, 3); P.leg(19955, 6); const low = P.i; P.c[low].l = 19945; P.leg(19972, 3); const sw = P.i; P.c[sw].h = 19975
  P.add(19962, 1, 2); P.add(19957, 2, 2); const grab = P.add(19960, 2, 22); const br = P.add(20004, 2, 1)
  return { title: 'Del barrido al cambio de estructura (MSS)', candles: P.c, steps: [
    { until: low, text: 'El precio viene bajando y deja un mínimo.', marks: [d('ssl', low, 19945)] },
    { until: sw, text: 'Rebota y deja un máximo pequeño. Ese máximo es el nivel a vigilar.', marks: [d('ssl', low, 19945), d('hline', sw, 19975)] },
    { until: grab, text: 'Toma la liquidez bajo el mínimo y cierra de vuelta.', marks: [d('ssl', low, 19945), d('hline', sw, 19975)] },
    { until: br, text: 'Una vela grande CIERRA sobre el máximo: hubo liquidez tomada + fuerza + ruptura. Eso es un MSS.', marks: [d('mss', br, 19975)] },
  ], wrong: { text: 'Llamar MSS al primer rebote es incorrecto: no hubo ningún cierre por encima del máximo anterior.', marks: [d('mss', sw, 19975)] } }
}
function fvgWalk(): Walk {
  const P = path(); P.chop(5, 4); const a = P.add(20006, 2, 2); P.add(20040, 2, 1); const c = P.add(20046, 3, 2); P.c[c].l = 20022
  P.leg(20060, 3); P.leg(20026, 3); const back = P.i; P.c[back].l = 20015; P.leg(20055, 4)
  const lo = P.c[a].h, hi = P.c[c].l, zone = d('fvg', a, lo, c, hi), ce = d('ce', a, (lo + hi) / 2)
  return { title: 'Cómo nace y se mitiga un FVG', candles: P.c, steps: [
    { until: a, text: 'Vela 1: anota dónde termina su mecha de arriba.', marks: [d('hline', a, lo)] },
    { until: a + 1, text: 'Vela 2: un avance fuerte.', marks: [d('hline', a, lo)] },
    { until: c, text: 'Vela 3: su mecha de abajo NO llega a la de la vela 1. Ese hueco es el FVG.', marks: [zone] },
    { until: back, text: 'El precio vuelve y entra más allá de la mitad (CE, línea del medio) sin cerrar bajo la zona: mitigado, no invalidado.', marks: [zone, ce] },
  ], wrong: { text: 'Medir el hueco con los cuerpos es incorrecto: los límites son las mechas de las velas 1 y 3.', marks: [d('fvg', a, P.c[a].c, c, P.c[c].o)] } }
}
function bprWalk(): Walk {
  const P = path(); P.chop(4, 4); const a = P.add(19996, 2, 2); P.add(19966, 1, 2); const c = P.add(19960, 2, 3); P.c[c].h = 19980
  const top = P.c[a].l; P.add(19956, 2, 4); const e = P.add(19964, 2, 2); P.c[e].h = 19968; P.add(19996, 2, 1); const g = P.add(20002, 3, 2); P.c[g].l = 19988; P.leg(20010, 2)
  const bear = d('fvg', a, P.c[c].h, c, top), bull = d('fvg', e, P.c[e].h, g, P.c[g].l)
  const bpr = d('bpr', a, Math.max(P.c[c].h, P.c[e].h), g, Math.min(top, P.c[g].l))
  return { title: 'Dos FVG opuestos forman un BPR', candles: P.c, steps: [
    { until: c, text: 'Una caída rápida deja un FVG bajista.', marks: [bear] },
    { until: g, text: 'Luego una subida rápida deja un FVG alcista sobre precios parecidos.', marks: [bear, bull] },
    { until: P.i, text: 'El BPR es SOLO la franja que comparten los dos.', marks: [bpr] },
  ], wrong: { text: 'Dibujar el BPR abarcando los dos FVG completos es incorrecto: solo cuenta el solape.', marks: [d('bpr', a, Math.min(P.c[c].h, P.c[e].h), g, Math.max(top, P.c[g].l))] } }
}
function obWalk(): Walk {
  const P = path(); P.leg(20010, 4); const sw = P.i; P.c[sw].h = 20016; P.leg(19975, 5); const ob = P.add(19962, 2, 4); const imp = P.add(20000, 2, 1); const br = P.add(20034, 2, 2); P.leg(20005, 4)
  return { title: 'Order Block alcista', candles: P.c, steps: [
    { until: sw, text: 'Queda un máximo: es la estructura que habrá que romper.', marks: [d('hline', sw, 20016)] },
    { until: ob, text: 'El precio baja. Todavía no sabemos si alguna vela será importante.', marks: [d('hline', sw, 20016)] },
    { until: br, text: 'Impulso fuerte que rompe el máximo. Ahora sí: la última vela bajista antes del impulso es el Order Block.', marks: [d('hline', sw, 20016), d('ob', ob, P.c[ob].o)] },
    { until: P.i, text: 'El precio puede volver a esa zona. No está obligado.', marks: [d('ob', ob, P.c[ob].o)] },
  ], wrong: { text: 'Elegir la vela verde del impulso es incorrecto: el Order Block alcista es la última vela CONTRARIA (roja) antes del impulso.', marks: [d('ob', imp, P.c[imp].o)] } }
}
function premiumWalk(): Walk {
  const P = path(); P.p = 19950; P.leg(19940, 3); const lo = P.i; P.c[lo].l = 19930; P.leg(20060, 9); const hi = P.i; P.c[hi].h = 20070; P.leg(19970, 7)
  const eq = 20000
  return { title: 'Premium, Discount y OTE', candles: P.c, steps: [
    { until: hi, text: 'Toma el movimiento completo: mínimo 19930 y máximo 20070.', marks: [d('hline', lo, 19930), d('hline', hi, 20070)] },
    { until: hi, text: 'La mitad es 20000. Arriba es Premium, abajo Discount.', marks: [d('ce', lo, eq)] },
    { until: P.i, text: 'El retroceso cae bajo la mitad. La zona OTE (62 % a 79 % del recorrido) va de 19983 a 19959.', marks: [d('ce', lo, eq), d('zone', hi, 19959.4, P.i, 19983.2)] },
  ], wrong: { text: 'Medir el rango desde una vela cualquiera del medio es incorrecto: cambia la mitad y todo el análisis.', marks: [d('ce', lo, 20030)] } }
}
function sessionWalk(): Walk {
  const P = path(); for (let i = 0; i < 6; i++) { P.leg(20006, 2); P.leg(19994, 2) } const asia = P.i; P.leg(19975, 4); const judas = P.i; P.leg(20050, 9)
  return { title: 'Acumulación, manipulación y distribución', candles: P.c, steps: [
    { until: asia, text: 'Horas tranquilas: el precio va y viene (acumulación).', marks: [d('bsl', 0, 20010), d('ssl', 0, 19990)] },
    { until: judas, text: 'Sale por abajo: parece que va a caer (manipulación o Judas Swing).', marks: [d('ssl', 0, 19990), d('select', judas, 0)] },
    { until: P.i, text: 'Gira y se expande hacia el otro lado (distribución). No pasa todos los días.', marks: [d('ssl', 0, 19990)] },
  ], wrong: { text: 'Vender en la primera salida del rango sin esperar confirmación es el error que busca este movimiento.', marks: [d('entry', judas, P.c[judas].c)] } }
}
function modelWalk(): Walk {
  const P = path(); P.leg(20035, 3); P.leg(19985, 4); P.leg(20010, 3); P.leg(19955, 6); const low = P.i; P.c[low].l = 19945; P.leg(19972, 3); const sw = P.i; P.c[sw].h = 19975
  P.add(19962, 1, 2); P.add(19957, 2, 2); const grab = P.add(19960, 2, 22); const v1 = P.i; const v2 = P.add(20004, 2, 1); const v3 = P.add(20010, 3, 2); P.c[v3].l = 19978
  P.leg(20015, 2); P.leg(19984, 3); const ret = P.i; P.c[ret].l = 19972; P.leg(20085, 8)
  const fvg = d('fvg', v1, P.c[v1].h, v3, 19978), sl = P.c[grab].l - 3
  return { title: 'Modelo de reversión completo', candles: P.c, steps: [
    { until: low, text: 'Ubica la liquidez: un mínimo claro.', marks: [d('ssl', low, 19945)] },
    { until: grab, text: 'Barrido del mínimo.', marks: [d('ssl', low, 19945), d('hline', sw, 19975)] },
    { until: v3, text: 'Fuerza, MSS y FVG.', marks: [d('mss', v2, 19975), fvg] },
    { until: ret, text: 'Retroceso al FVG: aquí va la entrada, con SL bajo el extremo del barrido.', marks: [fvg, d('entry', ret, 19978), d('sl', ret, sl)] },
    { until: P.i, text: 'TP definido antes de entrar (aquí, 2 veces el riesgo). Este caso llegó; muchos no llegan.', marks: [d('entry', ret, 19978), d('sl', ret, sl), d('tp', ret, 19978 + 2 * (19978 - sl))] },
  ], wrong: { text: 'Comprar arriba, sin esperar el retroceso, deja el SL lejísimos y empeora la relación riesgo/beneficio.', marks: [d('entry', v3, 20010), d('sl', v3, sl)] } }
}
export const WALKS: Record<string, () => Walk> = { fund: candleWalk, liq: liquidityWalk, estr: mssWalk, fvg: fvgWalk, bpr: bprWalk, ob: obWalk, prem: premiumWalk, sesion: sessionWalk, modelos: modelWalk }
/** Módulos sin patrón gráfico: ejemplo paso a paso en texto. */
export const TEXT_WALKS: Record<string, { steps: string[]; good: string; bad: string }> = {
  riesgo: { steps: ['Capital: 2000 USD. Decides arriesgar 20 USD (1 %).', 'Tu entrada es 20000 y el SL 19980: 20 puntos.', 'Si un lote paga 1 USD por punto, un lote arriesga 20 USD: tamaño = 20 / 20 = 1 lote.', 'TP a 2 veces la distancia: 20040, para buscar 40 USD.'], good: 'SL más amplio (40 puntos) → tamaño más chico (0,5 lotes). El riesgo sigue en 20 USD.', bad: 'SL más amplio y mismo lote: ahora arriesgas 40 USD sin haberlo decidido.' },
  estrategias: { steps: ['Contexto: H1 alcista.', 'Disparador: barrido de SSL en M5 y después MSS.', 'Entrada: retroceso al FVG.', 'SL bajo el barrido, TP 1:2. Invalidación: cierre bajo el extremo barrido.', 'Registrar al menos 100 casos antes de juzgarla.'], good: '«Entro solo si una vela M5 cierra sobre el máximo previo al barrido».', bad: '«Entro cuando lo vea claro».' },
  psico: { steps: ['Pierdes una operación que respetó tus reglas.', 'Sientes ganas de recuperar ya.', 'Te levantas, lo anotas en el diario y esperas el siguiente setup válido.', 'Si llegas al límite diario, cierras la plataforma.'], good: 'Aceptar la pérdida prevista y no tocar el plan.', bad: 'Duplicar el tamaño para recuperar.' },
  final: { steps: ['Liquidez: ¿qué se tomó o qué falta por tomar?', 'Estructura: ¿continúa o cambió?', 'Zona: FVG, BPR u Order Block.', 'Entrada, SL, TP y tamaño. Si falta algo: esperar.'], good: 'Esperar es una respuesta válida.', bad: 'Entrar para no quedarse fuera.' },
}
