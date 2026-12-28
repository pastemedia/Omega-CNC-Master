let camAnimation=0
function stopCAM(){cancelAnimationFrame(camAnimation);camAnimation=0}
function camView(){
 const p=job,choices=camControls(p),z=mill(p)
 const fields=(...pairs)=>'<div class="fields">'+pairs.filter(Boolean).map(a=>field(...a)).join('')+'</div>'
 const group=(title,html,open=false)=>'<details '+(open?'open':'')+'><summary>'+title+'</summary>'+html+'</details>'
 const options=['All',...new Set(p.shape==='Artwork'?p.paths.map(a=>a.layer):['Cut'])]
 if(!options.includes(p.camLayer))options.push(p.camLayer)
 const setup=fields(['strategy','Strategy',choices.strategy],['camLayer','Layer',options],
  ['tool','Tool preset',Object.keys(toolBank)],['diameter','Diameter / kerf'],
  p.strategy==='Profile'&&['side','Compensation', ['Centre','Inside','Outside']],
  p.strategy==='Pocket'&&['stepOver','Stepover %'],p.strategy==='Hatch'&&['hatchPitch','Hatch pitch'],p.strategy==='Hatch'&&['hatchAxis','Hatch axis',choices.hatchAxis],['feed','Feed mm/min'],
  z&&['cutDepth','Depth'],z&&['passDepth','Stepdown'],z&&['thickness','Thickness'],z&&['clearance','Clearance'],
  ['sheetIndex','Sheet number'],['order','Order',choices.order],['direction','Winding',choices.direction])
 const limits=fields(['travelX','X travel'],['travelY','Y travel'],z&&['travelZ','Z travel'],['maxFeed','Max feed'],z&&['plunge','Plunge mm/min'],['rapid','Rapid mm/min'])
 const tabs=z&&p.strategy==='Profile'?group('Holding tabs',fields(['tabCount','Tabs per outer'],['tabWidth','Width'],['tabHeight','Height from base'])+'<p>Zero disables tabs. Verify positions near corners and openings.</p>',!!p.tabCount):''
 const zone=group('Exclusion zone',fields(['keepX','Left'],['keepY','Top'],['keepW','Width'],['keepH','Height'])+'<p>Measured from the upper left. Zero width and height disable the zone. Checked at all heights, including rapid moves.</p>',!!p.keepW)
 return '<div class="work cam"><div class="panel"><div class="spread"><h2>CAM setup</h2><small>mm</small></div><div class="row">'+(posts(p).includes('GRBL 1.1')?'<button class="primary" onclick="blockEditor()">Visual program</button><button onclick="linearDialog()">Check G-code</button>':'')+'<button onclick="toolShelf()">Tool library</button><button onclick="reviseOperation(&quot;add&quot;)">Add to operations</button><button onclick="tab=0;editor()">Edit stock</button></div>'+setup+tabs+group('Machine travel and rates',limits+'<p>Unset limits are zero. Enter actual measured travel before post-processing.</p>')+zone+(posts(p).length>1?fields(['controller','Simulation post',posts(p),true]):'<p>Geometry review only for this profile.</p>')+'</div><div id="camResult"></div></div>'
}
const toolKeys=['diameter','feed','plunge','passDepth','stepOver']
function toolShelf(){
 const list=read('tools',[])
 show('My tool library','<p>Save the current diameter, feed, plunge rate, stepdown and stepover on this device. Check values for each material.</p><label>Preset name<input id="toolName" maxlength="60" value="'+esc(job.tool==='Custom'?'':job.tool)+'"></label><div class="row"><button id="saveTool" class="primary">Save new preset</button></div><div id="toolList"></div>')
 $('#saveTool').onclick=()=>safe(()=>{
  const name=$('#toolName').value.trim()
  if(!name||list.some(v=>v.name===name)||list.length>=100)throw Error('Choose a unique name. Maximum 100 presets.')
  if(!(job.diameter>0&&job.diameter<=1000&&job.feed>=1&&job.feed<=10000&&job.plunge>0&&job.plunge<=10000&&job.passDepth>=.001&&job.stepOver>=5&&job.stepOver<=70))throw Error('Check diameter, rates, stepdown and stepover before saving')
  const values=Object.fromEntries(toolKeys.map(k=>[k,job[k]]))
  if(store('tools',[...list,{name,values}]))toolShelf()
 })
 for(const [index,entry] of list.entries()){
  const el=document.createElement('div'),v=entry.values
  el.className='block'
  el.innerHTML='<b>'+esc(entry.name)+'</b><p>Ø '+esc(v.diameter)+' mm · '+esc(v.feed)+' mm/min · '+esc(v.passDepth)+' mm stepdown</p><div class="row"><button>Apply</button><button>Remove</button></div>'
  el.querySelector('button').onclick=()=>safe(()=>{
   const next={...job,tool:'Custom'}
   for(const k of toolKeys)next[k]=v[k]
   job=validate(next);markDirty();modal.close();editor();toast('Applied '+entry.name)
  })
  el.querySelectorAll('button')[1].onclick=()=>{if(confirm('Remove this preset?')&&store('tools',list.filter((_,i)=>i!==index)))toolShelf()}
  $('#toolList').append(el)
 }
}
function camStats(m){
 const {stats:s}=m
 return '<div class="metrics">'+[['Cut XY',fmt(s.cut)+' mm'],['Rapid XY',fmt(s.rapid)+' mm'],['Z distance',fmt(s.vertical)+' mm'],['Cycle',fmt(m.minutes)+' min']].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'
}
function camMap(p,m){
 const sw=Math.max(p.W,p.H)/460,marker=sw*7.5
 const lines={rapid:[],cut:[],bridge:[],engrave:[],score:[]},seen=new Set()
 let from=[0,p.H]
 for(const v of m.moves){
  if(v.kind==='delay')continue
  const to=[v.x,v.y]
  if(dist(from,to)>0){
   const role=m.items[v.index].layer.toLowerCase()
   const k=v.kind==='cut'?role:v.kind,segment='M'+from.join(' ')+'L'+to.join(' ')
   if(!seen.has(k+segment))lines[k].push(segment)
   seen.add(k+segment)
  }
  from=to
 }
 const colors={rapid:'#8197aa',cut:inks.Cut,bridge:'#ed4e3b',score:inks.Score,engrave:inks.Engrave}
 const zone=p.keepW?'<rect x="'+p.keepX+'" y="'+p.keepY+'" width="'+p.keepW+'" height="'+p.keepH+'" fill="#fca5a5" stroke="#d33636"/>':''
 const routes=Object.entries(lines).map(([k,d])=>'<path fill="none" d="'+d.join('')+'" stroke="'+colors[k]+'" stroke-width="'+(k==='bridge'?3*sw:sw)+'" '+(k==='rapid'?'stroke-dasharray="'+(sw*4)+' '+(sw*3)+'"':'')+'/>').join('')
 const starts=m.items.slice(0,60).map(({line},i)=>'<g transform="translate('+line[0].join(' ')+')"><circle r="'+marker+'" fill="#233951"/><text fill="white" text-anchor="middle" y="'+marker*.35+'" font-size="'+marker+'">'+(i+1)+'</text></g>').join('')
 return '<div class="cam-map"><svg id="toolmap" viewBox="'+[-marker*2,-marker*2,p.W+marker*4,p.H+marker*4].join(' ')+'"><rect width="'+p.W+'" height="'+p.H+'" fill="white" stroke="#c8d5df"/>'+zone+routes+starts+'<circle id="millDot" fill="#e98a27" stroke="white" stroke-width="'+sw+'" cy="'+p.H+'" r="'+marker*.9+'"/></svg></div><div class="row cam-play"><button class="primary" id="startTool">Play</button><input id="timeline" aria-label="Simulation position" type="range" min="0" max="10000" value="0"><button id="rewind">Reset</button></div><div id="moveReadout"></div>'
}
function connectMap(m){
 const player=$('#startTool'),dot=$('#millDot'),bar=$('#timeline'),label=$('#moveReadout')
 let elapsed=0,last=0
 const duration=Math.max(3500,Math.min(60000,m.minutes*60000))
 function seek(f){
  elapsed=f*duration
  bar.value=Math.round(f*10000)
  const {move,x,y,z}=sampleMove(job,m,f)
  dot.setAttribute('cx',x);dot.setAttribute('cy',y)
  label.textContent=(move.kind==='delay'?'Wait':'Path '+(move.index+1)+' / '+m.paths.length+' · pass '+move.pass+' · '+move.kind)+'   X '+x+'   Y '+fmt(job.H-y)+'   Z '+z+'   · '+fmt(m.minutes*f)+' min'
 }
 function pause(){stopCAM();player.textContent='Play'}
 function frame(t){
  if(!player.isConnected||player.closest('dialog:not([open])'))return pause()
  seek(Math.min(1,(elapsed+(last?t-last:0))/duration));last=t
  if(elapsed>=duration-1e-6)pause();else camAnimation=requestAnimationFrame(frame)
 }
 player.onclick=()=>{
  if(camAnimation)return pause()
  if(elapsed>=duration-1e-6)seek(0)
  player.textContent='Pause';last=0;camAnimation=requestAnimationFrame(frame)
 }
 bar.oninput=()=>{pause();seek(+bar.value/10000)}
 $('#rewind').onclick=()=>{pause();seek(0)}
 seek(0)
}
function saveMoves(){
 safe(()=>{
  const m=motion(job)
  const rows=m.moves.map(v=>[v.kind,v.index===undefined?'':v.index+1,v.pass,v.x,v.y===undefined?'':fmt(job.H-v.y),v.z,v.feed,fmt(v.minutes)].join(','))
  download(job.id+'-sheet-'+job.sheetIndex+'-moves.csv',['Motion,Path,Pass,X mm,Y mm,Z mm,Rate mm per min,Elapsed min',...rows].join('\r\n'))
 })
}
function refreshCAM(){
 stopCAM()
 const host=$('#camResult'),p=job
 try{
  const r=plan(p),m=motion(p,r),sheet=sheetJob(p,r)
  const notices=[]
  if(p.strategy==='Hatch')notices.push('Serpentine fill. Gaps are traversed as rapids.')
  if(p.strategy==='Engrave')notices.push('Centreline engraving. Check depth and select the intended artwork layer.')
  if(p.strategy==='Pocket')notices.push('Concentric roughing approximation. Verify tight corners and remaining stock.')
  if(p.strategy==='Drill')notices.push('Drill locations are the centres of circles. Each peck retracts to full clearance.')
  if(p.order==='Drawing order')notices.push('Input order may release outer pieces before holes.')
  if(mill(p)&&!p.diameter)notices.push('Point tool preview. Enter a cutter diameter to check its swept width.')
  if(!envelope(p).every(Boolean)||mill(p)&&!p.travelZ)notices.push('Travel is partially unset. Verify machine limits before reviewing any post.')
  const schedule=m.items.slice(0,100).map((a,i)=>'<tr><td>'+(i+1)+'</td><td>'+a.copy+'</td><td style="color:'+inks[a.layer]+'">'+a.layer+'</td><td>'+a.line[0][0]+'</td><td>'+fmt(p.H-a.line[0][1])+'</td></tr>').join('')
  host.innerHTML='<div class="panel"><div class="spread"><h2>Toolpath review</h2><span class="badge">Sheet '+p.sheetIndex+' / '+Math.ceil(p.q/r.n)+'</span></div><p>'+sheet.q+' piece'+(sheet.q===1?'':'s')+' · '+m.paths.length+' path'+(m.paths.length===1?'':'s')+' · '+m.passes+' depth pass'+(m.passes===1?'':'es')+' · '+m.repeats+' cycle'+(m.repeats===1?'':'s')+'</p>'+camStats(m)+camMap(p,m)+'<p>Dashed rapid moves · red bridges · orange cursor · first 60 entries numbered. Coordinates use the lower left and Z zero at stock top.</p><div class="row"><button onclick="sweptView()">Tool footprint</button><button onclick="saveMoves()">Motion CSV</button><button onclick="dxf()">Review DXF</button>'+(p.controller!=='Unspecified'?'<button class="primary" onclick="codePreview()">Review '+esc(p.controller)+'</button>':'')+'</div><div class="note">Offline simulation only. '+notices.join(' ')+' Estimate assumes constant feed, starts at clearance and excludes acceleration, tool changes and setup. Verify fixtures and material independently.</div><details><summary>Path order · first 100</summary><table><thead><tr><th>Path</th><th>Piece</th><th>Layer</th><th>X</th><th>Y</th></tr></thead><tbody>'+schedule+'</tbody></table></details></div>'
  connectMap(m)
 }catch(e){host.innerHTML='<div class="note bad">'+esc(e.message)+'</div>'}
}
function toolPreview(){
 safe(()=>{
  stopCAM()
  const m=motion(job)
  show('Toolpath · sheet '+job.sheetIndex,camMap(job,m)+'<p>Centre lines and dashed rapid moves. Playback speed is illustrative.</p>')
  connectMap(m)
 })
}
function codePreview(){
 safe(()=>{
  const code=dryRun(job),plot=job.controller==='HP-GL review'
  show(job.controller+' · offline simulation','<p>Commands can move machinery. For offline simulation only. No tool activation or hardware checks. '+(job.controller.endsWith('XYZ')?'Stock top Z0. Assumes initial clearance at lower left.':'XY projection only. No Z clearance.')+'</p><pre>'+esc(code.slice(0,8000))+(code.length>8000?'\n… Download for full text.':'')+'</pre><button id="savePost">Save simulation text</button>')
  $('#savePost').onclick=()=>download(job.id+'-sheet-'+job.sheetIndex+(plot?'.plt.txt':'.nc.txt'),code)
 })
}
function sweptView(){
 safe(()=>{
  const p=job,m=motion(p)
  if(p.diameter<=0)throw Error('Enter a tool diameter or kerf to inspect the footprint')
  show('Tool footprint · sheet '+p.sheetIndex,'<p>Teal shows material reached by the circular tool at this depth or deeper. Gaps show stock left between paths.</p><canvas id="swept" style="width:100%;margin:15px 0"></canvas><label id="depthText">Depth</label><input aria-labelledby="depthText" id="slice" type="range" min="0" max="1000" value="1000"><p id="coverage"></p><button id="imageSave">Save PNG</button><p>Approximate raster view. Assumes a flat-ended tool. Ignores tool taper, runout and machine dynamics.</p>')
  const c=$('#swept'),ctx=c.getContext('2d',{willReadFrequently:true}),slider=$('#slice')
  const scale=1280/Math.max(p.W,p.H)
  c.width=Math.max(1,Math.round(p.W*scale));c.height=Math.max(1,Math.round(p.H*scale))
  const draw=()=>{
   const depth=mill(p)?fmt(p.cutDepth*slider.value/1000):0
   $('#depthText').textContent='Depth below surface · '+depth+' mm'
   slider.disabled=!mill(p)
   ctx.fillStyle='#eaf0f4';ctx.fillRect(0,0,c.width,c.height)
   ctx.fillStyle=ctx.strokeStyle='#11796a';ctx.lineWidth=scale*p.diameter;ctx.lineCap='round'
   let old=null
   for(const v of m.moves){
    if(v.kind==='delay')continue
    if(old&&v.z<=-depth&&['cut','bridge','plunge','tab'].includes(v.kind)){
     ctx.beginPath()
     if(old.x===v.x&&old.y===v.y){
      ctx.arc(v.x*scale,v.y*scale,p.diameter*scale/2,0,2*Math.PI);ctx.fill()
     }else{
      ctx.moveTo(old.x*scale,old.y*scale);ctx.lineTo(v.x*scale,v.y*scale);ctx.stroke()
     }
    }
    old=v
   }
   const pixels=ctx.getImageData(0,0,c.width,c.height).data
   let n=0
   for(let i=0;i<pixels.length;i+=4)if(pixels[i]<126)n++
   $('#coverage').textContent=p.diameter*scale<2?'Tool width is below two pixels. Area estimate unavailable.':'Approx. '+fmt(n/scale/scale)+' mm² swept at this depth.'
  }
  slider.oninput=draw;draw()
  $('#imageSave').onclick=()=>{const link=document.createElement('a');link.download=p.id+'-footprint.png';link.href=c.toDataURL();link.click()}
 })
}

function reviseOperation(action,i){
 safe(()=>{
  const list=job.operations.slice()
  if(action==='load'){
   job={...job,...takeOperation(list[i])}
   tab=8
  }else if(action==='remove'){
   if(!confirm('Remove operation '+(i+1)+'?'))return
   list.splice(i,1)
  }else if(action==='up'||action==='down'){
   const target=i+(action==='up'?-1:1)
   if(target<0||target>=list.length)return
   list.splice(target,0,list.splice(i,1)[0])
  }else{
   const current=operationJob(job,job)
   motion(current)
   if(action==='replace'&&!confirm('Replace operation '+(i+1)+' with current CAM settings?'))return
   list[action==='add'?list.length:i]=takeOperation(current)
   checkOperations({...job,operations:list})
   tab=9
  }
  job.operations=list
  markDirty()
  editor()
 })
}
function operationLabel(o){
 return o.camLayer+' · '+o.strategy+' · '+o.tool+' (Ø '+o.diameter+' mm)'
}
function operationsView(){
 const p=job
 let planResult,summary=''
 if(p.operations.length){
  try{
   planResult=operationPlan(p)
   const r=planResult
   summary='<div class="spread"><h2>'+fmt(r.minutes)+' min · '+r.moves+' moves · '+r.changes+' tool changes</h2><div class="row"><button onclick="exportOperations(false)">Setup sheet</button><button onclick="exportOperations(true)">Review package</button></div></div>'
  }catch(e){summary='<p role="alert"><b>'+esc(e.message)+'</b> · Exports blocked</p>'}
 }
 const button=(label,a,i)=>'<button onclick="reviseOperation(&quot;'+a+'&quot;,'+i+')">'+label+'</button>'
 const cards=p.operations.map((op,i)=>{
  const r=planResult?.rows[i]
  return '<div class="block"><div class="spread"><b>'+(i+1)+' &nbsp; '+esc(operationLabel(op))+'</b><div class="row">'+
   (i?button('Move up','up',i):'')+(i+1<p.operations.length?button('Move down','down',i):'')+button('Load in CAM','load',i)+button('Replace with current','replace',i)+button('Remove','remove',i)+'</div></div><p>'+
   (r?(r.change?'<strong>Change tool · </strong>':'')+fmt(r.start)+' min start · '+fmt(r.minutes)+' min duration · '+r.paths+' paths · ':'')+
   op.feed+' mm/min'+(mill(p)?' · '+op.cutDepth+' mm deep · '+op.passDepth+' mm stepdown':'')+'</p></div>'
 }).join('')
 return '<div class="panel"><div class="spread"><h2>Operation order · Sheet '+p.sheetIndex+'</h2><span class="badge">Offline simulation</span></div><p>Load a step to edit it in CAM, then return here and replace it. Stock, artwork, sheet, fixtures and sequence apply to every step. Check that marking and internal cuts precede release cuts.</p>'+
 '<div class="spread"><p>Current CAM · '+esc(operationLabel(p))+'</p><div class="row"><button onclick="tab=8;editor()">Edit CAM</button><button class="primary" onclick="reviseOperation(&quot;add&quot;)">Add current operation</button></div></div>'+
 summary+(cards||'<p>Choose a layer and strategy in CAM. Add up to 12 operations and save the project to keep them.</p>')+
 '<p>Each step restarts at the origin. Estimates exclude repositioning between steps and tool changes. Setup sheet exports text. Review package requires a supported post for every step. Never send simulations to equipment.</p></div>'
}
function exportOperations(postsRequested){
 safe(()=>{
  const r=operationPlan(job,postsRequested),file=job.id+'-sheet-'+r.sheet
  const warning='OFFLINE REVIEW ONLY. Independent simulations from origin. Never send to equipment.'
  if(postsRequested){
   download(file+'-review.json',JSON.stringify({warning,controller:job.controller,project:job.name,stock:[job.W,job.H,job.thickness],...r},null,2),'application/json')
   return
  }
  const lines=[warning,job.name,job.id+' · '+job.material+' · '+job.W+' × '+job.H+' mm · Sheet '+r.sheet,
   fmt(r.minutes)+' min excluding changes and repositioning · '+r.changes+' tool changes']
  for(const row of r.rows){
   const o=row.settings
   lines.push('',row.number+'. '+operationLabel(o)+(row.change?' — CHANGE TOOL':''),
    fmt(row.start)+' min start · '+fmt(row.minutes)+' min duration · '+row.paths+' paths · '+row.passes+' passes',
    o.feed+' mm/min feed · '+o.rapid+' mm/min rapid · '+o.side+' · '+o.order+' · '+o.direction)
   if(mill(job))lines.push(o.cutDepth+' mm depth · '+o.passDepth+' mm stepdown · '+o.plunge+' mm/min plunge · '+o.clearance+' mm clearance')
   if(o.tabCount)lines.push(o.tabCount+' tabs per outer · '+o.tabWidth+' × '+o.tabHeight+' mm')
   if(o.strategy==='Hatch')lines.push(o.hatchAxis+' · '+o.hatchPitch+' mm pitch')
   if(o.strategy==='Pocket')lines.push(o.stepOver+'% stepover')
  }
  download(file+'-setup.txt',lines.join('\r\n'))
 })
}
