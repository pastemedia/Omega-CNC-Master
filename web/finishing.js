// Sheet and book workflows use virtual PLC tags, never a physical pin map.
const finishProfiles={
 'PAP-001':['Paper cutter','Sheet registered','Stack misaligned','sheets','Check the cut boundaries, gripper space and stack limits against the OEM plan.'],
 'BND-001':['Paper folder','Sheet at rollers','Fold pocket jam','sheets','Confirm grain direction and panel allowances on a folded proof.'],
 'BND-013':['Perfect binder','Block present','Cover missing','books','Check the spine calculation against a measured block and proof cover.'],
 'PAP-019':['Creasing machine','Edge registered','Registration lost','sheets','Measure crease positions from the left edge. Check grain and cracking on a proof.'],
 'PAP-026':['Sheet conveyor','Entry occupied','Exit blocked','sheets','Check width across the belt and length in the direction of travel.'],
 'PAP-013':['Automatic feeder','Sheet detected','Double feed','sheets','Check separation and double-sheet detection for this stock.']
}
const finishCommon=[['machineModel','Machine name'],['make','Manufacturer'],['revision','Board revision'],['firmware','Firmware version']]
function finishFields(id){
 const a=finishProfiles[id],book=id==='BND-013',cut=id==='PAP-001'
 const fields=[['W',book?'Trim width · mm':'Sheet width · mm'],['H',book?'Trim height · mm':'Sheet length · mm'],['q',cut?'Finished pieces':'Quantity · '+a[3]]]
 if(cut)fields.push(['w','Piece width · mm'],['h','Piece height · mm'],['m','Edge margin · mm'])
 if(id==='BND-001')fields.push(['panels','Fold panels · 2–12'])
 if(book)fields.push(['pages','Pages · even'],['caliper','Leaf thickness · mm'],['glue','Glue allowance · mm'],['allowance','Hinge allowance per side · mm'])
 if(id==='PAP-019')fields.push(['marks','Crease positions · mm, separated by spaces'])
 if(id==='PAP-026')fields.push(['belt','Usable belt width · mm'])
 if(id==='PAP-026'||id==='PAP-013')fields.push(['speed','Transport speed · m/min'],['spacing','Gap between sheets · mm'])
 else fields.push(['capacity','Planning rate · '+a[3]+'/hour'])
 return fields
}
const finishKeys=['marks','belt','speed','spacing','capacity']
function cleanFinish(id,raw){
 if(!Object.hasOwn(finishProfiles,id)||!raw||typeof raw!=='object')throw Error('Invalid finishing profile')
 const config={}
 for(const [k,title] of finishFields(id)){
  if(!finishKeys.includes(k))continue
  const v=raw[k]
  if(k==='marks'){
   if(!Array.isArray(v)||!v.length||v.length>32||v.some((n,i)=>!Number.isFinite(n)||n<=0||n>100000||i&&n<=v[i-1]))throw Error('Enter 1–32 increasing positive crease positions')
   config.marks=[...v]
  }else{
   if(!Number.isFinite(v)||v<(k==='spacing'?0:.001)||v>1e7)throw Error('Check '+title)
   config[k]=v
  }
 }
 return config
}
function finishPLC(id){
 const [,present,fault]=finishProfiles[id]
 const rung=(out,...branches)=>({out,branches,preset:1,reset:''})
 return {rungs:[rung('A0',['I1'],['I2'],['I3']),rung('Q0',['I0','I4','!A0'])],
  widgets:[present,fault,'Guard open','Stop request','Review request','Alarm','Ready lamp'].map((label,i)=>({tag:['I0','I1','I2','I3','I4','A0','Q0'][i],label,wide:false}))}
}
function finishChecks(p){
 const [,present,fault]=finishProfiles[p.id]
 const rows=[]
 function probe(label,bits,ready,alarm,ack=false){
  Object.assign(s.bits,bits);scanPLC(p,s,ack)
  rows.push([label,s.bits.Q0?'On':'Off',s.bits.A0?'Latched':'Clear',s.bits.Q0===ready&&s.bits.A0===alarm?'Match':'Mismatch'])
 }
 let s=newScan()
 probe('Waiting for '+present,{I4:true},false,false)
 probe(present,{I0:true},true,false)
 for(const [k,label] of [['I1',fault],['I2','Guard open'],['I3','Stop request']]){
  s=newScan()
  probe(label,{I0:true,I4:true,[k]:true},false,true)
  probe('Clear '+label,{[k]:false},false,true)
  probe('Acknowledge with request off',{I4:false},false,false,true)
 }
 return rows
}
function finishPlan(p){
 const c=cleanFinish(p.id,p.finish),a=finishProfiles[p.id],r=plan(p)
 if(!p.machineModel.trim())throw Error('Enter a machine name')
 if(c.marks?.some(n=>n>=p.W))throw Error('Each crease must lie inside the sheet width')
 if(c.belt&&c.belt<p.W)throw Error('Sheet width exceeds usable belt width')
 const units=r.k==='guillotine'?Math.ceil(p.q/r.n):p.q
 const rate=c.speed?60000*c.speed/(p.H+c.spacing):c.capacity
 const metrics=[...r.metrics,['Run quantity',units+' '+a[3]],['Ideal rate',fmt(rate)+' '+a[3]+'/hour'],['Ideal time',fmt(60*units/rate)+' min']]
 if(c.speed)metrics.push(['Pitch',fmt(p.H+c.spacing)+' mm'],['Interval',fmt(60/rate*60)+' s'])
 if(c.belt)metrics.push(['Total side clearance',fmt(c.belt-p.W)+' mm'])
 if(c.marks)metrics.push(['Panel widths · mm',[...c.marks,p.W].map((v,i)=>fmt(v-(c.marks[i-1]||0))).join(' / ')])
 return {metrics,notes:[a[4],...r.notes,'Estimates exclude setup, waste, delays and downstream limits.'],units,rate}
}
function finishData(p){
 const values={...p,...p.finish}
 return Object.fromEntries([...finishCommon,...finishFields(p.id)].map(([k])=>[k,values[k]]))
}
function finishProject(id,values,previous){
 if(!Object.hasOwn(finishProfiles,id)||!values||previous&&id!==previous.id)throw Error('Select a finishing machine')
 const base=previous||{...defaults(id),intent:'New machine',board:'PLC / OEM',...finishPLC(id)}
 const p={...base,finish:cleanFinish(id,values)}
 for(const [k] of finishCommon){
  if(typeof values[k]!=='string'||values[k].length>80)throw Error('Check equipment details')
  p[k]=values[k].trim()
 }
 for(const [k] of finishFields(id))if(!finishKeys.includes(k))p[k]=values[k]
 if(!previous)p.name=p.machineModel+' · Setup'
 const next=validate(p)
 finishPlan(next)
 return next
}
function finishFile(p){
 finishPlan(p)
 return {format:'Omega finishing setup',version:1,id:p.id,values:finishData(p)}
}
function readFinishFile(data){
 if(data?.format!=='Omega finishing setup'||data.version!==1)throw Error('Expected an Omega finishing setup')
 return finishProject(data.id,data.values)
}
function finishReport(p){
 const r=finishPlan(p),v=finishData(p)
 const lines=[finishProfiles[p.id][0],...[...finishCommon,...finishFields(p.id)].map(([k,title])=>title+' · '+v[k]),...r.metrics.map(row=>row.join(' · ')),...r.notes,
 'Virtual PLC checks · current project networks','Case | Q0 ready lamp | A0 alarm | Comparison',...finishChecks(p).map(row=>row.join(' | ')),
 'Only Q0 and A0 are compared. No physical machine, guard or emergency stop was tested.']
 if(p.line){
  const schedule=linePlan(p.line)
  lines.push('','Production line · applied snapshot',lineSummary(schedule),...lineTable(schedule).map(row=>row.join(' | ')))
 }
 return projectReport(p).replace('</body>',()=>'<h2>Finishing setup</h2><pre style="white-space:pre-wrap">'+esc(lines.join('\n'))+'</pre></body>')
}
function openFinish(p,guided=false){
 modal.close();edit(p.id,'',p);guidedMode=guided;tab=guided?33:18;markDirty();editor()
}
function finishForm(id,previous=null,guided=false){
 const fields=finishFields(id),v=previous?finishData(previous):{}
 const field=([k,title],text)=>'<label>'+title+'<input id="fin_'+k+'" type="'+(text?'text':'number')+'" maxlength="500" step="any" value="'+esc(k==='marks'?v.marks?.join(' ')||'':v[k]??'')+'"></label>'
 show('Finishing setup · '+finishProfiles[id][0],'<p>'+finishProfiles[id][4]+' Use verified job dimensions and planning rates. Virtual PLC only.</p><div class="fields">'+finishCommon.map(f=>field(f,true)).join('')+fields.map(f=>field(f,f[0]==='marks')).join('')+'</div><p role="alert" class="bad" id="finError"></p><div class="row">'+(previous?'':'<button id="finBack">Change machine</button>')+'<button class="primary" id="finApply">'+(previous?'Apply finishing setup':'Create finishing project')+'</button></div>')
 if(!previous)$('#finBack').onclick=()=>machineBuilder(null,guided)
 $('#finApply').onclick=()=>{
  try{
   const values={}
   for(const [k] of [...finishCommon,...fields]){
    const el=$('#fin_'+k)
    values[k]=k==='marks'?el.value.trim().split(/\s+/).map(Number):el.type==='number'?el.valueAsNumber:el.value
   }
   const p=finishProject(id,values,previous)
   if(!previous)openFinish(p,guided)
   else{modal.close();job=p;markDirty();editor()}
  }catch(e){$('#finError').textContent=e.message}
 }
}
function finishView(){
 const p=job
 let body=''
 if(p.finish)try{
  const r=finishPlan(p),rows=finishChecks(p)
  body='<div class="panel"><h3>'+esc(p.machineModel)+'</h3><div class="finMetrics">'+r.metrics.map(([k,v])=>'<div>'+esc(k)+'<b>'+esc(v)+'</b></div>').join('')+'</div>'+r.notes.map(v=>'<p>'+esc(v)+'</p>').join('')+'</div>'+
   '<div class="panel"><h3>Virtual PLC checks · '+rows.filter(r=>r[3]==='Mismatch').length+' mismatches</h3><p>Each test uses the current project networks. Only Q0 and A0 are compared. No hardware or safety system is tested.</p><table id="finTable"><tr><th>Scenario</th><th>Q0 ready lamp</th><th>A0 alarm</th><th>Result</th></tr>'+rows.map(row=>'<tr class="'+(row[3]==='Mismatch'?'bad':'')+'">'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table></div>'
 }catch(e){body='<p class="bad">'+esc(e.message)+'</p>'}
 return '<div class="spread"><h2>'+finishProfiles[p.id][0]+' · Setup guide</h2><div class="row"><button id="finEdit">Edit finishing setup</button><button id="finFile">Setup JSON</button><button class="primary" id="finReport">Printable setup report</button></div></div>'+
 '<p>Use Job planner to refine the job and PLC &amp; HMI to inspect the networks. Setup JSON preserves the displayed setup fields only. Save .ocnc for the full project.</p>'+body
}
function startFinish(){
 $('#finEdit').onclick=()=>finishForm(job.id,job)
 $('#finFile').onclick=()=>safe(()=>download('Finishing-setup.json',JSON.stringify(finishFile(job),null,2),'application/json'))
 $('#finReport').onclick=()=>safe(()=>download('Finishing-report.html',finishReport(job),'text/html'))
}
