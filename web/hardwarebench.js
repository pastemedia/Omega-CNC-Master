// Reports observations only. No stimulus is sent by this studio.
const hbHeader='seq,ms,stimulus,input_raw,demand,output_raw,guard_closed,stop'
const hbScope='Isolated fixture only. Disconnect machinery, drives and tool power. USB IDs identify adapters. Captures and operator reports are unverified. No programming or motion authorization.'
function hbKey(p){
 return platformHash([platformKey(p),fmKey(p),p.visualProgram,p.rehearsal,p.firstMotion,p.fieldIO,p.proCell?.spec])
}
function hbStart(p){
 return {key:hbKey(p),unit:p.fresh?.start?.unit||p.rehearsal?.unit||p.workspace?.journey?.unit||'',identity:'',source:'Manual',firmware:'',operator:'',reference:'',instrument:'',date:'',due:'',trace:'',origin:'None',axes:Array.from({length:p.axes},()=>Array(8).fill(null))}
}
function hbDate(s){
 const n=Date.parse(s)
 return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s
}
function hbClean(v){
 if(!v||typeof v.key!=='string'||!/^[0-9a-f]{8}$/.test(v.key))throw Error('Check bench configuration ID.')
 const result={key:v.key}
 for(const k of ['unit','firmware','identity','source','operator','reference','instrument','date','due','origin']){
  if(typeof v[k]!=='string'||v[k].length>80||/[\x00-\x1f]/.test(v[k]))throw Error('Invalid bench field · '+k)
  result[k]=v[k].trim()
 }
 if(result.unit)mcuUnit(result.unit)
 if(result.firmware&&!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(result.firmware))throw Error('Use a firmware ID of 1–48 letters, digits, dots, underscores or hyphens.')
 if(!['Manual','USBasp'].includes(result.source)||!['None','File','Serial'].includes(result.origin))throw Error('Check evidence source.')
 if([result.date,result.due].some(s=>s&&!hbDate(s)))throw Error('Check inspection and calibration dates.')
 if(typeof v.trace!=='string'||v.trace.length>=32768||/[^\x20-\x7e\r\n]/.test(v.trace)||!!v.trace!==(result.origin!=='None'))throw Error('Check fixture capture and source. Use ASCII under 32 KiB.')
 result.trace=v.trace
 if(!Array.isArray(v.axes)||v.axes.length<2||v.axes.length>5)throw Error('Check calibration axis count.')
 result.axes=v.axes.map(a=>{
  if(!Array.isArray(a)||a.length!==8||a.some(x=>x!==null&&(!Number.isFinite(x)||x<0||x>100000)))throw Error('Use nonnegative measurements in mm.')
  return a.slice()
 })
 return result
}
function hbChannels(p){
 const cfg=ebClean(p.embedded),program=scClean(p.sequenceCore)
 if(cfg.board!==p.board||program.board!==p.board)throw Error('Reconcile controller, firmware and sequence first.')
 let ins=0,outs=0
 for(const s of program.steps){
  ins|=1<<s.input|vlGate(s.logic)
  if(s.logic?.kind!=='Timer')outs|=1<<s.out
  if(s.logic?.kind==='Branch'){ins|=1<<s.logic.selector;outs|=1<<s.logic.alt}
 }
 const spec=p.proCell?.spec
 if(spec?.custom){ins|=(1<<spec.inputs.length)-1;outs|=(1<<(spec.axes.length+spec.devices.length))-1}
 const bank=(pins,n)=>pins.reduce((a,b,i)=>a|((n>>i&1)<<b),0)
 const input=n=>bank(cfg.pinsIn,n^cfg.inputs),output=n=>bank(cfg.pinsOut,n^cfg.outputs)
 return {cfg,ins,outs,input,output}
}
function hbContract(p,v){
 return ['OMEGA115',hbKey(p),v.unit||'UNIT',fdrProfile(p.board).part,v.firmware||'VENDOR-BUILD',v.date||'YYYY-MM-DD'].join(',')+'\n'+hbHeader
}
function hbTrace(p,v){
 const {ins,outs,input,output}=hbChannels(p)
 const lines=v.trace.replace(/\r\n/g,'\n').trimEnd().split('\n')
 if(lines.length<5||lines.length>1026||lines[1]!==hbHeader)throw Error('Use the fixture header and 3–1024 samples.')
 const header=lines[0].split(',')
 if(header.length!==6||header[0]!=='OMEGA115'||header[1]!==hbKey(p)||header[2]!==v.unit||!v.unit)throw Error('Fixture design or unit differs from project.')
 if(!firstIdentify(header[3]).includes(p.board))throw Error('Fixture chip ID does not match the target.')
 if(!v.firmware||header[4]!==v.firmware)throw Error('Reported firmware differs from the expected fixture build.')
 if(!v.date||header[5]!==v.date)throw Error('Fixture date differs from inspection date.')
 const rows=[],issues=[]
 let seenIn=0,seenOut=0,guard=0,stop=0,previous=-1
 for(const [i,line] of lines.slice(2).entries()){
  const cells=line.split(',')
  if(cells.length!==8||cells.some(x=>!/^(0|[1-9]\d{0,8})$/.test(x)))throw Error('Use eight decimal integers at sample '+(i+1)+'.')
  const [seq,ms,stim,raw,req,actual,closed,halt]=cells.map(Number)
  if(seq!==i+1||ms<=previous||Math.max(stim,raw,req,actual)>255||closed>1||halt>1||(stim&~ins)||(req&~outs))throw Error('Check sample order, time and channel masks at '+(i+1)+'.')
  previous=ms
  const expectedIn=input(stim),expectedOut=output(closed&&!halt?req:0)
  const fault=[]
  if(raw!==expectedIn)fault.push('Input XOR '+(raw^expectedIn))
  if(actual!==expectedOut)fault.push('Output XOR '+(actual^expectedOut))
  if((!i||i===lines.length-3)&&(stim||req||!closed||halt))fault.push('Expected idle boundary')
  if(fault.length)issues.push('Sample '+seq+' · '+fault.join(' · '))
  else{
   if(closed&&!halt&&!req&&!(stim&(stim-1)))seenIn|=stim
   if(!stim&&!(req&(req-1))){
    if(closed&&!halt)seenOut|=req
    if(!closed&&!halt)guard|=req
    if(closed&&halt)stop|=req
   }
  }
  rows.push([seq,ms,stim,raw,expectedIn,req,actual,expectedOut,closed,halt,fault.join(' · ')||'Match'])
 }
 const channels=[]
 for(const [tag,mask,seen,label] of [['S',ins,seenIn,'Input'],['Q',outs,seenOut,'Request'],['Q',outs,guard,'Guard open'],['Q',outs,stop,'Stop']]){
  for(let i=0;i<8;i++)if(mask&1<<i){
   const observed=!!(seen&1<<i)
   channels.push([label,tag+i,observed?'Observed':'Missing'])
   if(!observed)issues.push(label+' · '+tag+i+' missing')
  }
 }
 return {rows,issues,channels,reported:header[4]}
}
function hbCalibration(p,v){
 return v.axes.map(([target,tolerance,...values],i)=>{
  const name=ucAxis[i],limit=[p.travelX,p.travelY,p.travelZ][i]||p.wizardSpec?.rows[i]?.travel
  if(!target||!tolerance||values.includes(null))return [name,target,tolerance,...values,'','','','Incomplete']
  const error=Math.max(...values.map(x=>Math.abs(x-target)))
  const spread=Math.max(...values)-Math.min(...values)
  const bias=Math.abs(values.reduce((a,x,j)=>a+(j%2?-x:x),0)/3)
  const state=!limit||target>limit||tolerance>=target||values.some(x=>x<=0||x>limit)?'Check range':Math.max(error,spread,bias)>tolerance+1e-9?'Outside tolerance':'Within tolerance'
  return [name,target,tolerance,...values,fmt(error),fmt(spread),fmt(bias),state]
 })
}
function hbReview(p,raw){
 const v=hbClean(raw),issues=[],checks=[],cal=hbCalibration(p,v)
 function check(label,good,detail){
  checks.push([label,good?'Recorded':'Review',detail])
  if(!good)issues.push(label+' · '+detail)
 }
 const stale=v.key!==hbKey(p)||v.axes.length!==p.axes
 check('Configuration',!stale,stale?'Stale · start a new record':v.key)
 const units=[p.fresh?.start?.unit,p.rehearsal?.unit].filter(Boolean)
 check('Unit',!!v.unit&&units.every(x=>x===v.unit),!v.unit?'Missing':units.some(x=>x!==v.unit)?'Differs from project':v.unit)
 const match=v.identity&&firstIdentify(v.identity).includes(p.board)&&(!p.rehearsal?.identity||firstIdentify(p.rehearsal.identity).includes(p.board))
 check('Controller',match,match?v.identity+' · '+v.source:'Expected '+fdrProfile(p.board).part)
 check('Inspection',!!(v.operator&&v.reference&&v.date&&v.date<=new Date().toISOString().slice(0,10)),'Inspector, report ID and inspection date required')
 check('Instrument',!!(v.instrument&&v.date&&v.due&&v.due>=v.date),'Instrument must be in calibration on inspection date')
 const builds=[]
 for(const [name,get] of [['Serial',()=>ebRecipe(p,p.embedded)],...(p.visualProgram?[['Visual',()=>vcRecipe(p)]]:[])]){
  try{
   const recipe=get()
   builds.push(recipe.key)
   if(name==='Serial'&&p.embedded.elf){
    const report=ebInspect(recipe,Uint8Array.from(atob(p.embedded.elf),x=>x.charCodeAt(0)))
    check('Serial ELF',report.fit,report.fit?report.flash+' B flash · '+report.ram+' B RAM':'Memory budget exceeded')
   }
  }catch(e){check(name+' analysis',false,e.message)}
 }
 const external=v.firmware&&!builds.some(k=>k.toLowerCase()===v.firmware.toLowerCase())
 check('Fixture firmware',external,external?v.firmware:'Enter the approved external fixture ID. Omega analysis images are excluded.')
 let io=null
 if(stale)check('Fixture',false,'Configuration changed')
 else if(!v.trace)check('Fixture',false,'No log')
 else try{
  io=hbTrace(p,v)
  check('Fixture',!io.issues.length,io.issues[0]||io.rows.length+' samples · '+v.origin)
 }catch(e){check('Fixture',false,e.message)}
 for(const a of cal)check(a[0]+' travel',a.at(-1)==='Within tolerance',a.at(-1))
 return {v,issues,checks,io,cal,builds,stale}
}
function hbImage(p,kind,bytes){
 const r=kind==='Visual'?vcRecipe(p):ebRecipe(p,p.embedded)
 const {image,...report}=ebInspect(r,bytes)
 return {kind,board:p.board,configuration:hbKey(p),...report}
}
function hbFiles(p,raw=p.hardwareBench,analysis=null){
 const r=hbReview(p,raw),v=r.v
 return {...(analysis&&analysis.configuration===v.key&&!r.stale?{'Analysis memory.json':JSON.stringify(analysis,null,2)}:{}),
 'Record.json':JSON.stringify(v,null,2),
 'Review.csv':csvTable([['Check','State','Detail'],...r.checks]),
 'Calibration.csv':csvTable([['Axis','Nominal mm','Tolerance mm','F1','R1','F2','R2','F3','R3','Max error','Range','Directional bias','Result'],...r.cal]),
 'Read me.txt':[hbScope,'HOLD · Independent review required. No firmware authenticity or safety certification.',p.board,'Analysis IDs · '+r.builds.join(', '),'Record · '+v.key,'Current · '+hbKey(p)].join('\n'),
 ...(r.io?{'Coverage.csv':csvTable([['Test','Bit','Evidence'],...r.io.channels]),'Samples.csv':csvTable([['Sequence','ms','Stimulus','Input','Expected input','Demand','Output','Expected output','Guard closed','Stop','Result'],...r.io.rows])}:{})}
}

function hbStudio(){
 const p=validate(job),bridge=window.chrome?.webview,profile=fdrProfile(p.board)
 let analysis=null
 let draft=p.hardwareBench||hbStart(p),busy=false,closed=false,request='',timeout,mode='',devices=[],scanned=0
 const el=k=>$('#hb'+k),field=k=>$('#cwhb'+k)
 const names={unit:'Controller unit',identity:'Observed chip or signature',firmware:'Approved fixture firmware ID',operator:'Inspector',reference:'Report ID',date:'Inspection date (UTC)',instrument:'Gauge ID',due:'Gauge calibration due'}
 const grid=keys=>keys.map(k=>cwField('hb'+k,names[k],draft[k])).join('')
 const cells=['Nominal','Tolerance','F1','R1','F2','R2','F3','R3']
 show('Controller hardware & bench testing',pc11Style+`<style>
 dialog:has(#hbForm){width:min(1230px,97vw);max-height:96vh}
 #hbForm{display:grid;grid-template-columns:1.5fr 1fr;gap:18px}
 #hbForm section{min-width:0}
 #hbForm .pcGrid{grid-template-columns:repeat(auto-fit,minmax(154px,1fr))}
 #hbForm input:not([type=checkbox]){min-width:0;width:100%}
 #hbForm small{display:block;overflow-wrap:anywhere}
 #hbForm table{width:100%;font-size:13px}
 #hbForm td,#hbForm th{text-align:left;padding:6px;border-bottom:1px solid #d2dfeb}
 #hbForm label.row{flex-direction:row;align-items:center;justify-content:flex-start}
 #hbForm .row select{width:auto;min-width:95px}
 #hbForm summary{cursor:pointer;padding:10px 0;font-weight:bold}
 #hbForm button{display:inline-block;width:auto;margin:3px 0}
 #hbForm .row{margin:10px 0}
 #hbBanner{background:#10283c;color:#c3f6e5;border-radius:12px;padding:14px;overflow-wrap:anywhere}
 #hbMessage{font-weight:bold;color:#943523;white-space:pre-wrap}
 #hbForm pre{overflow:auto;font-size:12px}
 #hbCal{overflow:auto}
 #hbCal input{min-width:55px!important;padding:6px 3px}
 #hbCal td,#hbCal th{padding:4px 2px}
 #hbForm label.row{display:flex;flex-wrap:nowrap}
 #hbForm label.row input[type=checkbox]{flex:0 0 18px;width:18px}
 #hbForm .hbGood{color:#136657}
 #hbForm .hbBad{color:#aa3a1c}
 @media(max-width:850px){#hbForm{grid-template-columns:1fr}}
 </style><p>${hbScope}</p><div id="hbForm"><section>
 <h3>1 · Controller identity</h3><div class="pcGrid">${grid(['unit','identity','firmware'])}</div>
 <p>Expected ${esc(profile.part)} · ${profile.volts} V · ${profile.mhz} MHz. Check the exact board revision independently. Enter non-AVR part IDs from the vendor tool.</p>
 <div class="row"><button id="hbScan">Scan USB</button><button id="hbIdentify">Read AVR signature</button></div>
 <small id="hbDevices"></small>
 <label class="row"><input id="hbSafe" type="checkbox">Isolated fixture confirmed. Supply and wiring checked. Opening a port or using ISP may reset the target.</label>
 <h3>2 · Independent fixture log</h3>
 <div class="pcGrid">${grid(['operator','reference','date'])}</div>
 <div class="row"><button id="hbPorts">List ports</button><select aria-label="Fixture port" id="hbPort"><option value="">Select port</option></select>
 <select aria-label="Baud" id="hbBaud"><option>115200</option><option>9600</option><option>57600</option><option>230400</option></select>
 <button id="hbListen">Listen 5 s</button><button id="hbImport">Import CSV</button><input id="hbFile" type="file" accept=".csv,.txt" hidden></div>
 <details><summary>Fixture format and channel map</summary><pre id="hbSpec"></pre>
 <p>Use an independent isolated test rig. Send the two header lines followed by decimal samples numbered from 1 with increasing elapsed milliseconds. Stimulus and demand are logical masks. Raw banks use the project mapping. Start and finish at idle. Document each used input alone and each output alone under normal, guard open and stop conditions. Inhibited requests must read inactive. No drive commands are sent.</p>
 <div id="hbMap"></div><button id="hbTemplate">Download header</button></details>
 <h3>3 · Calibration evidence</h3><div class="pcGrid">${grid(['instrument','due'])}</div>
 <p>Enter positive measured distances in mm from separate authorized tests. F and R are forward and return magnitudes. The same tolerance applies to error and spread.</p>
 <div id="hbCal"></div><div id="hbMetrics"></div>
 </section><section><div id="hbBanner"></div><p id="hbMessage" role="status"></p>
 <div id="hbResults"></div><details id="hbDetail"><summary>I/O coverage and mismatches</summary><div id="hbIssues"></div></details>
 <details><summary>Check analysis firmware</summary>
 <p>Compare a linked Omega analysis ELF with this project and target. Never flash it. The bench ZIP retains the result for this session only.</p>
 <div class="row"><select id="hbKind" aria-label="Analysis profile"><option>Serial</option>${p.visualProgram?'<option>Visual</option>':''}</select><button id="hbInspect">Inspect ELF</button>
 <input type="file" accept=".elf" id="hbImage" hidden></div><p id="hbFit"></p></details>
 <p>Use the ID of an independently approved fixture build. Identity and version matches cannot establish firmware authenticity. Saved records include the log and inspector details.</p>
 <div class="row"><button id="hbSave">Apply record</button><button id="hbZip">Export bench ZIP</button><button id="hbNew">New record</button></div></section></div>`)
 const table=(head,rows)=>'<table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(a=>'<tr>'+a.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 const message=s=>{el('Message').textContent=s;el('Message').style.color='#943523'}
 for(const k of ['date','due'])field(k).type='date'
 function load(){
  for(const k of Object.keys(names))field(k).value=draft[k]
  el('Cal').innerHTML='<table><thead><tr><th>Axis</th>'+cells.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+draft.axes.map((row,i)=>'<tr><th>'+ucAxis[i]+'</th>'+row.map((x,j)=>`<td><input type="number" step="any" min="0" aria-label="${ucAxis[i]} ${cells[j]}" id="hbM${i}${j}" value="${x??''}"></td>`).join('')+'</tr>').join('')+'</tbody></table>'
 }
 function collect(){
  const v={...draft}
  for(const k of Object.keys(names))v[k]=field(k).value.trim()
  v.axes=v.axes.map((a,i)=>a.map((_,j)=>{const x=el('M'+i+j);return x.value===''?null:x.valueAsNumber}))
  return hbClean(v)
 }
 function controls(){
  const safe=el('Safe').checked
  const adapters=devices.filter(d=>d.id==='16C0:05DC')
  el('Identify').disabled=busy||!bridge||!profile.avr||!safe||adapters.length!==1||adapters[0].problem!==0||!scanned||Date.now()-scanned>10000
  el('Listen').disabled=busy||!bridge||!safe||!el('Port').value
  for(const k of ['Scan','Ports'])el(k).disabled=busy||!bridge
  for(const k of ['Save','New','Zip','Import','Inspect'])el(k).disabled=busy
 }
 function review(){
  controls()
  try{
   const v=collect(),r=hbReview(p,v)
   el('Banner').textContent=p.board+' · '+v.key+' · '+(r.stale?'Stale record':r.issues.length?r.issues.length+' checks require review':'Evidence recorded · independent review required')
   el('Spec').textContent=hbContract(p,v)
   el('Results').innerHTML='<table>'+r.checks.map(([label,status,detail])=>`<tr><td>${esc(label)}</td><td class="${status==='Review'?'hbBad':'hbGood'}">${esc(status==='Review'||['Fixture','Serial ELF','Controller'].includes(label)?detail:'Recorded')}</td></tr>`).join('')+'</table><small>Identity source · '+esc(v.source)+' · log source · '+esc(v.origin)+'<br>Analysis builds excluded · '+esc(r.builds.join(', ')||'Unavailable')+'</small>'
   el('Issues').innerHTML=r.io?table(['Test','Channel','Evidence'],r.io.channels)+'<p>'+esc(r.io.issues.slice(0,10).join(' · '))+'</p>':'No matching fixture capture.'
   el('Metrics').innerHTML=table(['Axis','Max error','Range','Bias','Result'],r.cal.map(a=>[a[0],...a.slice(-4)]))
   el('Save').disabled=busy||r.stale
  }catch(e){
   el('Banner').textContent=e.message
   for(const k of ['Results','Issues','Metrics','Spec'])el(k).textContent=''
   el('Save').disabled=true
  }
 }
 const {cfg,ins,outs}=hbChannels(p),channels=[]
 for(let i=0;i<8;i++)for(const [mask,pins,pol,tag] of [[ins,cfg.pinsIn,cfg.inputs,'S'],[outs,cfg.pinsOut,cfg.outputs,'Q']])if(mask&1<<i)channels.push([tag+i,pins[i],pol&1<<i?'Low':'High'])
 el('Map').innerHTML=table(['Tag','Bank bit','Asserted'],channels)
 el('Form').oninput=e=>{
  if(e.target===field('identity'))draft.source='Manual'
  if(e.target===field('unit')){
   draft.source='Manual';field('identity').value=''
   for(const x of el('Cal').querySelectorAll('input'))x.value=''
  }
  if([field('unit'),field('date'),field('firmware')].includes(e.target)){draft.trace='';draft.origin='None'}
  message('');review()
 }
 function accept(trace,origin){
  const v=hbClean({...collect(),trace,origin})
  const io=hbTrace(p,v)
  draft=v
  message(io.issues[0]||io.rows.length+' samples imported. Review and apply the record.')
  el('Message').style.color=io.issues.length?'#943523':'#136657'
  review()
 }
 function finish(){
  clearTimeout(timeout);request='';busy=false
  if(closed)return
  el('Form').querySelectorAll('input,select').forEach(x=>x.disabled=false)
  review()
 }
 function ask(action,command){
  if(busy||!bridge)return
  try{
   const id=crypto.randomUUID()
   mode=action;busy=true;request=command+id
   if(action==='listen'){draft.trace='';draft.origin='None'}
   if(action==='listen'||action==='identify')el('Safe').checked=false
   el('Form').querySelectorAll('input,select').forEach(x=>x.disabled=true)
   controls();message('Waiting for Windows…')
   timeout=setTimeout(()=>{finish();message('Request expired. Check the Windows session.')},action==='identify'?240000:60000)
   bridge.postMessage(request)
  }catch(e){finish();message(e.message)}
 }
 function receive({data}){
  if(closed||!busy||!request||!data)return
  if(mode==='listen'||mode==='ports'){if(data.token!==request.split(':').at(-1))return}
  else if(data.request!==request)return
  try{
   if(data.error||data.serialError)throw Error(data.error||data.serialError)
   if(mode==='scan'){
    devices=usbDevices(data.devices);scanned=Date.now()
    el('Devices').textContent=devices.map(a=>a.id+' · '+(usbModels[a.id]?.[0]||'Unknown')+' · '+usbFault(a.problem)).join(' / ')||'No adapters detected.'
    message('Adapter scan only. AVR identification requires one healthy USBasp within 10 seconds.')
   }else if(mode==='identify'){
    if(data.snapshot?.signature!==profile.part)throw Error('Signature mismatch.')
    field('identity').value=profile.part;draft.source='USBasp';message('Signature matched. Confirm the board and unit independently.')
   }else if(mode==='ports'){
    const ports=data.serialPorts.filter(x=>/^COM[1-9]\d{0,4}$/.test(x))
    el('Port').replaceChildren(...ports.map(x=>new Option(x,x)))
    message(ports.length?'Receive only · confirm the fixture port.':'No serial ports detected.')
   }else{
    if(data.port!==el('Port').value||data.baud!==+el('Baud').value||data.seconds!==5)throw Error('Capture settings changed.')
    accept(data.serialText,'Serial')
   }
  }catch(e){message(e.message)}
  finally{finish()}
 }
 el('Scan').onclick=()=>{devices=[];scanned=0;el('Devices').textContent='';ask('scan','usb-list:')}
 el('Identify').onclick=()=>{
  controls()
  if(el('Identify').disabled){message('Confirm isolation and rescan USB.');return}
  try{mcuUnit(field('unit').value.trim());field('identity').value='';draft.source='Manual';ask('identify','identify:'+(p.board==='Mega 2560'?'2560':'328p')+':')}catch(e){message(e.message)}
 }
 el('Ports').onclick=()=>ask('ports','listen::115200:5:')
 el('Listen').onclick=()=>ask('listen','listen:'+el('Port').value+':'+el('Baud').value+':5:')
 el('Import').onclick=()=>el('File').click()
 el('File').onchange=async()=>{
  const file=el('File').files[0]
  if(!file||busy)return
  draft.trace='';draft.origin='None';busy=true;controls()
  try{
   if(file.size>=32768)throw Error('Use a fixture CSV under 32 KiB.')
   const text=await file.text()
   if(!closed)accept(text,'File')
  }catch(e){if(!closed)message(e.message)}finally{if(!closed){el('File').value='';finish()}}
 }
 el('Kind').onchange=()=>{analysis=null;el('Fit').textContent=''}
 el('Inspect').onclick=()=>el('Image').click()
 el('Image').onchange=async()=>{
  const file=el('Image').files[0]
  if(!file||busy)return
  busy=true;controls();analysis=null
  el('Kind').disabled=true;el('Fit').textContent=''
  try{
   if(file.size>65536)throw Error('Select a linked test ELF up to 64 KiB.')
   if(draft.key!==hbKey(p))throw Error('Start a new record for this configuration.')
   const data=new Uint8Array(await file.arrayBuffer())
   if(closed)return
   const a=hbImage(p,el('Kind').value,data)
   analysis=a
   el('Fit').textContent=a.kind+' · '+a.key+' · '+a.flash+' B flash · '+a.ram+' B RAM · '+(a.fit?'Fits analysis budget only':'Budget exceeded')
  }catch(e){if(!closed)el('Fit').textContent=e.message}
  finally{if(!closed){el('Image').value='';finish()}}
 }
 el('Save').onclick=()=>{
  try{
   const v=collect()
   if(v.key!==hbKey(job))throw Error('Configuration changed. Begin a new record.')
   job.hardwareBench=v;markDirty();message('Applied. Save the project to retain the record.')
  }catch(e){message(e.message)}
 }
 el('Template').onclick=()=>safe(()=>download('Fixture-header.csv',hbContract(p,collect())+'\n','text/csv'))
 el('Zip').onclick=()=>safe(()=>download('Controller-bench.zip',engineeringZip(hbFiles(p,collect(),analysis)),'application/zip'))
 el('New').onclick=()=>{
  if(!confirm('Clear this draft? The saved project record remains until you apply the replacement.'))return
  analysis=null;el('Fit').textContent='';draft=hbStart(p);load();el('Safe').checked=false;message('');review()
 }
 if(!bridge)el('Devices').textContent='USB and serial capture require the Windows desktop app. Offline imports are available.'
 bridge?.addEventListener('message',receive)
 modal.addEventListener('close',()=>{closed=true;clearTimeout(timeout);bridge?.removeEventListener('message',receive)},{once:true})
 load();review()
}

