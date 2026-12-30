;(() => {
  'use strict'
  const $ = (s) => document.querySelector(s)
  const all = (s) => [...document.querySelectorAll(s)]
  const money = (n) =>
    n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 })
  const num = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
  const labels = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']
  const needs = { clean: 'Nettoyage de fichiers', bill: 'Contrôle de facturation', dash: 'Tableau de bord' }
  const table = (heads, rows) =>
    '<div class="tablewrap" tabindex="0" role="region" aria-label="Tableau de données"><table><thead><tr>' +
    heads.map((h) => '<th scope="col">' + h + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map((r) => '<tr>' + r.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>'
  function download(name, rows) {
    const text = rows
      .map((row) => row.map((x) => '"' + String(x ?? '').replaceAll('"', '""') + '"').join(';'))
      .join('\r\n')
    const link = document.createElement('a'),
      url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }))
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const vendors = ['Atelier Noroît', 'Maison Ardoise', 'Comptoir du Lin', 'Studio Sienne']
  const source = Array.from({ length: 200 }, (_, i) => {
    const supplier = vendors[i % 4],
      day = String((i % 28) + 1).padStart(2, '0'),
      cost = (815 + i * 31) / 100
    return {
      ref: i % 37 === 12 ? '' : 'BC-' + String(i + 401),
      vendor:
        i % 17 === 2
          ? 'Comptoir Lin'
          : i % 21 === 16
            ? ''
            : i % 3 === 0
              ? '  ' + supplier.toUpperCase() + '  '
              : supplier,
      date: i % 2 ? '2026-11-' + day : day + '/11/2026',
      price: i % 3 === 0 ? cost.toFixed(2).replace('.', ',') + ' €' : cost.toFixed(2),
    }
  }).flatMap((r, i) => (i % 20 === 0 ? [r, { ...r }] : [r]))
  const decisions = new Map()
  function cleaned() {
    const seen = new Set()
    return source.map((r, i) => {
      const flags = [],
        match = vendors.find((v) => v.toLowerCase() === r.vendor.trim().toLowerCase())
      const uncertain = r.vendor === 'Comptoir Lin',
        decision = decisions.get(i)
      const vendor = match || (uncertain && decision === 'oui' ? 'Comptoir du Lin' : r.vendor.trim())
      const date = r.date.includes('/') ? r.date.split('/').reverse().join('-') : r.date
      const price = Number(r.price.replace(' €', '').replace(',', '.')).toFixed(2)
      const key = JSON.stringify([r.ref, vendor, date, price]),
        duplicate = !!r.ref && !!vendor && seen.has(key)
      seen.add(key)
      if (duplicate) flags.push('Doublon')
      if (!vendor || !r.ref) flags.push('Incomplet')
      if (uncertain) flags.push(decision === 'oui' ? 'Accepté' : decision === 'non' ? 'Refusé' : 'À arbitrer')
      if (r.vendor !== vendor || r.date !== date || r.price !== price) flags.push('Format')
      return { i, r, ref: r.ref, vendor, date, price, flags, duplicate, uncertain }
    })
  }
  let ran = false,
    page = 0,
    mode = 'original',
    filter = 'Toutes'
  const cell = (v) => v || '—'
  function renderClean() {
    const records = cleaned(),
      selected = records.filter(
        (x) => (mode !== 'nettoyé' || !x.duplicate) && (filter === 'Toutes' || x.flags.includes(filter)),
      )
    const pages = Math.max(1, Math.ceil(selected.length / 8))
    page = Math.min(page, pages - 1)
    const compare = mode === 'comparé',
      orig = mode === 'original'
    const visible = selected.slice(page * 8, page * 8 + 8)
    const headers = compare
      ? ['Ligne', 'Champ', 'Avant', 'Après', 'Contrôle']
      : ['Ligne', 'Référence', 'Fournisseur', 'Date', 'Prix (€)', 'Contrôle']
    const review = (x) =>
      x.uncertain && ran
        ? '<div class="decision"><span>Regrouper sous « Comptoir du Lin » ?</span>' +
          ['oui', 'non']
            .map(
              (v) =>
                '<button aria-pressed="' +
                (decisions.get(x.i) === v) +
                '" data-vote="' +
                v +
                '" data-row="' +
                x.i +
                '">' +
                (v === 'oui' ? 'Accepter' : 'Refuser') +
                '</button>',
            )
            .join('') +
          '</div>'
        : ''
    const rows = visible.flatMap((x) => {
      const note = (x.flags.join(' · ') || 'Conforme') + review(x)
      if (compare) {
        const fields = [
          ['Fournisseur', 'vendor'],
          ['Date', 'date'],
          ['Prix', 'price'],
        ].filter(([, k]) => x.r[k] !== x[k] || (k === 'vendor' && x.uncertain))
        const [label, key] = fields[0] || ['Référence', 'ref']
        return [
          [x.i + 2, label, cell(x.r[key]), x.duplicate ? 'Ligne retirée' : cell(x[key]), note],
          ...fields.slice(1).map(([l, k]) => [x.i + 2, l, cell(x.r[k]), cell(x[k]), '']),
        ]
      }
      const v = orig ? x.r : x
      return [[x.i + 2, cell(v.ref), cell(v.vendor), v.date, v.price, note]]
    })
    $('#clean').innerHTML =
      '<div class="tooltitle"><div><h3>Le fichier fournisseurs</h3><p>Novembre 2026 · ' +
      records.length +
      ' lignes de commandes à rapprocher</p></div><button class="btn" id="run-clean">' +
      (ran ? 'Recommencer' : 'Lancer le nettoyage') +
      '</button></div><div class="controls"><label>Vue<select id="clean-mode"><option value="original">Original</option><option value="nettoyé" ' +
      (!ran ? 'disabled' : '') +
      '>Nettoyé</option><option value="comparé" ' +
      (!ran ? 'disabled' : '') +
      '>Avant / après</option></select></label><label>Filtrer les lignes<select id="anomaly">' +
      ['Toutes', 'Format', 'Doublon', 'Incomplet', 'À arbitrer', 'Accepté', 'Refusé']
        .map((f) => '<option>' + f + '</option>')
        .join('') +
      '</select></label></div><p class="resultline">' +
      (ran
        ? records.filter((x) => !x.duplicate).length +
          ' lignes conservées · ' +
          records.filter((x) => x.duplicate).length +
          ' doublons retirés · ' +
          records.filter((x) => x.flags.includes('À arbitrer')).length +
          ' décisions ouvertes'
        : 'Les rapprochements ambigus vous sont soumis. Les références manquantes restent à vérifier.') +
      '</p>' +
      table(headers, rows) +
      (selected.length ? '' : '<p>Aucune ligne pour ce filtre.</p>') +
      '<div class="paginate"><button id="prev" ' +
      (!page ? 'disabled' : '') +
      '>Précédent</button><span>Page ' +
      (page + 1) +
      ' / ' +
      pages +
      '</span><button id="next" ' +
      (page + 1 === pages ? 'disabled' : '') +
      '>Suivant</button></div><button id="export-clean" class="text-link" ' +
      (!ran ? 'disabled' : '') +
      '>Télécharger le CSV nettoyé</button>'
    $('#clean-mode').value = mode
    $('#anomaly').value = filter
    $('#run-clean').onclick = () => {
      ran = !ran
      decisions.clear()
      mode = ran ? 'nettoyé' : 'original'
      filter = 'Toutes'
      page = 0
      updateClean('#run-clean')
    }
    $('#anomaly').onchange = (e) => {
      filter = e.target.value
      page = 0
      updateClean('#anomaly')
    }
    $('#clean-mode').onchange = (e) => {
      mode = e.target.value
      page = 0
      updateClean('#clean-mode')
    }
    $('#prev').onclick = () => {
      page--
      updateClean('#next')
    }
    $('#next').onclick = () => {
      page++
      updateClean('#prev')
    }
    all('[data-vote]').forEach(
      (b) =>
        (b.onclick = () => {
          decisions.set(+b.dataset.row, b.dataset.vote)
          updateClean('#anomaly')
        }),
    )
    $('#export-clean').onclick = () =>
      download('commandes-nettoyees.csv', [
        ['Référence', 'Fournisseur', 'Date', 'Prix EUR', 'Vérification'],
        ...cleaned()
          .filter((x) => !x.duplicate)
          .map((x) => [x.ref, x.vendor, x.date, x.price.replace('.', ','), x.flags.join(' · ')]),
      ])
  }
  function updateClean(focus) {
    renderClean()
    $(focus).focus({ preventScroll: true })
  }
  const catalogue = [
    ['Carnet A5', 'Papeterie', 1250, 520, 18],
    ['Bloc quadrillé', 'Papeterie', 680, 210, 28],
    ['Lampe de bureau', 'Bureau', 7400, 3980, 8],
    ['Pot à crayons', 'Bureau', 1350, 640, 12],
    ['Sac en lin', 'Textile', 2850, 1450, 16],
    ['Trousse toile', 'Textile', 1590, 720, 14],
  ]
  // One product per order in this sample. Receipts and sales both update stock.
  const ledger = [],
    inventory = catalogue.map((_, i) => 45 + i * 5)
  for (let month = 0; month < 24; month++)
    for (const [p, item] of catalogue.entries()) {
      const opening = inventory[p],
        count = 7 + ((month * 3 + p * 5) % 9) + Math.floor(month / 6)
      const orders = Array.from({ length: count }, (_, i) => ({ qty: 1 + ((i + p + month) % 3) }))
      const units = orders.reduce((s, o) => s + o.qty, 0)
      const receipts = Math.max(0, units + ((month * 7 + p * 13) % 51) + 4 - opening)
      inventory[p] += receipts - units
      ledger.push({
        month,
        p,
        orders,
        units,
        revenue: (units * item[2]) / 100,
        margin: (units * (item[2] - item[3])) / 100,
        opening,
        receipts,
        stock: inventory[p],
      })
    }
  let start = 12,
    end = 23,
    category = 'Toutes',
    product = 'Tous',
    measure = 'revenue'
  const total = (rows, key) => rows.reduce((s, r) => s + (key === 'count' ? r.orders.length : r[key]), 0)
  const selection = (a, b) =>
    ledger.filter(
      (r) =>
        r.month >= a &&
        r.month <= b &&
        (category === 'Toutes' || catalogue[r.p][1] === category) &&
        (product === 'Tous' || catalogue[r.p][0] === product),
    )
  const sum = (rs) => {
    const count = total(rs, 'count'),
      rev = total(rs, 'revenue')
    return [rev, count, total(rs, 'margin'), count ? rev / count : 0]
  }
  const opts = (arr) => arr.map((x) => '<option>' + x + '</option>').join('')
  function dashboard() {
    const rows = selection(start, end),
      period = end - start + 1,
      previous = selection(start - period, start - 1)
    const summary = sum(rows),
      prior = sum(previous),
      ticks = Array.from({ length: period }, (_, i) => start + i)
    const values = ticks.map((m) =>
        total(
          rows.filter((r) => r.month === m),
          measure,
        ),
      ),
      max = Math.max(...values, 1)
    const ranking = catalogue
      .map((item, p) => ({ item, rows: rows.filter((r) => r.p === p) }))
      .filter((x) => x.rows.length)
      .sort((a, b) => total(b.rows, 'units') - total(a.rows, 'units'))
    const dataRows = ranking.map((x) => [
      x.item[0],
      total(x.rows, 'units'),
      money(total(x.rows, 'revenue')),
      x.rows.at(-1).stock,
      (x.rows.at(-1).stock <= x.item[4] ? 'Réapprovisionner' : 'Disponible') + ' · seuil ' + x.item[4],
    ])
    const reportNumber = (value) =>
      value.toLocaleString('fr-FR', { maximumFractionDigits: 2, useGrouping: false })
    const monthly = ticks.map((m) => [
      labels[m % 12],
      ...sum(rows.filter((r) => r.month === m)).map(reportNumber),
    ])
    const monthlyHeaders = ['Mois', 'CA HT (€)', 'Commandes', 'Marge brute (€)', 'Panier moyen (€)']
    const barWidth = 463 / period
    const scale = [0, 0.5, 1]
      .map((fraction) => {
        const y = 99 - fraction * 85
        const value = num(Math.round(max * fraction)) + (measure === 'count' ? '' : ' €')
        return `<g aria-hidden="true"><line x1="62" y1="${y}" x2="526" y2="${y}" stroke="#d6ddcd"/><text x="55" y="${y + 3}" text-anchor="end">${value}</text></g>`
      })
      .join('')
    $('#dash').innerHTML =
      '<div class="tooltitle"><div><h3>Le carnet de ventes</h3><p>Maison Tesselle · Commerce fictif · Exercice 2026</p></div><button id="reset-dash" class="subtle">Réinitialiser</button></div><div class="controls">' +
      [
        ['Du mois', 'from', labels],
        ['Au mois', 'to', labels],
        ['Catégorie', 'category', ['Toutes', ...new Set(catalogue.map((x) => x[1]))]],
        [
          'Produit',
          'product',
          ['Tous', ...catalogue.filter((x) => category === 'Toutes' || x[1] === category).map((x) => x[0])],
        ],
      ]
        .map(
          ([l, id, items]) => '<label>' + l + '<select id="' + id + '">' + opts(items) + '</select></label>',
        )
        .join('') +
      '</div><div class="kpis">' +
      ['Chiffre d’affaires HT', 'Commandes', 'Marge brute', 'Panier moyen HT']
        .map(
          (l, i) =>
            '<div><small>' +
            l +
            '</small><strong>' +
            (i === 1 ? num(summary[i]) : money(summary[i])) +
            '</strong><span>Préc. ' +
            (i === 1 ? num(prior[i]) : money(prior[i])) +
            '</span></div>',
        )
        .join('') +
      '</div><p class="caption">Comparaison avec les ' +
      period +
      ' mois précédents, de ' +
      labels[(start - period) % 12] +
      ' ' +
      (start - period < 12 ? 2025 : 2026) +
      ' à ' +
      labels[(start - 1) % 12] +
      ' ' +
      (start - 1 < 12 ? 2025 : 2026) +
      '.</p><div class="charthead"><h4>Évolution mensuelle</h4><label>Indicateur<select id="measure"><option value="revenue">Chiffre d’affaires HT</option><option value="margin">Marge brute</option><option value="count">Commandes</option></select></label></div><svg class="barchart" viewBox="0 0 530 125" role="group" aria-label="Évolution mensuelle, sélectionnez une barre">' +
      scale +
      ticks
        .map((m, i) => {
          const h = (values[i] / max) * 85,
            x = 62 + i * barWidth,
            v =
              labels[m % 12] +
              ' · ' +
              (measure === 'count' ? num(values[i]) + ' commandes' : money(values[i]))
          return (
            '<g tabindex="0" role="button" aria-label="' +
            v +
            '" data-point="' +
            v +
            '"><rect x="' +
            (x + 2) +
            '" y="' +
            (99 - h) +
            '" width="' +
            barWidth * 0.65 +
            '" height="' +
            h +
            '"/><text x="' +
            (x + 2) +
            '" y="117">' +
            labels[m % 12] +
            '</text></g>'
          )
        })
        .join('') +
      '</svg><p id="chart-value" role="status">Sélectionnez un mois pour lire sa valeur.</p><details class="monthlist"><summary>Lire les chiffres mois par mois</summary>' +
      table(monthlyHeaders, monthly) +
      '</details><h4>Ventes et stock à fin ' +
      labels[end % 12].toLowerCase() +
      '</h4>' +
      table(['Produit', 'Unités vendues', 'CA HT', 'Stock final', 'Seuil de stock'], dataRows) +
      '<button class="text-link" id="report">Télécharger le rapport CSV</button>'
    $('#from').selectedIndex = start - 12
    $('#to').selectedIndex = end - 12
    $('#category').value = category
    $('#product').value = product
    $('#measure').value = measure
    function refresh(id) {
      dashboard()
      $(id).focus({ preventScroll: true })
    }
    $('#from').onchange = (e) => {
      start = e.target.selectedIndex + 12
      end = Math.max(end, start)
      refresh('#from')
    }
    $('#to').onchange = (e) => {
      end = e.target.selectedIndex + 12
      start = Math.min(start, end)
      refresh('#to')
    }
    $('#category').onchange = (e) => {
      category = e.target.value
      product = 'Tous'
      refresh('#category')
    }
    $('#product').onchange = (e) => {
      product = e.target.value
      refresh('#product')
    }
    $('#measure').onchange = (e) => {
      measure = e.target.value
      refresh('#measure')
    }
    all('[data-point]').forEach((g) => {
      const show = () => ($('#chart-value').textContent = g.dataset.point)
      g.onfocus = g.onclick = g.onmouseenter = show
      g.onkeydown = (e) => {
        if (['Enter', ' '].includes(e.key)) {
          e.preventDefault()
          show()
        }
      }
    })
    $('#reset-dash').onclick = () => {
      start = 12
      end = 23
      category = 'Toutes'
      product = 'Tous'
      measure = 'revenue'
      refresh('#reset-dash')
    }
    $('#report').onclick = () =>
      download('rapport-ventes-2026.csv', [
        ['Période 2026', labels[start % 12], labels[end % 12]],
        ['Catégorie', category, 'Produit', product],
        ['Indicateur', 'Actuel', 'Précédent'],
        ...['CA HT', 'Commandes', 'Marge brute', 'Panier moyen HT'].map((k, i) => [
          k,
          reportNumber(summary[i]),
          reportNumber(prior[i]),
        ]),
        [],
        monthlyHeaders,
        ...monthly,
        [],
        ['Produit', 'Unités', 'CA HT', 'Stock', 'Alerte'],
        ...dataRows,
      ])
  }
  let lab = 'clean'
  function selectLab(key) {
    lab = key
    all('[data-lab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lab === key)))
    all('[data-panel]').forEach((panel) => (panel.hidden = panel.dataset.panel !== key))
  }
  all('[data-lab]').forEach((b) => (b.onclick = () => selectLab(b.dataset.lab)))
  $('#similar').onclick = () => ($('#need').value = needs[lab])
  all('[data-need]').forEach((a) => (a.onclick = () => ($('#need').value = a.dataset.need)))
  function scene(key) {
    const cleanedRow = cleaned()[0],
      november = selectionForScene()
    const scenarios = {
      clean: {
        file: 'Commandes fournisseurs',
        stamp: 'Novembre 2026',
        before: [
          ['BC-401', 'ATELIER NOROÎT'],
          ['BC-401', 'ATELIER NOROÎT'],
        ],
        after: [[cleanedRow.ref, cleanedRow.vendor]],
        heads: ['Référence', 'Fournisseur'],
        note: 'Une commande, une seule ligne.',
        link: 'Nettoyer le fichier',
      },
      bill: {
        file: 'Contrôle de facturation',
        stamp: 'Novembre 2026',
        before: [
          ['Achat · AB-00481', '12 licences'],
          ['Préfacturation', '10 licences'],
        ],
        after: [
          ['Écart de quantité', '2 licences'],
          ['À examiner', '37,00 € HT'],
        ],
        heads: ['Source', 'Valeur'],
        note: 'Deux licences à vérifier.',
        link: 'Examiner les écarts',
      },
      dash: {
        file: 'Rapport de ventes',
        stamp: 'Novembre 2026',
        before: [
          ['Ventes du mois', total(november, 'count') + ' commandes'],
          ['Catalogue', '6 produits'],
        ],
        after: [
          ['CA hors taxes', money(total(november, 'revenue'))],
          ['Marge brute', money(total(november, 'margin'))],
        ],
        heads: ['Rubrique', 'Valeur'],
        note: 'Le mois tient sur une feuille.',
        link: 'Ouvrir le tableau de bord',
      },
    }
    const x = scenarios[key]
    $('#scene').innerHTML =
      '<div class="paper-head"><h2>' +
      x.file +
      '</h2><span>' +
      x.stamp +
      '</span></div><div class="folio"><small>01 / Export brut</small>' +
      table(x.heads, x.before) +
      '<small>02 / Après traitement</small>' +
      table(x.heads, x.after) +
      '</div><p class="inknote">' +
      x.note +
      '</p><div class="scenefoot"><span>Exemple fictif</span><a class="text-link" href="#demo" id="scene-link">' +
      x.link +
      ' ↓</a></div>'
    $('#scene-link').onclick = () => selectLab(key)
    all('[data-scene]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === key)))
  }
  function selectionForScene() {
    return ledger.filter((r) => r.month === 22)
  }
  all('[data-scene]').forEach((b) => (b.onclick = () => scene(b.dataset.scene)))
  const inputs = [
    ['Minutes par fois', 'minutes', 30, 1440],
    ['Personnes', 'people', 1, 1000],
    ['Part automatisable (%)', 'share', 50, 100],
    ['Coût horaire (€), facultatif', 'hourly', '', 10000],
  ]
  $('#calculator').innerHTML =
    '<div class="controls">' +
    inputs
      .map(
        ([l, id, v, max]) =>
          '<label>' +
          l +
          '<input type="number" step="1" min="' +
          (id === 'people' ? 1 : 0) +
          '" max="' +
          max +
          '" id="' +
          id +
          '" value="' +
          v +
          '"></label>',
      )
      .join('') +
    '<label>Fréquence<select id="freq"><option value="52">Chaque semaine</option><option value="12">Chaque mois</option><option value="220">Chaque jour travaillé</option></select></label></div><p id="estimate" role="status"></p><small>Hypothèses annuelles : 52 semaines, 12 mois ou 220 jours travaillés. La part automatisable est votre estimation.</small>'
  function estimate() {
    const vals = inputs.map(([, id]) => Number($('#' + id).value))
    if (inputs.some(([, id]) => !$('#' + id).checkValidity() || (id !== 'hourly' && !$('#' + id).value))) {
      $('#estimate').textContent = 'Vérifiez les valeurs saisies.'
      return
    }
    const [min, people, share, rate] = vals,
      year = (min * people * Number($('#freq').value)) / 60,
      gain = (year * share) / 100
    $('#estimate').textContent =
      num(year / 12) +
      ' h/mois, soit ' +
      num(year) +
      ' h/an actuellement. Gain théorique : ' +
      num(gain) +
      ' h/an' +
      (rate ? ' · ' + money(gain * rate) + ' par an' : '') +
      '.'
  }
  $('#calculator').oninput = estimate
  $('#copy-address').onclick = async () => {
    const email = $('#contact .contact-email').textContent
    try {
      await navigator.clipboard.writeText(email)
      $('#copy-feedback').textContent = 'Adresse copiée.'
    } catch {
      $('#copy-feedback').textContent = 'Sélectionnez l’adresse ci-dessus pour la copier.'
    }
  }
  const form = $('#request'),
    status = $('#form-status')
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (form.getAttribute('aria-busy') === 'true') return
    if (!form.nom.value.trim() || !form.description.value.trim()) {
      status.textContent = 'Indiquez votre nom et décrivez votre besoin.'
      return
    }
    if (location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname)) {
      status.textContent =
        'Aperçu local : aucun envoi. Utilisez l’adresse e-mail indiquée pour contacter Yanis.'
      return
    }
    if (form.hasAttribute('data-netlify')) {
      status.textContent =
        'Le formulaire est en attente d’activation. Vous pouvez écrire à Yanis avec le lien e-mail.'
      return
    }
    form.setAttribute('aria-busy', 'true')
    form.querySelector('[type=submit]').disabled = true
    status.textContent = 'Envoi en cours…'
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(new FormData(form)),
        signal: AbortSignal.timeout(20000),
      })
      const body = await response.text()
      if (!response.ok || !body.includes('data-form-return="demande"')) throw Error()
      form.reset()
      status.textContent = 'Votre demande a été reçue. Merci pour votre message.'
    } catch {
      status.textContent =
        'Réception non confirmée. Votre texte est conservé. Réessayez ou écrivez directement à Yanis.'
    } finally {
      form.removeAttribute('aria-busy')
      form.querySelector('[type=submit]').disabled = false
    }
  }
  scene('clean')
  renderClean()
  dashboard()
  estimate()
})()
