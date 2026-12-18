/* Four corners on one plane determine the eight coefficients of a homography. */
function calibrate(corners, w, h) {
  if (corners.length !== 4 || ![w,h].every(n=>Number.isFinite(n) && n>0 && n<=1e7))
    throw Error('Enter two positive distances in millimetres.')
  for (let i=0;i<4;i++) {
    const [a,b,c]=[0,1,2].map(n=>corners[(i+n)%4])
    if ((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])<1e-6)
      throw Error('Choose a convex rectangle clockwise, starting at top left.')
  }
  const dest=[[0,0],[w,0],[w,h],[0,h]]
  const eq=corners.flatMap(([x,y],i)=>{
    const [u,v]=dest[i]
    return [[x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]]
  })
  for(let n=0;n<8;n++){
    let best=n
    for(let i=n+1;i<8;i++) if(Math.abs(eq[i][n])>Math.abs(eq[best][n])) best=i
    const a=eq[best][n]
    if(Math.abs(a)<1e-10) throw Error('Reference too narrow. Pick four distinct corners.')
    ;[eq[n],eq[best]]=[eq[best],eq[n]]
    eq[n]=eq[n].map(x=>x/a)
    for(let i=0;i<8;i++){
      if(i===n) continue
      const factor=eq[i][n]
      eq[i]=eq[i].map((x,j)=>x-eq[n][j]*factor)
    }
  }
  const [a,b,c,d,e,f,g,k]=eq.map(row=>row[8])
  return ([x,y])=>{
    const z=g*x+k*y+1
    if(Math.abs(z)<1e-9) throw Error('Point lies on perspective horizon.')
    const result=[(a*x+b*y+c)/z,(d*x+e*y+f)/z]
    if(!result.every(Number.isFinite)) throw Error('Invalid point.')
    return result
  }
}

function rect([x,y],[u,v]) {
  const x0=Math.min(x,u),y0=Math.min(y,v),x1=Math.max(x,u),y1=Math.max(y,v)
  if(x1-x0<0.01 || y1-y0<0.01) throw Error('Choose opposite corners of a larger opening.')
  return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]]
}
const fmt=n=>Number(n.toFixed(3))
function paths(w,h,shapes) {
  return [rect([0,0],[w,h]), ...shapes]
}
function svg(w,h,shapes) {
  const outline=paths(w,h,shapes).map((s,i)=>
    '<polygon id="'+(i?'opening-'+i:'reference')+'" points="'+s.map(p=>p.map(fmt).join(',')).join(' ')+'"/>')
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'">\n'+
    '<g fill="none" stroke="#173356" stroke-width="'+Math.max(0.1,Math.min(w,h)/600)+'">\n'+outline.join('\n')+'\n</g></svg>'
}
function dxf(w,h,shapes) {
  const pairs=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
  for(const [i,s] of paths(w,h,shapes).entries()){
    pairs.push(0,'LWPOLYLINE',100,'AcDbEntity',8,i?'OPENINGS':'REFERENCE',100,'AcDbPolyline',90,s.length,70,1)
    for(const [x,y] of s) pairs.push(10,fmt(x),20,fmt(h-y))
  }
  return [...pairs,0,'ENDSEC',0,'EOF',''].join('\r\n')
}
if(typeof module!=='undefined') module.exports={calibrate,rect,svg,dxf}
