// Device requirements only. Additional channels are never assigned implicitly.
const gantryModes=['Single motor','Paired · shared command','Paired · independent']
const toolHeads=['No head','Spindle','Spindle + VFD','Laser module','Knife']
const sensorCounts=['None','Home only','Both ends']
const serviceTypes=['Commissioning review','Maintenance','Inspection','Repair','Calibration']
function initialLayout(p){
 return {axes:p.axes,gantry:['Single motor','Single motor'],sensors:'Home only',head:'No head',rpm:0,cylinders:0,extra:0,delays:[500,1000,500],prices:{}}
}
function cleanLayout(data){
 if(!data||![2,3,4,5].includes(data.axes)||!Array.isArray(data.gantry)||data.gantry.length!==2||data.gantry.some(g=>!gantryModes.includes(g))||!sensorCounts.includes(data.sensors)||!toolHeads.includes(data.head))throw Error('Check machine layout options')
 const {axes,gantry,sensors,head,rpm,cylinders,extra,delays,prices}=data
 const spindle=head.startsWith('Spindle')
 if(!Number.isInteger(rpm)||rpm<0||rpm>200000||spindle!==(rpm>0))throw Error('Enter nameplate RPM for a spindle only')
 if(![cylinders,extra].every(n=>Number.isInteger(n)&&n>=0&&n<=32))throw Error('Use 0–32 cylinders or extra sensors')
 if(!Array.isArray(delays)||delays.length!==3||delays.some(n=>!Number.isInteger(n)||n<100||n>60000||n%100))throw Error('Use 100–60000 ms in 100 ms steps')
 if(!prices||typeof prices!=='object'||Array.isArray(prices)||Object.keys(prices).length>32||Object.entries(prices).some(([k,n])=>!/^part[0-9]+$/.test(k)||!Number.isFinite(n)||n<0||n>1e7))throw Error('Check component unit prices')
 return {axes,gantry:[...gantry],sensors,head,rpm,cylinders,extra,delays:[...delays],prices:{...prices}}
}
function layoutPlan(p,raw){
 const a=cleanLayout(raw)
 if(a.axes!==p.axes)throw Error('Review the changed axis count and apply the layout again')
 const pair=a.gantry.filter(v=>v!==gantryModes[0]).length
 const independent=a.gantry.filter(v=>v===gantryModes[2]).length
 const motors=p.axes+pair,channels=p.axes+independent
 const limits=channels*sensorCounts.indexOf(a.sensors)
 const inputs=limits+a.extra+2*a.cylinders,outputs=a.cylinders+Number(a.head!=='No head')
 const issues=[]
 if(independent)issues.push(independent+' additional step/direction channel(s) required. The current pin map has no independent gantry outputs or squaring logic.')
 if(pair>independent)issues.push('Shared commands do not provide independent homing. Verify drive interface loading and synchronization separately.')
 if(!limits)issues.push('No home sensors planned. Review homing and overtravel protection.')
 if(inputs>p.axes)issues.push((inputs-p.axes)+' inputs beyond the single limit per axis in the standard harness.')
 if(outputs)issues.push(outputs+' auxiliary output(s) need separate interface review. No tool or valve outputs are assigned.')
 if(a.head.includes('VFD'))issues.push('Verify spindle and VFD ratings, isolation and speed reference with the manufacturer.')
 if(p.controller.startsWith('GRBL')&&independent)issues.push('The standard AVR GRBL profile cannot represent independent gantry control.')
 if(!platforms[p.board])issues.push('OEM platform has no connector model.')
 else try{checkedDesign(p)}catch(e){issues.push(e.message)}
 const routing=[]
 let pins={}
 if(platforms[p.board]&&design(p).issues.length===0)pins=design(p).map
 for(const [i,k] of [...'XYZAB'.slice(0,p.axes)].entries()){
  const mode=a.gantry[i]||gantryModes[0]
  const pair=mode!==gantryModes[0]
  for(let j=0;j<(pair?2:1);j++){
   const missing=j===1&&mode===gantryModes[2]
   const pin=key=>missing?'Unassigned':pins[k+'_'+key]||'Unassigned'
   const limit=!limits?'None':j&&!missing?'Shared':pin('LIMIT')
   routing.push([k+(pair?j+1:''),pin('STEP'),pin('DIR'),limit,mode])
  }
 }
 const rows=[]
 function add(id,name,qty){
  if(!qty)return
  const key='part'+id,unit=a.prices[key]||0
  rows.push({key,name,qty,unit,total:Math.round(unit*qty*100)/100})
 }
 const servo=p.driverType===driveTypes[2],closedLoop=p.driverType===driveTypes[1]
 add(0,p.board,1)
 add(servo?2:closedLoop?3:1,servo?'Servo motor':closedLoop?'Closed-loop stepper':'Stepper motor',motors)
 add(4+driveTypes.indexOf(p.driverType),p.driverType+' drive',motors)
 add(7+switchTypes.indexOf(p.limitType),p.limitType+' axis sensor',limits)
 if(a.head.startsWith('Spindle'))add(9,'Spindle · '+a.rpm+' rpm',1)
 if(a.head.includes('VFD'))add(10,'Variable frequency drive',1)
 if(['Laser module','Knife'].includes(a.head))add(a.head==='Knife'?11:12,a.head,1)
 add(13,'Pneumatic cylinder',a.cylinders)
 add(14,'Single-solenoid valve',a.cylinders)
 add(15,'Cylinder position sensor',a.cylinders*2)
 add(16,'Auxiliary sensor',a.extra)
 return {a,rows,routing,motors,channels,inputs,outputs,issues,total:Math.round(rows.reduce((v,r)=>v+r.total,0)*100)/100,unknown:rows.filter(r=>!r.unit).length}
}
function csvTable(rows){
 return '\ufeff'+rows.map(row=>row.map(v=>typeof v==='number'&&v<0?'"'+v+'"':'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
}
function layoutCSV(p,r){
 return csvTable([['Planning BOM','Quantity','Unit '+p.currency,'Amount '+p.currency],...r.rows.map(b=>[b.name,b.qty,b.unit||'',b.unit?b.total:'']),['Priced subtotal','','',r.total],['Unpriced lines',r.unknown],[],['Motor','STEP','DIR','Limit','Arrangement'],...r.routing,[],['Review items'],...r.issues.map(v=>[v])])
}
function layoutSVG(p,r){
 const a=r.a,end=108+54*p.axes
 function box(x,y,w,title,subtitle,fill){
  return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="44" rx="7" fill="'+fill+'"/><text x="'+(x+12)+'" y="'+(y+18)+'" font-weight="bold">'+esc(title)+'</text><text x="'+(x+12)+'" y="'+(y+34)+'" font-size="11">'+esc(subtitle)+'</text>'
 }
 const lines=[...'XYZAB'.slice(0,p.axes)].map((axis,i)=>{
  const y=62+54*i,mode=a.gantry[i]||gantryModes[0],count=mode===gantryModes[0]?1:2
  return '<path d="M26 '+(y+22)+'H246" stroke="#859daa" fill="none"/>'+box(46,y,174,axis+' axis',mode,'#d9eee9')+box(246,y,202,count+' motor'+(count===2?'s':'')+' · '+count+' drive'+(count===2?'s':''),p.driverType,'#e0ebfa')+
  box(462,y,134,a.sensors,'Axis sensing','#f6ecda')
 }).join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 610 '+(end+75)+'" font-family="sans-serif" font-size="13" fill="#15344e"><rect width="100%" height="100%" rx="10" fill="#f6f9fc"/><path d="M26 48V'+(end-78)+'" stroke="#859daa"/>'+box(12,8,584,p.board,r.channels+' command channels requested · '+p.axes+' logical axes','#dfe7ee')+lines+
 box(12,end-32,280,a.head,a.rpm?a.rpm+' rpm nameplate':'Head selection','#f6ecda')+box(304,end-32,292,a.cylinders+' pneumatic stations',a.extra+' additional sensors','#d9eee9')+
 '<text x="14" y="'+(end+42)+'">Planning only · no physical connections or safety functions</text></svg>'
}
// Independent training sequence. Only elapsed scans drive the three lamps.
function layoutPLC(p,raw){
 const a=cleanLayout(raw),base=machinePLC(p)
 const total=a.delays.reduce((sum,n)=>sum+n,0)
 if(total>60000)throw Error('Keep the total simulated cycle within 60000 ms')
 // Parallel elapsed-time thresholds avoid double-counting transition scans.
 const timer=i=>({out:'T'+i,branches:[['I7','!A0','!A1']],preset:a.delays.slice(0,i+1).reduce((sum,n)=>sum+n,0),reset:''})
 const lamp=(i,term)=>({out:'Q'+i,branches:[term],preset:1,reset:''})
 const rungs=[...base.rungs.slice(0,2),timer(0),timer(1),timer(2),
  lamp(0,['I7','!T0','!A0','!A1']),lamp(1,['T0','!T1']),lamp(2,['T1','!T2']),lamp(3,['T2'])]
 const widgets=base.widgets.filter(w=>!['T0','Q0'].includes(w.tag))
 for(const [i,label] of [a.cylinders?'Clamp study':'Prepare',a.head==='No head'?'Process':a.head,'Return','Complete'].entries())widgets.push({tag:'Q'+i,label,wide:false})
 return {rungs,widgets}
}
function serviceEntry(v){
 const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
 if(!v||!serviceTypes.includes(v.type)||!date(v.date)||v.due!==''&&(!date(v.due)||v.due<v.date))throw Error('Check the record date and next due date')
 if(typeof v.by!=='string'||typeof v.notes!=='string'||!v.by.trim()||!v.notes.trim()||v.by.length>80||v.notes.length>600)throw Error('Enter technician and findings')
 return {date:v.date,due:v.due,type:v.type,by:v.by.trim(),notes:v.notes.trim()}
}
function cleanLog(rows){
 if(!Array.isArray(rows)||rows.length>100)throw Error('Maximum 100 service entries per project')
 return rows.map(serviceEntry)
}
function localDay(){
 const today=new Date()
 return new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
function serviceLog(){
 const rows=cleanLog(job.serviceLog||[])
 show('Service and commissioning records','<p>Project log only. Recording a review does not certify equipment. Save the project to retain entries.</p><div class="fields"><label>Activity<select id="log_type">'+serviceTypes.map(t=>'<option>'+t+'</option>').join('')+'</select></label><label>Technician<input id="log_by" maxlength="80"></label><label>Date<input id="log_date" type="date" value="'+localDay()+'"></label><label>Next due (optional)<input id="log_due" type="date"></label></div><label>Findings and work performed<textarea maxlength="600" id="log_notes"></textarea></label><div class="row"><button id="log_add" class="primary">Add record</button><button id="log_csv">Service CSV</button></div><p id="log_error" role="alert"></p><div id="log_rows"></div>')
 function paint(){
  $('#log_csv').disabled=!rows.length
  $('#log_rows').innerHTML=rows.map((v,i)=>'<div class="block"><div class="spread"><b>'+v.date+' · '+v.type+'</b><button data-remove-log="'+i+'">Remove</button></div><p>'+esc(v.by)+' · '+esc(v.notes)+'</p>'+(v.due?'<small>Next due · '+v.due+'</small>':'')+'</div>').join('')
  for(const el of modal.querySelectorAll('[data-remove-log]'))el.onclick=()=>{if(confirm('Remove this project record?')){rows.splice(+el.dataset.removeLog,1);sync()}}
 }
 function sync(){
  job=validate({...job,serviceLog:rows});markDirty();paint()
 }
 $('#log_add').onclick=()=>{
  try{
   const v=serviceEntry(Object.fromEntries(['date','due','type','by','notes'].map(k=>[k,$('#log_'+k).value])))
   if(rows.length>=100)throw Error('Maximum 100 records per project')
   rows.unshift(v);sync();$('#log_notes').value='';$('#log_due').value='';$('#log_error').textContent='Record added.'
  }catch(e){$('#log_error').textContent=e.message}
 }
 $('#log_csv').onclick=()=>download('Service.csv',csvTable([['Machine','Activity','Date','Technician','Findings','Next due'],...rows.map(v=>[job.machineModel||job.name,v.type,v.date,v.by,v.notes,v.due])]),'text/csv')
 paint()
}
function layoutView(){
 const a=job.layoutPlan||initialLayout(job)
 const select=(id,title,choices,v)=>'<label>'+title+'<select id="arch_'+id+'">'+choices.map(t=>'<option '+(t===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'
 const input=(id,title,n)=>'<label>'+title+'<input type="number" min="0" step="any" id="arch_'+id+'" value="'+n+'"></label>'
 return '<div class="spread"><h2>Machine layout</h2><button onclick="serviceLog()">Service records</button></div><p>Plan physical components independently of the logical axis map. Use Apply layout before leaving this tab. No controller settings are written.</p><div id="archGrid"><div class="panel"><h3>Motion and sensing</h3>'+
 select('x','X drive arrangement',gantryModes,a.gantry[0])+select('y','Y drive arrangement',gantryModes,a.gantry[1])+select('sensors','Axis sensors',sensorCounts,a.sensors)+
 '<h3>Tool and auxiliaries</h3><div class="fields">'+select('head','Tool head',toolHeads,a.head)+input('rpm','Rated RPM',a.rpm)+input('cylinders','Cylinders',a.cylinders)+input('extra','Extra sensors',a.extra)+'</div>'+
 '<p>Assumes one drive per motor and one single-solenoid valve with two position sensors per cylinder.</p>'+
 '<h3>Virtual PLC cycle · ms</h3>'+a.delays.map((n,i)=>input('delay'+i,['Prepare','Process','Return'][i],n)).join('')+
 '<p>Three timed indicator stages, up to 60000 ms total. No actuator feedback. Keep Test request on for one cycle and release to reset.</p><button id="archPLC">Load virtual cycle</button></div>'+
 '<div><div id="archError" class="bad" role="alert"></div><div id="archBody"><div class="panel"><div class="spread"><h3>Device plan</h3><div class="row"><button id="archSvg">Layout SVG</button><button class="primary" id="archApply">Apply layout</button></div></div><div id="archPicture"></div><p id="archStats"></p><div id="archRouting"></div><div id="archIssues"></div></div>'+
 '<div class="panel"><div class="spread"><h3>Planning BOM · '+job.currency+'</h3><button id="archCSV">BOM CSV</button></div><p>Enter unit prices. Zero indicates an unpriced line. This estimate excludes safety systems, power design, wiring, labour and installation. It is separate from the controller estimate.</p><div id="archPrices"></div><b id="archTotal"></b></div></div></div></div>'
}
function startLayout(){
 const el=k=>$('#arch_'+k),prices={...job.layoutPlan?.prices}
 let result
 function update(redraw=true){
  try{
   const a={axes:job.axes,gantry:[el('x').value,el('y').value],head:el('head').value,sensors:el('sensors').value,rpm:el('rpm').valueAsNumber,cylinders:el('cylinders').valueAsNumber,extra:el('extra').valueAsNumber,delays:[0,1,2].map(i=>el('delay'+i).valueAsNumber),prices}
   result=layoutPlan(job,a)
   $('#archError').textContent=''
   $('#archBody').hidden=false;$('#archPLC').disabled=false
   if(redraw){
    $('#archPicture').innerHTML=layoutSVG(job,result)
    $('#archStats').textContent=result.motors+' motors · '+result.channels+' command channels · '+result.inputs+' sensor inputs · '+result.outputs+' auxiliary outputs'
    $('#archRouting').innerHTML='<table><thead><tr><th>Motor</th><th>STEP</th><th>DIR</th><th>Limit</th></tr></thead><tbody>'+result.routing.map(row=>'<tr>'+row.slice(0,4).map(v=>'<td'+(v==='Unassigned'?' class="bad"':'')+'>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
    $('#archIssues').innerHTML=result.issues.map(t=>'<p class="note">'+esc(t)+'</p>').join('')
    $('#archPrices').innerHTML=result.rows.map(b=>'<label><span>'+b.qty+' × '+esc(b.name)+'</span><input aria-label="'+esc(b.name)+'" type="number" min="0" step="0.01" value="'+b.unit+'" data-price-key="'+b.key+'"></label>').join('')
    for(const node of document.querySelectorAll('[data-price-key]'))node.oninput=()=>{prices[node.dataset.priceKey]=node.value===''?0:node.valueAsNumber;update(false)}
   }
   $('#archTotal').textContent='Priced subtotal · '+job.currency+' '+result.total.toFixed(2)+' · '+result.unknown+' unpriced lines'
  }catch(e){
   result=null;$('#archError').textContent=e.message;$('#archPLC').disabled=true
   $('#archBody').hidden=redraw;$('#archTotal').textContent='Check values before export.'
  }
  for(const k of ['Svg','Apply','CSV'])$('#arch'+k).disabled=!result
 }
 for(const node of document.querySelectorAll('#archGrid [id^="arch_"]'))node.oninput=()=>update()
 el('head').onchange=()=>{if(!el('head').value.startsWith('Spindle'))el('rpm').value=0;update()}
 function apply(plc){
  if(!result)return
  if(plc&&(job.rungs.length||job.widgets.length)&&!confirm('Replace the project PLC and HMI with a timed training cycle?'))return
  const next=validate({...job,layoutPlan:result.a,...(plc?layoutPLC(job,result.a):{})})
  job=next;markDirty()
  if(plc){tab=12;editor()}else toast('Layout applied. Save project to retain it.')
 }
 $('#archApply').onclick=()=>safe(()=>apply(false))
 $('#archPLC').onclick=()=>safe(()=>apply(true))
 $('#archSvg').onclick=()=>download('Machine-layout.svg',layoutSVG(job,result),'image/svg+xml')
 $('#archCSV').onclick=()=>download('Machine-BOM.csv',layoutCSV(job,result),'text/csv')
 update()
}
