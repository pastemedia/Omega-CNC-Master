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
