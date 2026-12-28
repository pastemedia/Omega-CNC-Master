// Standard three-axis Grbl 1.1 variable-spindle map. The fixed DIP board and
// the movable controller headers are separate designs with different references.
const unoTarget='Uno R3 · ATmega328P'
const grblMap={X_STEP:'D2',Y_STEP:'D3',Z_STEP:'D4',X_DIR:'D5',Y_DIR:'D6',Z_DIR:'D7',ENABLE:'D8',X_LIMIT:'D9',Y_LIMIT:'D10',Z_LIMIT:'D12'}
const motorFields=[['pulses','Full steps or servo pulses/rev'],['micro','Microsteps (servo = 1)'],['ratio','Motor revs / output rev'],['lead','Travel / output rev · mm'],['travel','Usable travel · mm'],['rate','Max feed · mm/min'],['accel','Acceleration · mm/s²']]
function motorPlan(a,servo){
 for(const [k,label] of motorFields)if(!Number.isFinite(a[k])||a[k]<=0||a[k]>1e7)throw Error('Check '+label)
 if(!Number.isInteger(a.pulses)||!Number.isInteger(a.micro)||servo&&a.micro!==1)throw Error('Use whole pulse and microstep counts. Servo uses 1.')
 if(a.travel>100000||a.rate>100000||a.travel<1||a.rate<1)throw Error('Travel and maximum feed must be 1–100000')
 const scale=fmt(a.pulses*a.micro*a.ratio/a.lead),frequency=scale*a.rate/60
 if(scale<=0||frequency>30000||fmt(a.accel)<=0)throw Error('Check resolution, acceleration and the 30 kHz planning ceiling')
 return {scale,frequency:fmt(frequency)}
}
function cleanSetup(s){
 if(!s||!driveTypes.includes(s.drive)||!switchTypes.includes(s.contact)||!Array.isArray(s.rows)||s.rows.length!==3)throw Error('Expected three GRBL axes')
 const rows=s.rows.map((row,i)=>{
  try{
   motorPlan(row,s.drive===driveTypes[2])
   if(typeof row.negative!=='boolean'||typeof row.reverse!=='boolean')throw Error('Choose home and motor directions')
   return {...Object.fromEntries(motorFields.map(([k])=>[k,row[k]])),negative:row.negative,reverse:row.reverse}
  }catch(e){throw Error('XYZ'[i]+' · '+e.message)}
 })
 return {drive:s.drive,contact:s.contact,rows}
}
function grblProject(p,raw){
 if(p.board!==unoTarget||p.axes!==3||!mill(p)||p.model)throw Error('Choose a generic XYZ router with the Uno R3 platform')
 const setup=cleanSetup(raw),rows=setup.rows,rate=Math.min(...rows.map(a=>a.rate))
 const q=validate({...p,grblSetup:setup,ioMap:signals(p).map(k=>grblMap[k]),driverType:setup.drive,limitType:setup.contact,
  controller:'GRBL 1.1 XYZ',travelX:rows[0].travel,travelY:rows[1].travel,travelZ:rows[2].travel,maxFeed:rate,
  rapid:Math.min(p.rapid,rate),partCosts:p.driverType===setup.drive&&p.limitType===setup.contact?p.partCosts:[0,0,0,0,0]})
 checkedDesign(q)
 checkStock(q)
 if([q,...q.operations].some(op=>op.feed>rate||op.plunge>rate||op.rapid>rate||op.clearance+op.cutDepth>q.travelZ))
  throw Error('Reduce job or operation rates, depth or clearance to fit the new limits')
 return q
}
function setupReport(s,existing=''){
 const setup=cleanSetup(s),lines=['GRBL 1.1 · XYZ variable spindle · planning only','Drive · '+setup.drive+' · '+setup.contact],current=new Map()
 for(const row of existing.trim().split(/\r?\n/)){
  if(!row.trim().startsWith('$'))continue
  const match=row.trim().match(/^\$(\d+)=(\d+(?:\.\d+)?)(?:\s+.*)?$/)
  if(!match||current.has(+match[1])||!Number.isFinite(+match[2]))throw Error('Use one unmodified GRBL settings report')
  current.set(+match[1],+match[2])
 }
 if(existing.trim()&&!current.size)throw Error('No GRBL settings found')
 const mask=key=>setup.rows.reduce((m,a,i)=>a[key]?m|(1<<i):m,0)
 function showValue(id,label,value){
  const previous=current.get(id)
  lines.push('$'+id+' · '+label+' · '+value+(previous===undefined?' · no reading':previous===value?' · matches report':' · reported '+previous+' · review difference'))
 }
 showValue(3,'Direction invert mask',mask('reverse'))
 showValue(23,'Home toward negative mask',mask('negative'))
 for(const [id,key] of [[5,'Limit polarity'],[20,'Soft limits'],[21,'Hard limits'],[22,'Homing']])
  lines.push('$'+id+' · '+key+' · '+(current.has(id)?'reported '+current.get(id):'unknown')+' · verify independently')
 if(current.get(20)===1&&current.get(22)!==1)lines.push('Conflict · soft limits require verified homing.')
 setup.rows.forEach((row,i)=>{
  const {scale,frequency}=motorPlan(row,setup.drive===driveTypes[2])
  lines.push('','XYZ'[i]+' · '+frequency+' pulses/s at maximum feed')
  showValue(100+i,'Steps/mm',scale)
  showValue(110+i,'Feed mm/min',row.rate)
  showValue(120+i,'Acceleration mm/s²',row.accel)
  showValue(130+i,'Travel mm',row.travel)
 })
 lines.push('','Fixed DIP-28 board · verify pinout and build options')
 const pins=boardParts({axes:3})[0].pins
 for(const [name,pin] of Object.entries(grblMap))lines.push(name+' · '+pin+' · U1 pin '+(pins.indexOf(name)+1))
 lines.push('D11 · PWM · U1 pin 17. ISP shares D11, D12 and D13. Isolate loads.',
 'Unverified · check supply, oscillator, reset, isolation and driver logic levels.',
 'Unverified · separately validate emergency stop and interlocks with qualified personnel.',
 'Unverified · check switch states, approach direction, pull-off, homing order and work origin.',
 'Do not send this worksheet to a controller. No firmware or settings were written.')
 return lines.join('\n')
}
function boardSetup(){
 if(job.board!==unoTarget||job.axes!==3||!mill(job)||job.model)return toast('Requires a generic XYZ router and Uno R3 platform.')
 const prior=job.grblSetup
 const choose=(id,label,list,value)=>'<label>'+label+'<select id="'+id+'">'+list.map(v=>'<option '+(v===value?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
 const rows=[...'XYZ'].map((axis,i)=>{
  const a=prior?.rows[i]||{travel:job['travel'+axis]||'',rate:job.maxFeed||'',ratio:1,micro:1}
  return '<div class="block"><h3>'+axis+' axis</h3><div class="fields">'+motorFields.map(([k,label])=>'<label>'+label+'<input type="number" step="any" id="motor'+i+k+'" value="'+(a[k]??'')+'"></label>').join('')+
  choose('home'+i,'Home direction',['Positive','Negative'],a.negative?'Negative':'Positive')+
  choose('reverse'+i,'Motor direction',['Normal','Reverse'],a.reverse?'Reverse':'Normal')+'</div></div>'
 }).join('')
 show('GRBL motherboard setup','<p>Three-axis Uno R3 · 16 MHz GRBL 1.1 variable spindle. This profile is separate from the factory-clock chip test. Verify the firmware build. Confirm every direction. Values are for planning only.</p>'+
 '<div class="fields">'+choose('motorType','Drive',driveTypes,prior?.drive||job.driverType)+choose('contact','Limit contact',switchTypes,prior?.contact||job.limitType)+'</div>'+
 '<p>Enter the actual drive inputs. Servo pulse count means command pulses per motor turn after electronic gearing. Maximum planned pulse rate is 30 kHz per axis. The lowest axis rate caps job feeds.</p>'+rows+
 '<label>Optional saved GRBL $$ report<textarea id="baseline" rows="4"></textarea></label><button id="compareDrive">Review settings</button><pre id="driveReview"></pre><div id="driveActions"></div>')
 const out=$('#driveReview'),actions=$('#driveActions')
 const reset=()=>{out.textContent='';actions.replaceChildren()}
 modal.oninput=modal.onchange=reset
 modal.addEventListener('close',()=>{modal.oninput=modal.onchange=null},{once:true})
 $('#compareDrive').onclick=()=>{
  reset()
  try{
   const s=cleanSetup({drive:$('#motorType').value,contact:$('#contact').value,rows:[0,1,2].map(i=>({
    ...Object.fromEntries(motorFields.map(([k])=>[k,$('#motor'+i+k).valueAsNumber])),
    negative:$('#home'+i).value==='Negative',reverse:$('#reverse'+i).value==='Reverse'}))})
   const report=setupReport(s,$('#baseline').value)
   out.textContent=report
   actions.innerHTML='<button id="saveDrive">Download worksheet</button><button id="useDrive" class="primary">Apply to project</button><p id="driveIssue" role="alert"></p>'
   $('#saveDrive').onclick=()=>download('GRBL-worksheet.txt',report)
   $('#useDrive').onclick=()=>{
    try{
     const next=grblProject(job,s)
     if(!confirm('Replace project pins, drive and limit types, simulation format, feed ceiling and travel? Changing component types clears prices. The physical controller is unchanged.'))return
     job=next;modal.close();markDirty();tab=11;editor()
    }catch(e){$('#driveIssue').textContent=e.message}
   }
  }catch(e){out.textContent=e.message}
  out.scrollIntoView({block:'nearest'})
 }
}

function chipBench(){
 show('Fresh ATmega328P · isolated fixture',
 '<p>Choose one test for a factory-new DIP-28 chip. Use a qualified technician and an isolated regulated fixture. Disconnect motors, drivers, lasers, all machine wiring and test switches during ISP. Never use an installed machine board.</p>'+
 '<h3>1 · Confirm the fixture with power off</h3><pre>RESET 1 · VCC 7 · AVCC 20 · GND 8 and 22\nMOSI 17 · MISO 18 · SCK 19 · verify USBasp orientation\nPB5 pin 19 · active-high indicator with series resistor</pre>'+
 '<p>Check the target datasheet, supply, decoupling and programmer voltage. Use one supply. The draft J4 is a custom breakout. Its pin order differs from standard ISP cables.</p>'+
 '<h3>2 · Inspect the chip</h3><p>Expect signature 1E950F, factory fuse bits, unlocked memory, erased 32 KiB flash and 1 KiB EEPROM. The inspection cannot establish provenance. A failed check blocks the write.</p>'+
 (window.chrome?.webview?'<button id="inspectChip">Inspect only · USBasp</button>':'<p>USBasp inspection and programming require the Windows desktop app and trusted AVRDUDE.</p>')+
 '<h3>3 · Choose one diagnostic image</h3><p>The LED image repeats '+job.sequence.length+' pulses. The switch image lights PB5 while any PB1, PB2 or PB4 input is low. These tests do not run GRBL. A programmed chip will fail the next blank check.</p>'+
 '<div class="row"><button id="ledFile">LED HEX</button><button id="switchFile">Switch test HEX</button>'+
 (window.chrome?.webview?'<button id="writeLed">Program LED test</button><button id="writeSwitch">Program switch test</button>':'')+'</div>'+
 '<h3>4 · Check the indicator</h3><p>Power off and disconnect the programmer before fitting passive normally open test switches between ground and DIP pins 15, 16 and 18. PB4 shares ISP MISO. Test one contact at a time. The indicator should turn off when all are released. This is a continuity demonstration only.</p>')
 $('#ledFile').onclick=()=>download('Omega-led.hex',blink(job.sequence.length))
 $('#switchFile').onclick=()=>download('Omega-switch.hex',switchTestHex())
 if(window.chrome?.webview){
  for(const [id,mode] of [['inspectChip','inspect'],['writeLed',job.sequence.length],['writeSwitch','switch']])
   $('#'+id).onclick=()=>window.chrome.webview.postMessage('bench:'+mode)
 }
}
function drillArray(data){
 const {columns,rows,pitchX,pitchY,diameter:d}=data
 if(![columns,rows].every(n=>Number.isInteger(n)&&n>0)||columns*rows>144)throw Error('Use whole counts and 1–144 holes')
 if(!Number.isFinite(d)||d<.1||![pitchX,pitchY].every(n=>Number.isFinite(n)&&n>d))throw Error('Use a drill at least 0.1 mm wide and pitches greater than its diameter')
 const w=d+(columns-1)*pitchX,h=d+(rows-1)*pitchY
 if(w<1||h<1||w>100000||h>100000)throw Error('Array dimensions must span 1–100000 mm')
 const paths=[]
 for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
  const points=Array.from({length:64},(_,k)=>[(i*pitchX+d*(1+Math.cos(k*Math.PI/32))/2)/w,(j*pitchY+d*(1+Math.sin(k*Math.PI/32))/2)/h])
  paths.push({layer:'Cut',points:[...points,points[0]]})
 }
 return {shape:'Artwork',w,h,paths,strategy:'Drill'}
}
