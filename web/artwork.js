// A planner transfer is a frozen copy of the visible selection in a shared coordinate system.
const inks={Cut:'#08776b',Score:'#c67512',Engrave:'#6752ba',Guide:'#627389'}
const layerNames=Object.keys(inks)
function validLine(a){
 return Array.isArray(a)&&a.length>=2&&a.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(x=>Number.isFinite(x)&&x>=0&&x<=1))
}
function checkArtwork(p){
 if(!Array.isArray(p.roles)||p.roles.length&&p.roles.length!==p.outline.length||p.roles.some(s=>!layerNames.includes(s)))throw Error('Invalid CAD layer assignment')
 if(!Array.isArray(p.paths)||p.paths.length>500||p.paths.some(v=>!v||v.layer==='Guide'||!layerNames.includes(v.layer)||!validLine(v.points))||p.paths.reduce((n,v)=>n+v.points.length,0)>12000)throw Error('Invalid artwork paths')
 if(p.shape==='Artwork'&&!p.paths.length)throw Error('Transfer artwork from CAD first')
}
function bundle(lines){
 const active=lines.filter(l=>l.layer!=='Guide')
 if(!active.length)throw Error('Select at least one non-guide path')
 const pts=active.flatMap(l=>l.points)
 if(active.length>500||pts.length>12000)throw Error('Simplify to 500 paths and 12,000 points or fewer')
 const axis=k=>pts.map(v=>v[k]),origin=[0,1].map(k=>Math.min(...axis(k))),size=origin.map((v,k)=>Math.max(...axis(k))-v)
 if(!size.every(x=>Number.isFinite(x)&&x>=1&&x<=100000))throw Error('Selection must span at least 1 mm in both directions')
 const paths=active.map(({layer,points})=>{
  if(points.length<2||!points.some(p=>p[0]!==points[0][0]||p[1]!==points[0][1]))throw Error('Remove zero-length paths')
  return {layer,points:points.map(pt=>pt.map((v,k)=>(v-origin[k])/size[k]))}
 })
 const single=paths.length===1&&paths[0].layer==='Cut'&&paths[0].points.length<=2500
 return {w:size[0],h:size[1],shape:single?'Polyline':'Artwork',points:single?paths[0].points:[],paths:single?[]:paths}
}
function artworkArea(paths){
 const cuts=paths.filter(a=>a.layer==='Cut').map(a=>a.points)
 if(!cuts.length||cuts.some(a=>a.length<4||a[0].join()!==a.at(-1).join()))return null
 const polys=cuts.map(a=>a.slice(0,-1).map(([x,y])=>({X:Math.round(x*1e6),Y:Math.round(y*1e6)})))
 const regions=ClipperLib.Clipper.SimplifyPolygons(polys,ClipperLib.PolyFillType.pftEvenOdd)
 return Math.abs(regions.reduce((n,v)=>n+ClipperLib.Clipper.Area(v),0))/1e12
}
function layerAt(p,index){return p.shape==='Artwork'?p.paths[index%p.paths.length].layer:'Cut'}
function projectLines(p,r,lines){
 const count=Math.min(p.q,r.n)
 if(lines.reduce((n,line)=>n+line.length,0)*count>120000)throw Error('Reduce points or copies on the sheet')
 const result=[]
 for(let i=0;i<count;i++){
  const t=slot(p,r,i)
  for(const line of lines)result.push(line.map(([x,y])=>[fmt(t.x+t.a*(t.rot?1-y:x)),fmt(t.y+t.b*(t.rot?x:y))]))
 }
 return result
}
function layeredSVG(p,r){
 return contours(p,r).map((pts,i)=>{
  const role=layerAt(p,i)
  return '<polyline data-layer="'+role+'" fill="none" stroke="'+inks[role]+'" points="'+pts.join(' ')+'"/>'
 }).join('')
}
function dimensionsOf(items){
 return items.map(el=>el.bounds.clone()).reduce((a,b)=>a.unite(b))
}
function artworkLegend(p){
 if(p.shape!=='Artwork')return ''
 return '<div class="row">'+layerNames.filter(s=>p.paths.some(a=>a.layer===s)).map(s=>'<b style="color:'+inks[s]+'">'+s+' × '+p.paths.filter(a=>a.layer===s).length+'</b>').join('')+'</div><p>CAD snapshot per piece · even-odd cut area. Reapply after editing the drawing.</p>'
}
// Read planar DXF entities without executing embedded content.
function dxfGeometry(source){
 const lines=source.trim().split(/\r?\n/).map(v=>v.trim())
 if(lines.length%2)throw Error('Incomplete DXF pair')
 const pairs=[]
 for(let i=0;i<lines.length;i+=2)pairs.push([lines[i],lines[i+1]])
 const unit=pairs.findIndex(([k,v])=>k==='9'&&v==='$INSUNITS')
 const scale=unit<0?1:new Map([['0',1],['1',25.4],['4',1],['5',10],['6',1000]]).get(pairs[unit+1]?.[1])
 if(!scale||unit>=0&&pairs[unit+1]?.[0]!=='70')throw Error('Unsupported DXF units. Use mm, cm, metres or inches.')
 const start=pairs.findIndex(([k,v])=>k==='2'&&v==='ENTITIES')
 if(start<0)throw Error('Missing ENTITIES section')
 const result=[]
 let i=start+1,done=false,total=0
 while(i<pairs.length){
  const [key,type]=pairs[i++]
  if(key==='999')continue
  if(key!=='0')throw Error('Invalid entity')
  if(type==='ENDSEC'){done=true;break}
  if(!['LINE','LWPOLYLINE','ARC','CIRCLE'].includes(type))throw Error('Convert '+type+' to LINE or LWPOLYLINE')
  const tags=[]
  while(i<pairs.length&&pairs[i][0]!=='0')tags.push(pairs[i++])
  const values=id=>tags.filter(([k])=>k===id).map(([,v])=>v)
  if(tags.some(([k,v])=>['30','31','42','38','210','220'].includes(k)&&+v!==0||k==='230'&&+v!==1))throw Error('Use planar geometry without bulges')
  const x=values('10'),y=values('20')
  if(type==='LINE'){if(['10','20','11','21'].some(k=>values(k).length!==1))throw Error('Invalid LINE');x.push(...values('11'));y.push(...values('21'))}
  if(type==='CIRCLE'||type==='ARC'){
   const read=k=>{
    const v=values(k)
    if(v.length!==1||!v[0]||!Number.isFinite(+v[0])||Math.abs(+v[0])>1e6)throw Error('Invalid DXF curve')
    return +v[0]
   }
   const cx=read('10'),cy=read('20'),radius=read('40'),circle=type==='CIRCLE'
   const a=circle?0:read('50'),sweep=circle?360:((read('51')-a)%360+360)%360
   if(radius<=0||radius*scale>1e6||!sweep)throw Error('Invalid radius or arc sweep')
   const steps=Math.ceil(sweep/360)*4*Math.ceil(Math.PI/4/Math.acos(Math.max(0,1-.04/(radius*scale))))
   const n=Math.max(circle?32:2,Math.ceil(steps*sweep/360))
   x.length=y.length=0
   for(let j=0;j<(circle?n:n+1);j++){
    const angle=(a+sweep*j/n)*Math.PI/180
    x.push(String(cx+radius*Math.cos(angle)));y.push(String(cy+radius*Math.sin(angle)))
   }
  }
  if(x.length<2||x.length!==y.length||values('90').length&&+values('90')[0]!==x.length||[...x,...y].some(v=>!v||!Number.isFinite(+v)||Math.abs(+v)>1e6))throw Error('Invalid DXF coordinates')
  const name=values('8')[0]||'0'
  const role=layerNames.find(s=>name.toUpperCase().replace(/_REVIEW$/,'')===s.toUpperCase())||'Cut'
  total+=x.length
  if(total>12000||result.length>=200)throw Error('Simplify the DXF before import')
  result.push({points:x.map((v,j)=>[+v,+y[j]]),closed:type==='CIRCLE'||type==='LWPOLYLINE'&&!!(+values('70')[0]&1),role})
 }
 if(!done||!result.length)throw Error('No complete drawing found')
 const flat=result.flatMap(a=>a.points)
 const left=Math.min(...flat.map(a=>a[0])),top=Math.max(...flat.map(a=>a[1]))
 for(const line of result)line.points=line.points.map(([x,y])=>[(x-left)*scale,(top-y)*scale])
 return result
}

// Open tray with four integral glue ears, in mm. Scores stay separate.
function trayNet(w,h,d,t){
 if(![w,h,d,t].every(v=>Number.isFinite(v)&&v>=1&&v<=10000)||t>=d||t*2>=h)throw Error('Use positive dimensions and tabs shorter than the wall and half the base height')
 const x=d+w,y=d+h,r=x+d,b=y+d,k=Math.min(t*.35,d*.2)
 const cut=[[d,0],[x,0],[x, d-t],[r-k,d-t],[r,d],[r,y],[r-k,y+t],[x,y+t],[x,b],[d,b],[d,y+t],[k,y+t],[0,y],[0,d],[k,d-t],[d,d-t],[d,0]]
 // Separate the glue ears from the end walls along the adjoining edges.
 const slits=[d,x].flatMap(a=>[[[a,d-t],[a,d]],[[a,y],[a,y+t]]])
 const score=[[[d,d],[x,d]],[[d,y],[x,y]],[[d,d],[d,y]],[[x,d],[x,y]],[[0,d],[d,d]],[[x,d],[r,d]],[[0,y],[d,y]],[[x,y],[r,y]]]
 return [cut,...slits,...score].map((points,i)=>({points,layer:i<5?'Cut':'Score'}))
}
function registrationGuides(W,H,inset,size){
 if(![W,H,inset,size].every(Number.isFinite)||size<=0||inset<=size/2||inset*2+size>=Math.min(W,H))throw Error('Keep all four crosses inside the sheet and apart')
 return [inset,W-inset].flatMap(x=>[inset,H-inset].flatMap(y=>[
  [[x-size/2,y],[x+size/2,y]],[[x,y-size/2],[x,y+size/2]]
 ]))
}

// A physical SVG viewport must map uniformly to the viewBox. Unitless
// drawings retain Omega's convention of one coordinate unit per millimetre.
function svgFrame(attrs){
 function length(s){
  if(s==null)return null
  const match=String(s).trim().match(/^([0-9]+(?:\.[0-9]+)?)(mm|cm|in|px|pt)?$/)
  if(!match||!(+match[1]>0))throw Error('Use positive SVG dimensions in mm, cm, in, px or pt')
  return +match[1]*({mm:1,cm:10,in:25.4,px:25.4/96,pt:25.4/72}[match[2]]||1)
 }
 const w=length(attrs.width),h=length(attrs.height)
 if(!attrs.viewBox){
  if([attrs.width,attrs.height].some(s=>s&&/(cm|in|px|pt)$/.test(s.trim())))throw Error('Add a viewBox to scale this SVG')
  return {x:0,y:0,scale:1}
 }
 const v=attrs.viewBox.trim().split(/[\s,]+/).map(Number)
 if(v.length!==4||!v.every(Number.isFinite)||v[2]<=0||v[3]<=0)throw Error('Invalid SVG viewBox')
 const sx=w/v[2],sy=h/v[3]
 if(sx&&sy&&Math.abs(1-sx/sy)>.0001)throw Error('Match SVG page and viewBox proportions')
 return {x:v[0],y:v[1],scale:sx||sy||1}
}
function cadDXF(lines){
 const data=[0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 if(!lines.length||lines.length>200)throw Error('Export 1–200 visible paths')
 let count=0
 for(const {role,points} of lines){
  const loop=closed(points),pts=loop?points.slice(0,-1):points
  count+=pts.length
  if(pts.length<2||count>12000||!layerNames.includes(role)||pts.some(pt=>!pt.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6)))throw Error('Check drawing size or simplify geometry before DXF export')
  data.push(0,'LWPOLYLINE',100,'AcDbEntity',8,role,100,'AcDbPolyline',90,pts.length,70,loop?1:0)
  for(const [x,y] of pts)data.push(10,fmt(x),20,fmt(-y))
 }
 return [...data,0,'ENDSEC',0,'EOF'].join('\r\n')
}

// Flat four-panel blanks. Dimensions are between score lines, before allowances.
function cartonBlank(w,h,d,tab,flap=0,relief=0){
 if(![w,h,d,tab].every(v=>Number.isFinite(v)&&v>=1&&v<=10000)||tab>=Math.min(w,d)||tab>=h/2)
  throw Error('Use a glue tab narrower than both panels and half the height.')
 if(!Number.isFinite(flap)||flap<0||flap>10000||!Number.isFinite(relief)||relief<0||
    (flap?flap<1||relief<.1||relief*2>=Math.min(w,d):relief!==0))
  throw Error('Use positive flap depth and corner relief less than half the narrowest panel.')
 const xs=[tab,tab+w,tab+w+d,tab+2*w+d,tab+2*(w+d)]
 const bottom=h+flap,cut=[[0,flap+tab/2],[tab,flap]],scores=[]
 function edge(points){scores.push({layer:'Score',points})}
 for(const [i,x] of xs.slice(0,-1).entries()){
  const right=xs[i+1]
  if(flap){
   cut.push([x+relief,0],[right-relief,0])
   edge([[x,flap],[right,flap]])
   edge([[x,bottom],[right,bottom]])
  }
  cut.push([right,flap])
  edge([[x,flap],[x,bottom]])
 }
 cut.push([xs[4],bottom])
 for(let i=4;i>0;i--){
  if(flap)cut.push([xs[i]-relief,bottom+flap],[xs[i-1]+relief,bottom+flap])
  cut.push([xs[i-1],bottom])
 }
 cut.push([0,bottom-tab/2],cut[0])
 return {width:xs[4],height:bottom+flap,lines:[{layer:'Cut',points:cut},...scores]}
}
