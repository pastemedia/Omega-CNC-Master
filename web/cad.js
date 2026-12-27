// Paper.js artwork is persisted as path geometry, never executable SVG markup.
function cadView(){
 return `<div class="panel cad">
  <div class="spread"><div><h2>Vector workspace</h2><small>${job.W} × ${job.H} mm · Shift-click to select several objects</small></div>
  <div class="row"><button id="openDXF">Import DXF</button><button id="readSVG">Import SVG</button><button id="bitmap">Trace image</button><button id="cadDXF">Export DXF</button><button id="saveSVG">Export SVG</button><button id="apply" class="primary">Use selected contour</button></div></div>
  <div class="row" id="pens"></div>
  <div class="cad-main"><div class="cad-left">
   <div class="drawingboard"><canvas id="artboard" width="1100" height="610"></canvas></div>
   <div class="spread"><small id="dims"></small><div class="row"><label class="row">Snap mm<input type="number" id="snap" value="1" min="0"></label><button id="minus">−</button><button id="fit">Fit sheet</button><button id="plus">+</button><button id="focus">Fit selection</button></div></div>
   <div class="row" id="effects"></div>
   <p>Transfer makes a snapshot. Guide lines stay in the drawing. Apply changes again to refresh the planner.</p>
  </div>
  <div class="cad-side"><h3>Layers</h3><p>Choose the drawing layer. Use the checkboxes to show or hide it.</p>
   <div id="inks"></div><button id="assign">Move selection to layer</button>
   <hr><h3>Selection · mm</h3>
   <div class="fields">${[['cx','X'],['cy','Y'],['cw','Width'],['ch','Height']].map(([id,label])=>'<label>'+label+'<input type="number" step="any" id="'+id+'"></label>').join('')}</div>
   <div class="row"><button id="move">Position</button><button id="size">Resize</button></div>
   <div class="row"><input aria-label="Rotation in degrees" id="degrees" type="number" value="45"><button id="spin">Rotate °</button></div>
   <div class="row"><input aria-label="Offset in millimetres" id="offset" type="number" value="2"><button id="expand">Offset mm</button></div>
   <hr><h3>Object list</h3><div id="objects"></div>
  </div></div>
 </div>`
}
const fontShelf=new Map()
let pdfModule
async function getPDFModule(){
 if(pdfModule)return pdfModule
 async function source(encoded){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'}))
 }
 const lib=await import(await source('__PDF_MODULE__'))
 lib.GlobalWorkerOptions.workerSrc=await source('__PDF_WORKER__')
 pdfModule=lib
 return lib
}
let cadScope
function startCad(){
 if(!(job.W>0&&job.H>0&&Math.max(job.W,job.H)<=100000)){ $('.cad').textContent='Correct the stock dimensions in Job planner before opening CAD.';return }
 const scope=cadScope=new paper.PaperScope()
 scope.setup($('#artboard'))
 const {Path,Point,Group,Rectangle,CompoundPath,view}=scope
 const bg=new Group(),group=new Group()
 const fitZoom=(w,h)=>Math.min(10000,view.viewSize.width*.92/Math.max(w,.1),view.viewSize.height*.92/Math.max(h,.1))
 const zoom=fitZoom(job.W,job.H)
 view.zoom=zoom;view.center=new Point(job.W/2,job.H/2)
 const pt=(x,y)=>new Point(x,y)
 const sheet=new Path.Rectangle(new Rectangle(0,0,job.W,job.H))
 sheet.fillColor='white';bg.addChild(sheet)
 const grid=Math.pow(10,Math.ceil(Math.log10(16/zoom)))
 for(let x=grid;x<job.W;x+=grid)bg.addChild(new Path.Line(pt(x,0),pt(x,job.H)))
 for(let y=grid;y<job.H;y+=grid)bg.addChild(new Path.Line(pt(0,y),pt(job.W,y)))
 bg.strokeColor='#dce6ec';bg.strokeWidth=.7/zoom
 let mode='Select',selection=[],start,original,shape,segment,handle,history=[{data:job.outline,roles:job.roles}],cursor=0
 const toolbar=(el,name,fn)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>safe(fn);$(el).append(b);return b}
 let activeLayer='Cut'
 const hidden=new Set()
 function paint(a,role){
  a.data.role=role;a.visible=!hidden.has(role);a.strokeColor=inks[role];a.strokeWidth=1.7;a.strokeScaling=false
  a.fillColor=a.closed&&role!=='Guide'?inks[role]+'15':null
  a.dashArray=role==='Guide'?[5,3]:[]
 }
 function add(path,role=path.data.role||activeLayer){
  paint(path,role)
  group.addChild(path);return path
 }
 function select(items){
  selection=items.filter(a=>a.visible)
  for(const el of group.children)el.fullySelected=selection.includes(el)&&mode==='Nodes',el.selected=selection.includes(el)
  dimensions()
 }
 function dimensions(){
  const b=selection.length?dimensionsOf(selection):null
  for(const [key,id] of Object.entries({x:'cx',y:'cy',width:'cw',height:'ch'}))$('#'+id).value=b?fmt(b[key]):''
  $('#dims').textContent=b?selection.length+' selected · '+fmt(b.width)+' × '+fmt(b.height)+' mm':group.children.length+' objects'
  $('#apply').textContent=selection.length>1?'Use selected artwork':'Use selected contour'
  $('#objects').replaceChildren()
  group.children.forEach((a,i)=>{
   const el=toolbar('#objects',(i+1)+' · '+a.data.role+' · '+fmt(a.bounds.width)+' mm',()=>select([a]))
   el.disabled=!a.visible;el.className=selection.includes(a)?'active':''
   el.onclick=e=>select(e.shiftKey?[...new Set([...selection,a])]:[a])
  })
 }
 function load(data,roles){
  group.removeChildren()
  for(const [i,d] of data.entries()){
   const item=new CompoundPath(d)
   if(item.children.length===1){const only=item.firstChild;only.remove();item.remove();add(only,roles[i]||'Cut')}
   else add(item,roles[i]||'Cut')
  }
  select([])
 }
 function snapshot(){
  const data=group.children.map(e=>e.pathData),roles=group.children.map(e=>e.data.role)
  if(data.length>200||data.join('').length>250000||data.some(d=>!d||d.length>50000)){load(job.outline,job.roles);throw Error('Simplify artwork first')}
  if(JSON.stringify(history[cursor])===JSON.stringify({data,roles}))return
  Object.assign(job,{outline:data,roles});markDirty();history.splice(++cursor);history.push({data,roles})
  if(history.length>40){history.shift();cursor--}
  dimensions()
 }
 function undo(d){
  if(history[cursor+d]){
   cursor+=d;const {data,roles}=history[cursor]
   Object.assign(job,{outline:data,roles});load(data,roles);markDirty()
  }
 }
 for(const role of layerNames){
  const row=document.createElement('div')
  row.innerHTML='<input type="checkbox" checked aria-label="Show '+role+'"><button><i style="background:'+inks[role]+'"></i>'+role+'</button>'
  const toggle=row.firstChild,button=row.lastChild
  button.className=role===activeLayer?'active':''
  button.onclick=()=>{
   activeLayer=role
   for(const b of $('#inks').querySelectorAll('button'))b.className=b===button?'active':''
   if(!toggle.checked)toggle.click()
  }
  toggle.onchange=()=>{
   if(!toggle.checked&&role===activeLayer){toggle.checked=true;toast('Choose another drawing layer first');return}
   toggle.checked?hidden.delete(role):hidden.add(role)
   group.children.filter(a=>a.data.role===role).forEach(a=>a.visible=toggle.checked)
   select(selection)
  }
  $('#inks').append(row)
 }
 $('#assign').onclick=()=>safe(()=>{selected();selection.forEach(a=>paint(a,activeLayer));snapshot()})
 function pickTool(name){
  mode=name;select(selection);for(const b of $('#pens').children)b.className=b.textContent===name?'active':''
 }
 for(const name of ['Select','Nodes','Pan','Line','Rectangle','Ellipse','Polygon','Arc','Bézier'])toolbar('#pens',name,()=>pickTool(name))
 pickTool('Select');load(job.outline,job.roles)
 const snap=p=>{const n=Math.max(0,Number($('#snap').value));return n?pt(Math.round(p.x/n)*n,Math.round(p.y/n)*n):p}
 const tool=new scope.Tool()
 tool.onMouseDown=e=>{
  start=snap(e.point);shape=null;segment=null
  if(mode==='Pan'){original=e.point;return}
  if(['Select','Nodes'].includes(mode)){
   const hit=group.hitTest(e.point,{stroke:true,fill:true,segments:true,handles:mode==='Nodes',tolerance:7})
   if(!hit){select([]);return}
   let target=hit.item
   while(target.parent!==group)target=target.parent
   if(mode==='Nodes'){segment=hit.segment;handle=hit.type==='handle-in'?'handleIn':hit.type==='handle-out'?'handleOut':null}
   select(e.modifiers.shift?[...new Set([...selection,target])]:[target])
   original=selection.map(a=>a.position.clone())
  }else select([])
 }
 tool.onMouseDrag=e=>{
  const end=snap(e.point),delta=end.subtract(start)
  if(mode==='Pan'){view.center=view.center.add(original.subtract(e.point));return}
  if(mode==='Select')selection.forEach((a,i)=>a.position=original[i].add(delta))
  else if(mode==='Nodes'){if(segment){if(handle)segment[handle]=end.subtract(segment.point);else segment.point=end}}
  else{
   shape?.remove();shape=null
   if(delta.length<.01)return
   const b=new Rectangle(start,end),mid=start.add(delta.divide(2))
   if(mode==='Line')shape=new Path.Line(start,end)
   if(mode==='Rectangle')shape=new Path.Rectangle(b)
   if(mode==='Ellipse')shape=new Path.Ellipse(b)
   if(mode==='Polygon')shape=new Path.RegularPolygon(start,6,delta.length)
   if(mode==='Arc')shape=new Path.Arc(start,mid.add(delta.rotate(90).multiply(.32)),end)
   if(mode==='Bézier'){shape=new Path();shape.moveTo(start);shape.cubicCurveTo(pt(start.x,end.y),pt(end.x,start.y),end)}
   if(shape)add(shape)
  }
  if(selection.length)$('#dims').textContent=fmt(selection[0].bounds.x)+' × '+fmt(selection[0].bounds.y)+' mm'
 }
 tool.onMouseUp=()=>safe(()=>{if(shape)select([shape]);if(selection.length)snapshot()})
 const selected=()=>{if(!selection.length)throw Error('Select artwork first');return selection[0]}
 toolbar('#effects','Undo',()=>undo(-1));toolbar('#effects','Redo',()=>undo(1))
 const action=(name,fn)=>toolbar('#effects',name,()=>{fn(selected());snapshot()})
 action('Smooth nodes',()=>selection.forEach(a=>(a.children||[a]).forEach(path=>path.smooth())))
 action('Duplicate',()=>select(selection.map(a=>{const b=add(a.clone());b.translate(pt(5,5));return b})))
 action('Rotate 90°',()=>selection.forEach(a=>a.rotate(90)))
 action('Mirror',()=>selection.forEach(a=>a.scale(-1,1)))
 action('Align left',a=>selection.forEach(v=>v.translate(pt(a.bounds.left-v.bounds.left,0))))
 action('Centre',()=>{const d=sheet.bounds.center.subtract(dimensionsOf(selection).center);selection.forEach(a=>a.translate(d))})
 action('Join ends',a=>{const path=a.children?.[0]||a;path.closed=true;path.fillColor='#0a96811a'})
 for(const [label,method] of Object.entries({Union:'unite',Subtract:'subtract',Intersect:'intersect'}))action(label,a=>{
  if(selection.length!==2||a.data.role!==selection[1].data.role)throw Error('Select two objects on the same layer')
  const b=a[method](selection[1],{insert:false})
  if(!b.pathData)throw Error('Empty result')
  selection.forEach(x=>x.remove());select([add(b,a.data.role)])
 })
 action('Delete',()=>{selection.forEach(a=>a.remove());select([])})
 function resetFrame(bounds){
  const b=bounds||sheet.bounds
  view.zoom=fitZoom(b.width,b.height)
  view.center=b.center
 }
 $('#fit').onclick=()=>resetFrame()
 $('#focus').onclick=()=>safe(()=>{selected();resetFrame(dimensionsOf(selection))})
 $('#plus').onclick=()=>view.zoom=Math.min(10000,view.zoom*1.35)
 $('#minus').onclick=()=>view.zoom=Math.max(zoom/4,view.zoom/1.35)
 $('#move').onclick=()=>safe(()=>{
  selected()
  const b=dimensionsOf(selection),x=$('#cx').valueAsNumber,y=$('#cy').valueAsNumber
  if(!(Math.abs(x)<=100000&&Math.abs(y)<=100000))throw Error('Check position')
  selection.forEach(a=>a.translate(pt(x-b.x,y-b.y)));snapshot()
 })
 $('#size').onclick=()=>safe(()=>{
  selected()
  const b=dimensionsOf(selection),w=$('#cw').valueAsNumber,h=$('#ch').valueAsNumber
  if(!(w>0&&h>0&&b.width&&b.height&&Math.max(w,h)<=100000))throw Error('Check dimensions')
  selection.forEach(a=>a.scale(w/b.width,h/b.height,b.topLeft));snapshot()
 })
 $('#spin').onclick=()=>safe(()=>{
  selected();const angle=$('#degrees').valueAsNumber
  if(!Number.isFinite(angle))throw Error('Enter a rotation in degrees')
  const pivot=dimensionsOf(selection).center
  selection.forEach(a=>a.rotate(angle,pivot));snapshot()
 })
 function flatten(item){
  const path=item.clone({insert:false})
  path.flatten(.04)
  const pts=path.segments.map(({point:p})=>[p.x,p.y])
  if(path.closed&&pts.length)pts.push(pts[0])
  return pts
 }
 $('#expand').onclick=()=>safe(()=>{
  const a=selected(),mm=$('#offset').valueAsNumber
  if(selection.length!==1||a.children?.length>1||!(a.children?.[0]||a).closed||!mm||Math.abs(mm)>1000)throw Error('Select a single closed outline and a nonzero offset within 1,000 mm')
  const co=new ClipperLib.ClipperOffset(2,10),out=[]
  co.AddPath(flatten(a.children?.[0]||a).slice(0,-1).map(([x,y])=>({X:Math.round(x*1000),Y:Math.round(y*1000)})),ClipperLib.JoinType.jtRound,ClipperLib.EndType.etClosedPolygon)
  co.Execute(out,Math.round(mm*1000))
  if(!out.length)throw Error('Offset collapses this shape')
  select(out.map(line=>{const path=new Path(line.map(p=>pt(p.X/1000,p.Y/1000)));path.closed=true;return add(path)}));snapshot()
 })
 $('#apply').onclick=()=>safe(()=>{
  if(kind(byID(job.id))!=='path')throw Error('Open a contour template to transfer paths')
  selected()
  const transfer=bundle(selection.flatMap(a=>(a.children||[a]).map(path=>({layer:a.data.role,points:flatten(path)}))))
  Object.assign(job,transfer);markDirty();tab=0;editor()
 })
 $('#saveSVG').onclick=()=>download('artwork.svg','<svg xmlns="http://www.w3.org/2000/svg" width="'+job.W+'mm" height="'+job.H+'mm" viewBox="0 0 '+job.W+' '+job.H+'">'+group.children.filter(a=>a.visible).map(a=>'<path data-layer="'+a.data.role+'" stroke="'+inks[a.data.role]+'" fill="none" d="'+esc(a.pathData)+'"/>').join('')+'</svg>','image/svg+xml')
 $('#openDXF').onclick=()=>pick('.dxf',s=>{
  if(scope!==cadScope)return
  const shapes=dxfGeometry(s)
  if(!confirm('Place DXF at the top left? Declared units convert to mm. Unitless files assume mm. Unrecognized layer names become Cut. Check dimensions and layers.'))return
  select(shapes.map(({points,closed,role})=>{
   const path=new Path(points.map(([x,y])=>pt(x,y)))
   path.closed=closed
   return add(path,role)
  }))
  snapshot()
 })
 $('#cadDXF').onclick=()=>safe(()=>{
  const lines=group.children.filter(a=>a.visible).flatMap(a=>(a.children||[a]).map(path=>({role:a.data.role,points:flatten(path)})))
  download('artwork.dxf',cadDXF(lines),'application/dxf')
 })
 $('#readSVG').onclick=()=>pick('.svg',s=>{
  if(scope!==cadScope)return
  const xml=new DOMParser().parseFromString(s,'image/svg+xml'),root=xml.documentElement
  if(root.localName!=='svg'||xml.querySelector('parsererror,[transform],[style],[clip-path],[mask],[visibility],[display]'))throw Error('Use plain visible geometry. Flatten transforms and styling before import.')
  const nodes=[...root.querySelectorAll('*')]
  if(nodes.some(e=>!['path','rect','circle','ellipse','polygon','polyline','line','g','title','desc'].includes(e.localName)))throw Error('Convert unsupported SVG elements to plain paths')
  const shapes=nodes.filter(e=>!['g','title','desc'].includes(e.localName))
  if(!shapes.length||shapes.length>200)throw Error('Use 1–200 SVG objects')
  const frame=svgFrame({width:root.getAttribute('width'),height:root.getAttribute('height'),viewBox:root.getAttribute('viewBox')})
  if(!confirm('Scale '+frame.scale.toPrecision(6)+' mm per coordinate unit. Verify dimensions and layer assignments after import.'))return
  const pending=shapes.map(e=>{
   const read=(key,fallback)=>{
    const v=e.getAttribute(key)??fallback
    if(v==null||!String(v).trim()||!Number.isFinite(+v))throw Error('Use numeric SVG coordinates for '+key)
    return +v
   }
   const positive=k=>{const n=read(k);if(n<=0)throw Error('Check SVG '+k);return n}
   let path
   switch(e.localName){
    case 'rect':
     if(e.hasAttribute('rx')||e.hasAttribute('ry'))throw Error('Convert rounded rectangles to paths')
     path=new Path.Rectangle({point:[read('x',0),read('y',0)],size:[positive('width'),positive('height')],insert:false});break
    case 'circle':
    case 'ellipse':{
     const radius=e.localName==='circle'?[positive('r'),positive('r')]:[positive('rx'),positive('ry')]
     path=new Path.Ellipse({center:[read('cx',0),read('cy',0)],radius,insert:false});break
    }
    case 'line':
     path=new Path({segments:[[read('x1',0),read('y1',0)],[read('x2',0),read('y2',0)]],insert:false});break
    case 'path':
     path=new CompoundPath({pathData:e.getAttribute('d'),insert:false});break
    default:{
     const values=(e.getAttribute('points')||'').trim().split(/[\s,]+/).map(Number)
     if(values.length%2||values.length<4||!values.every(Number.isFinite))throw Error('Check SVG points')
     path=new Path({segments:Array.from({length:values.length/2},(_,i)=>values.slice(i*2,i*2+2)),closed:e.localName==='polygon',insert:false})
    }
   }
   path.translate(pt(-frame.x,-frame.y));path.scale(frame.scale,pt(0,0))
   if(!path.pathData||![path.bounds.x,path.bounds.y,path.bounds.width,path.bounds.height].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))throw Error('Check SVG dimensions or empty paths')
   return [path,e.closest('[data-layer]')?.getAttribute('data-layer')]
  })
  select(pending.map(([path,name])=>add(path,layerNames.includes(name)?name:activeLayer)));snapshot()
 })
 toolbar('#pens','Text to curves',()=>{
  show('Text to curves','<p>Choose a TTF or OTF file to keep in this session. Projects save only outlines.</p><div class="fields"><label>Session font<select id="fontShelf"><option value="">New file</option>'+[...fontShelf.keys()].map(k=>'<option>'+esc(k)+'</option>').join('')+'</select></label><button id="forgetFont">Forget font</button><label>Output layer<select id="fontRole"><option>Engrave</option><option>Cut</option><option>Score</option></select></label><label class="full">Font file<input id="localfont" type="file" accept=".ttf,.otf"></label><label class="full">Text<input id="letters" maxlength="80" value="OMEGA"></label><label>Em size mm<input id="emsize" type="number" min="1" value="24"></label></div><p id="fontError"></p><button id="makeText" class="primary">Insert outlines</button>')
  $('#forgetFont').onclick=()=>{
   const select=$('#fontShelf')
   if(select.value){fontShelf.delete(select.value);select.selectedOptions[0].remove();select.selectedIndex=0}
  }
  $('#makeText').onclick=async()=>{
   try{
    const f=$('#localfont').files[0],value=$('#letters').value,n=$('#emsize').valueAsNumber
    if(!f&&!fontShelf.has($("#fontShelf").value)||f&&f.size>16000000||!value.trim()||!(n>=1&&n<=1000))throw Error('Check font, size and text. Maximum font size is 16 MB.')
    const font=f?opentype.parse(await f.arrayBuffer()):fontShelf.get($('#fontShelf').value)
    if(f){
     if(fontShelf.size>=6&&!fontShelf.has(f.name))throw Error('Forget a font before adding another')
     fontShelf.set(f.name,font)
    }
    if(!modal.open||!$('#makeText'))return
    if([...value].some(c=>!font.charToGlyphIndex(c)))throw Error('The font lacks one or more characters')
    const d=font.getPath(value,0,0,n).toPathData(4)
    if(!d||d.length>50000)throw Error('Use shorter text')
    const path=new CompoundPath(d);path.position=sheet.bounds.center
    select([add(path,$('#fontRole').value)]);snapshot();modal.close();pickTool('Select')
   }catch(e){if($('#fontError'))$('#fontError').textContent=e.message}
  }
 })
 toolbar('#effects','Select all',()=>select(group.children.filter(a=>a.visible)))
 toolbar('#effects','Grid copies',()=>{
  selected()
  show('Grid copies','<div class="fields"><label>Columns<input id="columns" type="number" value="2"></label><label>Rows<input id="rows" type="number" value="2"></label><label>Gap mm<input id="pitch" type="number" value="5"></label></div><p id="gridError"></p><button id="gridApply">Create copies</button>')
  $('#gridApply').onclick=()=>{
   const cols=+$('#columns').value,rows=+$('#rows').value,g=+$('#pitch').value
   if(![cols,rows].every(a=>Number.isInteger(a)&&a>0)||g<0||g>10000||group.children.length+(cols*rows-1)*selection.length>200){$('#gridError').textContent='Use positive whole counts, nonnegative spacing and at most 200 objects.';return}
   const b=dimensionsOf(selection),all=[...selection]
   for(let i=1;i<cols*rows;i++)for(const a of selection){
    const copy=add(a.clone(),a.data.role);copy.translate(pt((b.width+g)*(i%cols),(b.height+g)*Math.floor(i/cols)));all.push(copy)
   }
   modal.close();select(all);safe(snapshot)
  }
 })
 function drawLines(lines,dx=0,dy=0){
  select(lines.map(({points,layer})=>{
   const loop=closed(points)
   const path=new Path((loop?points.slice(0,-1):points).map(([x,y])=>pt(x+dx,y+dy)))
   path.closed=loop
   return add(path,layer)
  }))
  snapshot();modal.close();pickTool('Select')
 }
 function wizard(title,inputs,fn){
  show(title,'<div class="fields">'+inputs.map(([label,value],i)=>'<label>'+label+' mm<input id="dim'+i+'" type="number" value="'+value+'" step="any"></label>').join('')+'</div><p id="cadError"></p><button class="primary" id="generate">Insert geometry</button>')
  $('#generate').onclick=()=>{
   try{fn(...inputs.map((_,i)=>$('#dim'+i).valueAsNumber))}
   catch(e){if($('#cadError'))$('#cadError').textContent=e.message}
  }
 }
 for(const flaps of [true,false]){
  const label=flaps?'Flap carton':'Box sleeve'
  toolbar('#pens',label,()=>wizard(label+' · nominal scores · proof before production',
   [['Face width',70],['Body height',110],['Side depth',40],['Glue tab',12],...(flaps?[['Flap depth',20],['Corner relief',2]]:[])],
   (...args)=>{
    if(flaps&&args[4]<1)throw Error('Enter flap depth of at least 1 mm')
    const blank=cartonBlank(...args),x=(job.W-blank.width)/2,y=(job.H-blank.height)/2
    if(x<job.m||y<job.m)throw Error('Allow at least '+fmt(blank.width+2*job.m)+' × '+fmt(blank.height+2*job.m)+' mm including margins.')
    drawLines(blank.lines,x,y)
   }))
 }
 toolbar('#pens','Tray dieline',()=>wizard('Open tray · Cut and Score',[['Base width',100],['Base height',65],['Wall',20],['Glue ear',10]],(w,h,d,t)=>{
  const lines=trayNet(w,h,d,t),x=(job.W-w-2*d)/2,y=(job.H-h-2*d)/2
  if(x<0||y<0)throw Error('Increase sheet dimensions or reduce the tray')
  drawLines(lines,x,y)
 }))
 toolbar('#pens','Registration marks',()=>wizard('Four corner crosses · Guide only',[['Centre inset',10],['Cross span',6]],(a,b)=>{
  drawLines(registrationGuides(job.W,job.H,a,b).map(points=>({layer:'Guide',points})))
 }))
 function traceDialog(pdf){
  show(pdf?'Trace PDF page':'Trace image','<p>Convert dark regions to editable contours. Inspect small features and verify scale before transferring. PDF pages are rasterized locally.</p><div class="fields"><label class="full">Source<input id="traceFile" type="file" accept="'+(pdf?'.pdf':'image/png,image/jpeg')+'"></label>'+
   (pdf?'<label>Page number<input id="tracePage" type="number" value="1"></label>':'<label>Image width mm<input id="traceWidth" type="number" value="100"></label>')+
   '<label>Darkness threshold (1–254)<input id="threshold" type="number" value="128"></label><label>Layer<select id="traceRole">'+layerNames.map(k=>'<option '+(k===activeLayer?'selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Contours<select id="traceMode"><option>All including holes</option><option>Largest only</option></select></label></div><p id="traceStatus"></p><button id="runTrace" class="primary">Trace outlines</button>')
  const run=$('#runTrace'),status=$('#traceStatus')
  run.onclick=async()=>{
   run.disabled=true;status.textContent='Reading artwork…'
   try{
    const f=$('#traceFile').files[0],threshold=$('#threshold').valueAsNumber,role=$('#traceRole').value,all=!$('#traceMode').selectedIndex
    if(!f||f.size>20000000||!(threshold>=1&&threshold<=254))throw Error('Choose a file under 20 MB and a threshold from 1 to 254')
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
    let width
    if(pdf){
     const pageNumber=$('#tracePage').valueAsNumber
     const lib=await getPDFModule()
     const task=lib.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,useWasm:false,maxImageSize:25000000,stopAtErrors:true})
     try{
      const doc=await task.promise
      if(!Number.isInteger(pageNumber)||pageNumber<1||pageNumber>doc.numPages)throw Error('Choose page 1 through '+doc.numPages)
      const page=await doc.getPage(pageNumber),base=page.getViewport({scale:1})
      width=base.width*25.4/72
      const viewport=page.getViewport({scale:1400/Math.max(base.width,base.height)})
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
      await page.render({canvasContext:ctx,viewport,annotationMode:0}).promise
     }finally{await task.destroy()}
    }else{
     width=$('#traceWidth').valueAsNumber
     const img=await createImageBitmap(f),scale=Math.min(1,1400/Math.max(img.width,img.height))
     canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
     ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
    }
    if(!modal.open||!run.isConnected||scope!==cadScope)return
    const w=canvas.width,h=canvas.height,mm=width/w
    if(!(width>=1&&width<=100000&&h*mm<=100000))throw Error('Check image dimensions')
    const data=ctx.getImageData(0,0,w,h).data,rects=[]
    for(let y=0;y<h;y++){
     let from=-1
     for(let x=0;x<=w;x++){
      const i=(x+w*y)*4,ink=x<w&&data[i]+data[i+1]+data[i+2]<3*threshold
      if(ink&&from<0)from=x
      if(!ink&&from>=0){
       if(rects.length>=50000)throw Error('Reduce detail or adjust the threshold')
       rects.push([[from,y],[x,y],[x,y+1],[from,y+1]].map(([X,Y])=>({X,Y})));from=-1
      }
     }
    }
    const c=new ClipperLib.Clipper(),out=[]
    c.AddPaths(rects,0,true);c.Execute(1,out,1,1)
    const paths=out.sort((a,b)=>Math.abs(ClipperLib.Clipper.Area(b))-Math.abs(ClipperLib.Clipper.Area(a))).slice(0,all?out.length:1)
    if(!paths.length)throw Error('No dark shapes detected')
    if(paths.length+group.children.length>200||paths.reduce((n,a)=>n+a.length,0)>25000)throw Error('Too many details. Choose Largest only or adjust the threshold.')
    select(paths.map(a=>{
     const path=new Path(a.map(({X,Y})=>pt(X*mm,Y*mm)));path.closed=true
     if(a.length>12)path.simplify(mm*.8)
     return add(path,role)
    }))
    snapshot();modal.close();resetFrame(dimensionsOf(selection))
   }catch(e){status.textContent=e.message;run.disabled=false}
  }
 }
 $('#bitmap').onclick=()=>traceDialog(false)
 toolbar('#pens','Import PDF',()=>traceDialog(true))

}
function view3d(){
 return '<div class="panel"><div class="spread"><h2>3D geometry review</h2><small>Concept view · no collision certification</small></div><canvas id="scene" width="1120" height="520" style="width:100%;background:#eff4f8;margin-top:15px"></canvas><div class="fields"><label>Orbit<input id="angle" type="range" min="-180" max="180" value="32"></label><label>Progress<input id="progress" type="range" min="0" max="100" value="50"></label></div><button id="animate">Play / pause</button><p id="sceneNote"></p></div>'
}
function start3d(){
 const c=$('#scene'),ctx=c.getContext('2d')
 try{
  const p=job,r=plan(p),simulation=r.k==='path'?motion(p,r):null,paths=simulation?.paths
  const carton=r.k==='box',book=r.k==='book',w=carton?p.w:book?2*p.W+2*p.allowance+r.spine:p.W,h=carton?p.depth:p.H,z=carton?p.h:book?r.spine:p.thickness
  const scale=Math.min(750/Math.hypot(w,h),420/(.58*Math.hypot(w,h)+z))
  function draw(){
   const a=$('#angle').value*Math.PI/180,f=$('#progress').value/100
   ctx.clearRect(0,0,c.width,c.height)
   function project([x,y,v=0]){
    x-=w/2;y-=h/2
    return [560+scale*(x*Math.cos(a)-y*Math.sin(a)),260+scale*(.56*(x*Math.sin(a)+y*Math.cos(a))-.83*(v-z/2))]
   }
   function line(points,color,fill){
    ctx.beginPath();points.forEach((x,i)=>ctx[i?'lineTo':'moveTo'](...project(x)))
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke()
   }
   const face=(pts,tint)=>line(pts,'#22645e',tint)
   if(r.k==='fold'){
    let x=0,v=0
    for(let i=0;i<p.panels;i++){
     const angle=(i%2?1:-1)*f*1.42,d=i===p.panels-1?w-i*r.panel:r.panel,X=x+Math.cos(angle)*d,Z=v+Math.sin(angle)*d
     face([[x,0,v],[X,0,Z],[X,h,Z],[x,h,v]],i%2?'#a2dcd5':'#e2faf6');x=X;v=Z
    }
   }else{
    const top=carton?z*f:z,base=[[0,0],[w,0],[w,h],[0,h]]
    face(base,'#cfe6e4')
    base.forEach((p,i)=>{const q=base[(i+1)%4];face([p,q,[...q,top],[...p,top]],carton?'#bc874990':'#64999588')})
    face(base.map(p=>[...p,top]),carton?'#e7b56f77':'#f6fffd')
    if(paths){
     paths.forEach(points=>line(points.map(pt=>[...pt,top]),'#078577'))
     const {x,y,z:toolZ,move}=sampleMove(p,simulation,f)
     const bottom=[x,y,top+toolZ]
     const colour=move.kind==='rapid'?'#4d7198':move.kind==='bridge'?'#e83d2c':'#df6526'
     line([bottom,[x,y,top+Math.max(toolZ,0)+65/scale]],colour)
     const xy=project(bottom)
     ctx.beginPath();ctx.arc(...xy,Math.max(4,p.diameter*scale/2),0,Math.PI*2);ctx.fillStyle=colour;ctx.fill()
     $('#sceneNote').textContent='Sheet '+p.sheetIndex+' · '+move.kind+' · X '+x+' Y '+fmt(p.H-y)+' Z '+toolZ+' mm · '+fmt(f*simulation.minutes)+' min'
     return
    }
   }
   $('#sceneNote').textContent=carton?'Assembled envelope · height study, flaps excluded':r.k==='fold'?'Accordion geometry study':'Stock envelope · dimensions in mm'
  }
  $('#angle').oninput=$('#progress').oninput=draw
  let timer=null
  $('#animate').onclick=()=>{if(timer){clearInterval(timer);timer=null;return}
   timer=setInterval(()=>{if(!c.isConnected){clearInterval(timer);return}$('#progress').value=(+$('#progress').value+1)%101;draw()},60)}
  draw()
 }catch(e){$('#sceneNote').textContent=e.message}
}
function disposeCad(){
 if(cadScope){cadScope.remove();cadScope=null}
}
