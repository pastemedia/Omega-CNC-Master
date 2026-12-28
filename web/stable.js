// Setup helpers use the same dimensional rules as the job planner.
const stockFormats=[['A4',210,297],['A3',297,420],['SRA3',320,450],['A2',420,594],['SRA2',450,640],['B2',500,707],['B1',707,1000],['Board',1000,1400]]
function stockChoices(p){
 const rows=[],seen=new Set()
 const compare=(label,W,H)=>{
  const id=W+'x'+H
  if(seen.has(id))return
  seen.add(id)
  try{
   const r=plan({...p,W,H})
   if(!r.n)return
   const count=Math.ceil(p.q/r.n)
   rows.push({label,W,H,count,per:r.n,area:count*W*H})
  }catch{ /* The combination does not meet the current job constraints. */ }
 }
 compare('Current',p.W,p.H)
 for(const [label,w,h] of stockFormats){
  compare(label,w,h)
  if(p.grain==='Free')compare(label,h,w)
 }
 return rows.sort((a,b)=>a.area-b.area||a.count-b.count)
}
function setupAdvice(p,r){
 const k=r.k,notes=[]
 if(k==='print'){
  notes.push('Allow '+fmt(p.w+2*p.bleed)+' × '+fmt(p.h+2*p.bleed)+' mm per piece including bleed. Confirm the '+p.gripper+' mm gripper allowance with the press operator.')
  notes.push(p.duplex==='Single sided'?'Check colour bars, registration targets and trim clearance.':'Check the '+(p.duplex==='Work and turn'?'left/right':'top/bottom')+' split on a folded proof. Confirm back alignment before estimating spoilage.')
 }else if(k==='box'){
  notes.push('Flat envelope · '+fmt(2*(p.w+p.depth)+p.tab)+' × '+fmt(p.h+2*p.depth)+' mm including glue tab.')
  notes.push('Check grain, board thickness and fold allowances. Assemble a physical mock-up. This concept does not include a tested locking closure.')
 }else if(k==='fold'){
  notes.push('Panel widths · '+[...Array(p.panels-1).fill(fmt(r.panel)),fmt(p.W-(p.panels-1)*r.panel)].join(' / ')+' mm')
  notes.push('Check fold direction, tuck clearance and paper grain with a folded proof.')
 }else if(k==='book'){
  notes.push('Use '+Math.ceil(p.pages/p.signature)+' signatures of '+p.signature+' pages. Verify the estimated '+fmt(r.spine)+' mm spine against a physical stack.')
  notes.push('Check pagination, cover hinges and blank pages. Review the pagination CSV before binding.')
 }else if(k==='guillotine'||k==='sheet'){
  notes.push('Place '+r.nx+' across × '+r.ny+' down. Confirm reference edges, clamp allowance and grain before trimming.')
 }else if(k==='path'){
  notes.push('Confirm material, '+(p.diameter?fmt(p.diameter)+' mm tool width':'tool width (unset)')+', origin and fixture clearance. Review the selected sheet in CAM.')
  if(!p.travelX||!p.travelY||mill(p)&&!p.travelZ)notes.push('Travel is incomplete. Use Equipment record to enter measured limits.')
  if(p.paths.some(a=>a.layer!=='Cut'))notes.push('Review each artwork layer separately. Mark and score before cutting the outer profile.')
 }else notes.push('This template supplies a job ticket. Record equipment details and check the sequence against the machine manual.')
 return notes
}
function setupAssistant(){
 const p=job,k=kind(byID(p.id)),canFit=['box','sheet','print','path','guillotine'].includes(k)
 let notes
 try{notes=setupAdvice(p,plan(p))}catch(e){notes=[e.message]}
 const rows=canFit?stockChoices(p):[]
 const list=rows.map((v,i)=>'<button class="formatRow" data-format="'+i+'"><span><b>'+v.label+'</b> · '+v.W+' × '+v.H+'</span><span>'+v.per+' up</span><span>'+v.count+' sheets</span><b>'+fmt(v.area/1e6)+' m²</b></button>').join('')
 show('Setup assistant','<p>'+esc(byID(p.id).name)+' · '+esc(p.material)+'</p><div class="block">'+notes.map(t=>'<p>'+esc(t)+'</p>').join('')+'</div>'+
 (canFit?'<h3>Compare stock sizes</h3><p>Select a row to apply its size in mm and return to sheet 1. Sorted by total nominal area. Stock availability, prices and spoilage are excluded. Verify actual grain and update stock cost after changes.</p><div id="formats">'+(list||'No standard sheet fits. Check dimensions, travel and margins.')+'</div>':'')+
 '<div class="row"><button onclick="modal.close();tab=3;editor()">Equipment record</button><button onclick="modal.close();tab=13;editor()">Review project</button></div>')
 for(const b of modal.querySelectorAll('[data-format]'))b.onclick=()=>safe(()=>{
  const {W,H}=rows[Number(b.dataset.format)]
  const next=validate({...job,W,H,sheetIndex:1})
  plan(next)
  job=next;markDirty();modal.close();editor();toast('Stock updated. Recheck material price and fixture clearance.')
 })
}
function sampleGallery(){
 show('Example gallery','<p>Open an editable copy. All dimensions, rates and prices are illustrative.</p><div class="row galleryFilters"><input type="search" id="findExample" placeholder="Search examples" aria-label="Search examples"><select id="exampleGroup" aria-label="Example industry"><option value="">All industries</option>'+Object.entries(groups).map(([k,[title]])=>'<option value="'+k+'">'+esc(title)+'</option>').join('')+'</select></div><div id="exampleGallery"></div>')
 const container=$('#exampleGallery')
 function render(){
  const group=$('#exampleGroup').value,q=$('#findExample').value.trim().toLowerCase()
  container.replaceChildren()
  const indices=wizardExamples.map((_,i)=>i).sort((a,b)=>Number(b>=10)-Number(a>=10))
  for(const i of indices){
   const p=wizardExamples[i],t=byID(p.id)
   if(group&&group!==t.g||![p.name,p.id,p.material,t.name,t.category].join(' ').toLowerCase().includes(q))continue
   const r=plan(p),card=document.createElement('button')
   card.className='exampleCard';card.dataset.sample=i
   card.innerHTML='<div class="exampleArt">'+drawing(p,r)+'</div><small>'+esc(t.id)+' · '+esc(types[r.k])+'</small><b>'+esc(p.name)+'</b><small>'+esc(p.material)+' · '+p.W+' × '+p.H+' mm</small>'
   card.onclick=()=>{modal.close();edit(p.id,'',wizardBase('sample-'+i));markDirty();tab=p.rungs.length?12:p.batch.length?10:p.operations.length?9:p.ioMap.length?11:0;editor()}
   container.append(card)
  }
  if(!container.childElementCount)container.textContent='No examples match. Clear the filters to see all projects.'
 }
 $('#findExample').oninput=render;$('#exampleGroup').onchange=render;render()
}

function inspectLibrary(raw){
 const entries=[],keys=new Set()
 let rejected=0
 try{
  const records=JSON.parse(raw??'[]')
  if(!Array.isArray(records))throw Error()
  for(const item of records){
   try{
    const {key,p}=item
    if(typeof key!=='string'||!/^[a-zA-Z0-9_-]+$/.test(key)||keys.has(key)||!byID(p.id))throw Error()
    entries.push({key,p:validate(p)})
    keys.add(key)
   }catch{rejected++}
  }
 }catch{rejected++}
 return {entries,rejected,raw:rejected?raw:null}
}
function loadLibrary(){
 try{return inspectLibrary(localStorage.getItem('omega1jobs'))}
 catch{return {entries:[],unavailable:true}}
}
function recoveryPanel(){
 const {raw,rejected,unavailable}=libraryState
 let draft=null,draftText
 try{
  draftText=localStorage.getItem('omega1draft')
  if(draftText)draft=validate(JSON.parse(draftText).p)
 }catch{}
 show('Recovery','<p>'+saved.length+' readable projects. Use Backups to export saved projects.</p>'+
 (unavailable?'<p>Local storage unavailable. Export your work as .ocnc files.</p>':'')+
 (rejected?'<div class="block">Library is read-only. Unreadable or duplicate records detected. Download the original before repairing. Repair keeps readable projects and archives the original locally. Close other windows first.</div><button id="rawLibrary">Download original</button><button disabled id="repairLibrary">Repair library</button>':'')+
 '<h3>Last draft</h3>'+(draft?'<p>'+esc(draft.name)+'</p><button id="downloadDraft">Download draft</button><button id="openDraft">Open as copy</button>':draftText?'<button id="rawDraft">Download unreadable draft</button>':'No recoverable draft.')+
 (read('repairArchive',null)?.raw?'<p><button id="oldLibrary">Download previous library</button></p>':''))
 if(draft){
  $('#downloadDraft').onclick=()=>download('Draft.ocnc',JSON.stringify({version:7,project:draft}))
  $('#openDraft').onclick=()=>{modal.close();edit(draft.id,'',draft);markDirty()}
 }else if(draftText)$('#rawDraft').onclick=()=>download('Draft.txt',draftText)
 if($('#oldLibrary'))$('#oldLibrary').onclick=()=>download('Previous-library.txt',read('repairArchive',{}).raw)
 if(rejected){
  $('#rawLibrary').onclick=()=>{download('Original-library.txt',raw);$('#repairLibrary').disabled=false}
  $('#repairLibrary').onclick=()=>safe(()=>{
   if(!confirm('Confirm you saved the original file. Replace the library with '+saved.length+' readable projects and replace any previous repair archive?'))return
   if(localStorage.getItem('omega1jobs')!==raw)throw Error('Library changed. Reload before repairing.')
   localStorage.setItem('omega1repairArchive',JSON.stringify({raw}))
   localStorage.setItem('omega1jobs',JSON.stringify(saved))
   libraryState=loadLibrary()
   modal.close();browse('jobs');toast('Library repaired. Check your projects and make a backup.')
  })
 }
}

// A first job uses the same CAM, project and post checks as later edits.
const cncFamilies={
 'CNC-002':['Router · XYZ',['GRBL 1.1 XYZ','LinuxCNC XYZ']],
 'LAS-001':['Laser · XY',['GRBL 1.1']],
 'SIG-001':['Vinyl plotter · XY',['HP-GL review']]
}
function axisScale(steps,commanded,actual){
 if(![steps,commanded,actual].every(v=>Number.isFinite(v)&&v>0))throw Error('Enter positive scale and distances')
 const value=steps*commanded/actual
 if(!Number.isFinite(value)||value<.001||value>1e7)throw Error('Check axis scale and units')
 return Math.round(value*1000)/1000
}
function firstProgram(data){
 const {id,controller,axes,pattern}=data
 if(!Object.hasOwn(cncFamilies,id)||!cncFamilies[id][1].includes(controller))throw Error('Choose a compatible simulation')
 const xyz=id==='CNC-002'
 if(!['Rectangle','Ellipse',...(xyz?['Pocket','Drill','Drill array']:[])].includes(pattern))throw Error('Unsupported first operation')
 if(!data.name.trim()||data.name.length>60)throw Error('Name the machine first')
 if(!Array.isArray(axes)||axes.length!==(xyz?3:2))throw Error('Check axis count')
 const drives=axes.map(({travel,limit,steps,commanded,actual},i)=>{
  if(![travel,limit].every(n=>Number.isFinite(n)&&n>=1&&n<=100000))throw Error('Enter measured travel and maximum feed for '+'XYZ'[i])
  let detail='XYZ'[i]+' · '+travel+' mm · '+limit+' mm/min'
  if(steps!=null||commanded!=null||actual!=null){
   if(!Number.isFinite(steps)||steps<=0||steps>1e7)throw Error('Check steps/mm on '+'XYZ'[i])
   detail+=' · '+steps+' steps/mm'
   if(commanded!=null||actual!=null)detail+=' · review '+axisScale(steps,commanded,actual)+' steps/mm from '+commanded+' requested / '+actual+' measured'
  }
  return detail
 }).join('\n')
 const drill=pattern==='Drill',d=data.diameter
 if(!Number.isFinite(d)||d<.001)throw Error('Enter a measured tool diameter, kerf or blade width')
 const maxFeed=Math.min(...axes.map(a=>a.limit))
 const p=validate({...defaults(id),name:data.name.trim()+' · First program',machineModel:data.name.trim(),intent:'New machine',
  firmware:data.firmware,drives,controller,axes:axes.length,travelX:axes[0].travel,travelY:axes[1].travel,travelZ:axes[2]?.travel||0,maxFeed,
  W:data.W,H:data.H,m:data.m,w:drill?d:data.w,h:drill?d:data.h,diameter:d,feed:data.feed,rapid:Math.min(1800,maxFeed),
  shape:drill||pattern==='Ellipse'?'Ellipse':'Rectangle',strategy:drill?'Drill':pattern==='Pocket'?'Pocket':'Profile',
  ...(xyz?{thickness:data.thickness,cutDepth:data.cutDepth,passDepth:data.passDepth,plunge:data.plunge,clearance:data.clearance}:{}),
  ...(pattern==='Drill array'?drillArray(data):{}),
  q:1,rotate:false,notes:'First program · simulation only. Confirm work zero, units, tool, clamps and homing independently.'})
 if(p.m<d/2)throw Error('Reserve at least the tool radius at each edge')
 const m=motion(p),code=formatSimulation(p,m)
 if(!m.moves.length)throw Error('Empty toolpath')
 return {p,m,code}
}
function cncSetup(){
 const input=(id,title,value='',type='number')=>'<label>'+title+'<input id="cn_'+id+'" type="'+type+'" '+(type==='number'?'step="any"':'maxlength="60"')+' value="'+value+'"></label>'
 const options=values=>values.map(v=>'<option>'+esc(v)+'</option>').join('')
 show('Set up CNC','<p>Start a new simulation project. Enter measured limits in mm and mm/min. Program dimensions below are examples. The tool stays off.</p>'+
 '<div class="fields"><label>Machine<select id="cn_id">'+Object.entries(cncFamilies).map(([id,[label]])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select></label>'+
 input('name','Machine name','','text')+'<label>Simulation format<select id="cn_controller"></select></label>'+input('firmware','Firmware / revision','','text')+'</div>'+
 '<h3>1 · Axis limits</h3><div id="cn_report"><details><summary>Import GRBL settings from a saved $$ report</summary><textarea id="cn_dump" rows="5"></textarea><button id="cn_use">Read axis values</button><p id="cn_message"></p></details></div>'+
 '<p>Optional calibration uses existing measurements. Enter current steps/mm and both distances to calculate a suggested scale. No settings are written.</p><div id="cn_axes"></div>'+
 '<h3>2 · First program</h3><div class="fields"><label>Operation<select id="cn_pattern"></select></label>'+input('diameter','Tool / kerf / blade width',1)+input('W','Stock width',100)+input('H','Stock height',80)+input('m','Edge margin',10)+input('feed','Program feed',200)+'</div>'+
 '<div id="cn_size"><div class="fields">'+input('w','Shape width',40)+input('h','Shape height',30)+'</div></div>'+
 '<div id="cn_grid" hidden><div class="fields">'+input('columns','Columns',3)+input('rows','Rows',2)+input('pitchX','X pitch',20)+input('pitchY','Y pitch',15)+'</div><p>Pitches are centre distances. Margin is measured to the top and left of the hole outlines.</p></div>'+
 '<div id="cn_mill"><div class="fields">'+input('thickness','Stock thickness',3)+input('cutDepth','Total depth',1)+input('passDepth','Depth per pass',.5)+input('clearance','Clearance above stock',3)+input('plunge','Plunge feed',80)+'</div></div>'+
 '<p>Drill makes one hole matching the tool diameter. Profiles follow the centre line. X/Y zero is the bottom left of the stock. Router Z zero is the stock surface.</p>'+
 '<button class="primary" id="cn_check">Preview program</button><div id="cn_result" aria-live="polite"></div>')
 const el=k=>$('#cn_'+k),value=k=>el(k).value,number=k=>value(k)===''?null:el(k).valueAsNumber
 const result=el('result')
 const axisKeys=['travel','limit','steps','commanded','actual']
 const axisList=()=>value('id')==='CNC-002'?['X','Y','Z']:['X','Y']
 function family(){
  const xyz=value('id')==='CNC-002'
  el('controller').innerHTML=options(cncFamilies[value('id')][1])
  el('pattern').innerHTML=options(['Rectangle','Ellipse',...(xyz?['Pocket','Drill','Drill array']:[])])
  el('mill').hidden=!xyz;el('size').hidden=false;el('grid').hidden=true
  el('report').hidden=!value('controller').startsWith('GRBL')
  el('axes').innerHTML=axisList().map(a=>'<div class="block"><b>'+a+' axis</b><div class="fields">'+axisKeys.map((key,i)=>input(a+key,['Travel','Maximum feed','Steps/mm','Requested distance','Measured distance'][i])).join('')+'</div></div>').join('')
  el('message').textContent='';el('dump').value=''
 }
 family()
 el('id').onchange=family
 el('pattern').onchange=()=>{el('size').hidden=value('pattern').startsWith('Drill');el('grid').hidden=value('pattern')!=='Drill array'}
 el('controller').onchange=()=>el('report').hidden=!value('controller').startsWith('GRBL')
 const invalidate=()=>result.replaceChildren()
 modal.addEventListener('input',invalidate)
 modal.addEventListener('change',invalidate)
 modal.addEventListener('close',()=>{modal.removeEventListener('input',invalidate);modal.removeEventListener('change',invalidate)},{once:true})
 el('use').onclick=()=>{
  invalidate()
  try{
   const axes=controllerReport(value('dump'),axisList().length)
   if(axes.some(a=>![a.steps,a.feed].every(n=>Number.isFinite(n)&&n>0)))throw Error('Include steps/mm and maximum feeds for every axis')
   axisList().forEach((a,i)=>{
    const v=axes[i]
    ;[v.travel,v.feed,v.steps,'',''].forEach((n,j)=>el(a+axisKeys[j]).value=n)
   })
   el('message').textContent='Copied controller values. Verify usable travel and feeds separately.'
  }catch(e){el('message').textContent=e.message}
 }
 el('check').onclick=()=>{
  try{
   const axes=axisList().map(a=>Object.fromEntries(axisKeys.map(k=>[k,number(a+k)])))
   const data=Object.fromEntries(['columns','rows','pitchX','pitchY','W','H','m','w','h','feed','diameter','thickness','cutDepth','passDepth','plunge','clearance'].map(k=>[k,number(k)]))
   for(const k of ['name','id','controller','firmware','pattern'])data[k]=value(k)
   const {p,m,code}=firstProgram({...data,axes})
   const report=[p.name,p.controller+' · simulation only',p.drives,'Feed ceiling · '+p.maxFeed+' mm/min across axes',m.moves.length+' moves · '+m.passes+' passes', 'Review homing, end stops, emergency stop, units, work zero, tool and fixture clearance independently. No machine has been commissioned.'].join('\n')
   result.innerHTML='<h3>3 · Review</h3><pre>'+esc(report)+'</pre><div class="row"><button class="primary" id="cn_open">Open in CAM</button>'+(p.controller==='GRBL 1.1 XYZ'?'<button id="cn_board">Continue to motherboard</button>':'')+'<button id="cn_save">Download setup and program</button></div><pre style="max-height:260px;overflow:auto">'+esc(code.slice(0,12000))+(code.length>12000?'\nPreview truncated':'')+'</pre>'
   el('save').onclick=()=>download('CNC-review.txt',report+'\n\n'+code)
   if(el('board'))el('board').onclick=()=>{modal.close();edit(p.id,'',p);markDirty();tab=2;editor();boardSetup()}
   el('open').onclick=()=>{modal.close();edit(p.id,'',p);markDirty();tab=8;editor()}
  }catch(e){result.textContent=e.message}
  result.scrollIntoView({block:'nearest'})
 }
}

function reviewLinear(p,source){
 if(source.length>2e6)throw Error('Use a program under 2 MB')
 checkStock(validate(p))
 if(!p.travelX||!p.travelY||!p.maxFeed||!p.diameter)throw Error('Enter travel, maximum feed and tool width before checking')
 if((p.keepW||p.keepH)&&(!p.keepW||!p.keepH||p.keepX+p.keepW>p.W||p.keepY+p.keepH>p.H))throw Error('Check exclusion zone')
 const xyz=mill(p),radius=p.diameter/2
 if(xyz&&(!p.travelZ||!p.clearance||p.clearance+p.cutDepth>p.travelZ||p.cutDepth>p.thickness))throw Error('Check Z travel, stock, clearance and depth')
 let x=0,y=0,z=0,feed=0,rapid=0,linear=0,ended=false,positioned=false
 const modes=new Set(),moves=[]
 for(const [i,raw] of source.split(/\r?\n/).entries()){
  const fail=reason=>{throw Error('Line '+(i+1)+' · '+reason)}
  const line=raw.split(';')[0].trim().toUpperCase()
  if(!line||/^\([^()]*\)$/.test(line))continue
  if(ended)fail('Unexpected block after program end')
  if(/^M(2|30)$/.test(line)){ended=true;continue}
  if(['M5','M9','M5 M9','G40 G49 G80','G61'].includes(line))continue
  const words=line.split(/\s+/)
  if(words.every(w=>['G21','G90','G17','G94'].includes(w))){words.forEach(w=>modes.add(w));continue}
  if(!['G0','G00','G1','G01'].includes(words[0]))fail('Only explicit G0 and G1 motion is supported')
  if(!['G21','G90','G94'].every(w=>modes.has(w)))fail('Declare G21 G90 G94 before motion')
  const fast=Number(words.shift().slice(1))===0,values={}
  for(const word of words){
   const key=word[0]
   if(!/^[XYZF][+-]?\d+(\.\d+)?$/.test(word)||Object.hasOwn(values,key)||!Number.isFinite(+word.slice(1)))fail('Unsupported or duplicate word '+word.slice(0,30))
   values[key]=+word.slice(1)
  }
  const xy='X' in values||'Y' in values,vertical='Z' in values
  if(xy===vertical||vertical&&!xyz)fail('Use separate XY and router Z blocks')
  if('F' in values){
   if(fast||values.F<=0||values.F>p.maxFeed)fail('Check programmed feed against the machine limit')
   feed=values.F
  }
  if(!fast&&!feed)fail('Missing feed')
  const X=values.X??x,Y=values.Y??y,Z=values.Z??z
  if(xy){
   if(X<radius||Y<radius||X>p.W-radius||Y>p.H-radius)fail('Tool extends beyond stock')
   if(!fast&&!positioned)fail('Position with G0 before feeding')
   if(xyz&&fast&&z<p.clearance)fail('XY rapid below clearance')
   positioned=true
  }else{
   if(Z>p.clearance||Z< -p.cutDepth)fail('Z outside programmed depth or clearance')
   if((fast&&Z<z)||(!positioned&&Z<p.clearance))fail('Check Z approach and retract')
  }
  if(crossesZone(p,[x,p.H-y],[X,p.H-Y]))fail('Exclusion zone crossed')
  const distance=Math.hypot(X-x,Y-y,Z-z)
  if(fast)rapid+=distance;else linear+=distance
  moves.push({x:X,y:Y,z:Z,fast,line:i+1})
  x=X;y=Y;z=Z
 }
 if(!ended||!positioned||!linear||xyz&&z<p.clearance)throw Error('Require positioning, feed motion, router retract and M2 or M30')
 return {moves,rapid,linear}
}
function linearDialog(){
 show('Check G-code','<p>Review only. Absolute mm, lower-left XY, stock surface Z. Use spaced words, G21 G90 G94 and explicit G0/G1 blocks. Separate XY and Z. Arcs, offsets, dwell, macros and powered tools are unsupported. This cannot certify a machine program.</p><textarea id="linearSource" rows="10" maxlength="2000000"></textarea><div class="row"><button id="readLinear">Open program file</button><button id="currentLinear">Use current simulation</button><button id="runLinear" class="primary">Check moves</button></div><pre id="linearResult"></pre>')
 const src=$('#linearSource'),out=$('#linearResult')
 src.oninput=()=>out.textContent=''
 $('#readLinear').onclick=()=>pick('.txt,.nc,.gcode,.tap',s=>{src.value=s;src.oninput()})
 $('#currentLinear').onclick=()=>{try{src.value=dryRun(job);src.oninput()}catch(e){src.value='';out.textContent=e.message}}
 $('#runLinear').onclick=()=>{
  try{
   const r=reviewLinear(job,src.value)
   out.textContent=r.moves.length+' blocks checked · '+fmt(r.linear)+' mm feed · '+fmt(r.rapid)+' mm rapid\nChecks cover programmed bounds, feed ceiling, clearance and rectangular exclusion. No machine connection.'
  }catch(e){out.textContent=e.message}
 }
}
