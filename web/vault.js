// Parameter evidence and reversible paper plans only. No sender or command stream.
const cvScope='Offline comparison only. Profiles contain selected reported parameters, not firmware or full controller images. Verify the original vendor backup, units, wiring and commissioning independently.'
const cvModes=['Restore review','Controller migration','Machine template']
const cvBlank=()=>({profiles:[],target:-1,source:-1,factory:-1,mode:0,metric:false,selected:[],key:''})
function cvProfile(x){
 const snap=cdxClean({...cdxDefaults(),history:[x?.snap]}).history[0]
 const field=s=>{
  if(typeof s!=='string'||!s.trim()||s.length>96||/[\x00-\x1f]/.test(s))throw Error('Enter a unit ID and evidence reference (1–96 characters).')
  return s.trim()
 }
 if(typeof x.factory!=='boolean'||!snap.board.trim()||!snap.version.trim())throw Error('Check board, version and profile type.')
 return {snap,unit:field(x.unit),ref:field(x.ref),factory:x.factory}
}
function cvClean(v){
 if(!Array.isArray(v?.profiles)||v.profiles.length>16)throw Error('Keep up to 16 profiles per project.')
 const profiles=v.profiles.map(cvProfile)
 const evidence=profiles.map(x=>JSON.stringify([x.snap.key,x.snap.time,x.snap.board,x.snap.family,x.snap.version,Object.entries(x.snap.values).sort()]))
 if(new Set(evidence).size!==profiles.length)throw Error('Snapshot already stored. Use independent captures for backups and factory references.')
 for(const k of ['target','source','factory']){
  const i=v[k]
  if(!Number.isInteger(i)||i< -1||i>=profiles.length||i>=0&&profiles[i].factory!==(k==='factory'))throw Error('Check profile selection.')
 }
 if(!Number.isInteger(v.mode)||!cvModes[v.mode]||typeof v.metric!=='boolean'||typeof v.key!=='string'||v.key&&!/^[a-f0-9]{8}$/.test(v.key))throw Error('Invalid controller plan.')
 if(!Array.isArray(v.selected)||v.selected.length>512||new Set(v.selected).size!==v.selected.length||v.selected.some(k=>typeof k!=='string'||!Object.hasOwn(profiles[v.target]?.snap.values||{},k)))throw Error('Select unique target parameters.')
 const {target,source,factory,mode,metric,key}=v
 return {profiles,target,source,factory,mode,metric,key,selected:[...v.selected]}
}
function cvArchive(x){
 const profile=cvProfile(x)
 return JSON.stringify({format:'Omega parameter profile 1',profile,checksum:platformHash(profile)},null,2)
}
function cvImport(text){
 if(typeof text!=='string'||text.length>131072)throw Error('Choose a profile up to 128 KiB.')
 const data=JSON.parse(text)
 if(data?.format!=='Omega parameter profile 1')throw Error('Choose a saved parameter profile JSON.')
 const x=cvProfile(data.profile)
 if(data.checksum!==platformHash(x))throw Error('Profile checksum mismatch. Check the original archive.')
 return x
}
function cvAppend(v,x){
 const profile=cvProfile(x)

 return cvClean({...v,profiles:[...v.profiles,profile]})
}
function cvMap(from,to,values){
 const out={},unmapped=[]
 for(const [id,n] of Object.entries(values)){
  if(from===to){out[id]={id,n};continue}
  const g=/^\$(10|11|12)([012])$/.exec(id),m=/^M(92|203|201)\.([XYZ])$/.exec(id)
  if(from==='GRBL'&&to==='Marlin'&&g){
   const dest=['M92','M203','M201'][+g[1]-10]+'.'+'XYZ'[+g[2]]
   out[dest]={id,n:g[1]==='11'?Number((n/60).toFixed(6)):n}
  }else if(from==='Marlin'&&to==='GRBL'&&m){
   const dest='$'+(100+10*['92','203','201'].indexOf(m[1])+'XYZ'.indexOf(m[2]))
   out[dest]={id,n:m[1]==='203'?Number((n*60).toFixed(6)):n}
  }else unmapped.push(id)
 }
 return {out,unmapped}
}
function cvConflicts(family,a,p){
 const issues=[]
 const check=(bad,s)=>{if(bad)issues.push(s)}
 if(family==='GRBL'){
  for(const k of [4,5,6,13,20,21,22,32])check(a['$'+k]!=null&&![0,1].includes(a['$'+k]),'$'+k+' requires 0 or 1.')
  for(const k of [2,3,23])check(a['$'+k]!=null&&(!Number.isInteger(a['$'+k])||a['$'+k]<0||a['$'+k]>7),'$'+k+' has an invalid XYZ mask.')
  check(a.$20===1&&a.$22!==1,'Soft limits require confirmed homing.')
  check(a.$24>a.$25,'Homing feed exceeds seek speed.')
  check(a.$31>a.$30,'Minimum spindle speed exceeds maximum.')
 }
 for(let i=0;i<3;i++){
  const axis='XYZ'[i],marlin=family==='Marlin'
  if(!marlin&&family!=='GRBL')break
  const [scale,rate,accel]=marlin?[a['M92.'+axis],a['M203.'+axis]*60,a['M201.'+axis]]:[a['$'+(100+i)],a['$'+(110+i)],a['$'+(120+i)]]
  const travel=marlin?undefined:a['$'+(130+i)]
  check([scale,rate,accel,travel].some(n=>n<=0),axis+' motion values must be positive.')
  check(travel>p['travel'+axis],axis+' travel exceeds project travel.')
  check(p.maxFeed>0&&rate>p.maxFeed+.0001,axis+' feed exceeds project feed.')
  check(marlin&&accel!=null&&!Number.isInteger(accel),axis+' requires whole mm/s² for Marlin acceleration.')
  check(!marlin&&scale*travel>2147483647,axis+' travel exceeds the signed 32-bit step count.')
  check(!marlin&&scale*rate/60>30000,axis+' exceeds the standard GRBL 30 kHz pulse budget.')
 }
 return issues
}
function cvReview(p,raw=p.configVault){
 const v=cvClean(raw),target=v.profiles[v.target],source=v.mode===2?null:v.profiles[v.source],factory=v.profiles[v.factory]
 const t=target?.snap,s=source?.snap,f=factory?.snap,issues=[],notes=[]
 const template=v.mode===2&&t&&['GRBL','Marlin'].includes(t.family)?(p.fwParams?.current.family===t.family?p.fwParams.current:fwpSeed(p,t.family)):null
 const key=platformHash([linkKey(p),p.maxFeed,t,s,f,v.mode,v.metric,template,target?.unit,source?.unit,p.wizardSpec,p.driveStudy])
 if(!t)issues.push('Choose the current target backup.')
 if(v.mode!==2&&!s)issues.push('Choose a source backup.')
 if(v.mode===2&&!template)issues.push('Machine templates require a GRBL or Marlin target.')
 if(v.selected.length&&key!==v.key)issues.push('Plan changed. Clear selections and review again.')
 if([t,s,f].some(b=>b?.example))issues.push('Example evidence is for practice only.')
 if(t&&p.controller&&!p.controller.toLowerCase().includes(t.family.toLowerCase()))issues.push('Target firmware family differs from the project controller.')
 if(t&&(t.key!==linkKey(p)||t.board!==p.board))issues.push('Target backup belongs to a different project configuration.')
 if(t&&s){
  if(v.mode===1&&s.family!==t.family)notes.push('Only XYZ scale, maximum feed and acceleration map across families. GRBL feed uses mm/min. Marlin feed uses mm/s.')
  if(!v.mode&&Date.parse(s.time)>=Date.parse(t.time))notes.push('Check capture order. The restore source is dated at or after the target backup.')
  if(v.source===v.target)issues.push('Choose two distinct backups.')
  if(!v.mode&&(source.unit!==target.unit||s.board!==t.board||s.family!==t.family||s.version!==t.version))issues.push('Restore requires matching unit, board, firmware family and version.')
  if(v.mode===1&&s.family!==t.family&&!([s.family,t.family].sort().join('/')==='GRBL/Marlin'))issues.push('No cross-family mapping for these controllers.')
  if(v.mode===1&&s.family===t.family&&s.version!==t.version)issues.push('Firmware versions differ. Verify register compatibility separately.')
 }
 const compatible=f&&t&&f.board===t.board&&f.family===t.family&&f.version===t.version
 if(f&&!compatible)issues.push('Factory reference does not match target board, family and version.')
 if(!f)notes.push('No manufacturer reference selected. Factory values are unknown.')
 if(template){
  const review=fwpReview(p,template)
  issues.push(...review.errors);notes.push(...review.warnings)
  notes.push(template===p.fwParams?.current?'Applied firmware draft.':'Generated from project mechanics and fallback values. Review all assumptions.')
 }
 if(!v.metric)issues.push('Confirm metric motion units from the controller documentation.')
 if(t&&!['GRBL','Marlin'].includes(t.family))issues.push('Comparison only for this family. No validated motion mapping.')
 if([s,t].some(b=>b?.family==='GRBL'&&!/^1\.1[a-z]?$/i.test(b.version)))issues.push('Only GRBL 1.1 motion mappings are supported.')
 const {out,unmapped}=cvMap(template?.family||s?.family,t?.family,template?fwpValues(template):s?.values||{})
 const before=t?.values||{},defaults=compatible?f.values:{},after={...before}
 const ids=[...new Set([...Object.keys(before),...Object.keys(out),...Object.keys(defaults)])].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 const rows=ids.map(id=>{
  const value=before[id],candidate=out[id]?.n,reference=defaults[id]
  const motion=t?.family==='GRBL'?/^\$1[012][012]$/.test(id):t?.family==='Marlin'&&/^M(?:92|203|201)\.[XYZ]$/.test(id)
  const status=value==null?'Missing target':candidate==null?'No source':value===candidate?'Same':!motion?'Manual review':'Changed'
  const chosen=v.selected.includes(id)
  if(chosen&&status!=='Changed')issues.push(id+' is not eligible for a draft.')
  if(chosen&&status==='Changed')after[id]=candidate
  return {id,from:out[id]?.id,original:template?candidate:s?.values[out[id]?.id],value,candidate,reference,status,chosen,factory:value==null||reference==null?'Unknown':value===reference?'Match':'Different'}
 })
 if(t){
  if(!t.board.trim()||t.family==='GRBL'&&p.controller.toLowerCase().includes('grblhal'))issues.push('Verify the exact target controller family.')
  if(t.family==='GRBL'&&[20,21,22].some(k=>before['$'+k]===0))notes.push('Review disabled homing or limit protections independently.')
  if(t.family==='Marlin'&&!/^2\./.test(t.version)||s?.family==='Marlin'&&!/^2\./.test(s.version))issues.push('Marlin migration and motion review require version 2.x.')
  issues.push(...cvConflicts(t.family,after,p))
  if(['GRBL','Marlin'].includes(t.family)){
   const required=t.family==='GRBL'?[...Object.keys(linkNames).map(k=>'$'+k),...Array.from({length:12},(_,i)=>'$'+(100+10*Math.floor(i/3)+i%3))]:['M92','M201','M203'].flatMap(k=>[...'XYZ'].map(axis=>k+'.'+axis))
   const missing=required.filter(k=>before[k]==null)
   if(missing.length)issues.push('Incomplete target worksheet · '+missing.join(', '))
   if(p.axes!==3)issues.push('Motion planning requires an XYZ project.')
  }
 }
 if(t&&p.axes===3&&v.selected.length&&['GRBL','Marlin'].includes(t.family)){
  const mechanics=fwpValues(fwpSeed(p,t.family))
  const deviating=v.selected.filter(k=>mechanics[k]!=null&&Math.abs(mechanics[k]-after[k])>.00051)
  if(deviating.length)notes.push('Selected values differ from the project motion template · '+deviating.join(', ')+'. Recheck mechanics and calibration.')
 }
 if(unmapped.length)notes.push('Unmapped source fields · '+unmapped.join(', '))
 if(rows.some(r=>r.status==='Manual review'))notes.push('Protection, direction, travel and other non-motion fields require separate review.')
 const status=issues.length?'Review':v.selected.length?'Draft':'Comparison'
 return {v,key,status,issues,notes,rows,before,after:issues.length?null:after,unmapped,scope:cvScope}
}
function cvState(p){
 const r=cvReview(p)
 return [r.issues.length?'Review':'Pending',r.status+' · '+r.v.selected.length+' selected · '+r.issues.length+' conflicts']
}
const cvHeader=['Target ID','Source ID','Source raw','Target before','Source in target units','Factory','Vs factory','Comparison','In draft']
const cvRow=r=>[r.id,r.from||'—',r.original??'—',r.value??'—',r.candidate??'—',r.reference??'—',r.factory,r.status,r.chosen?'Yes':'']
function cvFiles(p,raw=p.configVault){
 const r=cvReview(p,raw),v=r.v,profiles=v.profiles
 const files={'Comparison.csv':csvTable([cvHeader,...r.rows.map(cvRow)]),
 'Review.json':JSON.stringify(r,null,2),
 'Read first.txt':[cvScope,p.name,p.board,cvModes[v.mode],r.status,...r.issues,...r.notes,
 '1. Independently verify controller identity and preserve a complete vendor backup before service.',
 '2. Compare the source, target and manufacturer evidence. Review limits, directions and unit conversions.',
 '3. Have a qualified technician verify any work against manufacturer procedures.',
 '4. On discrepancy keep equipment isolated. Review the original target backup and rollback worksheet.',
 '5. Obtain a new readback and repeat commissioning before any operational decision.'].join('\n')}
 profiles.forEach((x,i)=>files['Profile-'+(i+1)+'.json']=cvArchive(x))
 if(v.target>=0)files['Target-before.json']=cvArchive(profiles[v.target])
 if(r.after&&v.selected.length){
  const rows=r.rows.filter(x=>x.chosen)
  files['Proposed changes.csv']=csvTable([['Parameter','Original','Proposed'],...rows.map(x=>[x.id,x.value,x.candidate])])
  files['Rollback worksheet.csv']=csvTable([['Parameter','Proposed','Original target','Verify against readback'],...rows.map(x=>[x.id,x.candidate,x.value,'Pending'])])
 }
 return files
}
function cvStudio(){
 const p=validate(job),el=k=>$('#cv'+k),history=p.connectionDesk?.history||[]
 let v=cvClean(p.configVault||cvBlank())
 const option=(i,label)=>`<option value="${i}">${esc(label)}</option>`
 show('Controller profiles & rollback planning',`<style>
 dialog:has(#cvHome){width:min(1280px,96vw);max-height:95vh}
 #cvHome{font-size:14px;color:#18344a;line-height:1.5}
 #cvHome .cvGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:10px 0}
 #cvHome label{min-width:0}
 #cvHome input:not([type=checkbox]),#cvHome select{width:100%;min-width:0;margin:0}
 #cvHome label:has(input[type=checkbox]){display:flex;flex-direction:row;align-items:center;gap:7px;margin:8px 0}
 #cvHome input[type=checkbox]{width:16px;height:16px;flex:none;margin:0;accent-color:#08786d}
 #cvHome td:last-child{text-align:center}
 #cvHome button{width:auto;padding:9px 13px}
 #cvHome details{background:#eff5f7;border-radius:9px;padding:12px;margin:10px 0}
 #cvHome summary{cursor:pointer;font-weight:bold}
 #cvBanner{background:#133449;color:white;padding:12px;border-radius:8px}
 #cvHome table{border-collapse:collapse;font-size:13px;width:100%}
 #cvHome th,#cvHome td{padding:7px;text-align:left;border-bottom:1px solid #d4e2e6;overflow-wrap:anywhere}
 #cvHome th{position:sticky;top:0;background:#e1f0f0}
 #cvHome tr:has(input:checked){background:#dcf4ed}
 #cvTable{max-height:37vh;overflow:auto}
 #cvNotice,#cvIssues{color:#963e16;font-weight:bold;margin:6px 0}
 </style><div id="cvHome">
 <div id="cvBanner"></div><p>${cvScope}</p>
 <details id="cvAddPanel"><summary>1 · Save a diagnostic snapshot or import a profile</summary>
 <p>Use Controller diagnostics to save a snapshot with a firmware banner and numeric settings. For a factory reference use a documented manufacturer record for this board and version.</p>
 <div class="cvGrid">
 <label>Diagnostic snapshot<select id="cvSnapshot">${history.map((x,i)=>option(i,x.name+' · '+x.family+' '+x.version+(x.example?' · example':''))).join('')}</select></label>
 <label>Unit ID or factory model<input id="cvUnit" maxlength="96"></label>
 <label>Evidence reference<input id="cvRef" maxlength="96" placeholder="Report or manual revision"></label>
 <label>Record type<select id="cvType"><option>Controller backup</option><option>Factory reference</option></select></label>
 </div><div class="row"><button id="cvStore">Save profile</button><button id="cvImport">Import profile JSON</button></div>
 <div id="cvLibrary"></div></details>
 <div role="status" id="cvNotice"></div>
 <h3>2 · Compare profiles</h3>
 <div class="cvGrid"><label>Plan<select id="cvMode">${cvModes.map((k,i)=>option(i,k)).join('')}</select></label>
 <label>Target before service<select id="cvTarget"></select></label><label>Source backup<select id="cvSource"></select></label><label>Factory reference<select id="cvFactory"></select></label></div>
 <label><input type="checkbox" id="cvMetric">I verified metric motion units for the selected profiles. GRBL feed uses mm/min and Marlin M203 uses mm/s.</label>
 <div id="cvIssues"></div><div id="cvNotes"></div>
 <h3>3 · Choose motion changes for review</h3>
 <div class="row"><label><input id="cvOnly" type="checkbox">Differences only</label><button id="cvClear">Clear selections</button><button id="cvExport" class="primary">Export review ZIP</button></div>
 <div id="cvTable"></div><p>Changes are saved to the open project. Save your project to retain them. Export includes every stored profile. Change and rollback worksheets require a conflict-free selection.</p></div>`)
 const root=el('Home')
 const note=s=>el('Notice').textContent=s
 const run=fn=>()=>{try{note('');fn()}catch(e){note(e.message)}}
 function commit(next,msg=''){
  const clean=cvClean(next)
  cvReview(p,clean)
  job.configVault=clean;v=clean;markDirty();paint();note(msg)
 }
 function reset(next,msg){
  commit({...next,selected:[],key:''},msg)
 }
 function paint(){
  const r=cvReview(p,v)
  el('Banner').textContent=[p.name,p.board,r.status,v.profiles.length+' / 16 profiles',v.selected.length+' selected'].join(' · ')
  el('Store').disabled=!history.length
  el('Mode').value=v.mode;el('Metric').checked=v.metric
  for(const k of ['Target','Source','Factory']){
   el(k).innerHTML=option(-1,k==='Factory'?'No reference':'Choose backup')+v.profiles.map((x,i)=>x.factory===(k==='Factory')?option(i,(i+1)+' · '+x.unit+' · '+x.snap.name+' · '+x.snap.family+' '+x.snap.version):'').join('')
   el(k).value=v[k.toLowerCase()]
  }
  el('Source').disabled=v.mode===2
  el('Library').innerHTML=v.profiles.length?'<table><tbody>'+v.profiles.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.snap.name)} · ${esc(x.unit)}${x.factory?' · Factory':''}${x.snap.example?' · Example':''}</td><td>${esc(x.snap.board)} · ${esc(x.snap.version)}</td><td>${esc(x.ref)} · ${esc(x.snap.time)}</td><td><button data-save="${i}">JSON</button><button data-drop="${i}">Remove</button></td></tr>`).join('')+'</tbody></table>':'No stored profiles.'
  el('Issues').textContent=r.issues.length?'Comparison only · '+r.issues.join(' · '):''
  el('Notes').textContent=r.notes.join(' · ')
  const rows=r.rows.filter(x=>!el('Only').checked||x.status!=='Same'||x.factory==='Different')
  el('Table').innerHTML=rows.length?'<table><thead><tr>'+cvHeader.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>{
   const cells=cvRow(x).slice(0,-1)
   if(x.id.startsWith('M'))cells[0]+=' · '+({'M92':'steps/mm','M203':'mm/s','M201':'mm/s²'}[x.id.split('.')[0]]||'manual')
   if(x.id.startsWith('$'))cells[0]+=' · '+linkLabel(x.id)
   return '<tr>'+cells.map(n=>'<td>'+esc(n)+'</td>').join('')+'<td>'+(x.status==='Changed'?`<input aria-label="Include ${x.id}" type="checkbox" data-id="${x.id}" ${x.chosen?'checked':''} ${v.selected.length&&v.key!==r.key?'disabled':''}>`:'—')+'</td></tr>'
  }).join('')+'</tbody></table>':'No matching parameters.'
 }
 function append(x){
  const next=cvAppend(v,x)
  commit(next,'Profile saved. Choose its role below.')
 }
 el('Store').onclick=run(()=>append({snap:history[+el('Snapshot').value],unit:el('Unit').value,ref:el('Ref').value,factory:el('Type').selectedIndex===1}))
 el('Import').onclick=()=>pick('.json',text=>{if(root.isConnected)run(()=>append(cvImport(text)))()})
 el('Library').onclick=e=>run(()=>{
  const {save,drop}=e.target.dataset
  if(save!=null)download('Profile-'+(+save+1)+'.json',cvArchive(v.profiles[+save]),'application/json')
  if(drop!=null&&confirm('Remove this profile and clear plan selections?')){
   const profiles=v.profiles.filter((_,i)=>i!==+drop)
   commit({...cvBlank(),profiles})
  }
 })()
 for(const k of ['Mode','Source','Target','Factory'])el(k).onchange=run(()=>reset({...v,[k.toLowerCase()]:Number(el(k).value),metric:false},'Selection changed. Confirm units and choose parameters again.'))
 el('Metric').onchange=run(()=>reset({...v,metric:el('Metric').checked}))
 el('Table').onchange=e=>run(()=>{
  const id=e.target.dataset.id
  commit({...v,key:cvReview(p,v).key,selected:e.target.checked?[...v.selected,id]:v.selected.filter(k=>k!==id)})
 })()
 el('Only').onchange=paint
 el('Clear').onclick=run(()=>reset(v))
 el('Export').onclick=run(()=>download('Controller-profiles.zip',engineeringZip(cvFiles(p,v)),'application/zip'))
 el('Unit').value=p.workspace?.journey?.unit||''
 el('AddPanel').open=!v.profiles.length
 paint()
}
