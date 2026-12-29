// Illustrative linear travel in mm, tool, extra sensors, cylinders, work dwell in ms.
const indSpecs={
 'CNC-021':['Mega 2560',[2500,3200,180],'Spindle + VFD',4,2,600,'Check vacuum isolation between tables.'],
 'CNC-022':['STM32',[1600,3100,120],'Spindle + VFD',2,1,500,'Confirm groove depth against the remaining face sheet.'],
 'LAS-016':['RP2040',[900,640],'Laser module',3,1,400,'Review extraction, enclosure and fire protection.'],
 'LAS-017':['STM32',[350,600],'Laser module',4,0,300,'Review liner depth and independent beam interlocks.'],
 'SIG-026':['Mega 2560',[1300,900],'Knife',1,0,350,'Check knife drag against sheet thickness.'],
 'SIG-027':['ESP32',[1600,1200],'Knife',3,0,450,'Measure printed fiducial offset after drying.'],
 'SIG-028':['Mega 2560',[1600,2500,80],'Knife',2,1,550,'Check blade reach with the board uncompressed.'],
 'SIG-029':['STM32',[1200,900,50],'Knife',2,0,350,'Review corner lift and separate tangential control.'],
 'PRT-031':['Mega 2560',[1020,720],'No head',8,4,500,'Verify gripper margins on both sides of the sheet.'],
 'PRT-032':['STM32',[330,480],'No head',6,2,350,'Compare mark pitch with cylinder repeat.'],
 'PRT-033':['Mega 2560',[1800,1200,100],'No head',5,2,600,'Check head clearance against warped board.'],
 'PRT-034':['Pico W',[600,900,150],'No head',3,1,550,'Measure jig height and review UV shielding.'],
 'PAP-027':['Mega 2560',[780,780],'Knife',6,2,600,'Review clamp and blade guarding independently.'],
 'PAP-028':['STM32',[1050,1400],'Knife',4,2,450,'Compare slit lanes with cut length and web drift.'],
 'PAP-029':['Mega 2560',[450,450],'Knife',3,2,500,'Check trim allowance at the spine.'],
 'BND-031':['RP2040',[700,1000],'No head',4,2,450,'Allow a gap between the two inner flaps.'],
 'BND-032':['Mega 2560',[900,1200],'No head',5,3,550,'Review cross-fold registration after the first fold.'],
 'BND-033':['STM32',[400,400,80],'No head',4,2,800,'Check hinge clearance and adhesive dwell.'],
 'BND-034':['Mega 2560',[480,650,100],'No head',7,4,750,'Check spine measurement before cover scoring.'],
 'PKG-036':['Mega 2560',[1600,2500,80],'Knife',3,2,500,'Check flute direction before positioning score lines.'],
 'PKG-037':['RP2040',[700,1000],'Knife',2,1,350,'Reserve the glue flap outside the print area.'],
 'PKG-038':['STM32',[1800,3000,100],'Knife',4,2,650,'Check tab fit against measured board caliper.'],
 'LBL-021':['ESP32',[160,300],'Knife',3,1,300,'Review adhesive buildup on the cut edge.'],
 'LBL-022':['Pico W',[480,680],'Knife',2,1,350,'Verify liner integrity and mark registration.']
}
function indSeed(v){
 if(!Object.hasOwn(indSpecs,v.id))return v
 const [board,travel,head,extra,cylinders,dwell]=indSpecs[v.id]
 return {...v,board,head,extra,cylinders,axes:travel.length,rpm:head.startsWith('Spindle')?18000:0,
  rows:travel.map((travel,i)=>({...wizardAxis(i),travel})),
  timing:recipe(v.id).map(name=>({hold:['Load','Register','Eject','Count'].includes(name)?200:dwell,timeout:1500}))}
}
function indCompare(raw){
 return Object.keys(ebTargets).map(board=>{
  const [paths,,chip]=boardPaths[board], [,logic,pins]=platforms[board]
  const item={board,chip,logic,program:paths.map(i=>probeChoices[i]).join(' / ')}
  try{
   const {review,p,rack,checks}=setupMachineProject({...raw,board})
   const used=new Set([...Object.values(review.map),...p.boardStudio.reserved])
   return {...item,free:pins.filter(pin=>!used.has(pin)).length,channels:rack.required.length,checks}
  }catch(e){return {...item,error:e.message}}
 })
}
function indPreset(data){
 if(data?.format!=='Omega machine preset 1'||typeof data.name!=='string'||!data.name.trim()||data.name.length>80)throw Error('Use an Omega preset with a name of 1–80 characters.')
 return {format:data.format,name:data.name.trim(),spec:setupMachineProject(data.spec).p.wizardSpec}
}
function indAdd(list,data){
 const next=indPreset(data)
 if(list.some(x=>x.name.toLowerCase()===next.name.toLowerCase()))throw Error('Name already saved. Choose a unique name.')
 if(list.length>=30)throw Error('Library full. Export and remove a preset first.')
 return [...list,next]
}
function indFiles(data){
 const preset=indPreset(data),{spec}=preset,rows=indCompare(spec)
 return {...setupMachineFiles(setupMachineProject(spec)),
  'Preset.json':JSON.stringify(preset,null,2),
  'Controller comparison.csv':csvTable([['Board','Chip','Logic V','Programming options','Spare base pins','Expansion channels','Study notes'],
   ...rows.map(r=>[r.board,r.chip,r.logic,r.program,r.free??'',r.channels??'',r.error||r.checks.join(' / ')])])}
}
function indLibrary(initial){
 let draft=structuredClone(initial||wizardSeed('PKG-036'))
 const key='machinePresets'
 show('Machine profiles',`<section id="indHome">
 <small>★ Industry example · New project from setup brief only. ${setupScope}</small>
 <div class="indBar"><label>Find a template<input id="indSearch" type="search" placeholder="Industry, name or ID"></label>
 <label>Machine template<select id="indMachine"></select></label>
 <label>My presets<select id="indSaved"></select></label><button id="indDelete">Remove</button><button id="indImport">Import JSON</button></div>
 <div class="indGrid"><div id="indBrief"></div><div>
 <div class="spread"><h3>Controller comparison</h3><small>Offline pin allocation · select a board</small></div>
 <div id="indTable"></div><details><summary id="indSummary"></summary><ul id="indNotes"></ul></details></div></div>
 <div class="indBar"><label>Preset name<input id="indName" maxlength="80"></label><button id="indSave">Save preset</button>
 <button id="indExport">Export JSON</button><button id="indZip">Export setup ZIP</button>
 <button id="indStart" class="primary">Open setup wizard →</button></div>
 <p id="indStatus" role="status"></p></section>`)
 const el=id=>document.getElementById('ind'+id), status=s=>el('Status').textContent=s
 function guard(fn){
  return ()=>{try{status('');fn()}catch(e){status(e.message)}}
 }
 function list(){
  const items=JSON.parse(localStorage.getItem('omega1'+key)||'[]')
  if(!Array.isArray(items)||items.length>30)throw Error('Check preset storage.')
  return items.map(indPreset)
 }
 function saved(name=''){
  const items=list()
  el('Saved').replaceChildren(new Option('Choose a saved setup',''),...items.map(x=>new Option(x.name,x.name)))
  el('Saved').value=name
  el('Delete').disabled=!name
 }
 function save(data){
  const next=indAdd(list(),data)
  if(!store(key,next))throw Error('Storage unavailable. Export JSON instead.')
  saved(next.at(-1).name)
 }
 function filter(){
  const term=el('Search').value.trim().toLowerCase()
  const matches=[...library].sort((a,b)=>Number(!!indSpecs[b.id])-Number(!!indSpecs[a.id])).filter(t=>(t.id+' '+t.name+' '+t.category).toLowerCase().includes(term))
  el('Machine').replaceChildren(new Option(matches.length?'Choose from '+matches.length+' results':'No matches',''),
   ...matches.map(t=>new Option((indSpecs[t.id]?'★ ':'')+t.id+' · '+t.name,t.id)))
  el('Machine').value=matches.some(t=>t.id===draft.id)?draft.id:''
 }
 function compare(){
  const rows=indCompare(draft),active=rows.find(r=>r.board===draft.board)
  el('Table').innerHTML=`<table><thead><tr><th>Controller</th><th>Logic</th><th>Programming path</th><th>Spare pins</th></tr></thead>
   <tbody>${rows.map(r=>`<tr><td><button aria-pressed="${r===active}" data-board="${esc(r.board)}">${esc(r.board)}</button>
   <small>${esc(r.chip)}</small></td><td>${r.logic} V</td><td>${esc(r.program)}</td><td>${r.error?'Blocked':r.free}</td></tr>`).join('')}</tbody></table>`
  for(const b of el('Table').querySelectorAll('button'))b.onclick=()=>{draft.board=b.dataset.board;compare()}
  el('Summary').textContent=active.error?'Study blocked':active.channels+' expansion signals · '+active.checks.length+' review notes'
  el('Notes').replaceChildren(...(active.checks||[]).map(s=>{const li=document.createElement('li');li.textContent=s;return li}))
  status(active.error||'')
  for(const id of ['Start','Save','Zip','Export'])el(id).disabled=!!active.error
 }
 function load(v,name){
  draft=structuredClone(v)
  el('Search').value=''
  filter()
  el('Name').value=name||draft.asset
  const t=byID(v.id)
  el('Brief').innerHTML=`<small>${esc(t.category)} / ${t.id}</small><h3>${esc(t.name)}</h3>${machine(t)}
   <b>${v.rows.map(r=>r.travel).join(' × ')} mm · ${esc(v.head)}</b>
   <p>${esc(recipe(v.id).join(' → '))}</p><p>${esc(indSpecs[v.id]?.at(-1)||'Verify working travel and tool clearance.')}</p>
   <div class="fields"><label>Driver<select id="indDriver"><option>A4988</option><option>DRV8825</option></select></label>
   <label>Motor supply (V)<input type="number" step="0.1" id="indSupply"></label>
   <label>Axis switches<select id="indSensors">${sensorCounts.map(s=>'<option>'+esc(s)+'</option>').join('')}</select></label>
   <label>Extra sensors<input type="number" min="0" max="32" id="indExtra"></label></div>`
  for(const [id,k] of [['Driver','part'],['Supply','supply'],['Sensors','sensors'],['Extra','extra']]){
   const field=el(id)
   field.value=v[k]
   field.oninput=()=>{draft[k]=field.type==='number'?field.valueAsNumber:field.value;compare()}
  }
  compare()
  try{saved(name)}catch(e){status(e.message)}
 }
 const data=()=>indPreset({format:'Omega machine preset 1',name:el('Name').value,spec:draft})
 el('Search').oninput=filter
 el('Machine').onchange=()=>{if(el('Machine').value)load(wizardSeed(el('Machine').value))}
 el('Saved').onchange=guard(()=>{
  const x=list().find(x=>x.name===el('Saved').value)
  if(x)load(x.spec,x.name)
  else saved()
 })
 el('Save').onclick=guard(()=>{save(data());status('Preset saved on this device.')})
 el('Delete').onclick=guard(()=>{
  const name=el('Saved').value
  if(name&&confirm('Remove saved preset “'+name+'”?')&&store(key,list().filter(x=>x.name!==name)))saved()
 })
 el('Export').onclick=guard(()=>download(draft.id+'-preset.json',JSON.stringify(data(),null,2),'application/json'))
 el('Import').onclick=()=>pick('.json',s=>guard(()=>{
  const x=indPreset(JSON.parse(s))
  save(x);load(x.spec,x.name);status('Imported and saved.')
 })())
 el('Zip').onclick=guard(()=>download(draft.id+'-setup.zip',engineeringZip(indFiles(data())),'application/zip'))
 el('Start').onclick=guard(()=>setupWizard(wizardClean(draft),true))
 load(draft)
}
