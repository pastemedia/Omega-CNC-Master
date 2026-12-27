// Paper.js artwork is persisted as path geometry, never executable SVG markup.
function cadView(){
 return '<div class="panel"><div class="spread"><h2>Vector editor</h2><small>Millimetres · drag to draw · Shift-click to select multiple outlines</small></div><div class="row" id="pens"></div><div class="row" id="effects"></div><div class="row"><label>Snap mm<input type="number" id="snap" value="1" min="0" style="width:85px"></label><label>Width<input type="number" id="cw" style="width:90px"></label><label>Height<input type="number" id="ch" style="width:90px"></label><button id="size">Resize</button><small id="dims"></small></div><canvas id="artboard" width="1100" height="570" style="width:100%;background:#edf3f7;touch-action:none;margin:12px 0"></canvas><div class="row"><button id="apply" class="primary">Use selected contour</button><button id="saveSVG">Drawing SVG</button><button id="readSVG">Import SVG paths</button><button id="bitmap">Trace silhouette</button></div><p>One selected path transfers to contour jobs. Drawing SVG preserves all paths. Trace uses the outer boundary of dark artwork on white.</p></div>'
}
function startCad(){
 const scope=new paper.PaperScope()
 scope.setup($('#artboard'))
 const {Path,Point,Group,Rectangle,CompoundPath,view}=scope
 const bg=new Group(),group=new Group()
 const zoom=Math.min(1040/job.W,510/job.H)
 view.zoom=zoom;view.center=new Point(job.W/2,job.H/2)
 const pt=(x,y)=>new Point(x,y)
 const sheet=new Path.Rectangle(new Rectangle(0,0,job.W,job.H))
 sheet.fillColor='white';bg.addChild(sheet)
 const grid=Math.pow(10,Math.ceil(Math.log10(16/zoom)))
 for(let x=grid;x<job.W;x+=grid)bg.addChild(new Path.Line(pt(x,0),pt(x,job.H)))
 for(let y=grid;y<job.H;y+=grid)bg.addChild(new Path.Line(pt(0,y),pt(job.W,y)))
 bg.strokeColor='#dce6ec';bg.strokeWidth=.7/zoom
 let mode='Select',selection=[],start,original,shape,segment,history=[job.outline],cursor=0
 const toolbar=(el,name,fn)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>safe(fn);$(el).append(b);return b}
 function add(path){
  path.strokeColor='#0b7169';path.strokeWidth=1.8/zoom
  path.fillColor=path.closed?'#0a96811a':null
  group.addChild(path);return path
 }
 function select(items){
  for(const el of group.children)el.selected=items.includes(el)
  selection=items;dimensions()
 }
 function dimensions(){
  const b=selection[0]?.bounds
  $('#cw').value=b?fmt(b.width):'';$('#ch').value=b?fmt(b.height):''
  $('#dims').textContent=b?selection.length+' selected · X '+fmt(b.x)+' Y '+fmt(b.y):group.children.length+' objects'
 }
 function load(paths){
  group.removeChildren()
  for(const d of paths)add(new CompoundPath(d))
  select([])
 }
 function snapshot(){
  const data=group.children.map(e=>e.pathData)
  if(data.length>200||data.join('').length>250000||data.some(d=>d.length>50000)){load(job.outline);throw Error('Simplify artwork first')}
  job.outline=data;markDirty();history.splice(++cursor);history.push(data)
  if(history.length>40){history.shift();cursor--}
  dimensions()
 }
 function undo(d){
  if(history[cursor+d]){cursor+=d;job.outline=history[cursor];load(job.outline);markDirty()}
 }
 function pickTool(name){
  mode=name;for(const b of $('#pens').children)b.className=b.textContent===name?'active':''
 }
 for(const name of ['Select','Nodes','Line','Rectangle','Ellipse','Polygon','Arc','Bézier'])toolbar('#pens',name,()=>pickTool(name))
 pickTool('Select');load(job.outline)
 const snap=p=>{const n=Math.max(0,Number($('#snap').value));return n?pt(Math.round(p.x/n)*n,Math.round(p.y/n)*n):p}
 const tool=new scope.Tool()
 tool.onMouseDown=e=>{
  start=snap(e.point);shape=null;segment=null
  if(['Select','Nodes'].includes(mode)){
   const hit=group.hitTest(e.point,{stroke:true,fill:true,segments:true,tolerance:7/zoom})
   if(!hit){select([]);return}
   let target=hit.item
   while(target.parent!==group)target=target.parent
   if(mode==='Nodes')segment=hit.segment
   select(e.modifiers.shift?[...new Set([...selection,target])]:[target])
   original=selection.map(a=>a.position.clone())
  }else select([])
 }
 tool.onMouseDrag=e=>{
  const end=snap(e.point),delta=end.subtract(start)
  if(mode==='Select')selection.forEach((a,i)=>a.position=original[i].add(delta))
  else if(mode==='Nodes'){if(segment)segment.point=end}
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
  dimensions()
 }
 tool.onMouseUp=()=>safe(()=>{if(shape)select([shape]);if(selection.length)snapshot()})
 const selected=()=>{if(!selection.length)throw Error('Select artwork first');return selection[0]}
 toolbar('#effects','Undo',()=>undo(-1));toolbar('#effects','Redo',()=>undo(1))
 const action=(name,fn)=>toolbar('#effects',name,()=>{fn(selected());snapshot()})
 action('Duplicate',()=>select(selection.map(a=>{const b=add(a.clone());b.translate(pt(5,5));return b})))
 action('Rotate 90°',()=>selection.forEach(a=>a.rotate(90)))
 action('Mirror',()=>selection.forEach(a=>a.scale(-1,1)))
 action('Align left',a=>selection.forEach(v=>v.translate(pt(a.bounds.left-v.bounds.left,0))))
 action('Centre',a=>a.position=view.center)
 action('Join ends',a=>{const path=a.children?.[0]||a;path.closed=true;path.fillColor='#0a96811a'})
 for(const [label,method] of Object.entries({Union:'unite',Subtract:'subtract',Intersect:'intersect'}))action(label,a=>{
  if(selection.length!==2)throw Error('Shift-click a second object')
  const b=a[method](selection[1],{insert:false})
  if(!b.pathData)throw Error('Empty result')
  selection.forEach(x=>x.remove());select([add(b)])
 })
 action('Delete',()=>{selection.forEach(a=>a.remove());select([])})
 $('#size').onclick=()=>safe(()=>{
  const a=selected(),w=+$('#cw').value,h=+$('#ch').value
  if(!(w>0&&h>0&&a.bounds.width&&a.bounds.height&&Math.max(w,h)<=100000))throw Error('Check dimensions')
  a.scale(w/a.bounds.width,h/a.bounds.height);snapshot()
 })
 $('#apply').onclick=()=>safe(()=>{
  if(kind(byID(job.id))!=='path')throw Error('Open a contour template to transfer paths')
  const a=selected()
  if(selection.length!==1||a.children?.length>1)throw Error('Use one continuous path')
  const path=(a.children?.[0]||a).clone({insert:false})
  path.flatten(.05)
  const b=path.bounds
  if(Math.min(b.width,b.height)<1||path.segments.length>2499)throw Error('Select a simpler path at least 1 mm wide and high')
  const pts=path.segments.map(({point:p})=>[(p.x-b.x)/b.width,(p.y-b.y)/b.height].map(v=>Math.max(0,Math.min(1,v))))
  if(path.closed)pts.push(pts[0])
  Object.assign(job,{points:pts,shape:'Polyline',w:b.width,h:b.height});markDirty();tab=0;editor()
 })
 $('#saveSVG').onclick=()=>download('artwork.svg','<svg xmlns="http://www.w3.org/2000/svg" width="'+job.W+'mm" height="'+job.H+'mm" viewBox="0 0 '+job.W+' '+job.H+'">'+job.outline.map(d=>'<path stroke="black" fill="none" d="'+esc(d)+'"/>').join('')+'</svg>','image/svg+xml')
 $('#readSVG').onclick=()=>pick('.svg',s=>{
  const xml=new DOMParser().parseFromString(s,'image/svg+xml')
  const paths=[...xml.querySelectorAll('path')]
  if(!paths.length||paths.length>100||xml.querySelector('parsererror,[transform],use,image,rect,circle,polyline,polygon,ellipse,text,line'))throw Error('Convert to plain SVG paths with transforms applied')
  if(!confirm('Import path coordinates as millimetres? Verify scale before use.'))return
  select(paths.map(e=>add(new CompoundPath(e.getAttribute('d')))));snapshot()
 })
 $('#bitmap').onclick=()=>{
  const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg'
  input.onchange=async()=>{
   try{
    const img=await createImageBitmap(input.files[0]),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    const ratio=300/Math.max(img.width,img.height),w=canvas.width=Math.max(1,Math.round(img.width*ratio)),h=canvas.height=Math.max(1,Math.round(img.height*ratio))
    ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);img.close()
    const data=ctx.getImageData(0,0,w,h).data,rects=[]
    for(let y=0;y<h;y++){
     let from=-1
     for(let x=0;x<=w;x++){
      const i=(x+w*y)*4,ink=x<w&&data[i]+data[i+1]+data[i+2]<384
      if(ink&&from<0)from=x
      if(!ink&&from>=0){rects.push([[from,y],[x,y],[x,y+1],[from,y+1]].map(([X,Y])=>({X,Y})));from=-1}
     }
    }
    const c=new ClipperLib.Clipper(),out=[]
    c.AddPaths(rects,0,true);c.Execute(1,out,1,1)
    const a=out.sort((a,b)=>Math.abs(ClipperLib.Clipper.Area(b))-Math.abs(ClipperLib.Clipper.Area(a)))[0]
    if(!a)throw Error('No dark shape')
    const path=new Path(a.map(({X,Y})=>pt(X,Y)));path.closed=true;path.simplify(1)
    path.fitBounds(sheet.bounds.scale(.75));select([add(path)]);snapshot()
   }catch(e){toast(e.message)}
  };input.click()
 }
}
function view3d(){
 return '<div class="panel"><div class="spread"><h2>3D geometry review</h2><small>Concept view · no collision certification</small></div><canvas id="scene" width="1120" height="520" style="width:100%;background:#eff4f8;margin-top:15px"></canvas><div class="fields"><label>Orbit<input id="angle" type="range" min="-180" max="180" value="32"></label><label>Progress<input id="progress" type="range" min="0" max="100" value="50"></label></div><button id="animate">Play / pause</button><p id="sceneNote"></p></div>'
}
function start3d(){
 const c=$('#scene'),ctx=c.getContext('2d')
 try{
  const p=job,r=plan(p),paths=r.k==='path'?motion(p,r).paths:null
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
     const index=Math.min(paths.length-1,Math.floor(f*paths.length)),pts=paths[index],k=(f*paths.length-index)*(pts.length-1),a=pts[Math.floor(k)],b=pts[Math.ceil(k)]
     const point=a.map((n,i)=>n+(b[i]-n)*(k%1))
     line([[...point,top],[...point,top+65/scale]],'#df6526')
     const xy=project([...point,top]);ctx.beginPath();ctx.arc(...xy,7,0,Math.PI*2);ctx.fillStyle='#de6529';ctx.fill()
    }
   }
   $('#sceneNote').textContent=carton?'Assembled envelope · height study, flaps excluded':paths?'First sheet · cutter centre · illustrative speed':r.k==='fold'?'Accordion geometry study':'Stock envelope · dimensions in mm'
  }
  $('#angle').oninput=$('#progress').oninput=draw
  let timer=null
  $('#animate').onclick=()=>{if(timer){clearInterval(timer);timer=null;return}
   timer=setInterval(()=>{if(!c.isConnected){clearInterval(timer);return}$('#progress').value=(+$('#progress').value+1)%101;draw()},60)}
  draw()
 }catch(e){$('#sceneNote').textContent=e.message}
}
