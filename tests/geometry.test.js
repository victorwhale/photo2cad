const test=require('node:test')
const assert=require('node:assert/strict')
const {calibrate,rect,svg,dxf}=require('../docs/geometry.js')
const source=[[75,30],[350,75],[400,400],[15,350]]
const map=calibrate(source,5000,3500)
test('measured corners map to real dimensions',()=>{
  const target=rect([0,0],[5000,3500])
  source.forEach((p,i)=>map(p).forEach((value,j)=>assert.ok(Math.abs(value-target[i][j])<1e-6)))
})
test('diagonal intersection rectifies to centre under perspective',()=>{
  const f=calibrate([[0,0],[200,0],[150,100],[50,100]],800,400)
  const [x,y]=f([100,200/3])
  assert.ok(Math.abs(x-400)<1e-6 && Math.abs(y-200)<1e-6)
})
test('invalid input fails closed',()=>{
  assert.throws(()=>calibrate(source,0,2))
  assert.throws(()=>calibrate(source,Infinity,2))
  assert.throws(()=>calibrate([...source].reverse(),40,2))
  assert.throws(()=>calibrate([source[0],source[0],source[2],source[3]],1,1))
  assert.throws(()=>rect([5,2],[5,4]))
})
const opening=rect([1400,800],[400,50])
test('SVG exports editable geometry in mm',()=>{
  const file=svg(5000,3500,[opening])
  assert.match(file,/width="5000mm"/)
  assert.match(file,/id="opening-1" points="400,50 1400,50 1400,800 400,800"/)
})
test('DXF flips Y and closes both polylines',()=>{
  const file=dxf(5000,3500,[opening])
  assert.match(file,/\$INSUNITS\r\n70\r\n4/)
  assert.equal(file.split('LWPOLYLINE').length,3)
  assert.match(file,/OPENINGS[\s\S]*70\r\n1\r\n10\r\n400\r\n20\r\n3450/)
  assert.ok(file.endsWith('EOF\r\n'))
})
