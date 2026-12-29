// Offline reconciliation. A captured read response is neither a write command nor proof of device identity.
const devScope='Offline comparison only. Verify the physical controller, firmware, units and original backups independently. No writes, restore commands or machine approval.'
const devSerialHead=['Parameter','Meaning','Before','Readback','Applied plan','Since baseline','Against plan']
const devBusHead=['Table','Offset','Tag','Before','Readback','Change']
function devEndpoint(m){
 return (m.mode==='RTU'?[m.serial,m.baud,m.format].join(' '):m.host+':'+m.port)+' · unit '+m.unit
}
function devBytes(text){
 if(!/^[0-9a-f]{2}(?:\s+[0-9a-f]{2}){0,15}$/i.test(text.trim()))throw Error('Use space-separated hexadecimal bytes.')
 return text.trim().split(/\s+/).map(x=>parseInt(x,16))
}
function devPairs(map,text){
 if(typeof text!=='string'||!text.trim()||text.length>8192)throw Error('Paste request > reply pairs, one per line, up to 8192 characters.')
 const seen=new Set()
 return text.trim().split(/\r?\n/).map((line,i)=>{
  try{
   const parts=line.split('>')
   if(parts.length!==2)throw Error('Expected one request > reply.')
   const [tx,rx]=parts.map(devBytes),id=map.mode==='TCP'?tx[0]*256+tx[1]:0
   const index=map.rows.findIndex(r=>mdbHex(mdbRequest(map,id,r))===mdbHex(tx))
   if(index<0)throw Error('Request does not match a mapped single read. Check endpoint, unit, address and framing.')
   if(seen.has(index))throw Error('Duplicate address. Use one sample per mapped address.')
   seen.add(index)
   const r=map.rows[index],value=mdbDecode(map,id,r,rx)
   return {index,value,tx:mdbHex(tx),rx:mdbHex(rx)}
  }catch(e){throw Error('Line '+(i+1)+' · '+e.message)}
 })
}
function devBank(raw){
 if(raw===undefined)return []
 if(!Array.isArray(raw)||raw.length>8)throw Error('Keep up to eight Modbus captures.')
 return raw.map(x=>{
  if(!x||typeof x.name!=='string'||!x.name.trim()||x.name.length>48||/[\x00-\x1f]/.test(x.name)||typeof x.time!=='string'||x.time.length>30||!Number.isFinite(Date.parse(x.time))||typeof x.key!=='string'||!/^[a-f0-9]{8}$/.test(x.key)||typeof x.example!=='boolean')throw Error('Invalid Modbus capture details.')
  const map=mdbClean(x.map),pairs=devPairs(map,x.text)
  return {name:x.name.trim(),time:x.time,key:x.key,example:x.example,map,text:pairs.map(r=>r.tx+' > '+r.rx).join('\n')}
 })
}
function devMapKey(m){return JSON.stringify([m.mode,devEndpoint(m),m.source,m.rows.map(r=>[r.fc,r.offset,r.tag]).sort()])}
function devReview(p,before,after,bus=false){
 const issues=[],rows=[],headers=bus?devBusHead:devSerialHead
 const result=()=>({issues,rows,headers})
 if(!after||!before||before===after){issues.push('Choose two different saved records.');return result()}
 if(before.example||after.example)issues.push('Training data included. Results are illustrative.')
 if(Date.parse(before.time)>=Date.parse(after.time))issues.push('Check record order. Readback was not saved later than the baseline.')
 if(before.key!==after.key||after.key!==linkKey(p)){issues.push('Equipment or project settings changed. Comparison blocked.');return result()}
 const change=(a,b)=>a===undefined?'Added':b===undefined?'Missing':a===b?'Match':'Changed'
 if(bus){
  const map=after.map
  if(devMapKey(map)!==devMapKey(before.map)||!p.modbus||devMapKey(map)!==devMapKey(p.modbus)){
   issues.push('Modbus endpoint or map differs from the applied project. Comparison blocked.');return result()
  }
  if(map.source==='demo')issues.push('The applied map uses demonstration logic.')
  const values=x=>new Map(devPairs(x.map,x.text).map(r=>[x.map.rows[r.index].fc+':'+x.map.rows[r.index].offset,r.value]))
  const a=values(before),b=values(after)
  for(const r of map.rows){
   const key=r.fc+':'+r.offset,x=a.get(key),y=b.get(key)
   rows.push([mdbTables[r.fc],r.offset,r.tag,x??'',y??'',x===undefined&&y===undefined?'Unobserved':change(x,y)])
  }
  if(a.size<map.rows.length||b.size<map.rows.length)issues.push('Incomplete coverage. Missing samples are unknown.')
  return result()
 }
 if(before.board!==after.board||after.board!==p.board||before.family!==after.family){
  issues.push('Board or firmware family differs. Comparison blocked.');return result()
 }
 if(before.serial&&after.serial){
  if(before.serial.hint&&after.serial.hint&&before.serial.hint!==after.serial.hint){issues.push('USB adapter hints differ. Comparison blocked.');return result()}
  if(before.serial.port!==after.serial.port||before.serial.baud!==after.serial.baud)issues.push('Serial port or baud rate changed. Verify the physical device.')
 }else issues.push('Serial origin unavailable for one or both snapshots.')
 if(before.version!==after.version)issues.push('Firmware version changed. Check parameter meanings independently.')
 const plan=p.fwParams?.current
 let targets={}
 if(plan&&plan.family===after.family&&['GRBL','Marlin'].includes(plan.family)){
  const review=fwpReview(p,plan)
  issues.push(...review.issues)
  if(!review.errors.length)targets=fwpValues(plan)
  else issues.push('Plan contains errors. Target checks withheld.')
 }else issues.push('Apply a matching GRBL or Marlin firmware plan for target checks. Other families support snapshot comparison only.')
 if(after.family==='Marlin')issues.push('Marlin assumes millimetres and M203 in mm/s. Verify units and tool index.')
 const keys=new Set([...Object.keys(before.values),...Object.keys(after.values),...Object.keys(targets)])
 const labels=new Map(cdxDiff({values:Object.fromEntries([...keys].map(k=>[k,0]))},null).map(r=>r.slice(0,2)))
 for(const [k,label] of labels){
  const a=before.values[k],b=after.values[k],t=targets[k]
  rows.push([k,label,a??'',b??'',t??'',a===undefined&&b===undefined?'Unobserved':change(a,b),
   t===undefined?'Outside plan':b===undefined?'Missing':t===b?'Match':'Differs'])
 }
 if(rows.some(r=>r[5]==='Missing'||r[5]==='Unobserved'||r[5]==='Added'))issues.push('Partial coverage. Preserve original records for any missing values.')
 return result()
}
function devFiles(p,profile,bus,first,last){
 const records=bus?profile.reads:profile.history,before=records[first],after=records[last]
 const review=devReview(p,before,after,bus)
 if(!review.rows.length)throw Error(review.issues.join(' '))
 const files={'Device comparison.csv':csvTable([review.headers,...review.rows]),
  'Device review.json':JSON.stringify({scope:devScope,project:p.id,board:p.board,mode:bus?'Modbus':'Firmware',before,after,...review},null,2)}
 if(!bus){
  const changes=review.rows.filter(r=>r[5]==='Changed'||r[6]==='Differs'||r[6]==='Missing')
  files['Programming review.csv']=csvTable([['Parameter','Baseline','Reported','Target','Review action'],...changes.map(([key,,a,b,t])=>[key,a,b,t,
   b===''?'Obtain missing readback':a===''?'Obtain original value':t===''?'Check change against vendor records':t===b?'Verify intended change':'Resolve target mismatch'])])
 }
 return files
}
function devSample(map){
 return map.rows.map((r,i)=>{
  const v=(i+1)*(r.fc<3?1:100)
  return mdbHex(mdbRequest(map,i+1,r))+' > '+mdbHex(mdbFrame(map,i+1,r.fc<3?[r.fc,1,v%2]:[r.fc,2,...mdbWord(v)]))
 }).join('\n')
}
function deviceCheck(p,get,save){
 const map=p.modbus
 show('Device comparison',`<section id="devHome"><p>${devScope}</p>
 <div class="spread"><div class="row"><button id="devFirmware">Firmware snapshots</button><button id="devModbus">Modbus captures</button></div>
 <button id="devExport" class="primary">Export comparison ZIP</button></div>
 <div id="devBus"><div class="spread"><h3 id="devEndpoint"></h3><button id="devRemove">Remove readback</button></div>
 <div id="devEntry"><p>Paste one captured read request and reply per line, separated by &gt;. Use space-separated hex bytes. No connection is opened.</p>
 <textarea id="devText" rows="5" maxlength="8192" aria-label="Request and reply pairs"></textarea>
 <div class="row"><button id="devExample">Load example</button><button id="devClear">Clear input</button>
 <input id="devName" aria-label="Capture name" maxlength="48" placeholder="Capture name"><button id="devKeep">Keep capture</button></div>
 <p role="status" id="devMsg"></p></div></div>
 <p id="devHint"></p>
 <div class="devSelect"><label>Before<select id="devBefore"></select></label><label>Readback<select id="devAfter"></select></label>
 <label class="row"><input type="checkbox" id="devDiff">Exceptions only</label></div>
 <div id="devStats"></div><div id="devIssues" role="status"></div><div id="devRows"></div>
 <p>Save the project to retain records. Exported comparisons contain both snapshots and may include device identifiers or captured bytes.</p></section>`)
 const el=k=>document.getElementById('dev'+k)
 let bus=false,training=false
 const records=()=>bus?get().reads:get().history
 const first=()=>+el('Before').value,last=()=>+el('After').value
 function draw(){
  const list=records(),a=list[first()],b=list[last()]
  const {headers,rows,issues}=devReview(p,a,b,bus)
  const diff=rows.filter(r=>r[5]!=='Match'||['Missing','Differs'].includes(r[6]))
  el('Export').disabled=!rows.length
  el('Remove').disabled=!b
  el('Stats').textContent=rows.length?rows.length+' entries · '+rows.filter(r=>r[5]==='Changed').length+' changed since baseline'+(bus?'':' · '+rows.filter(r=>r[6]==='Differs').length+' plan mismatches · '+rows.filter(r=>r[6]==='Missing').length+' missing plan readings'):''
  if(!bus&&a&&b&&(a.serial||b.serial)){
   const describe=x=>x.serial?[x.serial.port,x.serial.baud+' baud',x.serial.hint||'No USB hint'].join(' · '):'Unknown origin'
   el('Stats').textContent+=' / '+describe(a)+' → '+describe(b)
  }
  el('Issues').textContent=issues.join(' • ')
  const visible=el('Diff').checked?diff:rows
  el('Rows').innerHTML=visible.length?assistTable(headers,visible):rows.length?'No exceptions in reported values.':''
  for(const row of el('Rows').querySelectorAll('tbody tr')){
   for(const cell of Array.from(row.cells).slice(5)){
    if(['Missing','Differs','Changed','Unobserved','Added'].includes(cell.textContent))cell.className='devFlag'
   }
  }
 }
 function menu(){
  const list=records()
  for(const k of ['Before','After']){
   const opts=list.map((x,i)=>new Option(x.name+' · '+(bus?x.map.mode+' '+devEndpoint(x.map):x.family+' '+x.version)+' · '+x.time.slice(0,19)+' UTC'+(x.example?' · Example':''),i))
   el(k).replaceChildren(...opts)
  }
  el('Before').selectedIndex=list.length>1?1:-1
  el('After').selectedIndex=list.length?0:-1
  el('Hint').textContent=bus?'Keep up to eight captures. RTU replies depend on the supplied request pairing. Confirm endpoint and capture order independently.':'Use Keep snapshot in Controller diagnostics for each session. Plan checks use applied Firmware parameters. Only reported numeric fields can be compared.'
  draw()
 }
 function inspect(){
  const text=el('Text').value
  el('Keep').disabled=true
  if(!map||!text.trim()){el('Msg').textContent='';return}
  try{
   const pairs=devPairs(map,text)
   const full=records().length>=8
   el('Msg').textContent=(training||text.trim()===devSample(map)?'Training example · ':'')+pairs.length+' / '+map.rows.length+' mapped reads validated.'+(full?' Archive full. Export before removing a record.':'')
   el('Keep').disabled=full
  }catch(e){el('Msg').textContent=e.message}
 }
 function select(value){
  bus=value
  el('Bus').hidden=!bus
  el('Firmware').className=bus?'':'primary'
  el('Modbus').className=bus?'primary':''
  el('Endpoint').textContent=map?map.mode+' · '+devEndpoint(map):'Apply a map in Modbus studio to validate captures.'
  el('Entry').hidden=!map
  menu()
  if(bus)inspect()
 }
 el('Firmware').onclick=()=>select(false)
 el('Modbus').onclick=()=>select(true)
 el('Before').onchange=el('After').onchange=el('Diff').onchange=draw
 el('Example').onclick=()=>{training=true;el('Text').value=devSample(map);inspect()}
 el('Clear').onclick=()=>{training=false;el('Text').value='';inspect()}
 el('Text').oninput=inspect
 el('Keep').onclick=()=>{
  try{
   const text=el('Text').value
   const x={name:el('Name').value,key:linkKey(p),time:new Date().toISOString(),map,text,example:training||text.trim()===devSample(map)}
   save({...get(),reads:[x,...get().reads]})
   el('Name').value='';el('Clear').click();menu();el('Msg').textContent='Capture kept. Save the project to retain it.'
  }catch(e){el('Msg').textContent=e.message}
 }
 el('Remove').onclick=()=>{
  if(!bus||!confirm('Remove the selected Modbus readback?'))return
  save({...get(),reads:records().filter((_,i)=>i!==last())});menu();inspect()
 }
 el('Export').onclick=()=>safe(()=>download('Device-comparison.zip',engineeringZip(devFiles(p,get(),bus,first(),last())),'application/zip'))
 select(false)
}
