// Ampliar y reducir los gráficos (botones, rueda y dos dedos) no debe dejar la pantalla vacía.
import { chromium } from 'playwright'
const base = process.env.URL ?? 'http://localhost:4173'
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' })
for (const route of ['lab', 'module/1', 'drill/fvg', 'sim']) {
  const p = await ctx.newPage(), errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.goto(`${base}/#/${route}`); await p.waitForTimeout(500)
  if (route === 'sim' && await p.getByRole('button', { name: 'Comenzar' }).count()) await p.getByRole('button', { name: 'Comenzar' }).click()
  const cv = p.locator('canvas').first(); await cv.scrollIntoViewIfNeeded()
  const press = async n => { const x = p.getByRole('button', { name: n, exact: true }).first(); if (await x.count()) await x.click() }
  for (const n of ['+', '+', '+', '−', '−', '−', '−', '−', '−', '↕+', '↕−', 'Ajustar', '−', '+']) await press(n)
  if (await cv.count()) await cv.scrollIntoViewIfNeeded()
  let box = await cv.count() ? await cv.boundingBox() : null
  if (box) {
    const cdp = await ctx.newCDPSession(p), y = box.y + box.height / 2, mid = box.x + box.width / 2
    const touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d === null ? [] : [{ x: mid - d, y, id: 1 }, { x: mid + d, y, id: 2 }] })
    for (const [from, to] of [[20, 130], [130, 15], [40, 97]]) { await touch('touchStart', from); for (let i = 1; i <= 7; i++) await touch('touchMove', from + (to - from) * i / 7); await touch('touchEnd', null) }
    await p.waitForTimeout(200)
    if (await cv.count()) { box = await cv.boundingBox(); await p.mouse.move(box.x + 100, box.y + 100); await p.mouse.wheel(0, 120); await p.mouse.wheel(0, -120); await p.mouse.wheel(0, 120); await p.touchscreen.tap(box.x + 90, box.y + 90) }
  }
  await p.waitForTimeout(300)
  const ok = errors.length === 0 && await p.locator('canvas').count() > 0
  console.log(ok ? 'OK ' : 'FALLA', `zoom en ${route}`, errors[0] ?? ''); if (!ok) process.exitCode = 1
  await p.close()
}
await b.close()
