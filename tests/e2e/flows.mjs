import { chromium } from 'playwright'
import fs from 'node:fs'
const base = process.env.URL ?? 'http://localhost:4173', shots = process.env.SHOTS ?? '/tmp/shots'
fs.mkdirSync(shots, { recursive: true })
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true })
const p = await ctx.newPage(), errors = []
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.on('dialog', d => d.accept())
const go = async h => { await p.goto(`${base}/#/${h}`); await p.waitForTimeout(350) }
const snap = n => p.screenshot({ path: `${shots}/${n}.png` })
const ok = (c, m) => { console.log(c ? 'OK ' : 'FALLA', m); if (!c) process.exitCode = 1 }
const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
await go(''); await snap('01-inicio'); ok(await overflow() <= 0, 'inicio sin desborde')
await go('module/1'); await snap('02-modulo')
await p.getByRole('button', { name: 'Práctica' }).click(); await p.waitForTimeout(300)
const cv = p.locator('canvas').first(); await cv.scrollIntoViewIfNeeded()
let box = await cv.boundingBox()
await p.touchscreen.tap(box.x + box.width * .4, box.y + box.height * .6); await p.waitForTimeout(150)
const confirm = p.getByRole('button', { name: 'Confirmar respuesta' })
ok(await confirm.isEnabled(), 'un toque crea una marca')
await confirm.click(); await p.waitForTimeout(400); await snap('03-correccion')
ok(await p.getByText(/Aprobado|Revisa y vuelve/).count() === 1, 'corrige el ejercicio')
await go('module/2'); ok(await p.getByText('bloqueado').count() === 1, 'módulo 2 bloqueado')
for (const id of ['fvg', 'structure', 'displacement', 'sweep', 'modelA', 'modelC', 'risk']) { await go(`drill/${id}`); ok(await p.locator('canvas').count() === 1 && await overflow() <= 0, `ejercicio ${id}`); await snap(`04-${id}`) }
await go('lab'); await p.getByRole('button', { name: 'Rectángulo' }).click()
box = await p.locator('canvas').boundingBox()
await p.locator('canvas').scrollIntoViewIfNeeded(); box = await p.locator('canvas').boundingBox()
await p.mouse.click(box.x + 60, box.y + 100); await p.mouse.click(box.x + 200, box.y + 200); await snap('05-lab')
await p.getByRole('button', { name: 'Mover' }).click(); await p.mouse.move(box.x + 100, box.y + 150); await p.mouse.down(); await p.mouse.move(box.x + 250, box.y + 160, { steps: 8 }); await p.mouse.up()
await go('sim'); await p.getByRole('button', { name: 'Comenzar' }).click(); await p.waitForTimeout(400)
ok(await p.getByRole('button', { name: '◀ 1' }).count() === 0, 'evaluación no permite retroceder')
const price = async () => Number(await p.locator('text=Precio').first().locator('..').locator('div').nth(1).innerText())
let px = await price()
const field = l => p.getByLabel(l, { exact: true })
await field('Stop Loss').fill(String((px - 25).toFixed(2))); await field('Take Profit').fill(String((px + 50).toFixed(2)))
await p.getByRole('button', { name: 'Comprar' }).click(); await p.waitForTimeout(300)
ok(await p.getByText(/Orden enviada/).count() === 1, 'orden de mercado')
await snap('06-sim')
ok(await p.getByRole('button', { name: 'Terminar sesión' }).isDisabled(), 'no se puede terminar con operación abierta')
await p.getByRole('button', { name: 'Cerrar 50 %' }).click(); await p.waitForTimeout(200)
if (await p.getByRole('button', { name: 'Cerrar todo' }).count()) await p.getByRole('button', { name: 'Cerrar todo' }).click()
await p.waitForTimeout(900)
await p.getByRole('button', { name: '5 ▶▶' }).click(); await p.getByRole('button', { name: '▶ Reproducir' }).click(); await p.waitForTimeout(1600); await p.getByRole('button', { name: '⏸ Pausar' }).click()
await p.reload(); await p.waitForTimeout(600); ok(await p.getByText('1 cerradas', { exact: false }).count() === 1, 'la sesión persiste al recargar')
await go('backtest'); ok(await p.getByText('Muestra de 1 operaciones').count() === 1, 'operación registrada una sola vez'); await snap('07-backtest')
const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Exportar CSV' }).click()])
const csv = fs.readFileSync(await dl.path(), 'utf8'); ok(csv.includes('strategy') && csv.trim().split('\n').length === 2, 'exporta CSV')
// importar datos
let rows = '<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\n', v = 20000
for (let i = 0; i < 3000; i++) { const d = new Date(Date.UTC(2025, 2, 3) + i * 60000).toISOString(); const c = v + Math.sin(i / 17) * 3; rows += `${d.slice(0, 10).replaceAll('-', '.')}\t${d.slice(11, 19)}\t${v}\t${Math.max(v, c) + 2}\t${Math.min(v, c) - 2}\t${c}\t1\n`; v = c }
await go('data'); await p.getByLabel('Archivo CSV').setInputFiles({ name: 'PRUEBA_M1.csv', mimeType: 'text/csv', buffer: Buffer.from(rows) }); await p.waitForTimeout(800)
ok(await p.getByText('Importadas 3000 velas M1').count() === 1, 'importa CSV de MT5')
for (const h of ['progress', 'risk', 'exams', 'academy', 'data']) { await go(h); ok(await overflow() <= 0, `${h} sin desborde`); await snap(`08-${h}`) }
await go('exams'); await p.getByRole('button', { name: 'Comenzar' }).first().click(); await p.waitForTimeout(300); ok(await p.getByText('Caso 1 de 10').count() === 1, 'examen inicia')
await p.setViewportSize({ width: 1280, height: 800 }); await go(''); await snap('09-escritorio')
await p.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(600)
ok(await p.getByText('VANO TRADING ACADEMY').count() === 1, 'funciona sin conexión')
ok(errors.length === 0, `sin errores de consola ${errors.slice(0, 5).join(' | ')}`)
await b.close()
