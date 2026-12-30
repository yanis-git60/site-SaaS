import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = spawn('.venv/bin/python', ['scripts/serve.py'], { env: { ...process.env, PORT: '0' } })
const url = (await once(server.stdout, 'data'))[0].toString().trim()
const dir = 'captures/ateliers'
await fs.mkdir(dir, { recursive: true })
const results = []
const reference = JSON.parse(await fs.readFile('exemples/demo.json', 'utf8'))
const main = reference.cases.find((x) => x.kind === 'quantity')
const download = async (p, id) => {
  const [d] = await Promise.all([p.waitForEvent('download'), p.locator(id).first().click()])
  return fs.readFile(await d.path())
}
async function scan(p) {
  await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const violations = await p.evaluate(async () =>
    (
      await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })
    ).violations.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => n.target)]),
  )
  assert.deepEqual(violations, [])
}
async function scenario(browser, width, engine) {
  const p = await browser.newPage({
    viewport: { width, height: width < 500 ? 844 : 900 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(4500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const click = (s) => p.locator(s).first().click()
  const text = (s) => p.locator(s).first().innerText()
  const option = (s, v) => p.selectOption(s, v)
  const layout = async () =>
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'débordement ' + width,
    )
  const shot = async (n) => {
    if (engine === 'chromium') await p.screenshot({ path: dir + '/' + width + '-' + n + '.png' })
  }
  await p.goto(url)
  await p.evaluate(() => document.fonts.ready)
  await layout()
  await shot('accueil')
  await p.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab')
  assert.equal(await p.evaluate(() => document.activeElement.className), 'skip')
  if (await p.isVisible('#menu')) {
    await click('#menu')
    assert.equal(await p.getAttribute('#menu', 'aria-expanded'), 'true')
    await click('#nav a')
    assert.equal(await p.getAttribute('#menu', 'aria-expanded'), 'false')
  }
  for (const k of ['dash', 'bill', 'clean']) {
    await click('[data-scene=' + k + ']')
    await click('#scene-link')
    assert.ok(await p.isVisible('[data-panel=' + k + ']'))
  }
  await click('#run-clean')
  assert.match(await text('.resultline'), /202 lignes conservées/)
  await option('#clean-mode', 'comparé')
  await option('#anomaly', 'À arbitrer')
  await click('[data-vote=oui]')
  await click('[data-vote=non]')
  await option('#anomaly', 'Accepté')
  assert.match(await text('#clean tbody'), /Comptoir du Lin/)
  await option('#anomaly', 'Refusé')
  assert.match(await text('#clean tbody'), /Comptoir Lin/)
  for (const f of ['Incomplet', 'Doublon', 'Format', 'Toutes']) {
    await option('#anomaly', f)
    assert.ok(await p.locator('#clean tbody tr').count())
  }
  await option('#clean-mode', 'nettoyé')
  await click('#next')
  await click('#prev')
  const csv = (await download(p, '#export-clean')).toString()
  assert.equal(csv.trim().split('\r\n').length, 203)
  assert.match(csv, /Accepté/)
  assert.match(csv, /Refusé/)
  await click('#similar')
  assert.equal(await p.inputValue('#need'), 'Nettoyage de fichiers')
  await click('[data-lab=bill]')
  await layout()
  await click('[data-case="' + main.number + '"]')
  await option('#decision', 'later')
  await click('#detail [data-sim]')
  assert.match(await text('#detail'), /222,00/)
  await click('#detail [data-sim]')
  if (await p.isVisible('[data-back]')) await click('[data-back]')
  await option('#filter', 'review')
  assert.equal(await p.locator('[data-case]').count(), 5)
  await p.fill('#search', 'AB-00484')
  await click('[data-case]')
  assert.equal(await p.locator('.line').count(), 3)
  await click('[data-view=source]')
  await click('[data-side=sales]')
  assert.equal(await p.locator('.data-table tbody tr').count(), 64)
  await click('#see-sheets')
  for (let i = 0; i < 5; i++) await click('[data-sheet="' + i + '"]')
  await click('#reset')
  for (const name of reference.files.slice(0, 2).concat(['controle-novembre-2026.xlsx'])) {
    const path = './' + name
    if (await p.locator('a[href="' + path + '"]').count())
      assert.deepEqual(await download(p, 'a[href="' + path + '"]'), await fs.readFile('exemples/' + name))
  }
  await click('#similar')
  assert.equal(await p.inputValue('#need'), 'Contrôle de facturation')
  await click('[data-lab=dash]')
  await layout()
  const base = await text('.kpis')
  await option('#category', 'Papeterie')
  await option('#product', 'Carnet A5')
  await option('#from', { index: 10 })
  await option('#to', { index: 10 })
  const m = 22,
    count = 7 + ((m * 3) % 9) + Math.floor(m / 6),
    units = Array.from({ length: count }, (_, i) => 1 + ((i + m) % 3)).reduce((a, b) => a + b)
  const currency = (v) => v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }).replace(/\s/g, '')
  const values = (await p.locator('.kpis strong').allTextContents()).map((x) => x.replace(/\s/g, ''))
  assert.deepEqual(values, [
    currency(units * 12.5),
    String(count),
    currency(units * 7.3),
    currency((units * 12.5) / count),
  ])
  for (const v of ['count', 'margin', 'revenue']) {
    await option('#measure', v)
    await click('[data-point]')
    assert.match(await text('#chart-value'), /Nov/)
  }
  assert.match((await download(p, '#report')).toString(), /Carnet A5/)
  await click('.monthlist summary')
  assert.equal(await p.locator('.monthlist tbody tr').count(), 1)
  await click('#reset-dash')
  assert.equal(await text('.kpis'), base)
  await p
    .locator('.labtabs')
    .evaluate((el) => window.scrollTo(0, scrollY + el.getBoundingClientRect().top - 85))
  await shot('rapport')
  await click('#similar')
  assert.equal(await p.inputValue('#need'), 'Tableau de bord')
  await click('.estimator summary')
  await p.fill('#minutes', '60')
  await p.fill('#people', '2')
  await p.fill('#share', '50')
  await p.fill('#hourly', '20')
  await option('#freq', '12')
  assert.match(await text('#estimate'), /2 h\/mois.*24 h\/an.*12 h\/an.*240/)
  await click('[data-need]')
  assert.equal(await p.inputValue('#need'), 'Automatisation Excel ou CSV')
  for (const details of await p.locator('.faq summary').all()) {
    await details.click()
    assert.ok(await details.evaluate((s) => s.parentElement.open))
    await details.click()
  }
  await click('#request [type=submit]')
  assert.ok(await p.locator('#request :invalid').count())
  await p.fill('[name=nom]', 'Test local')
  await p.fill('[name=email]', 'test@example.invalid')
  await p.fill('textarea[name=description]', 'Essai de formulaire')
  await click('#request [type=submit]')
  assert.match(await text('#form-status'), /Aperçu local/)
  for (const id of ['legal', 'policy']) {
    await click('[data-modal=' + id + ']')
    assert.ok(await p.isVisible('#' + id))
    await p.keyboard.press('Escape')
  }
  assert.ok(
    await p.evaluate(() =>
      [...document.querySelectorAll('a[href^="#"]')].every((a) => document.getElementById(a.hash.slice(1))),
    ),
  )
  if (engine === 'chromium' && [390, 1440].includes(width)) await scan(p)
  await layout()
  assert.deepEqual(errors, [])
  await p.close()
  results.push(engine + ' ' + width)
  console.log(results.at(-1))
}
async function formResponses(browser) {
  const p = await browser.newPage()
  let code = 500,
    body = 'indisponible',
    payload
  await p.route('https://atelier.test/**', async (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      payload = new URLSearchParams(req.postData())
      await route.fulfill({ status: code, body })
      return
    }
    const res = await fetch(url + new URL(req.url()).pathname.slice(1))
    await route.fulfill({
      contentType: res.headers.get('content-type'),
      body: Buffer.from(await res.arrayBuffer()),
    })
  })
  await p.goto('https://atelier.test/')
  // Netlify removes this attribute when it registers the form during deploy.
  await p.locator('#request').evaluate((form) => form.removeAttribute('data-netlify'))
  await p.fill('[name=nom]', 'Test')
  await p.fill('[name=email]', 'demo@example.invalid')
  await p.fill('textarea[name=description]', 'Deux sources & un tableau')
  for (const [status, html, message] of [
    [503, 'error', 'Réception non confirmée'],
    [200, '<html></html>', 'Réception non confirmée'],
    [200, await fs.readFile('site/merci.html', 'utf8'), 'Votre demande a été reçue'],
  ]) {
    code = status
    body = html
    await p.click('#request [type=submit]')
    await p.waitForFunction(
      (msg) =>
        document.querySelector('#form-status').textContent.startsWith(msg) &&
        !document.querySelector('#request').hasAttribute('aria-busy'),
      message,
    )
    assert.equal(payload.get('form-name'), 'demande')
    assert.equal(payload.get('description'), 'Deux sources & un tableau')
  }
  await p.close()
}
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      for (const width of [360, 390, 768, 1024, 1440, 1920]) await scenario(browser, width, engine.name())
      await formResponses(browser)
    } finally {
      await browser.close()
    }
  }
  await fs.writeFile(
    dir + '/recette.json',
    JSON.stringify({ results, formulaire: 'Réponses HTTP simulées, aucun message externe.' }, null, 2),
  )
} finally {
  server.kill()
}
