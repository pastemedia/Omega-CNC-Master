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
// Read straight-segment DXF entities without executing embedded content.
function dxfGeometry(source){
 const lines=source.trim().split(/\r?\n/).map(v=>v.trim())
 if(lines.length%2)throw Error('Incomplete DXF pair')
 const pairs=[]
 for(let i=0;i<lines.length;i+=2)pairs.push([lines[i],lines[i+1]])
 const unit=pairs.findIndex(([k,v])=>k==='9'&&v==='$INSUNITS')
 if(unit>=0&&!['0','4'].includes(pairs[unit+1]?.[1]))throw Error('Convert the DXF to millimetres first')
 const start=pairs.findIndex(([k,v])=>k==='2'&&v==='ENTITIES')
 if(start<0)throw Error('Missing ENTITIES section')
 const result=[]
 let i=start+1,done=false,total=0
 while(i<pairs.length){
  const [key,type]=pairs[i++]
  if(key==='999')continue
  if(key!=='0')throw Error('Invalid entity')
  if(type==='ENDSEC'){done=true;break}
  if(!['LINE','LWPOLYLINE'].includes(type))throw Error('Convert '+type+' to LINE or LWPOLYLINE')
  const tags=[]
  while(i<pairs.length&&pairs[i][0]!=='0')tags.push(pairs[i++])
  const values=id=>tags.filter(([k])=>k===id).map(([,v])=>v)
  if(tags.some(([k,v])=>['30','31','42','38','210','220'].includes(k)&&+v!==0||k==='230'&&+v!==1))throw Error('Use planar geometry without bulges')
  const x=values('10'),y=values('20')
  if(type==='LINE'){x.push(...values('11'));y.push(...values('21'))}
  if(x.length<2||x.length!==y.length||values('90').length&&+values('90')[0]!==x.length||[...x,...y].some(v=>!v||!Number.isFinite(+v)||Math.abs(+v)>1e6))throw Error('Invalid DXF coordinates')
  const name=values('8')[0]||'0'
  const role=layerNames.find(s=>name.toUpperCase().replace(/_REVIEW$/,'')===s.toUpperCase())||'Cut'
  total+=x.length
  if(total>12000||result.length>=200)throw Error('Simplify the DXF before import')
  result.push({points:x.map((v,j)=>[+v,+y[j]]),closed:!!(+values('70')[0]&1),role})
 }
 if(!done||!result.length)throw Error('No complete drawing found')
 const flat=result.flatMap(a=>a.points)
 const left=Math.min(...flat.map(a=>a[0])),top=Math.max(...flat.map(a=>a[1]))
 for(const line of result)line.points=line.points.map(([x,y])=>[x-left,top-y])
 return result
}
