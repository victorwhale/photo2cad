'use strict'
const el = (id) => document.getElementById(id)
const shot = el('shot'),
  plan = el('plan')
let french = navigator.language.toLowerCase().startsWith('fr')
const tr = (en, fr) => (french ? fr : en)
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const sub = (a, b) => a.map((v, i) => v - b[i])
const distance = (a, b) => Math.hypot(...sub(a, b))
const multiply = (p, w, h) => [p[0] * w, p[1] * h]
const points = (s) => s.map((p) => p.join(',')).join(' ')
const number = (n) =>
  Number(n.toFixed(2)).toLocaleString(french ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 })
const rectangle = rect([0, 0], [1, 1])

// Keep tentative clicks separate from committed geometry and export data.
let image,
  state,
  historyStack = [],
  future = [],
  frameDraft = null,
  start = null
let map,
  drawing,
  contours = [],
  cacheKey,
  nextLoad = 0
let zoom = 1,
  center = [0, 0],
  gesture = null
let lastUnit = 1
function translate() {
  document.documentElement.lang = french ? 'fr' : 'en'
  document
    .querySelectorAll('[data-en]')
    .forEach((n) => (n.textContent = french ? n.dataset.fr : n.dataset.en))
  el('lang').textContent = french ? 'EN' : 'FR'
  el('minus').setAttribute('aria-label', tr('Zoom out', 'Réduire'))
  el('plus').setAttribute('aria-label', tr('Zoom in', 'Agrandir'))
  el('fit').setAttribute('aria-label', tr('Reset zoom', 'Réinitialiser le zoom'))
  el('plan').setAttribute('aria-label', tr('Vector preview', 'Aperçu du dessin'))
  el('unit').setAttribute('aria-label', tr('Units', 'Unité'))
  el('detail').setAttribute('aria-label', tr('Detail', 'Détail'))
  if (image) render()
}
function inform(message, error = false) {
  el('guide').textContent = message
  el('instruction').classList.toggle('error', error)
}
function countLabel(value, singular, plural) {
  return value + ' ' + (value === 1 ? singular : plural)
}
function guide() {
  const choosing = frameDraft !== null
  el('reset').setAttribute('aria-pressed', String(choosing))
  el('add').setAttribute('aria-pressed', String(!choosing))
  for (const id of ['width', 'height', 'unit']) {
    el(id).disabled = choosing && state.corners.length > 0
  }
  const pending = !!(frameDraft?.length || start)
  el('undo').disabled = !pending && !historyStack.length
  el('redo').disabled = pending || !future.length
  el('cancel').hidden = !choosing && !start
  if (choosing) {
    const n = frameDraft.length + 1
    if (state.corners.length) {
      inform(
        tr(
          'New frame · ' + n + '/4. This replaces openings and measurements. Cancel to keep them.',
          'Nouveau cadre · ' +
            n +
            '/4. Il remplacera les ouvertures et les mesures. Abandonne pour les garder.',
        ),
      )
      return
    }
    inform(
      tr(
        'Mark the four corners of one rectangle, in any order. Point ' + n + ' of 4.',
        'Clique les quatre coins d’un même rectangle, dans l’ordre de ton choix. Point ' + n + ' sur 4.',
      ),
    )
  } else if (start) {
    inform(
      tr(
        'Click the opposite corner. Escape cancels this point.',
        'Clique le coin opposé. Échap annule ce point.',
      ),
    )
  } else {
    inform(
      tr(
        'Click two opposite corners to add an opening. Drag a handle to adjust it.',
        'Clique deux coins opposés pour ajouter une ouverture. Déplace les poignées pour la corriger.',
      ),
    )
  }
}
function sourceFrame(s) {
  return s.corners.length ? s.corners : rect([0, 0], [image.w, image.h])
}
function fit() {
  if (!image) return
  zoom = 1
  center = [image.w / 2, image.h / 2]
  viewport()
}
function viewport() {
  const { w, h } = image
  const screen = shot.getBoundingClientRect()
  const scale = Math.min(screen.width / w, screen.height / h) * zoom
  const vw = screen.width / scale,
    vh = screen.height / scale
  center = [
    vw >= w ? w / 2 : clamp(center[0], vw / 2, w - vw / 2),
    vh >= h ? h / 2 : clamp(center[1], vh / 2, h - vh / 2),
  ]
  shot.setAttribute('viewBox', [center[0] - vw / 2, center[1] - vh / 2, vw, vh].join(' '))
  el('fit').textContent = Math.round(zoom * 100) + '%'
  el('plus').disabled = zoom >= 8
  el('minus').disabled = zoom <= 1
  shot.classList.toggle('zoomed', zoom > 1)
  if (state) drawSource()
}
function magnify(factor, anchor = center) {
  if (!image) return
  const next = clamp(zoom * factor, 1, 8)
  center = center.map((v, i) => anchor[i] + ((v - anchor[i]) * zoom) / next)
  zoom = next
  viewport()
}
function drawSource() {
  const scale = Math.abs(shot.getScreenCTM().a)
  const radius = 5 / scale
  function path(s, close, color) {
    const tag = close ? 'polygon' : 'polyline'
    return (
      '<' +
      tag +
      ' points="' +
      points(s) +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="' +
      2 / scale +
      '"/>'
    )
  }
  function dot(p, type, index, color) {
    return (
      '<g data-index="' +
      index +
      '" data-type="' +
      type +
      '" transform="translate(' +
      p.join(' ') +
      ')">' +
      '<circle r="' +
      radius +
      '" fill="' +
      color +
      '" stroke="#123938" stroke-width="' +
      1.5 / scale +
      '"/>' +
      '<circle r="' +
      radius * 2.35 +
      '" fill="transparent"/></g>'
    )
  }
  const yellow = '#ffdc70',
    mint = '#84ffca'
  const outline = frameDraft ?? state.corners
  let markup = path(outline, outline.length === 4, yellow)
  if (!frameDraft) {
    state.shapes.forEach((s, i) => {
      const vertices = s.map(map.inverse)
      markup += path(vertices, true, mint)
      markup += dot(vertices[0], 'opening', i * 2, mint) + dot(vertices[2], 'opening', i * 2 + 1, mint)
    })
    if (start) markup += dot(map.inverse(start), 'start', 0, mint)
  }
  markup += outline.map((p, i) => dot(p, frameDraft ? 'draft' : 'frame', i, yellow)).join('')
  el('overlay').innerHTML = markup
}
function dimensions() {
  const unit = Number(el('unit').value)
  const w = dimension(el('width').value, unit),
    h = dimension(el('height').value, unit)
  if (w && h && state.corners.length) return { w, h, metric: true }
  const [a, b, c, d] = sourceFrame(state)
  return {
    w: Math.max(1, Math.round((distance(a, b) + distance(d, c)) / 2)),
    h: Math.max(1, Math.round((distance(a, d) + distance(b, c)) / 2)),
    metric: false,
  }
}
function rebuildContours() {
  if (!el('auto').checked || !image.pixels) return []
  const key = JSON.stringify([state.corners, el('detail').value])
  if (key !== cacheKey) {
    const input = sourceFrame(state).map((p) =>
      multiply(p, image.pixels.width / image.w, image.pixels.height / image.h),
    )
    const [a, b, c, d] = input
    contours = tracePlane(
      image.pixels,
      calibrate(input, 1, 1),
      (distance(a, b) + distance(c, d)) / (distance(b, c) + distance(a, d)),
      Number(el('detail').value),
    )
    cacheKey = key
  }
  return contours
}
function drawPlan() {
  if (!image) return
  const { w, h, metric } = dimensions()
  const unit = metric ? 'mm' : 'px'
  const shapes = state.shapes.map((s) => s.map((p) => multiply(p, w, h)))
  const lines = rebuildContours().map((line) => line.map((p) => multiply(p, w, h)))
  const frame = !!state.corners.length
  const offset = Math.max(w, h) / 10
  plan.setAttribute('viewBox', [-offset * 1.12, -offset, w + offset * 2.24, h + offset * 1.55].join(' '))
  const text = (x, y, n, angle = 0) =>
    '<text fill="#b9f4d8" x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    offset * 0.33 +
    '" text-anchor="middle" transform="rotate(' +
    angle +
    ' ' +
    x +
    ' ' +
    y +
    ')">' +
    number(n) +
    ' ' +
    unit +
    '</text>'
  const strokes = lines.map((line) => 'M' + vertexList(line)).join(' ')
  plan.innerHTML =
    '<path id="vectors" d="' +
    strokes +
    '" fill="none" stroke="#d3eaf5" stroke-width="' +
    offset / 68 +
    '" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<g fill="none" stroke="#a8f3d9" stroke-width="' +
    offset / 31 +
    '">' +
    paths(w, h, shapes)
      .map((s, i) => (i || frame ? '<polygon points="' + vertexList(s) + '"/>' : ''))
      .join('') +
    '</g>' +
    text(w / 2, -offset * 0.34, w) +
    text(-offset * 0.34, h / 2, h, -90) +
    shapes
      .map((s, i) => {
        const x = (s[0][0] + s[2][0]) / 2,
          y = (s[0][1] + s[2][1]) / 2
        return (
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="' +
          offset * 0.23 +
          '" fill="#0d534d"/><text x="' +
          x +
          '" y="' +
          y +
          '" fill="white" text-anchor="middle" dominant-baseline="central" font-size="' +
          offset * 0.28 +
          '">' +
          (i + 1) +
          '</text>'
        )
      })
      .join('')
  el('sizes').replaceChildren()
  shapes.forEach((s, i) => {
    const row = document.createElement('span'),
      del = document.createElement('button')
    row.className = 'measure'
    row.textContent =
      i + 1 + ' · ' + number(s[2][0] - s[0][0]) + ' × ' + number(s[2][1] - s[0][1]) + ' ' + unit
    del.textContent = '×'
    del.setAttribute('aria-label', tr('Remove opening ', 'Supprimer l’ouverture ') + (i + 1))
    del.onclick = () => commit({ ...state, shapes: state.shapes.filter((_, k) => k !== i) })
    row.append(del)
    el('sizes').append(row)
  })
  el('detail').disabled = !el('auto').checked
  el('count').textContent =
    countLabel(lines.length, 'contour', 'contours') +
    ' · ' +
    countLabel(shapes.length, tr('opening', 'ouverture'), tr('openings', 'ouvertures'))
  el('scale').textContent = number(w) + ' × ' + number(h) + ' ' + unit
  el('output').textContent = metric
    ? tr('Measured reference · mm', 'Référence mesurée · mm')
    : tr('Unscaled drawing · pixels', 'Dessin sans échelle · pixels')
  el('notice').textContent = metric
    ? tr('Opening sizes are estimates.', 'Les dimensions des ouvertures sont estimées.')
    : tr(
        'For a scale in mm, mark four corners and enter both measurements. DXF is currently unitless.',
        'Pour exporter en mm, place quatre coins et renseigne les deux mesures. Le DXF reste sans unité en attendant.',
      )
  if (frame && !metric) {
    el('notice').textContent = tr(
      'Enter a positive width and height for millimetres. DXF is currently unitless.',
      'Indique une largeur et une hauteur positives pour passer en millimètres. Le DXF reste sans unité.',
    )
  }
  drawing = lines.length || frame || shapes.length ? [w, h, shapes, lines, metric, frame] : null
  el('svg').disabled = el('dxf').disabled = !drawing
  el('pascal').disabled = !drawing || !metric
  el('pascal').title = metric
    ? ''
    : tr('Set four corners and two measurements first.', 'Place d’abord quatre coins et deux mesures.')
  if (!drawing && !el('auto').checked) {
    el('notice').textContent = tr(
      'Enable contours or draw an opening to export.',
      'Active les contours ou trace une ouverture pour exporter.',
    )
  } else if (!drawing)
    el('notice').textContent = tr(
      'No contours found. Increase detail or mark a rectangle.',
      'Aucun contour détecté. Augmente le détail ou délimite un rectangle.',
    )
}
function render() {
  if (!image) return
  map = calibrate(sourceFrame(state), 1, 1)
  drawSource()
  drawPlan()
  guide()
  el('credit').hidden = image.kind !== 'photo'
  el('photoExample').hidden = image.kind === 'photo'
  el('kind').textContent =
    image.kind === 'photo'
      ? tr('Amsterdam · Photo', 'Amsterdam · Photo')
      : image.kind === 'sample'
        ? tr('Illustrated sample', 'Exemple illustré')
        : tr('Local image', 'Photo locale')
}
// Reset dimensions only when a new reference replaces a completed one.
// Editing openings or nudging a corner should leave the current scale alone.
function snapshot(withScale) {
  return { state, unit: lastUnit, scale: withScale ? [el('width').value, el('height').value] : null }
}
function restore(from, to) {
  const entry = from.pop()
  to.push(snapshot(!!entry.scale))
  state = entry.state
  if (entry.scale) {
    el('width').value = entry.scale[0]
    el('height').value = entry.scale[1]
    lastUnit = entry.unit
    el('unit').value = String(lastUnit)
  }
  start = frameDraft = null
}
function commit(next, newFrame = false) {
  const resetScale = newFrame && state.corners.length > 0
  historyStack.push(snapshot(resetScale))
  if (resetScale) el('width').value = el('height').value = ''
  if (historyStack.length > 60) historyStack.shift()
  state = next
  start = frameDraft = null
  future = []
  render()
}
function undo() {
  if (start) start = null
  else if (frameDraft?.length) frameDraft.pop()
  else if (historyStack.length) {
    restore(historyStack, future)
  }
  render()
}
function redo() {
  if (!future.length) return
  restore(future, historyStack)
  render()
}
function cancel() {
  start = frameDraft = null
  render()
}
function frame(points) {
  const ordered = orderCorners(points)
  const smallest = Math.min(...ordered.map((p, i) => distance(p, ordered[(i + 1) % 4])))
  if (smallest < 2) throw Error('corners')
  calibrate(ordered, 1, 1)
  return ordered
}
function inFrame(p) {
  const q = map(p)
  for (let i = 0; i < 2; i++) {
    if (q[i] >= 0 && q[i] <= 1) continue
    const edge = q.slice()
    edge[i] = clamp(q[i], 0, 1)
    if (distance(map.inverse(edge), p) * Math.abs(shot.getScreenCTM().a) > 2) throw Error('outside')
    q[i] = edge[i]
  }
  return q
}
function addPoint(p) {
  if (p[0] < 0 || p[1] < 0 || p[0] > image.w || p[1] > image.h) return
  if (frameDraft) {
    if (frameDraft.some((a) => distance(a, p) * Math.abs(shot.getScreenCTM().a) < 3)) return
    const candidate = frameDraft.concat([p])
    if (candidate.length === 4) {
      let corners
      try {
        corners = frame(candidate)
      } catch {
        inform(
          tr(
            'Choose a fourth corner outside the triangle. Your previous drawing is kept.',
            'Place le quatrième coin hors du triangle. Ton dessin précédent est conservé.',
          ),
          true,
        )
        return
      }
      commit({ corners, shapes: [] }, true)
      return
    }
    frameDraft = candidate
  } else {
    let q
    try {
      q = inFrame(p)
    } catch {
      inform(tr('Pick a point inside the yellow outline.', 'Clique à l’intérieur du cadre jaune.'), true)
      return
    }
    if (start) {
      if (distance(p, map.inverse(start)) * Math.abs(shot.getScreenCTM().a) < 3) return
      try {
        const opening = rect(start, q, 0.0001)
        commit({ ...state, shapes: state.shapes.concat([opening]) })
      } catch {
        inform(
          tr(
            'Pick the opposite corner of a larger opening.',
            'Choisis le coin opposé d’une ouverture plus grande.',
          ),
          true,
        )
      }
      return
    }
    start = q
  }
  drawSource()
  guide()
}
function at(e) {
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(shot.getScreenCTM().inverse())
  return [pt.x, pt.y]
}
shot.addEventListener('pointerdown', (e) => {
  if (!image || !e.isPrimary || e.button !== 0) return
  const handle = e.target.closest('[data-index]')
  gesture = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    center,
    scale: Math.abs(shot.getScreenCTM().a),
    type: handle?.dataset.type,
    index: Number(handle?.dataset.index),
    before: state,
    previousDraft: frameDraft?.slice(),
    originalStart: start,
  }
  shot.setPointerCapture(e.pointerId)
})
function move(e) {
  const g = gesture
  if (!g || e.pointerId !== g.id) return
  const dx = e.clientX - g.x,
    dy = e.clientY - g.y
  if (!g.moved && Math.hypot(dx, dy) < 3) return
  g.moved = true
  if (!g.type) {
    if (zoom > 1) {
      center = [g.center[0] - dx / g.scale, g.center[1] - dy / g.scale]
      viewport()
    }
    return
  }
  const raw = at(e),
    p = [clamp(raw[0], 0, image.w), clamp(raw[1], 0, image.h)]
  try {
    if (g.type === 'draft') frameDraft[g.index] = p
    if (g.type === 'frame') {
      const corners = g.before.corners.slice()
      corners[g.index] = p
      if (corners.some((v, i) => distance(v, corners[(i + 1) % 4]) < 2)) return
      const next = calibrate(corners, 1, 1)
      // Stay attached to the photographed features when the reference moves.
      const prev = calibrate(g.before.corners, 1, 1)
      const convert = (v) => next(prev.inverse(v)).map((n) => clamp(n, 0, 1))
      const shapes = g.before.shapes.map((s) => rect(convert(s[0]), convert(s[2]), 0.0001))
      state = { corners, shapes }
      map = next
      if (g.originalStart) start = convert(g.originalStart)
    }
    if (g.type === 'opening') {
      const i = Math.floor(g.index / 2),
        other = g.before.shapes[i][g.index % 2 ? 0 : 2]
      const shapes = g.before.shapes.slice()
      shapes[i] = rect(inFrame(p), other, 0.0001)
      state = { ...state, shapes }
    }
    if (g.type === 'start') start = inFrame(p)
    drawSource()
  } catch {
    /* Keep the last valid handle position while dragging. */
  }
}
shot.addEventListener('pointermove', move)
shot.addEventListener('pointerup', (e) => {
  const g = gesture
  if (!g || e.pointerId !== g.id) return
  move(e)
  gesture = null
  if (g.moved) {
    if (state !== g.before) {
      const next = state
      state = g.before
      commit(next)
    } else if (g.type) render()
    return
  }
  if (!g.type) addPoint(at(e))
})
shot.addEventListener('pointercancel', () => {
  if (!gesture) return
  state = gesture.before
  frameDraft = gesture.previousDraft ?? null
  start = gesture.originalStart
  center = gesture.center
  gesture = null
  render()
  viewport()
})
shot.addEventListener(
  'wheel',
  (e) => {
    if (!image || (!e.ctrlKey && !e.metaKey)) return
    e.preventDefault()
    magnify(e.deltaY < 0 ? 1.25 : 0.8, at(e))
  },
  { passive: false },
)
el('plus').onclick = () => magnify(1.5)
el('minus').onclick = () => magnify(1 / 1.5)
el('fit').onclick = fit
el('sample').onclick = () => load('shop.svg', 'sample')
el('photoExample').onclick = () => load('amsterdam.jpg', 'photo')
el('lang').onclick = () => {
  french = !french
  translate()
}
el('undo').onclick = undo
el('redo').onclick = redo
el('cancel').onclick = cancel
el('reset').onclick = () => {
  frameDraft = []
  start = null
  render()
}
el('add').onclick = cancel
el('auto').onchange = el('detail').onchange = drawPlan
el('width').oninput = el('height').oninput = drawPlan
el('unit').onchange = () => {
  const unit = Number(el('unit').value)
  for (const id of ['width', 'height']) {
    const value = dimension(el(id).value, lastUnit)
    if (value) el(id).value = String(value / unit)
  }
  lastUnit = unit
  drawPlan()
}
document.addEventListener('keydown', (e) => {
  if (!image || ['INPUT', 'SELECT'].includes(e.target.tagName)) return
  if (e.key === 'Escape') cancel()
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
  }
})
new ResizeObserver(() => {
  if (image) viewport()
}).observe(el('source'))
async function load(url, kind) {
  const seq = ++nextLoad
  const img = new Image()
  img.src = url
  const sample = kind === 'sample'
  let pixels = null
  try {
    await img.decode()
    if (seq !== nextLoad) {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url)
      return
    }
    if (!sample) {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight))
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    }
  } catch {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url)
    if (seq !== nextLoad) return
    if (kind === 'photo') return load('shop.svg', 'sample')
    inform(
      tr(
        'This image could not be decoded. Try a JPEG, PNG or WebP.',
        'Image illisible. Essaie un fichier JPEG, PNG ou WebP.',
      ),
      true,
    )
    return
  }
  if (image?.url.startsWith('blob:')) URL.revokeObjectURL(image.url)
  image = { url, kind, w: img.naturalWidth, h: img.naturalHeight, pixels }
  el('image').setAttribute('href', url)
  el('image').setAttribute('width', image.w)
  el('image').setAttribute('height', image.h)
  el('unit').value = '1'
  lastUnit = 1
  el('width').value = sample ? '7200' : ''
  el('height').value = sample ? '4200' : ''
  el('auto').disabled = sample
  el('auto').checked = !sample
  cacheKey = null
  start = null
  gesture = null
  historyStack = []
  future = []
  frameDraft = sample ? null : []
  const toPhoto = ([x, y]) => [88 + x, 106 + y - x / 12]
  state = sample
    ? {
        corners: rect([0, 0], [720, 420]).map(toPhoto),
        shapes: [
          [44, 122, 278, 356],
          [315, 122, 443, 420],
          [479, 122, 695, 356],
        ].map(([x, y, u, v]) => rect([x / 720, y / 420], [u / 720, v / 420])),
      }
    : { corners: [], shapes: [] }
  map = calibrate(sourceFrame(state), 1, 1)
  fit()
  render()
}
function upload(file) {
  if (!file) return
  if (
    !/^image\/(jpeg|png|webp|heic|heif|avif|bmp|gif)$/i.test(file.type) &&
    (file.type || !/[.](png|jpe?g|webp|heic|heif|avif|bmp|gif)$/i.test(file.name))
  ) {
    inform(
      tr(
        'Select a raster photo, such as a JPEG or PNG.',
        'Sélectionne une image, par exemple un fichier JPEG ou PNG.',
      ),
      true,
    )
    return
  }
  load(URL.createObjectURL(file), 'local')
}
el('upload').onclick = () => el('file').click()
el('file').onchange = (e) => {
  upload(e.target.files[0])
  e.target.value = ''
}
document.addEventListener('dragover', (e) => e.preventDefault())
document.addEventListener('drop', (e) => {
  e.preventDefault()
  upload(e.dataTransfer.files[0])
})
document.addEventListener('paste', (e) => {
  if (e.clipboardData.files.length) upload(e.clipboardData.files[0])
})
const formats = {
  svg: { make: svg, type: 'image/svg+xml', name: 'facade-{unit}.svg' },
  dxf: { make: dxf, type: 'application/dxf', name: 'facade-{unit}.dxf' },
  pascal: { make: pascal, type: 'application/json', name: 'facade-pascal.json' },
}
for (const [kind, { make, type, name }] of Object.entries(formats)) {
  el(kind).onclick = () => {
    if (!drawing) return
    const a = document.createElement('a')
    a.download = name.replace('{unit}', drawing[4] ? 'mm' : 'px')
    a.href = URL.createObjectURL(new Blob([make(...drawing)], { type }))
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
}
translate()
load('amsterdam.jpg', 'photo')
