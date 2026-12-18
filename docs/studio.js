const el=id=>document.getElementById(id)
const shot=el('shot'), plan=el('plan')
const labels=['top left','top right','bottom right','bottom left']
let src, size, corners, picks, drawing
const points=p=>p.map(q=>q.map(fmt).join(',')).join(' ')
function example(){
  if(src?.startsWith('blob:')) URL.revokeObjectURL(src)
  src='shop.svg'
  size=[900,580]
  el('width').value=7200
  el('height').value=4200
  const toPhoto=([x,y])=>[88+x,106+y-x/12]
  corners=rect([0,0],[720,420]).map(toPhoto)
  picks=[[44,122],[278,356],[315,122],[443,420],[479,122],[676,356]].map(toPhoto)
  el('kind').textContent='Illustrated sample'
  render()
}
function render(){
  const [W,H]=size,w=el('width').valueAsNumber,h=el('height').valueAsNumber
  drawing=null
  el('svg').disabled=el('dxf').disabled=true
  el('undo').disabled=!corners.length
  el('count').textContent='—'
  plan.replaceChildren()
  el('sizes').textContent=''
  shot.setAttribute('viewBox','0 0 '+W+' '+H)
  const radius=Math.max(W,H)/115
  const line=(list,color,closed)=>'<'+(closed?'polygon':'polyline')+' points="'+points(list)+'" fill="none" stroke="'+color+'" stroke-width="'+radius/2.5+'"/>'
  const dot=([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="'+radius+'" fill="#ffdc70" stroke="#1b3741" stroke-width="'+radius/3+'"/>'
  shot.innerHTML='<image href="'+src+'" width="'+W+'" height="'+H+'"/>'+line(corners,'#ffdc70',corners.length===4)+corners.map(dot).join('')+picks.map(dot).join('')
  if(corners.length<4){
    el('guide').textContent='Set the measured width and height, then click the '+labels[corners.length]+' corner of the reference. ('+(corners.length+1)+'/4)'
    return
  }
  try{
    if(w<.01 || h<.01)throw Error('Use dimensions of at least 0.01 mm.')
    const project=calibrate(corners,w,h)
    // Account for pointer rounding along the edge of the reference (e.g. a door sill).
    const matrix=shot.getScreenCTM()
    const tolerance=2/Math.hypot(matrix.a,matrix.b)
    const flat=picks.map(([x,y])=>{
      const q=project([x,y])
      for(let i=0;i<4;i++){
        const [ax,ay]=corners[i],[bx,by]=corners[(i+1)%4]
        const distance=Math.abs((bx-ax)*(ay-y)-(ax-x)*(by-ay))/Math.hypot(bx-ax,by-ay)
        if(distance<tolerance)q[(i+1)%2]=[0,w,h,0][i]
      }
      return q
    })
    if(flat.some(([x,y])=>x<-.001||x>w+.001||y<-.001||y>h+.001))throw Error('Pick a point inside the reference.')
    const shapes=[]
    for(let i=1;i<flat.length;i+=2) shapes.push(rect(flat[i-1],flat[i]))
    const offset=Math.max(w,h)/9, sw=offset/34
    plan.setAttribute('viewBox',[-offset*1.35,-offset,w+offset*2.7,h+2*offset].join(' '))
    const text=(x,y,n,angle=0)=>'<text fill="#b9f4d8" x="'+x+'" y="'+y+'" font-size="'+offset*.33+'" text-anchor="middle" transform="rotate('+angle+' '+x+' '+y+')">'+fmt(n)+' mm</text>'
    plan.innerHTML='<g stroke="#ecf8ff" stroke-width="'+sw+'" fill="none">'+
      paths(w,h,shapes).map(s=>'<polygon points="'+points(s)+'"/>').join('')+'</g>'+
      text(w/2,-offset*.38,w)+text(-offset*.38,h/2,h,-90)+
      shapes.map((s,i)=>text((s[0][0]+s[2][0])/2,(s[0][1]+s[2][1])/2,s[1][0]-s[0][0])).join('')
    el('count').textContent=shapes.length+' opening'+(shapes.length===1?'':'s')
    el('sizes').textContent=shapes.map((s,i)=>'0'+(i+1)+'  '+fmt(s[1][0]-s[0][0])+' × '+fmt(s[2][1]-s[0][1])+' mm').join('   /   ')
    el('guide').textContent=picks.length%2?'Click the opposite corner of the opening.':'Trace a window or door by clicking its two opposite corners on the reference. Repeat to add more.'
    if(picks.length%2===0){
      drawing={w,h,shapes}
      el('svg').disabled=el('dxf').disabled=false
    }
  }catch(error){el('guide').textContent=error.message+' Undo the last point or adjust the measurements.'}
}
shot.addEventListener('click',e=>{
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(shot.getScreenCTM().inverse())
  if(p.x<0||p.y<0||p.x>size[0]||p.y>size[1])return
  if(corners.length===4 && !drawing && picks.length%2===0)return
  const list=corners.length<4?corners:picks
  list.push([p.x,p.y])
  render()
})
el('sample').onclick=example
el('undo').onclick=()=>{(picks.length?picks:corners).pop(); render()}
el('reset').onclick=()=>{corners=[];picks=[];render()}
el('width').oninput=el('height').oninput=render
el('upload').onclick=()=>el('file').click()
el('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  if(!['image/jpeg','image/webp','image/png'].includes(file.type)){
    el('guide').textContent='Choose a JPEG, PNG or WebP image.'
    return
  }
  const img=new Image()
  img.src=URL.createObjectURL(file)
  try{await img.decode()}catch{
    URL.revokeObjectURL(img.src)
    el('guide').textContent='Unable to decode image.'
    return
  }
  if(src.startsWith('blob:')) URL.revokeObjectURL(src)
  src=img.src
  size=[img.naturalWidth,img.naturalHeight]
  el('kind').textContent='Local image'
  el('width').value=el('height').value=''
  el('reset').click()
}
for(const [kind,make] of Object.entries({svg,dxf})){
  el(kind).onclick=()=>{
    if(!drawing)return
    const {w,h,shapes}=drawing
    const a=document.createElement('a')
    a.download='facade.'+kind
    a.href=URL.createObjectURL(new Blob([make(w,h,shapes)],{type:kind==='svg'?'image/svg+xml':'application/dxf'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
}
example()
