import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
await page.goto(pathToFileURL(resolve('dist/index.html')).href)
await page.addStyleTag({
  content: `
.bar nav,.bar .btn,.pitch .actions,.question,.switch,.explain,main>section:not(.hero),footer{display:none}
#entete{background:none;border:none;position:absolute;top:50px;left:62px}
.brand{font-size:25px}
.bar{margin:0;width:auto}
.hero{height:630px;border:0}
.intro{padding:0 56px 0 62px;width:100%;height:100%;grid-template-columns:45% 51%;align-items:center}
.pitch{padding-top:102px}
.intro-label{font-size:16px;margin-bottom:26px}
h1{font-size:55px}
.lead{font-size:19px;margin-top:32px}
.price-line{font-size:17px}
.paper:after,.paper:before{inset:0}
.paper-head{padding-block:7px 24px}
.sheets{margin-top:24px}
.verdict summary{justify-content:center}
.hint{font-size:17px}
`,
})
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: 'site/partage.png' })
await browser.close()
