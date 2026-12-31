// Reference boards and chip families are planning models. Pin lists are restricted to the existing board allocator.
const fitModels={
 [unoTarget]:['Arduino','Uno R3','AVR ISP or serial bootloader'],
 'Nano Classic · ATmega328P':['Arduino','Nano Classic','Verify bootloader variant'],
 'Mega 2560':['Arduino','Mega 2560 Rev3','Review shared timer and peripheral assignments'],
 RP2040:['Raspberry Pi','Pico','Confirm external flash and BOOTSEL access'],
 'Pico W':['Raspberry Pi','Pico W','Review wireless module pin reservations'],
 ESP32:['Espressif','ESP32-DevKitC · WROOM-32','Check strapping pins and input-only GPIO'],
 STM32:['STMicroelectronics silicon','STM32F103C8 · Blue Pill study','Check actual board vendor, oscillator and SWD routing']
}
const fitScope='Illustrative controller screening. Confirm the exact board revision, interface thresholds, isolation, drive cooling, firmware and safety circuits independently. No OEM retrofit approval.'
const fitBlank=()=>({sensor:limitParts[0],input:inputParts[0],peak:null,phase:null,capacity:null,threshold:null,reserve:0})
function fitClean(x){
 if(!limitParts.includes(x?.sensor)||!inputParts.includes(x.input))throw Error('Select the sensor and input interface.')
 const {sensor,input,peak,phase,capacity,threshold,reserve}=x
 if(!Number.isInteger(reserve)||reserve<0||reserve>32)throw Error('Enter 0–32 spare base pins.')
 if([peak,phase,capacity,threshold].some(n=>n!==null&&(!Number.isFinite(n)||n<=0||n>1000)))throw Error('Use positive ratings through 1000 or leave unknown values blank.')
 return {sensor,input,peak,phase,capacity,threshold,reserve}
}
function fitFirmware(v){
 const group=byID(v.id).g
 if(v.board===unoTarget&&['CNC-002','LAS-001'].includes(v.id))return 'GRBL 1.1 worksheet · '+(group==='LAS'?'verify laser mode and independent beam protection':'check XYZ axis map and spindle interface')
 if(group==='CNC'||group==='LAS'||group==='SIG'&&v.head==='Knife'){
  if(v.board==='ESP32')return 'FluidNC candidate · verify module, board file and motion pin support'
  if(['STM32','RP2040','Pico W'].includes(v.board))return 'grblHAL candidate · confirm a driver and pin map for the exact board'
  return 'Motion controller study · check the exact motion firmware port and timing budget'
 }
 return ({PRT:'Press register and feeder',PAP:'Paper transport and guard monitoring',BND:'Fold or bind station',PKG:'Packaging sequence',LBL:'Label registration'}[group]||'Station sequence')+' · simulate in PLC studio and confirm the OEM interface independently'
}
function fitReview(v){
 const x=fitClean(v.fit===undefined?fitBlank():v.fit)
 const logic=platforms[v.board][1],errors=[],notes=[]
 const direct=x.input===inputParts[0],dry=x.sensor===limitParts[0]
 if(x.phase===null||x.capacity===null)notes.push('Motor current or carrier continuous current unknown. Use comparable per-phase ratings.')
 else if(x.phase>x.capacity)errors.push('Required phase current exceeds the entered continuous carrier rating.')
 if(x.threshold===null)notes.push('Driver input threshold unknown. Check guaranteed high and low levels.')
 else if(x.threshold>=logic)errors.push('No high-level margin at '+logic+' V logic. Review the driver interface.')
 if(v.sensors!=='None'){
  if(direct&&[limitParts[2],limitParts[3]].includes(x.sensor))errors.push('Driven sensor output needs an appropriate conditioned input.')
  if(!(direct&&dry)){
   if(x.peak===null)notes.push('Verify the conditioned peak voltage at the MCU input.')
   else if(x.peak>logic)errors.push('Sensor signal exceeds the '+logic+' V logic rail.')
   notes.push('Check output topology, polarity, leakage and input thresholds.')
  }
 }else notes.push('No axis home sensors specified. Verify homing and overtravel protection.')
 const peakHz=Math.max(...v.rows.map(row=>motorPlan(row,false).frequency))
 const inputs=v.axes*sensorCounts.indexOf(v.sensors)+v.extra+2*v.cylinders
 const outputs=v.cylinders+Number(v.head!=='No head')
 const expansionIn=inputs-(v.sensors==='None'?0:v.axes)
 return {logic,peakHz,inputs,outputs,expansionIn,slots:Math.ceil(expansionIn/8)+Math.ceil(outputs/8),motionPins:2*v.axes,
  firmware:fitFirmware(v),errors,notes}
}
function fitPick(rows){
 return rows.filter(r=>!r.error).sort((a,b)=>a.checks.length-b.checks.length||b.free-a.free||a.board.localeCompare(b.board))[0]
}
function fitFiles(result){
 const {p,rack,review}=result,v=p.wizardSpec,r=fitReview(v)
 const [maker,model,detail]=fitModels[p.board]
 const summary={scope:fitScope,maker,model,detail,board:p.board,requirements:v.fit||fitBlank(),...r,
  base:Object.keys(review.map).length,expansion:rack.required,checks:result.checks}
 return {'Compatibility.json':JSON.stringify(summary,null,2),
  'IO budget.csv':csvTable([['Function','Channels'],['STEP and DIR',r.motionPins],['Sensor inputs including expansion',r.inputs],['Tool and valve requests',r.outputs],['Expansion inputs',r.expansionIn],['Expansion outputs',r.outputs],['Eight-channel expansion modules',r.slots],['Assigned base signals',summary.base]])}
}
function fitResetDrive(v){
 if(!v.fit)return
 v.fit={...v.fit,capacity:null,threshold:null}
 for(const id of ['capacity','threshold']){
  const field=$('#fit'+id)
  if(field)field.value=''
 }
}
function fitFields(){
 const sel=(id,label,list)=>`<label>${label}<select id="fit${id}">${list.map(x=>'<option>'+esc(x)+'</option>').join('')}</select></label>`
 const num=(id,label)=>`<label>${label}<input id="fit${id}" type="number" step="any" min="0" placeholder="Unknown"></label>`
 return `<details id="fitRatings"><summary>Motor, driver and sensor requirements</summary>
 <div class="fitFields">${sel('sensor','Axis sensor',limitParts)}${sel('input','Input interface',inputParts)}${num('peak','Peak at MCU input · V') }
 ${num('phase','Required current · A/phase')}${num('capacity','Carrier continuous · A/phase')}${num('threshold','Driver minimum HIGH · V')}${num('reserve','Spare base pins required')}</div>
 <small>Use comparable current ratings for the installed cooling and motor. Values apply to all axes. Enter the peak after conditioning. Leave unknown ratings blank. Nominal rail screening does not verify signal thresholds.</small></details>`
}
function fitBind(v,update){
 const current=v.fit||fitBlank()
 for(const [key,value] of Object.entries(current)){
  const field=$('#fit'+key)
  field.value=value??''
  field.oninput=()=>{
   v.fit={...v.fit||current,[key]:field.type==='number'?(field.validity.badInput?NaN:field.value===''?null:field.valueAsNumber):field.value}
   update()
  }
 }
}
function fitPanel(v,rows){
 const active=rows.find(t=>t.board===v.board),best=fitPick(rows)
 const [maker,model,note]=fitModels[v.board]
 const box=$('#fitSummary')
 let counts=''
 try{
  const r=fitReview(v)
  if([v.extra,v.cylinders].every(x=>Number.isInteger(x)&&x>=0&&x<=32)){
   counts=`<div class="fitMetrics">${[['Sensor inputs',r.inputs],['Aux. outputs',r.outputs],['STEP / DIR',r.motionPins],['Expansion IN / OUT',r.expansionIn+' / '+r.outputs],['8-channel slots',r.slots],['Peak Hz / axis',r.peakHz]].map(([k,n])=>`<span>${k}<b>${n}</b></span>`).join('')}</div>`
  }
 }catch{}
 box.innerHTML=`<div class="spread"><b>${esc(maker)} · ${esc(model)}</b><span>${active.logic} V logic</span></div>
 <small>${esc(note)}</small>${counts}
 <p>${esc(fitFirmware(v))}</p>
 <div class="fitChoice">${best?`<div><b>Suggested study · ${esc(best.board)}</b><small>Provisional · fewest review notes, then most spare pins. ${best.checks.length} notes · ${best.free} spare.</small></div><button id="fitChoose" ${v.board===best.board?'disabled':''}>${v.board===best.board?'Selected':'Use suggestion'}</button>`:'No available board meets the current constraints.'}</div>`
 if(best)$('#fitChoose').onclick=()=>$('#indTable').querySelectorAll('button')[rows.indexOf(best)].click()
}
function fitBriefFiles(p){
 const result=setupMachineProject(p.wizardSpec)
 const original=result.p
 const changes=['board','axes','ioMap','components','layoutPlan','boardStudio','expansion'].filter(k=>platformHash(p[k]??null)!==platformHash(original[k]??null))
 return {...fitFiles(result),'Scope.txt':[fitScope,'Original setup brief only. Later engineering edits are not reapplied.',changes.length?'Changed project fields · '+changes.join(', '):'No differences detected in compared board, layout and component fields.'].join('\n')}
}
