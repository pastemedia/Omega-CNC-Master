// Illustrative linear travel in mm, tool, extra sensors, cylinders, work dwell in ms.
const indSpecs={
 'PRT-001':['Mega 2560',[520,370],'No head',6,3,450,'Review single-sheet detection and feeder timing.'],
 'PRT-002':['Mega 2560',[720,520],'No head',8,3,500,'Verify register transfer between both print units.'],
 'PRT-003':['Mega 2560',[1020,720],'No head',12,4,550,'Review colour registration and delivery pile sensing.'],
 'PRT-007':['STM32',[1030,800],'No head',4,2,800,'Confirm plate orientation and exposure enclosure interlocks.'],
 'PRT-014':['STM32',[2500,1300,120],'No head',5,2,650,'Measure platen height and review UV shielding separately.'],
 'PAP-002':['Mega 2560',[920,920],'Knife',6,2,650,'Review clamp pressure evidence and independent blade protection.'],
 'PAP-004':['Mega 2560',[450,350,90],'Knife',8,4,700,'Check the three trim allowances against the bound sample.'],
 'PAP-006':['RP2040',[330,480],'Knife',4,1,300,'Check card gutters and reject-strip clearance.'],
 'PAP-009':['STM32',[1100,1600],'Knife',5,2,420,'Review tension feedback and the sheeter register mark.'],
 'PAP-013':['Pico W',[720,1020],'No head',5,2,350,'Verify double-sheet detection and pile height limits.'],
 'BND-002':['Mega 2560',[720,1020],'No head',5,2,500,'Check fold position against the sheet stop.'],
 'BND-004':['RP2040',[450,650],'No head',6,2,600,'Confirm small-panel folds and final leaflet thickness.'],
 'BND-009':['Mega 2560',[450,320],'No head',7,3,500,'Review signature presence and stitch-head guards.'],
 'BND-012':['Mega 2560',[480,650],'No head',8,4,620,'Verify booklet collation and fore-edge creep allowance.'],
 'BND-014':['STM32',[450,320,90],'No head',8,4,900,'Review adhesive cure time and independent temperature protection.'],
 'SIG-002':['RP2040',[1300,2000],'Knife',3,1,320,'Check optical registration and media tracking.'],
 'SIG-004':['Mega 2560',[1600,2500,70],'Knife',4,2,500,'Review vacuum zoning and the cutting mat.'],
 'SIG-005':['STM32',[1800,2500,100],'Knife',4,1,480,'Measure compressed thickness and tool clearance.'],
 'SIG-012':['Mega 2560',[1200,2400,100],'Spindle',3,1,500,'Check LED hole spacing and backing clearance.'],
 'SIG-014':['STM32',[1500,3000,120],'Spindle + VFD',4,2,600,'Verify skin thickness before estimating groove depth.'],
 'PKG-002':['Mega 2560',[1600,2500,90],'Knife',4,2,520,'Confirm flute direction and crease depth.'],
 'PKG-003':['RP2040',[900,1200],'Knife',3,2,440,'Check carton grain and flap registration.'],
 'PKG-005':['Mega 2560',[1800,2800],'Knife',6,3,600,'Compare slot position and blank squareness.'],
 'PKG-009':['Mega 2560',[750,600,160],'No head',9,5,800,'Verify wrap allowance and forming mandrel clearance.'],
 'PKG-014':['STM32',[800,1000],'No head',6,3,550,'Check window registration and film overlap.'],
 'LBL-001':['ESP32',[330,600],'Knife',4,1,380,'Confirm mark pitch and rewind tension.'],
 'LBL-002':['RP2040',[480,680],'Knife',3,1,400,'Review sheet skew and label edge margins.'],
 'LBL-005':['Mega 2560',[350,500],'Knife',5,2,420,'Compare die repeat with web marks and liner depth.'],
 'LBL-006':['STM32',[450,800],'Knife',4,1,450,'Check slit widths and separated web paths.'],
 'LBL-009':['Pico W',[300,500],'No head',4,2,300,'Review product detection and peel offset.'],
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
  'Controller comparison.csv':csvTable([['Board','Manufacturer','Model','Chip','Logic V','Programming options','Spare base pins','Expansion channels','Study notes','Firmware study'],
   ...rows.map(r=>[r.board,...fitModels[r.board].slice(0,2),r.chip,r.logic,r.program,r.free??'',r.channels??'',r.error||r.checks.join(' / '),fitFirmware({...spec,board:r.board})])])}
}
function indLibrary(initial){
 let draft=structuredClone(initial||wizardSeed('PKG-036'))
 const key='machinePresets'
 show('Machine profiles',`<section id="indHome">
 <small>★ ${Object.keys(indSpecs).length} tailored examples · ${library.length} machine types · ${fitScope}</small>
 <div class="indBar"><label>Find a template<input id="indSearch" type="search" placeholder="Industry, model or ID"></label>
 <label>Machine template<select id="indMachine"></select></label>
 <label>My presets<select id="indSaved"></select></label><button id="indDelete">Remove</button><button id="indImport">Import JSON</button></div>
 <div class="spread"><label class="fitToggle"><input type="checkbox" id="indTuned">Tailored examples only</label><small>Machine references identify equipment families only. Verify actual specifications.</small></div><div class="indGrid"><div id="indBrief"></div><div>
 <div class="spread"><h3>Controller comparison</h3><small>Offline pin allocation · select a board</small></div>
 <div id="fitSummary"></div>${fitFields()}<div id="indTable"></div><details><summary id="indSummary"></summary><ul id="indNotes"></ul></details></div></div>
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
  const matches=[...library].sort((a,b)=>Number(!!indSpecs[b.id])-Number(!!indSpecs[a.id])).filter(t=>(!el('Tuned').checked||indSpecs[t.id])&&[t.id,t.name,t.category,...refs.filter(a=>a[0]===t.id).map(a=>a[1])].join(' ').toLowerCase().includes(term))
  el('Machine').replaceChildren(new Option(matches.length?'Choose from '+matches.length+' results':'No matches',''),
   ...matches.map(t=>new Option((indSpecs[t.id]?'★ ':'')+t.id+' · '+t.name,t.id)))
  el('Machine').value=matches.some(t=>t.id===draft.id)?draft.id:''
 }
 function compare(){
  const rows=indCompare(draft),active=rows.find(r=>r.board===draft.board)
  el('Table').innerHTML=`<table><thead><tr><th>Controller</th><th>Logic</th><th>Programming path</th><th>Spare pins</th></tr></thead>
   <tbody>${rows.map(r=>`<tr><td><button aria-pressed="${r===active}" data-board="${esc(r.board)}">${esc(r.board)}</button>
   <small>${esc(fitModels[r.board][0])} · ${esc(r.chip)}</small></td><td>${r.logic} V</td><td>${esc(r.program)}</td><td>${r.error?'Blocked':r.free}${r.error?'<small>'+esc(r.error)+'</small>':''}</td></tr>`).join('')}</tbody></table>`
  for(const b of el('Table').querySelectorAll('button'))b.onclick=()=>{draft.board=b.dataset.board;compare()}
  fitPanel(draft,rows)
  el('Summary').textContent=active.error?'Study blocked':active.channels+' expansion signals · '+active.checks.length+' review notes'
  el('Notes').replaceChildren(...(active.checks||[]).map(s=>{const li=document.createElement('li');li.textContent=s;return li}))
  status(active.error||'')
  for(const id of ['Start','Save','Zip','Export'])el(id).disabled=!!active.error
 }
 function load(v,name){
  draft=structuredClone(v)
  el('Search').value=''
  if(!indSpecs[v.id])el('Tuned').checked=false
  filter()
  el('Name').value=name||draft.asset
  const t=byID(v.id)
  el('Brief').innerHTML=`<small>${esc(t.category)} / ${t.id}</small><h3>${esc(t.name)}</h3>${machine(t)}
   <b>${esc(v.head)} · ${v.axes} linear axes</b>
   <small>${esc(refs.filter(a=>a[0]===v.id).map(a=>a[1]).join(' · '))}</small>
   <label>Custom machine name<input id="indAsset" maxlength="80"></label>
   <div class="fields">${v.rows.map((r,i)=>'<label>'+'XYZAB'[i]+' travel · mm<input type="number" min="0" step="any" id="indAxis'+i+'" value="'+r.travel+'"></label>').join('')}
   <label>Cylinders<input type="number" min="0" max="32" id="indCylinders"></label></div>
   <details><summary>Microsteps and feed limits</summary><div class="fields">${v.rows.map((r,i)=>`<label>${'XYZAB'[i]} microsteps<select id="indMicro${i}">${[1,2,4,8,16,32].map(n=>'<option '+(n===r.micro?'selected':'')+'>'+n+'</option>').join('')}</select></label><label>${'XYZAB'[i]} mm/min<input type="number" id="indRate${i}" min="1" value="${r.rate}"></label>`).join('')}</div></details>
   <p>${esc(recipe(v.id).join(' → '))}</p><p>${esc(indSpecs[v.id]?.at(-1)||'Verify working travel and tool clearance.')}</p>
   <div class="fields"><label>Driver<select id="indDriver"><option>A4988</option><option>DRV8825</option></select></label>
   <label>Motor supply (V)<input type="number" step="0.1" id="indSupply"></label>
   <label>Axis switches<select id="indSensors">${sensorCounts.map(s=>'<option>'+esc(s)+'</option>').join('')}</select></label>
   <label>Extra sensors<input type="number" min="0" max="32" id="indExtra"></label></div>`
  draft.rows.forEach((row,i)=>{
   el('Axis'+i).oninput=e=>{row.travel=e.target.valueAsNumber;compare()}
   el('Micro'+i).onchange=e=>{row.micro=+e.target.value;compare()}
   el('Rate'+i).oninput=e=>{row.rate=e.target.valueAsNumber;compare()}
  })
  fitBind(draft,compare)
  for(const [id,k] of [['Asset','asset'],['Cylinders','cylinders'],['Driver','part'],['Supply','supply'],['Sensors','sensors'],['Extra','extra']]){
   const field=el(id)
   field.value=v[k]
   field.oninput=()=>{if(k==='part')fitResetDrive(draft);draft[k]=field.type==='number'?field.valueAsNumber:field.value;compare()}
  }
  compare()
  try{saved(name)}catch(e){status(e.message)}
 }
 const data=()=>indPreset({format:'Omega machine preset 1',name:el('Name').value,spec:draft})
 el('Tuned').onchange=filter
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
