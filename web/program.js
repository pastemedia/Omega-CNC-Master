// Independent centreline program for one stock sheet. Coordinates are absolute,
// with the same bottom-left work origin used by the linear program reviewer.
function blockTypes(p){
 return mill(p)?['Rectangle','Circle','Line','Drill']:['Rectangle','Circle','Line']
}
function cleanBlocks(p,items){
 if(!Array.isArray(items)||items.length>60)throw Error('Use up to 60 program blocks')
 return items.map((item,i)=>{
  if(!blockTypes(p).includes(item?.kind))throw Error('Unknown operation in block '+(i+1))
  const b={kind:item.kind}
  for(const k of ['x','y','w','h','depth','feed']){
   const n=item[k]
   if(!Number.isFinite(n)||n<0||n>100000)throw Error('Check '+k+' in block '+(i+1))
   b[k]=fmt(n)
  }
  return b
 })
}
function blockPoints(b){
 const {x,y,w,h,kind}=b
 if(kind==='Drill')return [[x,y]]
 if(kind==='Line'){
  if(x===w&&y===h)throw Error('Line endpoints must differ')
  return [[x,y],[w,h]]
 }
 if(w<=0||kind==='Rectangle'&&h<=0)throw Error('Enter positive dimensions')
 if(kind==='Rectangle')return [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]
 if(w<.1)throw Error('Use a radius of at least 0.1 mm')
 return Array.from({length:65},(_,k)=>[fmt(x+w*Math.cos(k*Math.PI/32)),fmt(y+w*Math.sin(k*Math.PI/32))])
}
function blockProgram(p,items){
 const xyz=mill(p),linux=p.controller==='LinuxCNC XYZ'
 if(!posts(p).includes(p.controller)||!(xyz?linux||p.controller==='GRBL 1.1 XYZ':p.controller==='GRBL 1.1'))throw Error('Select GRBL XYZ or LinuxCNC XYZ for routers, or GRBL XY for lasers')
 const blocks=cleanBlocks(p,items)
 if(!blocks.length)throw Error('Add an operation')
 if(xyz&&(p.axes<3||p.passDepth<.001||p.clearance<.001))throw Error('Check axes, stepdown and clearance')
 const lines=['(SIMULATION ONLY - tool off - stock origin lower left)','G21 G90 G17 G94','M5 M9'],owner=[]
 if(linux)lines.push('G40 G49 G80','G61')
 if(xyz)lines.push('G0 Z'+fmt(p.clearance))
 const xy=([x,y])=>' X'+fmt(x)+' Y'+fmt(y)
 for(const [i,b] of blocks.entries()){
  try{
   const pts=blockPoints(b),passes=xyz?Math.ceil(b.depth/p.passDepth):1
   if(xyz&&(!b.depth||b.depth>p.cutDepth||passes>100))throw Error('Check depth and stepdown (maximum 100 passes)')
   if(!b.feed||b.feed>Math.min(p.maxFeed,10000))throw Error('Check feed ceiling')
   if(lines.length+passes*(pts.length+4)>30000)throw Error('Split the program at 30,000 lines')
   const first=lines.length
   lines.push('(Block '+(i+1)+' - '+b.kind+')')
   for(let pass=1;pass<=passes;pass++){
    lines.push('G0'+xy(pts[0]))
    if(xyz)lines.push('G1 Z-'+fmt(Math.min(b.depth,p.passDepth*pass))+' F'+(b.kind==='Drill'?b.feed:fmt(p.plunge)))
    for(const pt of pts.slice(1))lines.push('G1'+xy(pt)+' F'+b.feed)
    if(xyz)lines.push('G0 Z'+fmt(p.clearance))
   }
   for(let j=first;j<lines.length;j++)owner[j]=i+1
  }catch(e){throw Error('Block '+(i+1)+' · '+e.message)}
 }
 lines.push('M5',linux?'M30':'M2')
 const code=lines.join('\n')
 try{
  const r=reviewLinear(p,code)
  return {...r,owner,code,lines}
 }catch(e){
  const block=owner[Number(e.message.match(/^Line (\d+)/)?.[1])-1]
  throw Error((block?'Block '+block+' · ':'')+e.message)
 }
}
function blockEditor(){
 stopCAM()
 const p=job,xyz=mill(p)
 let list=structuredClone(p.programBlocks||[]),selected=0
 show('Visual CNC program','<section id="blockEditor"><div><div class="row"><select id="blockKind" aria-label="Operation type">'+blockTypes(p).map(v=>'<option>'+v+'</option>').join('')+'</select><button id="blockAdd" class="primary">Add block</button></div><div id="blockList"></div><div id="blockForm"></div></div>'+
 '<div><div class="spread"><b>'+p.W+' × '+p.H+' mm · '+esc(p.controller)+'</b><span>Tool off · simulation</span></div><p>Click the stock to place the selected start or centre. XY zero is lower left. Green shows feeds and dashed lines show rapids.</p><div id="blockMap"></div><div id="blockResult" role="status"></div></div></section>'+
 '<p>One sheet, independent of the CAM layout. Paths follow the tool centre. All blocks share the current tool and exclusion zone. Router depth is positive below the stock surface. Save the project after keeping your blocks.</p><div class="row"><button id="keepBlocks">Keep in project</button><button class="primary" id="saveBlocks">Download simulation</button></div>')
 const map=$('#blockMap'),out=$('#blockResult'),save=$('#saveBlocks')
 function preview(){
  save.disabled=true;save.onclick=null
  const stroke=Math.max(p.W,p.H)/350
  let art='<rect width="100%" height="100%" fill="#f6fafc"/>'
  if(p.keepW)art+='<rect x="'+p.keepX+'" y="'+p.keepY+'" width="'+p.keepW+'" height="'+p.keepH+'" fill="#f9cac2"/>'
  const pt=([x,y])=>x+','+(p.H-y)
  let prev=[0,0]
  for(const [i,b] of list.entries()){
   try{
    const pts=blockPoints(b)
    if(!pts.flat().every(Number.isFinite))continue
    art+='<polyline points="'+pt(prev)+' '+pt(pts[0])+'" fill="none" stroke="#91a5b9" stroke-width="'+stroke*.7+'" stroke-dasharray="'+stroke*3+'"/>'
    art+='<polyline points="'+pts.map(pt).join(' ')+'" fill="none" stroke="'+(i===selected?'#087969':'#55ae9a')+'" stroke-width="'+stroke*(i===selected?2:1)+'"/>'
    art+='<circle cx="'+pts[0][0]+'" cy="'+(p.H-pts[0][1])+'" r="'+(b.kind==='Drill'?p.diameter/2:stroke*2)+'" fill="#087969"/><text x="'+pts[0][0]+'" y="'+(p.H-pts[0][1]-stroke*4)+'" font-size="'+stroke*9+'" fill="#183047">'+(i+1)+'</text>'
    prev=pts.at(-1)
   }catch{}
  }
  map.innerHTML='<svg viewBox="0 0 '+p.W+' '+p.H+'">'+art+'<circle id="blockHead" r="'+stroke*4+'" fill="#ed832f" visibility="hidden"/></svg>'
  const svg=map.firstChild
  svg.onclick=e=>{
   if(!list.length)return
   const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
   if(v.x<0||v.y<0||v.x>p.W||v.y>p.H)return
   list[selected].x=fmt(v.x);list[selected].y=fmt(p.H-v.y);render()
  }
  try{
   const r=blockProgram(p,list)
   out.innerHTML='<p>'+r.moves.length+' moves · '+fmt(r.linear)+' mm feed · '+fmt(r.rapid)+' mm rapid</p><input aria-label="Program move" type="range" min="0" max="'+(r.moves.length-1)+'" value="0" id="blockSeek"><pre id="blockLine"></pre>'
   const seek=$('#blockSeek')
   seek.oninput=()=>{
    const v=r.moves[+seek.value],head=$('#blockHead')
    head.setAttribute('cx',v.x);head.setAttribute('cy',p.H-v.y);head.setAttribute('visibility','visible')
    $('#blockLine').textContent='Move '+(+seek.value+1)+' · '+(r.owner[v.line-1]?'Block '+r.owner[v.line-1]:'Initial clearance')+' · Line '+v.line+'\n'+r.lines[v.line-1]
   }
   seek.oninput()
   save.disabled=false;save.onclick=()=>download('Omega-program-simulation.txt',r.code)
  }catch(e){out.textContent=e.message}
 }
 function render(){
  const rows=$('#blockList'),form=$('#blockForm'),b=list[selected]
  rows.innerHTML=list.map((a,i)=>'<button class="'+(i===selected?'primary':'')+'">'+(i+1)+' · '+a.kind+'</button>').join('')
  ;[...rows.children].forEach((el,i)=>el.onclick=()=>{selected=i;render()})
  form.replaceChildren()
  if(b){
   const fields=[['x','X'],['y','Y']]
   if(b.kind==='Rectangle')fields.push(['w','Width'],['h','Height'])
   if(b.kind==='Circle')fields.push(['w','Radius'])
   if(b.kind==='Line')fields.push(['w','End X'],['h','End Y'])
   if(xyz)fields.push(['depth','Depth'])
   fields.push(['feed',b.kind==='Drill'?'Plunge mm/min':'Feed mm/min'])
   form.innerHTML='<div class="fields">'+fields.map(([key,title])=>'<label>'+title+'<input type="number" id="blk_'+key+'" step="any" value="'+b[key]+'"></label>').join('')+'</div><p class="row"><button id="blockUp">Earlier</button><button id="blockDown">Later</button><button id="blockCopy">Duplicate</button><button id="blockRemove">Remove</button></p>'
   for(const [k] of fields)$('#blk_'+k).oninput=e=>{b[k]=e.target.valueAsNumber;preview()}
   const shift=d=>{list.splice(selected,1);selected+=d;list.splice(selected,0,b);render()}
   $('#blockUp').disabled=!selected;$('#blockUp').onclick=()=>shift(-1)
   $('#blockDown').disabled=selected===list.length-1;$('#blockDown').onclick=()=>shift(1)
   $('#blockCopy').disabled=list.length>=60;$('#blockCopy').onclick=()=>{list.splice(++selected,0,{...b});render()}
   $('#blockRemove').onclick=()=>{list.splice(selected,1);selected=Math.max(0,selected-1);render()}
  }
  $('#blockAdd').disabled=list.length>=60
  preview()
 }
 $('#blockAdd').onclick=()=>{
  const kind=$('#blockKind').value
  selected=list.length
  list.push({kind,x:fmt(p.W*.35),y:fmt(p.H*.35),w:fmt(kind==='Circle'?Math.min(p.W,p.H)*.2:p.W*(kind==='Line'?.7:.35)),h:fmt(p.H*(kind==='Line'?.7:.35)),depth:p.cutDepth,feed:kind==='Drill'?p.plunge:p.feed})
  render()
 }
 $('#keepBlocks').onclick=()=>{
  try{
   if(list.length)blockProgram(p,list)
   job=validate({...p,programBlocks:list});markDirty();modal.close();editor();toast('Program updated. Save the project to keep it.')
  }catch(e){out.textContent=e.message}
 }
 render()
}
