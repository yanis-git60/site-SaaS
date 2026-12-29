import fs from 'node:fs/promises'
import { Workbook, SpreadsheetFile } from '@oai/artifact-tool'
const file = process.argv[2]
let input = ''
for await (const chunk of process.stdin) input += chunk
const data = JSON.parse(input)
const book = Workbook.create()
const sheets = data.map((t) => book.worksheets.add(t.name))
const font = (bold = false, color = '#10283A', size = 11) => ({ name: 'Arial', bold, size, color })
const fmt = { date: 'dd/mm/yyyy', money: '#,##0.00 "€";[Red](#,##0.00 "€");0.00 "€"', code: '@' }
for (const [k, t] of data.entries()) {
  const ws = sheets[k],
    summary = t.name === 'Synthèse'
  ws.showGridLines = false
  ws.tabColor = summary ? '#10283A' : '#006857'
  const head = t.title ? 4 : 1,
    bottom = head + Math.max(2, t.rows.length),
    width = t.headers.length
  const area = (r, n = 1) => ws.getRangeByIndexes(r - 1, 0, n, width)
  area(1, bottom).format = { font: font(), verticalAlignment: 'center', rowHeightPx: t.height }
  t.widths.forEach((w, i) => {
    ws.getCell(0, i).format.columnWidthPx = w
  })
  if (t.title) {
    area(1).format = {
      font: font(true, '#10283A', 16),
      rowHeightPx: 56,
      borders: { bottom: { style: 'medium', color: '#006857' } },
    }
    ws.getCell(0, 0).values = [[t.title]]
    area(2).format = { font: font(false, '#4A6070'), rowHeightPx: 26 }
    area(3).format.rowHeightPx = 6
    if (t.name === 'Écarts')
      ws.getCell(1, 0).values = [['Écart HT en valeur absolue. Consultez le sens avant de décider.']]
    if (t.name === 'Note de décision')
      ws.getCell(1, 0).values = [
        ['Un écart appelle une vérification. La décision et les modifications restent de votre ressort.'],
      ]
  }
  area(head).values = [t.headers]
  area(head).format = {
    font: font(true, '#FFFFFF'),
    verticalAlignment: 'center',
    horizontalAlignment: 'center',
    rowHeightPx: 40,
    fill: '#143448',
  }
  for (let i = head + 1; i <= bottom; i++) {
    const values = t.rows[i - head - 1] ?? Array(width).fill(null)
    area(i).values = [
      values.map((v, j) =>
        t.formats[String.fromCharCode(65 + j)] === 'date'
          ? Date.parse(v.split('/').reverse().join('-')) / 86400000 + 25569
          : typeof v === 'object'
            ? null
            : v,
      ),
    ]
    area(i).format.fill = (i - head) % 2 ? '#F0F6F4' : '#FFFFFF'
    area(i).format.wrapText = true
    for (const [j, v] of values.entries()) if (v?.formula) ws.getCell(i - 1, j).formulas = [[v.formula]]
  }
  for (const [col, code] of Object.entries(t.formats)) {
    ws.getRange(col.length > 1 ? col : col + (head + 1) + ':' + col + bottom).setNumberFormat(fmt[code])
  }
  if (summary) {
    ws.getRange('B5:B14').format = { font: font(true, '#006857', 13), horizontalAlignment: 'center' }
    for (const i of [7, 8, 11, 12, 13]) ws.getRange('B' + i).format.font = font(true, '#935000', 13)
  } else {
    ws.freezePanes.freezeRows(head)
    if (t.title) ws.getRange('A5:A' + bottom).format.horizontalAlignment = 'center'
  }
}
book.recalculate()
const errors = await book.inspect({
  kind: 'match',
  searchTerm: '#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',
  options: { useRegex: true, maxResults: 10 },
})
console.log(errors.ndjson)
await fs.mkdir('.cache', { recursive: true })
for (const t of data) {
  const range =
    t.name === 'Synthèse'
      ? 'A1:C14'
      : t.name === 'Préfacturation'
        ? 'A60:I65'
        : 'A1:' + String.fromCharCode(64 + Math.min(8, t.headers.length)) + Math.min(8, t.rows.length + 4)
  const inspect = await book.inspect({
    kind: 'table',
    range: t.name + '!' + range,
    include: 'values,formulas',
    tableMaxRows: 16,
    tableMaxCols: 8,
  })
  await fs.writeFile('.cache/' + t.name + '.ndjson', inspect.ndjson)
  const img = await book.render({ sheetName: t.name, range, format: 'png', scale: 1 })
  await fs.writeFile('.cache/' + t.name + '.png', new Uint8Array(await img.arrayBuffer()))
}
await (await SpreadsheetFile.exportXlsx(book)).save(file)
