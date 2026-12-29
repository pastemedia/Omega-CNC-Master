// One external optocoupler loop per limit, sharing a dedicated field supply.
// Resistances are in ohms, capacitance in nF, times in us and currents in mA.
const flFields={
 'Field supply and protection':{
  supply:['Nominal V',1,60,24],variation:['Supply ± %',0,30,10],capacity:['Supply mA',1,10000,250],
  fuse:['Fuse mA',1,10000,125],wire:['Cable rating mA',1,10000,500],fault:['Prospective short A',.01,10000,5],
  breaking:['Fuse interrupt A',.01,100000,50],dc:['Fuse DC rating V',1,500,32],drop:['Sensor drop max V',0,10,1]},
 'Input resistor and optocoupler':{
  series:['R1 Ω',10,100000,4700],tol:['Both resistors ± %',0,20,5],power:['R1 rating W',.01,100,0.5],
  low:['LED Vf min V',.1,5,1],high:['LED Vf max V',.1,5,1.5],led:['LED max mA',.01,200,20],
  ctr:['Minimum CTR %',.1,2000,50],delay:['Release delay µs',0,100000,12]},
 'Logic and signal timing':{
  pull:['R2 pull-up Ω',100,1000000,10000],cap:['Total C nF',.001,100000,1],leak:['Off leakage µA',0,10000,5],
  sat:['Low level max V',0,5,.3],vil:['MCU VIL %',1,99,30],vih:['MCU VIH %',1,99,70],window:['Release budget µs',.01,1000000,100]}
}
const flSpecs=Object.assign({},...Object.values(flFields))
const flPresets={
 '24 V · standard':{},
 '12 V · standard':{supply:12,series:2200},
 '24 V · fast response':{series:3300,power:1,delay:2,pull:4700,cap:.22,window:10},
 '24 V · filtered':{cap:10,window:500}
}
function flDefaults(name){
 return {...Object.fromEntries(Object.entries(flSpecs).map(([k,s])=>[k,s[3]])),...flPresets[name]}
}
function flClean(raw){
 const v={}
 for(const [k,[title,min,max]] of Object.entries(flSpecs)){
  const n=raw?.[k]
  if(!Number.isFinite(n)||n<min||n>max)throw Error(title+' requires '+min+' to '+max+'.')
  v[k]=n
 }
 if(v.low>v.high||v.vil>=v.vih)throw Error('Check forward voltage and MCU threshold order.')
 return v
}
function flReview(p,raw){
 const v=flClean(raw),d=design(p),issues=[],contacts=bxContacts(d).filter(c=>c.role==='LIMIT')
 const minV=v.supply*(1-v.variation/100),maxV=v.supply*(1+v.variation/100)
 const rMin=v.series*(1-v.tol/100),rMax=v.series*(1+v.tol/100)
 const iMin=1000*Math.max(0,minV-v.drop-v.high)/rMax,iMax=1000*Math.max(0,maxV-v.low)/rMin
 const heat=(iMax/1000)**2*rMin,total=iMax*p.axes*(1+p.carrier.margin/100)
 const sink=iMin*v.ctr/100,need=1000*d.volts/(v.pull*(1-v.tol/100))
 const pullMax=v.pull*(1+v.tol/100),top=d.volts-pullMax*v.leak/1e6
 const threshold=d.volts*v.vih/100,lowMargin=d.volts*v.vil/100-v.sat
 const tau=pullMax*v.cap/1000
 // A zero starting voltage gives a conservative crossing time.
 const crossing=top>threshold?v.delay-tau*Math.log1p(-threshold/top):null
 if(iMin<=0)issues.push('The LED may stay off at minimum supply.')
 if(iMax>v.led)issues.push('LED current exceeds its rating.')
 if(heat>v.power*.5)issues.push('R1 exceeds the study’s 50% power allowance.')
 if(sink<need)issues.push('Minimum transferred current cannot guarantee the pull-up load.')
 if(lowMargin<=0)issues.push('No low-level noise margin.')
 if(crossing===null)issues.push('Leakage prevents a guaranteed logic high.')
 else if(crossing>v.window)issues.push('The rising edge misses the release budget.')
 if(total>v.capacity||total>=v.fuse)issues.push('Supply or fuse has insufficient current margin.')
 if(v.fuse>v.wire)issues.push('Fuse rating exceeds cable rating.')
 if(maxV>v.dc||v.breaking<v.fault)issues.push('Check fuse DC voltage and interrupt capacity.')
 if(v.fault*1000<=v.fuse)issues.push('Short current may be too low to open the fuse.')
 if(p.boardStudio.logic!=null&&p.boardStudio.logic!==d.volts)issues.push('Logic supply conflicts with the controller profile.')
 const parts=[['F1','Field supply',v.fuse+' mA, '+v.dc+' V DC, '+v.breaking+' A interrupt']]
 for(const c of contacts){
  const a=p.components.rows[d.axes.indexOf(c.axis)]
  if(a.input!=='Isolated input'||a.peak!==d.volts)issues.push(c.axis+' · Check isolated interface and MCU peak against '+d.volts+' V.')
  const x=c.axis
  parts.push(['R1'+x,x,v.series+' Ω, '+v.power+' W'],['U'+x,x,'Optocoupler, CTR ≥ '+v.ctr+'%'],['R2'+x,x,v.pull+' Ω'],['C'+x,x,v.cap+' nF total including cable and parasitics'])
 }
 const faults=[
  ['Field power lost','All collectors released','May resemble inactive switches. Verify independent power monitoring.'],
  ['Open sensor loop','LED off, collector '+(crossing===null?'cannot reach VIH':'releases by '+flNum(crossing)+' µs'),'Released input can mask an open cable.'],
  ['Sensor stuck closed','Up to '+flNum(iMax)+' mA continuously','Check for a persistent low and travel timeout.'],
  ['Shorted LED','R1 up to '+flNum(maxV**2/rMin)+' W',maxV**2/rMin>v.power?'R1 exceeds nameplate power.':'No optical transfer. Review fault heating.'],
  ['Field bus short',v.fault+' A prospective',v.fault>v.breaking?'Exceeds interrupt rating.':'Check fuse curve, source limiting and cable energy.'],
  ['Pull-up open','Undefined high','Floating input. A high state cannot be assumed.'],
  ['Collector short','Forced low','Compare with redundant feedback.']
 ]
 return {v,board:p.board,volts:d.volts,contacts,issues,parts,faults,minV,maxV,iMin,iMax,heat,total,sink,need,top,threshold,lowMargin,tau,crossing}
}
function flNum(x){return x===null?'Unreachable':String(+x.toPrecision(4))}
const flScope='External limit loops only. The carrier shares ground. Keep field return separate. Verify isolation, creepage, component ratings, sensor polarity, fuse curves, temperature and EMC independently. No fabrication or safety approval. Release.cir checks the passive RC stage in SPICE. Add optical delay to its measurement.'
function flPlot(r){
 const {v,tau,top,volts,threshold}=r
 const end=Math.max(v.window,v.delay+12*tau,r.crossing||0),x=t=>55+500*t/end,y=n=>142-105*Math.max(0,n)/volts
 const points=Array.from({length:241},(_,i)=>x(v.delay+12*tau*i/240)+','+y(top*(1-Math.exp(-12*i/240))))
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 190" role="img" aria-label="Estimated collector release voltage against time">
 <rect width="600" height="190" rx="10" fill="#103543"/>
 <path d="M55 30V142H555" fill="none" stroke="#96bdc9"/>
 <path d="M55 ${y(threshold)}H555 M${x(v.window)} 30V142" stroke="#ffc569" stroke-dasharray="5 4"/>
 <polyline points="55,142 ${points.join(' ')} 555,${y(top)}" stroke="#62e3cf" stroke-width="3" fill="none"/>
 <g fill="white" font-size="13" font-family="sans-serif"><text x="12" y="41">${volts} V</text><text x="55" y="171">0 µs</text><text x="555" y="171" text-anchor="end">${flNum(end)} µs</text>
 <text x="55" y="20">Collector release · VIH ${flNum(threshold)} V · deadline ${v.window} µs</text></g></svg>`
}
function flFiles(p,v){
 const r=flReview(p,v)
 return {'Release.cir':flSpice(r),'Model.json':JSON.stringify(r,null,2),'Release.svg':flPlot(r),
 'Components.csv':csvTable([['Ref','Channel','Specification'],...r.parts]),
 'Faults.csv':csvTable([['Fault','Model response','Review'],...r.faults]),
 'Review.txt':[flScope,'Hypothetical values. Check against datasheets.','Field + → F1 → sensor → R1 → LED → field return. Each loop has its own sensor, R1 and LED.',
 'Logic supply → R2 → collector and MCU input. Emitter and filter return to logic ground.',
 'CTR is assumed valid over the calculated range. Worst-case RC rise uses total capacitance, maximum pull-up and constant leakage. Falling edge and transmission lines are outside this model.',
 ...r.contacts.map(c=>c.axis+' · '+c.pin+' → '+c.ref+'.'+c.pad),...r.issues,'Always hold for independent engineering review.'].join('\n')}
}
function flEditor(get,inspect){
 const panel=document.getElementById('flPanel'),button=document.getElementById('flToggle')
 const input=k=>document.getElementById('fl_'+k)
 panel.innerHTML=`<div class="spread"><h3>Isolated limit inputs · one circuit per axis</h3>
 <div class="row"><button id="flExport">Electrical report ZIP</button><button id="flRemove">Remove study</button></div></div>
 <p>Example ratings only. Edit the common design for all axes. Changes stay in this draft until you use the design and save the project.</p>
 <div class="flGrid"><div><label>Load example<select id="flPreset"><option value="">Choose a starting circuit</option>${Object.keys(flPresets).map(k=>'<option>'+k+'</option>').join('')}</select></label>
 ${Object.entries(flFields).map(([group,fields])=>'<h3>'+group+'</h3><div class="bxFields">'+Object.entries(fields).map(([k,[title,min,max]])=>'<label>'+title+'<input id="fl_'+k+'" type="number" min="'+min+'" max="'+max+'" step="any"></label>').join('')+'</div>').join('')}</div>
 <div><div id="flOutput" aria-live="polite"></div><p>${flScope}</p></div></div>`
 const out=document.getElementById('flOutput'),save=document.getElementById('flExport')
 const preset=document.getElementById('flPreset')
 function refresh(){
  const p=get(),v=p.boardStudio.fieldLoop
  if(!v||panel.hidden)return
  save.disabled=true
  try{
   const r=flReview(p,v)
   const stat=(label,value,unit)=>'<div><small>'+label+'</small><strong>'+flNum(value)+(value===null?'':' '+unit)+'</strong></div>'
   out.innerHTML=`<div class="flCircuit"><strong>${p.board} · ${p.axes} channels</strong><p>Field +${v.supply} V → F1 → sensor → R1 · ${v.series} Ω → LED → field return</p>
    <div>Optical coupling · separate returns</div>
    <p>+${r.volts} V → R2 · ${v.pull} Ω → collector → MCU · C to logic ground</p>
    ${r.contacts.map(c=>c.axis+' · '+c.ref+'.'+c.pad+' → '+c.pin).join(' &nbsp; / &nbsp; ')}</div>
    <div class="flStats">${stat('LED minimum',r.iMin,'mA')+stat('LED maximum',r.iMax,'mA')+stat('R1 worst case',r.heat,'W')+stat('Bus with reserve',r.total,'mA')+stat('Sink margin',r.sink-r.need,'mA')+stat('Low margin',r.lowMargin,'V')+stat('High margin',r.top-r.threshold,'V')+stat('RC constant',r.tau,'µs')+stat('VIH crossing',r.crossing,'µs')}</div>
    ${flPlot(r)}<h3>Pre-fabrication review · hold</h3>
    ${r.issues.length?'<ul class="bad">'+r.issues.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'No conflicts in the entered values. Independent review required.'}
    <h3>Fault simulation</h3><table><thead><tr><th>Fault</th><th>Response</th><th>Review</th></tr></thead><tbody>${r.faults.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')}</tbody></table>`
   save.disabled=false
  }catch(e){out.textContent=e.message}
 }
 function fill(){
  for(const k of Object.keys(flSpecs))input(k).value=get().boardStudio.fieldLoop[k]
  inspect()
 }
 function toggle(){
  panel.hidden=!panel.hidden
  document.querySelector('#bxHome .bxGrid').hidden=!panel.hidden
  document.getElementById('lfToggle').disabled=!panel.hidden
  button.textContent=panel.hidden?'Electrical study':'Back to carrier'
  if(!panel.hidden){get().boardStudio.fieldLoop??=flDefaults();fill()}
  else inspect()
 }
 button.onclick=toggle
 preset.onchange=()=>{
  if(!preset.value)return
  get().boardStudio.fieldLoop=flDefaults(preset.value);preset.value='';fill()
 }
 for(const k of Object.keys(flSpecs))input(k).oninput=()=>{
  get().boardStudio.fieldLoop[k]=input(k).valueAsNumber;inspect()
 }
 document.getElementById('flRemove').onclick=()=>{
  if(confirm('Remove the electrical study from this draft?')){delete get().boardStudio.fieldLoop;toggle()}
 }
 save.onclick=()=>safe(()=>download('Electrical-study.zip',engineeringZip(flFiles(get(),get().boardStudio.fieldLoop)),'application/zip'))
 return refresh
}
// Isolate the passive stage so an external SPICE solver can check the RC estimate.
function flSpice(r){
 const {v,volts,tau,threshold,crossing}=r
 const stop=Math.max(8*tau,1.2*((crossing??v.delay)-v.delay))
 return ['Omega collector release, worst-case pull-up, starting at optical release',
  '* Ideal constant leakage. No input clamps. Disregard negative voltage for excessive leakage.',
  '* Add '+v.delay+' us optical delay to t_rc. Missing crossing means no guaranteed high.',
  'Vlogic rail 0 '+volts,'R2 rail out '+v.pull*(1+v.tol/100),
  'Ctotal out 0 '+v.cap+'n IC=0','Ileak out 0 '+(v.leak*1e-6).toExponential(12),
  '.tran '+(tau/200e6).toExponential(10)+' '+stop+'u UIC',
  '.meas tran t_rc WHEN v(out)='+threshold+' RISE=1','.end',''].join('\n')
}
