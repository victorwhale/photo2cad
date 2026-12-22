const test = require('node:test')
const assert = require('node:assert/strict')
const { rect, pascal } = require('../docs/geometry.js')

const scene = (shapes) => JSON.parse(pascal(7200, 4200, shapes))
const window = rect([440, 1220], [2780, 3560])
const door = rect([3150, 1220], [4430, 4200])

test('the measured frame becomes a wall in metres', () => {
  const { nodes, rootNodeIds } = scene([])
  assert.deepEqual(rootNodeIds, ['site_facade'])
  const wall = nodes.wall_facade
  assert.deepEqual([wall.start, wall.end, wall.height], [[0, 0], [7.2, 0], 4.2])
  assert.deepEqual(wall.children, [])
})
test('an opening above the ground becomes a window centred on its rectangle', () => {
  const { nodes } = scene([window])
  assert.deepEqual(nodes.wall_facade.children, ['window_1'])
  const { type, position, width, height, wallId } = nodes.window_1
  assert.deepEqual([type, position, width, height], ['window', [1.61, 1.81, 0], 2.34, 2.34])
  assert.equal(wallId, 'wall_facade')
})
test('an opening that reaches the ground becomes a door standing on it', () => {
  const { nodes } = scene([window, door])
  assert.deepEqual(nodes.wall_facade.children, ['window_1', 'door_2'])
  const { type, position, width, height } = nodes.door_2
  assert.deepEqual([type, position, width, height], ['door', [3.79, 1.49, 0], 1.28, 2.98])
})
test('a click slightly above the ground still gives a door', () => {
  const { nodes } = scene([rect([3150, 1220], [4430, 4130])])
  assert.deepEqual([nodes.door_1.position[1], nodes.door_1.height], [1.49, 2.98])
})
test('every child names its parent and exists', () => {
  const { nodes } = scene([window, door])
  for (const node of Object.values(nodes))
    for (const id of node.children ?? []) assert.equal(nodes[id].parentId, node.id)
})
