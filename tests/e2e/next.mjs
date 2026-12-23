import { chromium } from 'playwright'
import { MODULES } from '../../src/content/modules.ts'
const base = process.env.URL ?? 'http://localhost:4173'
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), p = await b.newPage({ viewport: { width: 390, height: 844 } })
const ok = (c, m) => { console.log(c ? 'OK ' : 'FALLA', m); if (!c) process.exitCode = 1 }
const next = p.getByRole('link', { name: 'Módulo completado · Siguiente lección ▶' })
async function pass() {
  await p.getByRole('button', { name: 'Prueba', exact: true }).click()
  const blocks = p.locator('.space-y-3 > div:has(> div.grid)')
  for (let i = 0; i < await blocks.count(); i++) {
    const text = await blocks.nth(i).locator('p').first().innerText()
    const item = MODULES[0].quiz.find(x => x.q === text)
    await blocks.nth(i).getByRole('button', { name: item.options[item.a], exact: true }).click()
  }
  await p.getByRole('button', { name: 'Enviar prueba' }).click(); await p.waitForTimeout(400)
}
await p.goto(`${base}/#/module/1`); await pass()
ok(await next.count() === 0 && await p.getByText('falta aprobar la práctica').count() === 1, 'sin práctica: avisa y no salta')
// práctica aprobada guardada directamente en la base local
await p.evaluate(ids => new Promise((res, rej) => {
  const r = indexedDB.open('vano'); r.onsuccess = () => { const tx = r.result.transaction('attempts', 'readwrite'), s = tx.objectStore('attempts')
    for (const id of ids) for (let i = 0; i < 5; i++) s.add({ drill: id, score: 1, at: Date.now() + i })
    tx.oncomplete = res; tx.onerror = () => rej(tx.error) }
}), MODULES[0].drills)
await p.reload(); await p.waitForTimeout(500); await pass()
ok(await next.count() === 1, 'con práctica: aparece el botón')
await p.getByRole('button', { name: 'Práctica', exact: true }).click()
ok(await next.count() === 1, 'el botón también está en Práctica')
await next.click(); await p.waitForTimeout(400)
ok(await p.getByRole('heading', { name: /Módulo 2:/ }).count() === 1, 'abre el módulo 2 en la lección')
await b.close()
