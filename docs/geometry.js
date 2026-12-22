/* Four corners on one plane determine the eight coefficients of a homography. */
function calibrate(corners, w, h) {
  if (corners.length !== 4 || ![w, h].every((n) => Number.isFinite(n) && n > 0 && n <= 1e7))
    throw Error('Enter two positive distances in millimetres.')
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [0, 1, 2].map((n) => corners[(i + n) % 4])
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < 1e-6)
      throw Error('Choose a convex rectangle clockwise, starting at top left.')
  }
  const dest = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ]
  const eq = corners.flatMap(([x, y], i) => {
    const [u, v] = dest[i]
    return [
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v],
    ]
  })
  for (let n = 0; n < 8; n++) {
    let best = n
    for (let i = n + 1; i < 8; i++) if (Math.abs(eq[i][n]) > Math.abs(eq[best][n])) best = i
    const a = eq[best][n]
    if (Math.abs(a) < 1e-10) throw Error('Reference too narrow. Pick four distinct corners.')
    ;[eq[n], eq[best]] = [eq[best], eq[n]]
    eq[n] = eq[n].map((x) => x / a)
    for (let i = 0; i < 8; i++) {
      if (i === n) continue
      const factor = eq[i][n]
      eq[i] = eq[i].map((x, j) => x - eq[n][j] * factor)
    }
  }
  const [a, b, c, d, e, f, g, k] = eq.map((row) => row[8])
  function toPlan([x, y]) {
    const z = g * x + k * y + 1
    if (Math.abs(z) < 1e-9) throw Error('Point lies on perspective horizon.')
    const result = [(a * x + b * y + c) / z, (d * x + e * y + f) / z]
    if (!result.every(Number.isFinite)) throw Error('Invalid point.')
    return result
  }
  // The adjugate maps the drawing back onto the source plane.
  toPlan.inverse = ([u, v]) => {
    const z = (d * k - e * g) * u + (b * g - a * k) * v + (a * e - b * d)
    if (!Number.isFinite(z) || z === 0) throw Error('Unstable projection')
    return [
      ((e - f * k) * u + (c * k - b) * v + (b * f - c * e)) / z,
      ((f * g - d) * u + (a - c * g) * v + (c * d - a * f)) / z,
    ]
  }
  return toPlan
}

function rect([x, y], [u, v], minimum = 0.01) {
  const x0 = Math.min(x, u),
    y0 = Math.min(y, v),
    x1 = Math.max(x, u),
    y1 = Math.max(y, v)
  if (x1 - x0 < minimum || y1 - y0 < minimum) throw Error('Choose opposite corners of a larger opening.')
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ]
}
const fmt = (n) => Number(n.toFixed(3))
function paths(w, h, shapes) {
  return [rect([0, 0], [w, h]), ...shapes]
}

// Upright facade. Sort around the centroid, then select the upper edge.
function orderCorners(points) {
  if (points.length !== 4 || !points.every((p) => p.length === 2 && p.every(Number.isFinite)))
    throw Error('corners')
  const [x, y] = [0, 1].map((i) => points.reduce((s, p) => s + p[i], 0) / 4)
  const angle = ([a, b]) => Math.atan2(b - y, a - x)
  const ring = points.slice().sort((a, b) => angle(a) - angle(b))
  let top = 0
  for (let i = 1; i < 4; i++) {
    if (ring[i][1] + ring[(i + 1) % 4][1] < ring[top][1] + ring[(top + 1) % 4][1]) top = i
  }
  const ordered = ring.slice(top).concat(ring.slice(0, top))
  for (let i = 0; i < 4; i++) {
    const [[a, b], [c, d], [e, f]] = [0, 1, 2].map((j) => ordered[(i + j) % 4])
    if ((c - a) * (f - d) - (d - b) * (e - c) <= 0) throw Error('corners')
  }
  return ordered
}

function dimension(text, unit = 1) {
  const clean = String(text).trim().replace(',', '.')
  const n = Number(clean) * unit
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean) && n >= 0.01 && n <= 1e7 ? fmt(n) : null
}

function vertexList(line) {
  return line.map(([x, y]) => fmt(x) + ',' + fmt(y)).join(' ')
}
function svg(w, h, shapes, lines = [], metric = true, frame = true) {
  const unit = metric ? 'mm' : 'px'
  const outline = paths(w, h, shapes).map((s, i) =>
    i || frame
      ? '<polygon id="' + (i ? 'opening-' + i : 'reference') + '" points="' + vertexList(s) + '"/>'
      : '',
  )
  const traces = lines.map((line) => '<polyline points="' + vertexList(line) + '"/>')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    unit +
    '" height="' +
    h +
    unit +
    '" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '">\n' +
    '<g fill="none" stroke="#173356" stroke-linejoin="round" stroke-width="' +
    Math.max(0.001, Math.min(w, h) / 600) +
    '">\n' +
    '<g id="contours" stroke-width="' +
    Math.max(0.001, Math.max(w, h) / 1600) +
    '">' +
    traces.join('\n') +
    '</g>\n' +
    outline.join('\n') +
    '\n</g></svg>'
  )
}

function dxf(w, h, shapes, lines = [], metric = true, frame = true) {
  const pairs = [
    0,
    'SECTION',
    2,
    'HEADER',
    9,
    '$ACADVER',
    1,
    'AC1015',
    9,
    '$INSUNITS',
    70,
    metric ? 4 : 0,
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'ENTITIES',
  ]
  function polyline(s, layer, closed) {
    pairs.push(
      0,
      'LWPOLYLINE',
      100,
      'AcDbEntity',
      8,
      layer,
      100,
      'AcDbPolyline',
      90,
      s.length,
      70,
      closed ? 1 : 0,
    )
    for (const [x, y] of s) pairs.push(10, fmt(x), 20, fmt(h - y))
  }
  if (frame) polyline(rect([0, 0], [w, h]), 'REFERENCE', true)
  for (const s of shapes) polyline(s, 'OPENINGS', true)
  for (const s of lines) polyline(s, 'CONTOURS', false)
  return [...pairs, 0, 'ENDSEC', 0, 'EOF', ''].join('\r\n')
}

/* A scene for the Pascal editor: one wall in metres, seen from its exterior side. */
const GROUND_TOLERANCE = 0.02
function pascal(w, h, shapes) {
  const metres = (n) => fmt(n / 1000)
  const node = (id, type, parentId, rest) => ({
    object: 'node',
    id,
    type,
    parentId,
    visible: true,
    metadata: {},
    ...rest,
  })
  const openings = shapes.map(([[x0, y0], , [x1, y1]], i) => {
    // An opening that reaches the ground is a door, any other one a window.
    const door = h - y1 <= h * GROUND_TOLERANCE
    const bottom = door ? h : y1
    const type = door ? 'door' : 'window'
    return node(type + '_' + (i + 1), type, 'wall_facade', {
      wallId: 'wall_facade',
      position: [metres((x0 + x1) / 2), metres(h - (y0 + bottom) / 2), 0],
      width: metres(x1 - x0),
      height: metres(bottom - y0),
    })
  })
  const nodes = [
    node('site_facade', 'site', null, { children: ['building_facade'] }),
    node('building_facade', 'building', 'site_facade', { children: ['level_facade'] }),
    node('level_facade', 'level', 'building_facade', {
      children: ['wall_facade'],
      level: 0,
      height: metres(h),
    }),
    node('wall_facade', 'wall', 'level_facade', {
      children: openings.map((opening) => opening.id),
      start: [0, 0],
      end: [metres(w), 0],
      height: metres(h),
      frontSide: 'exterior',
      backSide: 'interior',
    }),
    ...openings,
  ]
  return JSON.stringify(
    { nodes: Object.fromEntries(nodes.map((n) => [n.id, n])), rootNodeIds: ['site_facade'] },
    null,
    2,
  )
}
if (typeof module !== 'undefined')
  module.exports = { calibrate, rect, svg, dxf, pascal, dimension, orderCorners }
