import { chromium, webkit } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const widths = [
  [1440, 900],
  [1366, 768],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
]
const root = path.resolve('dist')
const server = spawn('.venv/bin/python', ['scripts/serve.py'], {
  env: { ...process.env, PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const errors = [],
  results = []
const url = (await once(server.stdout, 'data'))[0].toString().trim()
const origin = new URL(url).origin
const files = ['fournisseur.csv', 'prefacturation.xlsx', 'controle-novembre-2026.xlsx']
const fixture = JSON.parse(await fs.readFile('exemples/demo.json', 'utf8'))
const main = fixture.cases.find((d) => d.kind === 'quantity')
const sim = fixture.simulation
const stats = { axe: 0, downloads: 0, layout: 0 }
await fs.mkdir('captures', { recursive: true })
const shot = async (p, width, name) =>
  p.screenshot({ path: 'captures/' + width + '-' + name + '.png', animations: 'disabled' })
async function layout(page, label) {
  const res = await page.evaluate(() => {
    let bad = []
    const check = (a, b) => {
      if (!a || !b) return
      const x = a.getBoundingClientRect(),
        y = b.getBoundingClientRect()
      if (
        Math.min(x.right, y.right) > Math.max(x.left, y.left) + 1 &&
        Math.min(x.bottom, y.bottom) > Math.max(x.top, y.top) + 1
      )
        bad.push(a.outerHTML.slice(0, 55))
    }
    for (const group of document.querySelectorAll(
      '.bar,.intro,.pitch .actions,.sheets,.sheet-name,.switch,.case-head,.step,.metrics,.downloads,.decisions,.file-tabs,.contact-grid,.faq,.work-tabs>div,.offer-grid,.source-links,.signature',
    )) {
      const children = [...group.children].filter((e) => e.getBoundingClientRect().width > 0)
      for (let i = 1; i < children.length; i++) check(children[i - 1], children[i])
    }
    return { delta: document.documentElement.scrollWidth - window.innerWidth, bad }
  })
  assert.equal(res.delta, 0, label + ' débordement horizontal')
  assert.deepEqual(res.bad, [], label + ' superposition')
  stats.layout++
}
async function audit(p, label) {
  if (!(await p.evaluate(() => !!window.axe)))
    await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const failed = await p.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
    ).violations.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => n.target + ' ' + n.failureSummary)]),
  )
  assert.deepEqual(failed, [], label + ' axe ' + JSON.stringify(failed))
  stats.axe++
}
async function scenario(browser, engine, width, height) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    acceptDownloads: true,
    reducedMotion: 'reduce',
  })
  const chromiumRun = engine === 'chromium'
  const mobile = width <= 760
  if (chromiumRun) await ctx.grantPermissions(['clipboard-write', 'clipboard-read'], { origin })
  const p = await ctx.newPage()
  const requested = []
  p.setDefaultTimeout(4500)
  p.on('pageerror', (err) => errors.push(String(err)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('request', (req) => requested.push(req.url()))
  p.on('response', (resp) => {
    if (resp.status() >= 400) errors.push(resp.url())
  })
  await p.addInitScript(() => {
    window.seen = []
    for (const n of ['ouverture', 'examen', 'preparation', 'telechargement'])
      document.addEventListener('controle:' + n, (e) => window.seen.push([n, e.detail]))
  })
  await p.goto(url)
  await p.evaluate(() => document.fonts.ready)
  const click = (s) => p.locator(s).click()
  const txt = async (s) => (await p.locator(s).innerText()).replace(/\s+/g, ' ')
  const check = async (label) => layout(p, engine + ' ' + width + ' ' + label)
  const scan = async (label) => {
    if (chromiumRun && [1440, 390].includes(width)) await audit(p, label)
  }
  const selected = '[data-preview]:not([hidden])'
  const current = '[data-case][aria-pressed=true]'
  await check('arrivée')
  assert.equal(await p.locator('h1').count(), 1)
  assert.equal(await p.locator('meta[name=robots]').getAttribute('content'), 'noindex,nofollow,noarchive')
  assert.ok(!(await p.evaluate(() => document.querySelectorAll('a[href^="#"]:not([href="#"])').length === 0)))
  assert.deepEqual(
    await p.evaluate(() =>
      [...document.querySelectorAll('a[href^="#"]')]
        .map((a) => a.hash)
        .filter((h) => !document.querySelector(h)),
    ),
    [],
  )
  assert.equal(await p.locator('h1').evaluate((e) => getComputedStyle(e).animationName), 'none')
  assert.equal(
    await p
      .locator('.btn')
      .first()
      .evaluate((e) => getComputedStyle(e).transitionDuration),
    '0s',
  )
  assert.equal(
    requested.some((u) => u.includes('.xlsx')),
    false,
  )
  for (const s of ['.price-line', '#explore', '.example:not([hidden]) .sheet:last-child .marked']) {
    const box = await p.locator(s).first().boundingBox()
    assert.ok(box.y + box.height <= height, 'hors du premier écran ' + s + ' ' + JSON.stringify(box))
  }
  if (chromiumRun) await shot(p, width, 'accueil')
  if (chromiumRun && [1440, 390].includes(width))
    await p.screenshot({ fullPage: true, animations: 'disabled', path: 'captures/' + width + '-page.png' })
  await scan('accueil')
  await p.keyboard.press(chromiumRun ? 'Tab' : 'Alt+Tab')
  assert.equal(await p.evaluate(() => document.activeElement.className), 'skip')
  assert.notEqual(await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none')
  if (mobile) {
    await click('#menu')
    assert.ok(await p.isVisible('nav'))
    await p.keyboard.press('Escape')
    assert.ok(!(await p.isVisible('nav')))
    assert.equal(await p.evaluate(() => document.activeElement.id), 'menu')
  }
  await click(selected + ' summary')
  assert.match(await txt(selected + ' .breakdown'), /37,00/)
  for (const kind of ['duplicate', 'prorata', 'quantity']) {
    await click('[data-example=' + kind + ']')
    assert.ok(await p.isVisible('[data-preview=' + kind + '] .breakdown'))
    const cas = fixture.cases.find((d) => d.kind === kind)
    assert.ok((await txt(selected)).includes(cas.ref))
    assert.ok((await txt('#detail')).includes(cas.ref))
    if (kind === 'prorata') {
      for (const sheet of await p.locator(selected + ' .sheet').all()) {
        assert.deepEqual(await sheet.locator('tbody code').allTextContents(), ['AB-00480', 'AB-00481', 'AB-00482'])
        assert.equal(await sheet.locator('.marked td:first-child').innerText(), '63')
      }
    }
    if (kind === 'duplicate') {
      assert.match(await txt(selected + ' .breakdown'), /AB-00483 manque/)
      assert.deepEqual(await p.locator(selected + ' .sheet:last-child .marked code').allTextContents(), ['AB-00484', 'AB-00484'])
    }
    await check(kind)
  }
  await click(selected + ' summary')
  await click('#explore')
  await check('contrôle')
  assert.match(await txt('#detail'), /37,00/)
  const box = await p.locator('.calculation').boundingBox()
  assert.ok(box.y >= 64 && box.y < height, 'calcul hors écran ' + box.y)
  if (chromiumRun) await shot(p, width, 'controle')
  await p.selectOption('#decision', 'later')
  assert.match(await txt(current), /À revoir/)
  await click('#detail [data-sim]')
  assert.match(await txt('#detail'), /222,00/)
  assert.match(await txt('#detail'), /0,00/)
  assert.equal(await p.getAttribute(current, 'data-case'), String(main.number))
  assert.ok((await txt('.metrics')).includes(sim.counts.ok + ' conformes'))
  assert.ok((await txt('.metrics')).includes(sim.counts.review + ' à vérifier'))
  assert.match(await txt('.metrics'), /1 rejet/)
  await check('simulation')
  await scan('simulation')
  await click('.work-tabs [data-view=report]')
  await click('[data-sheet="1"]')
  await click('.sim-note [data-sim]')
  assert.equal(await p.locator('.file-tabs [aria-pressed=true]').innerText(), 'Écarts')
  await click('.work-tabs [data-view=control]')
  await click('#detail [data-sim]')
  await click('#detail [data-sim]')
  assert.match(await txt('#detail'), /185,00/)
  assert.equal(await p.inputValue('#decision'), 'later')
  await p.selectOption('#decision', 'done')
  if (mobile) {
    await p.keyboard.press('Escape')
    assert.ok(await p.isVisible('#filter'))
  }
  await p.selectOption('#filter', 'done')
  assert.equal(await p.locator('[data-case]').count(), 1)
  await p.selectOption('#filter', 'review')
  assert.equal(await p.locator('[data-case]').count(), fixture.counts.review)
  await p.fill('#search', 'introuvable')
  assert.match(await txt('.records'), /Aucun dossier/)
  await click('[data-clear]')
  await p.fill('#search', 'AB-00484')
  assert.equal(await p.locator('[data-case]').count(), 1)
  await click('[data-case]')
  assert.equal(await p.locator('.line').count(), 3)
  await check('doublon')
  if (mobile) await click('[data-back]')
  await p.fill('#search', '')
  await p.locator(current).focus()
  await p.keyboard.press('ArrowDown')
  if (mobile) await p.keyboard.press('Enter')
  assert.match(await txt('#detail'), /Prorata/)
  assert.match(await txt('#detail'), /21\/30/)
  assert.match(await txt('#detail'), /18,00/)
  await click('[data-view=source]')
  await check('source')
  if (width <= 900) assert.ok(await p.locator('.data-table').evaluate((t) => t.scrollWidth === t.clientWidth))
  if (chromiumRun && [390, 1440].includes(width)) await shot(p, width, 'source')
  assert.equal(await p.locator('.data-table tbody tr').count(), fixture.counts.supplier)
  await click('[data-side=sales]')
  assert.equal(await p.locator('.data-table tbody tr').count(), fixture.counts.sales)
  await scan('sources')
  await click('.data-table tr.selected button')
  assert.match(await txt('#detail'), /Prorata/)
  await click('[data-reject]')
  assert.match(await txt('.data-table'), /Abonnement manquant/)
  await click('#see-sheets')
  for (let i = 0; i < 5; i++) {
    await click('[data-sheet="' + i + '"]')
    await check('onglet ' + i)
    if (width <= 900)
      assert.ok(await p.locator('.data-table').evaluate((t) => t.scrollWidth === t.clientWidth))
    assert.ok(await p.isVisible('.data-table tbody tr:first-child'))
    if (i === 1) await scan('rapport')
  }
  await click('.work-tabs [data-view=control]')
  await click('#reset')
  assert.equal(await p.inputValue('#decision'), '')
  assert.equal(await p.locator('[data-case]').count(), fixture.counts.total)
  for (const file of files) {
    const [download] = await Promise.all([p.waitForEvent('download'), click('a[href="./' + file + '"]')])
    assert.equal(download.suggestedFilename(), file)
    assert.deepEqual(await fs.readFile(await download.path()), await fs.readFile('exemples/' + file))
    stats.downloads++
  }
  assert.equal(await p.locator('.about .profile-link').getAttribute('href'), 'https://www.linkedin.com/in/yanis-remmache')
  await p.locator('.about .portrait').scrollIntoViewIfNeeded()
  await p.waitForFunction(() => {
    const img = document.querySelector('.about .portrait')
    return img && img.complete && img.naturalWidth > 0
  })
  await check('à propos')
  for (const el of await p.locator('.faq summary').all()) await el.click()
  assert.equal(await p.locator('.faq details[open]').count(), 6)
  await check('faq ouverte')
  await p.locator('#questions').evaluate((e) => e.scrollIntoView())
  if (chromiumRun && [390, 1440].includes(width)) await shot(p, width, 'questions')
  await p.keyboard.press('Escape')
  await click('.bar .btn')
  await p.fill('#tools', 'CSV & Excel')
  await p.fill('#difficulty', 'Tarif à vérifier + clôture')
  await click('#prepare')
  assert.ok(await p.isVisible('#message'))
  const draft = await p.inputValue('#draft')
  assert.match(draft, /CSV & Excel/)
  const mailHref = new URL(await p.getAttribute('#mail', 'href'))
  assert.equal(mailHref.protocol, 'mailto:')
  assert.equal(mailHref.pathname, 'yanis.remmache04@gmail.com')
  assert.ok(mailHref.searchParams.get('subject'))
  assert.equal(mailHref.searchParams.get('body'), draft)
  await check('message')
  await scan('message')
  if (chromiumRun && [390, 1440].includes(width)) await shot(p, width, 'contact')
  if (chromiumRun) {
    await click('#copy')
    await p.waitForFunction(() => document.querySelector('#copied').textContent.includes('Message copié'))
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), draft)
  }
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await click('#copy')
  assert.match(await txt('#copied'), /sélectionné/)
  assert.equal(await p.evaluate(() => document.querySelector('#draft').selectionEnd), draft.length)
  await p.keyboard.press('Escape')
  assert.ok(!(await p.isVisible('#message')))
  await click('#prepare')
  await p.fill('#draft', 'Modifications manuscrites de test')
  await p.keyboard.press('Escape')
  await click('#prepare')
  assert.equal(await p.inputValue('#draft'), 'Modifications manuscrites de test')
  await p.keyboard.press('Escape')
  for (const id of ['legal', 'policy']) {
    await click('[data-modal=' + id + ']')
    assert.ok(await p.isVisible('#' + id))
    if (id === 'legal') {
      const legalText = await txt('#legal')
      assert.match(legalText, /104508015/)
      assert.match(legalText, /10450801500013/)
      assert.match(legalText, /6201Z/)
      assert.match(legalText, /Netlify/)
      assert.doesNotMatch(legalText, /À compléter|Siège professionnel/i)
      assert.deepEqual(
        await p.locator('#legal p > b').allTextContents(),
        [
          'Éditeur / Directeur de publication',
          'SIREN',
          'SIRET',
          'Activité (APE)',
          'Fiche publique',
          'Hébergement',
          'Contact',
        ],
      )
      assert.equal(
        await p.getAttribute('#legal a[href^="https://"]', 'href'),
        'https://www.societe.com/societe/104508015-104508015.html',
      )
    }
    if (id === 'policy') {
      const policyText = await txt('#policy')
      assert.match(policyText, /données fictives/i)
      assert.match(policyText, /Aucun traceur/i)
      assert.match(policyText, /Aucun fichier client/i)
    }
    await check(id)
    await p.keyboard.press('Escape')
  }
  await click('footer a:last-child')
  await p.waitForFunction(() => window.scrollY === 0)
  assert.ok(requested.every((u) => new URL(u).origin === origin))
  assert.deepEqual(await ctx.cookies(), [])
  const events = await p.evaluate(() => window.seen)
  assert.equal(new Set(events.map(([name]) => name)).size, 4)
  assert.ok(events.every(([, value]) => value === null))
  assert.deepEqual(errors, [])
  results.push(engine + ' ' + width + ' × ' + height)
  console.log('OK', results.at(-1))
  await ctx.close()
}

try {
  const blocked = await fetch(url + 'prive/controle.json')
  assert.equal(blocked.status, 404)
  for (const engine of [webkit, chromium]) {
    const browser = await engine.launch()
    try {
      for (const [w, h] of widths) await scenario(browser, engine.name(), w, h)
      // Configurations facultatives testées en mémoire, sans contact externe.
      const html = execFileSync('.venv/bin/python', [
        '-c',
        `
import sys,json
sys.path.insert(0,"scripts")
from build import html,ROOT
cfg=json.loads((ROOT/"config.json").read_text())
cfg.update(email="demo@example.invalid",rendezVous="https://example.invalid/rdv")
print(html(json.loads((ROOT/"exemples/demo.json").read_text()),cfg))
`,
      ])
      const configured = await browser.newPage({ reducedMotion: 'reduce' })
      const external = []
      configured.on('request', (req) => {
        if (new URL(req.url()).origin !== origin) external.push(req.url())
      })
      await configured.route(url, (route) =>
        route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }),
      )
      await configured.goto(url)
      await configured.fill('#tools', 'Vente & achat + été')
      await configured.click('#prepare')
      const href = new URL(await configured.getAttribute('#mail', 'href'))
      assert.equal(href.protocol, 'mailto:')
      assert.equal(href.pathname, 'demo@example.invalid')
      assert.equal(await configured.getAttribute('#contact .contact-email', 'href'), 'mailto:demo@example.invalid')
      assert.equal(href.searchParams.get('body'), await configured.inputValue('#draft'))
      assert.equal(
        await configured.getAttribute('.contact a.text-link', 'href'),
        'https://example.invalid/rdv',
      )
      assert.deepEqual(external, [])
      await configured.close()
      const normal = await browser.newPage({
        viewport: { width: 1366, height: 768 },
        reducedMotion: 'no-preference',
      })
      normal.setDefaultTimeout(4500)
      await normal.goto(url)
      await normal.evaluate(() => document.fonts.ready)
      await normal.click('#explore')
      await normal.waitForFunction(
        () => Math.abs(document.querySelector('#workspace').getBoundingClientRect().top - 92) < 2,
      )
      await normal.click('[data-case="62"]')
      await normal.setViewportSize({ width: 390, height: 844 })
      assert.match(await normal.locator('#detail').innerText(), /Prorata/)
      await normal.setViewportSize({ width: 1440, height: 900 })
      for (const hash of ['#prestation', '#tarif', '#questions']) {
        await normal.click('nav a[href="' + hash + '"]')
        await normal.waitForFunction(
          (id) =>
            Math.abs(
              document.querySelector(id).getBoundingClientRect().top -
                document.querySelector('#entete').offsetHeight,
            ) < 2,
          hash,
        )
      }
      await normal.close()
      const off = await browser.newPage({ javaScriptEnabled: false })
      await off.goto(url)
      assert.ok(await off.isVisible('.pitch'))
      assert.match(await off.locator('#workspace').innerText(), /37,00/)
      assert.equal(await off.locator('[download]').count(), 3)
      const direct = await browser.newPage({ reducedMotion: 'reduce' })
      await direct.goto(pathToFileURL(path.resolve(root, 'index.html')).href)
      await direct.click('#explore', { timeout: 3000 })
      assert.match(await direct.locator('#detail').innerText(), /AB-00481/)
      await direct.click('[data-sim]', { timeout: 3000 })
      assert.match(await direct.locator('#detail').innerText(), /222,00/)
    } finally {
      await browser.close()
    }
  }
  console.log(stats)
  await fs.writeFile('captures/recette.json', JSON.stringify({ results, stats, errors }, null, 2) + '\n')
} finally {
  server.kill('SIGINT')
}
