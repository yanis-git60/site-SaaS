const $ = (s, el = document) => el.querySelector(s)
const all = (s, el = document) => Array.from(el.querySelectorAll(s))
const icon = (id) => '<svg class="icon" aria-hidden="true"><use href="#i-' + id + '"/></svg>'
const event = (name) => document.dispatchEvent(new CustomEvent('controle:' + name))
const announce = (txt) => ($('#live').textContent = txt)
const media = matchMedia('(max-width: 760px)')
const main = data.cases.find((d) => d.kind === 'quantity')
const find = (n) => data.cases.find((d) => d.number === n)
const euro = (v) =>
  v == null
    ? 'À confirmer'
    : (v / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
const original = (d) => find(d.number)
const review = (d) => d.kind !== 'ok'
const state = {
  view: 'control',
  number: main.number,
  hero: 'quantity',
  filter: 'all',
  search: '',
  corrected: false,
  flags: {},
  sheet: 0,
  source: 'supplier',
  detail: false,
}
const current = (d) => (state.corrected && d.number === main.number ? data.simulation.case : d)
const chosen = () => current(find(state.number))
const rows = () =>
  data.cases.map(current).sort((a, b) => Number(review(original(b))) - Number(review(original(a))))
const counts = () => (state.corrected ? data.simulation.counts : data.counts)
const views = {
  source: ['copy', 'Fichiers source'],
  control: ['compare', 'Contrôle'],
  report: ['table', 'Rapport Excel'],
}
const tabNames = ['Synthèse', 'Écarts', 'Rejets', 'Détail', 'Note de décision']
const status = (d) => state.flags[d.number] || ''
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
const role = (a, b) => ' aria-pressed="' + (a === b) + '"'
const work = $('#workspace')

function hero() {
  const show = state.corrected && state.hero === 'quantity' ? 'simulation' : state.hero
  for (const el of all('[data-example]')) el.setAttribute('aria-pressed', el.dataset.example === state.hero)
  for (const el of all('[data-preview]')) el.hidden = el.dataset.preview !== show
}
function pick(n) {
  state.number = n
  const kind = find(n).kind
  if (['quantity', 'duplicate', 'prorata'].includes(kind)) state.hero = kind
  hero()
}
function exam(n, mobile = true) {
  pick(n)
  state.detail = mobile
  state.view = 'control'
  state.search = ''
  state.filter = 'all'
  event('examen')
  draw()
}
function reset() {
  Object.assign(state, { flags: {}, corrected: false, sheet: 0, source: 'supplier' })
  all('.verdict').forEach((el) => (el.open = false))
  exam(main.number, false)
  announce('Essai réinitialisé. Les fichiers d’origine sont inchangés.')
}
function metrics(c) {
  return `<div class="metrics" aria-label="Résultats du contrôle">
    <span><b>${c.total}</b> dossiers</span><span>${icon('ok')}<b>${c.ok}</b> conformes</span>
    <span>${icon('alert')}<b>${c.review}</b> à vérifier</span>
    <button data-reject><b>${c.rejected}</b> rejet hors dossiers</button></div>`
}
function draw() {
  const tab = Object.entries(views)
    .map(([v, [ic, title]]) => `<button data-view="${v}"${role(v, state.view)}>${icon(ic)}${title}</button>`)
    .join('')
  work.innerHTML = `<div class="work-tabs"><div role="group" aria-label="Vues de la démonstration">${tab}</div><span>Novembre 2026 · Données fictives</span></div>
    ${state.corrected ? '<p class="sim-note">Simulation active sur ' + main.ref + '. Les fichiers téléchargés restent inchangés. <button data-sim>Annuler la simulation</button></p>' : ''}
    <div class="view"></div>`
  if (state.view === 'control') control()
  if (state.view === 'source') sourceView()
  if (state.view === 'report') reportView()
}
function control() {
  $('.view').innerHTML =
    metrics(counts()) +
    `<div class="desk ${state.detail ? 'detail-open' : ''}">
    <div class="browser">
      <div class="fields">
        <div class="search">${icon('search')}<input type="search" aria-label="Rechercher un dossier" placeholder="Réf., compte, offre…" id="search" autocomplete="off"></div>
        <select id="filter" aria-label="Filtrer les dossiers">
          <option value="all">Tous les dossiers</option><option value="review">À vérifier</option>
          <option value="ok">Conformes</option><option value="later">À revoir</option><option value="done">Vérifiés dans la démo</option>
        </select>
      </div>
      <span class="sr" id="aide">Parcourez les dossiers avec les flèches haut et bas. Appuyez sur Entrée pour examiner un dossier.</span><div class="records" aria-label="Dossiers" aria-describedby="aide" role="group"></div>
    </div>
    <article id="detail" aria-label="Dossier sélectionné" tabindex="-1"></article>
  </div>`
  $('#search').value = state.search
  $('#filter').value = state.filter
  $('#filter').onchange = (e) => {
    state.filter = e.target.value
    list(true)
  }
  $('#search').oninput = (e) => {
    state.search = e.target.value
    list(true)
  }
  list(false)
}
function list(selectFirst) {
  const q = normalize(state.search)
  const found = rows().filter((d) => {
    const f = state.filter
    return (
      (f === 'all' || (f === 'review' && review(d)) || (f === 'ok' && !review(d)) || f === status(d)) &&
      normalize(
        [
          d.ref,
          d.offer,
          d.account,
          d.label,
          d.number,
          ...d.sales.map((r) => r.id),
          ...d.supplier.map((r) => r.id),
        ].join(' '),
      ).includes(q)
    )
  })
  const box = $('.records')
  if (!found.length) {
    box.innerHTML =
      '<div class="empty">Aucun dossier ne correspond.<button class="text-link" data-clear>Effacer la recherche et les filtres</button></div>'
    $('#detail').innerHTML = '<p class="empty">Essayez une autre référence ou affichez tous les dossiers.</p>'
    announce('Aucun dossier trouvé.')
    return
  }
  if (selectFirst || !found.some((d) => d.number === state.number)) pick(found[0].number)
  box.innerHTML = found
    .map(
      (
        d,
      ) => `<button data-case="${d.number}" tabindex="${state.number === d.number ? 0 : -1}"${role(d.number, state.number)}>
    ${icon(review(d) ? 'alert' : 'ok')}<span><b>${d.label}</b><span><code>${d.ref}</code> · ${d.account}</span>
    ${status(d) ? '<small>' + (status(d) === 'later' ? 'À revoir' : 'Vérifié dans la démo') + '</small>' : ''}</span>${icon('down')}</button>`,
    )
    .join('')
  detail()
  const active = $('[data-case][aria-pressed=true]')
  if (active && box.clientHeight) {
    if (selectFirst) box.scrollTop = 0
    else if (
      active.offsetTop < box.scrollTop ||
      active.offsetTop + active.offsetHeight > box.scrollTop + box.clientHeight
    )
      box.scrollTop = active.offsetTop
  }
  if (selectFirst) announce(found.length + ' résultat(s). ' + chosen().label)
}
function detail() {
  const d = chosen()
  const sides = [
    ['supplier', 'Fournisseur'],
    ['sales', 'Préfacturation'],
  ]
  const values = sides
    .flatMap(([key, label]) =>
      d[key].length
        ? d[key].map(
            (r) =>
              `<div class="line"><div><b>${label}</b> <span>· L${r.line} · <code>${r.id}</code></span><small>${r.start} – ${r.end}</small></div>
     <b>${r.qty} <small>lic.</small></b><span>${euro(r.amount)} HT</span></div>`,
          )
        : `<div class="line"><b>${label}</b><span class="missing">Aucune ligne trouvée</span></div>`,
    )
    .join('')
  const sim =
    d.number === main.number
      ? `<button class="simulate" data-sim>${icon(state.corrected ? 'reset' : 'pen')}${state.corrected ? 'Annuler la correction' : 'Simuler une correction'}</button>`
      : ''
  $('#detail').innerHTML = `
    <button class="subtle back" data-back>${icon('down')}Tous les dossiers</button>
    <div class="case-head"><div><h3>${d.kind === 'ok' ? 'Contrôle des licences' : d.label}</h3><p><code>${d.ref}</code> · ${d.account} · ${d.offer}</p></div>
    <span class="state ${review(d) ? 'warn' : ''}">${icon(review(d) ? 'alert' : 'ok')}${d.status}</span></div>
    <div class="lines">${values}</div>
    <div class="reason">
      <h4>Règle appliquée</h4><p>${d.rule}</p>
      <div class="calculation"><b>${d.formula}</b>${d.delta ? '<span>' + (d.delta > 0 ? 'Exposition théorique' : 'Excédent potentiel') + ' de ' + euro(Math.abs(d.delta)) + ' HT</span>' : ''}</div>
      <p>${d.reason}</p><p class="ask">${d.question}</p>
    </div>
    <div class="decisions">${sim}
      <label class="sr" for="decision">Statut de la revue</label><select id="decision"><option value="">Marquer le dossier…</option><option value="later">À revoir</option><option value="done">Vérifié dans la démo</option></select>
    </div>`
  $('#decision').value = status(d)
  $('#decision').onchange = (e) => {
    state.flags[d.number] = e.target.value
    if (['done', 'later'].includes(state.filter)) state.filter = $('#filter').value = 'all'
    list(false)
    $('#decision').focus({ preventScroll: true })
    announce('Statut de la démo mis à jour pour ' + d.ref)
  }
}
function sourceView() {
  const side = state.source
  const raw = [
    ...data.cases.flatMap((d) => d[side].map((r) => ({ ...r, number: d.number }))),
    ...data.rejects.filter((r) => r.side === side),
  ].sort((a, b) => a.line - b.line)
  const prefs = side === 'sales'
  const headers = prefs
    ? ['Ligne', 'Code client', 'Contrat', 'Service', 'Mois facturé', 'Début', 'Fin', 'Qté prévue', 'Total HT']
    : [
        'N° opération',
        'Compte final',
        'Réf. abonnement',
        'Produit',
        'Période',
        'Du',
        'Au',
        'Licences actives',
        'Coût total HT',
      ]
  const content = raw.map((r) => [
    r.line,
    r.id,
    r.account,
    r.ref || 'Rejet · sans réf.',
    r.offer,
    r.month,
    r.start,
    r.end,
    r.qty,
    euro(r.amount),
  ])
  $('.view').innerHTML =
    `<div class="inside"><div class="file-tabs" role="group" aria-label="Choisir le fichier">
    <button data-side="supplier"${role(side, 'supplier')}>Fournisseur · ${data.counts.supplier}</button>
    <button data-side="sales"${role(side, 'sales')}>Préfacturation · ${data.counts.sales}</button></div>
    <h3>${data.files[prefs ? 1 : 0]}</h3>
    <p>Export initial · ${prefs ? 'Classeur Excel' : 'CSV UTF-8 séparé par des points-virgules'} · Sélectionnez une référence pour ouvrir le contrôle.</p>
    ${table(['N°', ...headers], content, raw, 3)}<button class="text-link" data-view="control">Retour au contrôle</button></div>`
  const selected = $('.data-table .selected')
  if (selected)
    $('.data-table').scrollTop = selected.offsetTop - (matchMedia('(max-width: 900px)').matches ? 0 : 106)
}
function table(headers, lines, raw = [], link = 0) {
  return `<button class="table-shortcut text-link" data-view="control">Retour au contrôle sans parcourir le tableau</button>
 <div tabindex="0" role="region" aria-label="Tableau défilant" class="data-table ${headers.length > 2 ? 'stacked' : 'summary-table'}"><table>
    <thead><tr>${headers.map((h) => '<th>' + h + '</th>').join('')}</tr></thead>
    <tbody>${lines
      .map(
        (l, i) =>
          `<tr class="${raw[i]?.number === state.number ? 'selected' : ''}">${l
            .map(
              (v, j) =>
                '<td data-label="' +
                headers[j] +
                '" class="' +
                (typeof v === 'number' || String(v).endsWith('€') ? 'numeric' : '') +
                '">' +
                (j === link && raw[i]?.number
                  ? '<button class="text-link" data-open="' +
                    raw[i].number +
                    '">' +
                    v +
                    (raw[i].file
                      ? '<span class="sr"> · ' + raw[i].file + ', ligne ' + raw[i].line + '</span>'
                      : '') +
                    '</button>'
                  : v) +
                '</td>',
            )
            .join('')}</tr>`,
      )
      .join('')}</tbody></table></div>`
}
function reportView() {
  const c = data.counts,
    alerts = data.cases.filter(review),
    sheet = state.sheet
  const text = [
    'Les montants des deux sens sont présentés séparément.',
    'Les deux lignes d’un doublon restent réunies dans le même dossier.',
    'Ces lignes n’ont pas assez d’informations pour être rapprochées.',
    'Les lignes retenues dans chaque dossier, avec leur origine.',
    'Les questions à trancher avant de modifier la facturation.',
  ]
  const lines = rows().flatMap((d) =>
    [...original(d).supplier, ...original(d).sales].map((r) => ({ ...r, number: d.number })),
  )
  const content = [
    () =>
      table(
        ['Périmètre', 'Résultat'],
        [
          ['Dossiers contrôlés', c.total],
          ['Conformes', c.ok],
          ['À vérifier', c.review],
          ['Rejets hors dossiers', c.rejected],
          ...alerts
            .filter((d) => d.delta)
            .map((d) => [
              d.delta > 0 ? 'Exposition théorique HT' : 'Excédent potentiel HT',
              euro(Math.abs(d.delta)),
            ]),
          ['Montants à confirmer', alerts.filter((d) => d.delta === null).length],
        ],
      ),
    () =>
      table(
        ['Abonnement', 'Motif', 'Sens', 'Écart HT'],
        alerts.map((d) => [d.ref, d.label, d.direction, euro(d.delta == null ? null : Math.abs(d.delta))]),
        alerts,
      ),
    () =>
      table(
        ['Source', 'Ligne', 'Compte', 'Motif', 'Suite à donner'],
        data.rejects.map((r) => [r.file, r.line, r.account, r.reason, r.question]),
      ),
    () =>
      table(
        ['Abonnement', 'Source', 'Ligne', 'Identifiant', 'Qté', 'Total HT'],
        lines.map((r) => [r.ref, r.file, r.line, r.id, r.qty, euro(r.amount)]),
        lines,
      ),
    () =>
      table(
        ['Abonnement', 'Point à trancher', 'Question au responsable'],
        alerts.map((d) => [d.ref, d.label, d.question]),
        alerts,
      ),
  ][sheet]()
  $('.view').innerHTML =
    `<div class="inside report"><div class="file-tabs" role="group" aria-label="Onglets du classeur">
    ${tabNames.map((name, i) => `<button data-sheet="${i}"${role(i, sheet)}>${name}</button>`).join('')}</div>
    <h3>${tabNames[sheet]}</h3><p>Aperçu du classeur initial · ${text[sheet]}</p>${content}
    <button class="text-link" data-view="control">Retour au contrôle</button></div>`
}
function focusCase() {
  const target = media.matches ? $('#detail') : $('[data-case][aria-pressed=true]')
  target?.focus({ preventScroll: true })
  if (media.matches) $('#detail').scrollIntoView()
}
function back() {
  state.detail = false
  $('.desk')?.classList.remove('detail-open')
  const active = $('[data-case][aria-pressed=true]')
  active?.focus({ preventScroll: true })
  const box = $('.records')
  if (active && box) box.scrollTop = active.offsetTop
  $('.browser')?.scrollIntoView()
}
work.addEventListener('keydown', (e) => {
  if (!e.target.matches('[data-case]')) return
  const buttons = all('[data-case]')
  const index = buttons.indexOf(e.target)
  const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 }[e.key]
  if (next == null) return
  e.preventDefault()
  const target = buttons[next]
  if (!target) return
  if (media.matches) target.focus()
  else {
    target.click()
    $('[data-case][aria-pressed=true]').scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
})
work.addEventListener('click', (e) => {
  const btn = e.target.closest('button')
  if (!btn) return
  const a = btn.dataset
  if ('case' in a) {
    pick(+a.case)
    state.detail = true
    $('.desk').classList.add('detail-open')
    list(false)
    focusCase()
    event('examen')
    announce(chosen().label + ' · ' + chosen().ref)
  } else if ('sim' in a) {
    const here = btn.closest('#detail')
    state.corrected = !state.corrected
    if (here && (state.filter === 'review' || state.filter === 'ok')) state.filter = 'all'
    hero()
    draw()
    if (here) {
      const target = $('#detail [data-sim]')
      target?.focus({ preventScroll: true })
      if (media.matches) $('.metrics').scrollIntoView()
      else if (target && target.getBoundingClientRect().bottom > innerHeight)
        target.scrollIntoView({ block: 'end' })
    } else {
      $('.work-tabs [aria-pressed=true]').focus({ preventScroll: true })
      work.scrollIntoView()
    }
    announce(
      (state.corrected ? 'Correction simulée' : 'Simulation annulée') +
        ' · ' +
        counts().ok +
        ' conformes · ' +
        counts().review +
        ' à vérifier',
    )
  } else if ('back' in a) back()
  else if ('clear' in a) {
    state.search = ''
    state.filter = 'all'
    draw()
    $('#search').focus()
  } else if ('open' in a) {
    exam(+a.open)
    focusCase()
    if (!media.matches) work.scrollIntoView()
  } else if ('view' in a || 'reject' in a) {
    if ('reject' in a) state.sheet = 2
    state.view = a.view || 'report'
    draw()
    $('.work-tabs [data-view][aria-pressed=true]').focus({ preventScroll: true })
    if (work.getBoundingClientRect().top < 60) work.scrollIntoView()
  } else if ('sheet' in a) {
    state.sheet = +a.sheet
    reportView()
    $('[data-sheet][aria-pressed=true]').focus({ preventScroll: true })
  } else if ('side' in a) {
    state.source = a.side
    sourceView()
    $('[data-side][aria-pressed=true]').focus({ preventScroll: true })
  }
})
all('[data-example]').forEach(
  (btn) =>
    (btn.onclick = () => {
      const opened = $('[data-preview]:not([hidden]) details').open
      exam(data.cases.find((d) => d.kind === btn.dataset.example).number)
      const visible = $('[data-preview]:not([hidden]) details')
      visible.open = opened
      announce(
        visible.closest('.example').querySelector('.mark-note').innerText +
          ' · ' +
          visible.querySelector('summary').innerText,
      )
    }),
)
$('#reset').onclick = reset
all('a[href="#demo"]').forEach((el) =>
  el.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    event('ouverture')
    if (el.id === 'explore' || el.dataset.show) {
      e.preventDefault()
      if (el.id === 'explore') state.corrected = false
      exam(+el.dataset.show || main.number)
      if (location.hash !== '#demo') history.pushState(null, '', '#demo')
      $('#detail').focus({ preventScroll: true })
      ;(media.matches ? $('#detail') : work).scrollIntoView()
    } else $('#titre-demo').focus({ preventScroll: true })
  }),
)
$('#see-sheets').onclick = () => {
  state.view = 'report'
  draw()
  $('.work-tabs [aria-pressed=true]').focus({ preventScroll: true })
  work.scrollIntoView()
}
all('a[download]').forEach((el) => el.addEventListener('click', () => event('telechargement')))
const menu = $('#menu')
function toggle(open) {
  menu.setAttribute('aria-expanded', open)
  menu.innerHTML = icon(open ? 'close' : 'menu')
  $('#nav').classList.toggle('open', open)
}
menu.onclick = () => {
  toggle(menu.getAttribute('aria-expanded') !== 'true')
  if ($('#nav').classList.contains('open')) $('#nav a').focus()
}
document.addEventListener('click', (e) => {
  if (!e.composedPath().includes(menu) && menu.getAttribute('aria-expanded') === 'true') toggle(false)
})
document.addEventListener('focusin', (e) => {
  if (!$('#entete').contains(e.target) && menu.getAttribute('aria-expanded') === 'true') toggle(false)
})
document.addEventListener('keydown', (e) => {
  if (
    e.key === 'Tab' &&
    !e.shiftKey &&
    document.activeElement === menu &&
    $('#nav').classList.contains('open')
  )
    toggle(false)
  if (e.key !== 'Escape' || $('dialog[open]')) return
  if ($('#nav').classList.contains('open')) {
    toggle(false)
    menu.focus()
  } else if (media.matches && $('.detail-open') && work.contains(document.activeElement)) back()
  else if (document.activeElement.closest('details[open]')) {
    const box = document.activeElement.closest('details')
    box.open = false
    $('summary', box).focus()
  }
})
all('[data-modal]').forEach((el) => (el.onclick = () => $('#' + el.dataset.modal).showModal()))
all('dialog').forEach((d) => {
  $('.dismiss', d).onclick = () => d.close()
  d.addEventListener('click', (e) => {
    if (e.target !== d) return
    const r = d.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close()
  })
})
const draft = $('#draft'),
  feedback = $('#copied')
function edit() {
  feedback.textContent = 'Aucun message n’a été envoyé.'
  if ($('#mail'))
    $('#mail').href =
      'mailto:' +
      $('#mail').dataset.address +
      '?subject=' +
      encodeURIComponent('Démo de 15 minutes · Contrôle de facturation') +
      '&body=' +
      encodeURIComponent(draft.value)
}
draft.oninput = edit
$('#request').onsubmit = (e) => {
  e.preventDefault()
  $('#prepare').click()
}
let lastInputs = null
$('#prepare').onclick = () => {
  const tools = $('#tools').value.trim(),
    problem = $('#difficulty').value.trim()
  const more = [tools ? 'Je travaille avec ' + tools + '.' : '', problem ? problem : '']
    .filter(Boolean)
    .join('\n')
  const source = JSON.stringify([tools, problem])
  if (source !== lastInputs) {
    lastInputs = source
    draft.value =
      'Bonjour ' +
      $('#request').dataset.firstname +
      ',\n\nJe souhaite voir une démonstration de 15 minutes du contrôle de facturation sur des données fictives.\n\n' +
      (more ? more + '\n\n' : '') +
      'Quelles sont vos disponibilités ?\n\nMerci et à bientôt.'
  }
  edit()
  $('#message').showModal()
  draft.style.height = 'auto'
  draft.style.height = Math.min(draft.scrollHeight + 3, innerHeight * 0.42) + 'px'
  draft.scrollTop = 0
  event('preparation')
}
$('#copy').onclick = async () => {
  if (!draft.value.trim()) {
    feedback.textContent = 'Rédigez un message avant de le copier. Aucun envoi effectué.'
    return
  }
  try {
    await navigator.clipboard.writeText(draft.value)
    feedback.textContent = 'Message copié. Aucun message n’a été envoyé.'
  } catch {
    draft.focus()
    draft.select()
    feedback.textContent =
      'Texte sélectionné. Copiez-le avec ⌘ C, Ctrl C ou le menu Copier de votre appareil. Aucun envoi effectué.'
  }
}
draw()
