const test = require('node:test')
const assert = require('node:assert/strict')
const { calibrate, orderCorners, rect, dimension, svg, dxf } = require('../docs/geometry.js')
const { tracePlane, simplify } = require('../docs/trace.js')

const reference = [
  [14, 3],
  [155, 23],
  [168, 146],
  [12, 180],
]
function permutations(points) {
  if (!points.length) return [[]]
  return points.flatMap((p, i) => permutations(points.filter((_, j) => i !== j)).map((rest) => [p, ...rest]))
}

test('all 24 click orders give the same upright reference', () => {
  const cases = permutations(reference)
  assert.equal(cases.length, 24)
  for (const clicks of cases) assert.deepEqual(orderCorners(clicks), reference)
})
test('duplicate, interior and collinear corners are refused', () => {
  for (const last of [
    [0, 0],
    [8, 2],
    [5, 0],
  ]) {
    assert.throws(() => orderCorners([[0, 0], [10, 0], [10, 10], last]))
  }
})
test('inverse projection keeps edits on the source plane', () => {
  const project = calibrate(reference, 1, 1)
  for (const target of [
    [0, 0],
    [1, 1],
    [0.537, 0.863],
    [0.1, 0.4],
    [1, 0],
  ]) {
    const result = project(project.inverse(target))
    assert.ok(Math.hypot(...result.map((v, i) => v - target[i])) < 1e-10)
  }
})
test('dimensions accept local decimal separators and reject incomplete input', () => {
  assert.equal(dimension(' 4,2 ', 1000), 4200)
  assert.equal(dimension('420.0', 10), 4200)
  assert.equal(dimension('.32', 1000), 320)
  for (const value of ['', '0', '-1', '1,2.3', '2e4', '3,', 'Infinity', '10mm', '0x10']) {
    assert.equal(dimension(value), null)
  }
})
test('simplification preserves sharp corners and both ends', () => {
  assert.deepEqual(
    simplify(
      [
        [0, 0],
        [2, 0.1],
        [4, 0],
        [4, 4],
      ],
      0.25,
    ),
    [
      [0, 0],
      [4, 0],
      [4, 4],
    ],
  )
})

function image(hasWindow) {
  const width = 180,
    height = 120
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  if (hasWindow)
    for (let y = 30; y < 90; y++)
      for (let x = 45; x < 135; x++) {
        const i = 4 * (y * width + x)
        data.fill(0, i, i + 3)
      }
  return { width, height, data }
}
const whole = calibrate(rect([0, 0], [180, 120]), 1, 1)
test('flat and cropped-out areas do not add spurious contours', () => {
  assert.deepEqual(tracePlane(image(false), whole, 1.5, 2), [])
  const crop = calibrate(rect([50, 32], [130, 85]), 1, 1)
  assert.deepEqual(tracePlane(image(true), crop, 1.5, 2), [])
})
test('a dark rectangle yields lines at the four expected extents for every preset', () => {
  for (const detail of [0, 1, 2]) {
    const lines = tracePlane(image(true), whole, 1.5, detail)
    assert.ok(lines.length > 0)
    assert.ok(lines.every((line) => line.length >= 2))
    for (const axis of [0, 1]) {
      const coords = lines.flat().map((p) => p[axis])
      assert.ok(Math.abs(Math.min(...coords) - 0.25) < 0.005)
      assert.ok(Math.abs(Math.max(...coords) - 0.75) < 0.005)
    }
  }
})
test('uncalibrated export contains only traced paths and no fabricated scale', () => {
  const args = [
    100,
    80,
    [],
    [
      [
        [2, 3],
        [40, 50],
      ],
    ],
    false,
    false,
  ]
  const xml = svg(...args)
  assert.match(xml, /width="100px" height="80px"/)
  assert.doesNotMatch(xml, /<polygon/)
  assert.match(xml, /<polyline points="2,3 40,50"/)
  const file = dxf(...args)
  assert.match(file, /\$INSUNITS\r\n70\r\n0/)
  assert.doesNotMatch(file, /REFERENCE|OPENINGS/)
  assert.match(file, /CONTOURS[\s\S]*70\r\n0\r\n10\r\n2\r\n20\r\n77/)
})
test('calibrated DXF keeps open contours distinct from closed manual figures', () => {
  const file = dxf(
    500,
    200,
    [rect([10, 5], [90, 30])],
    [
      [
        [0, 2],
        [38, 54],
      ],
    ],
  )
  assert.match(file, /\$INSUNITS\r\n70\r\n4/)
  assert.equal(file.match(/LWPOLYLINE/g).length, 3)
  assert.match(file, /REFERENCE[\s\S]*OPENINGS[\s\S]*CONTOURS/)
})
