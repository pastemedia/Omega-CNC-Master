// Active-high, low-side switch studies for external 5 V DC coils only.
const rbScope='Low-voltage study only. Generic G-D-S transistor and K-A diode pads. No relay contacts, mains, physical outputs or safety functions. Do not fabricate or energize.'
const rbSpecs={
 high:['Guaranteed MCU high · V',.1,5,4.2],gate:['Gate series · Ω',10,100000,1000],pull:['Gate pull-down · Ω',100,1000000,47000],
 limit:['MCU pin limit · mA',.01,100,10],bank:['Available bank · mA',.01,500,30],rated:['RDS rating at VGS · V',.1,10,3.3],
 resistance:['Max RDS(on) · Ω',.001,100,.3],drain:['Drain limit · mA',1,5000,500],heat:['FET loss limit · mW',.1,5000,150],
 diode:['Diode pulse · mA',1,5000,500],reverse:['Diode reverse · V',.1,500,30]
}
const rbCoil={amps:['Max coil · mA',1,1000,70],pickup:['Pickup · V',.1,5,3.75]}
function rbDefaults(){
 return {...Object.fromEntries(Object.entries(rbSpecs).map(([k,a])=>[k,a[3]])),rows:[]}
}
function rbClean(v){
 const read=(raw,fields)=>Object.fromEntries(Object.entries(fields).map(([k,[title,min,max]])=>{
  const x=raw?.[k]
  if(!Number.isFinite(x)||x<min||x>max)throw Error(title+' must be between '+min+' and '+max+'.')
  return [k,x]
 }))
 if(!Array.isArray(v?.rows)||v.rows.length>4)throw Error('Use up to four relay outputs.')
 const rows=v.rows.map(r=>{
  if(typeof r?.pin!=='string'||!/^(?:D\d{1,2}|A[0-5]|R[CD][0-7])$/.test(r.pin))throw Error('Invalid relay pin.')
  return {pin:r.pin,...read(r,rbCoil)}
 })
 return {...read(v,rbSpecs),rows}
}
function rbAvailable(p,v){
 const busy=new Set([...design(p).pins,...p.boardStudio.reserved,
  ...(p.ioStudy?.board===p.board?p.ioStudy.pins:[]),...(p.pinBridge?.board===p.board?p.pinBridge.rows.map(t=>t.pin):[]),...ibPorts(p,v).flatMap(t=>t.pins),
  ...freshPins(p,design(p)).filter(t=>t.probe).map(t=>t.pin),...(v.relays?.rows||[]).map(t=>t.pin)])
 return platforms[p.board][2].filter(pin=>!busy.has(pin))
}
function rbReview(p,v){
 const a=rbClean(v.relays??rbDefaults()),errors=[],pins=freshPins(p,design(p))
 const gateV=a.high*a.pull/(a.gate+a.pull),peak=5000/a.gate,bias=5000/(a.gate+a.pull)
 const free=rbAvailable(p,{...v,relays:undefined}),taken=new Set()
 const rows=a.rows.map((row,i)=>{
  const n=i+1,net='RELAY_'+n,warn=s=>errors.push('K'+n+' · '+s)
  if(!pins.some(t=>t.pin===row.pin)||!free.includes(row.pin)||taken.has(row.pin))warn(row.pin+' conflicts with the package, motion, bus, programmer or another output.')
  taken.add(row.pin)
  const drop=row.amps*a.resistance/1000,coil=5-drop,loss=drop*row.amps
  if(gateV<a.rated)warn('Gate voltage below the stated on-resistance test voltage.')
  if(peak>a.limit)warn('Gate charge peak exceeds pin budget.')
  if(row.amps>a.drain)warn('Drain current rating exceeded.')
  if(loss>a.heat)warn('Steady MOSFET loss exceeds budget.')
  if(row.amps>a.diode||a.reverse<=5)warn('Review flyback diode pulse and reverse ratings.')
  if(coil<row.pickup)warn('Coil voltage below pickup requirement.')
  return {...row,n,net,pad:pins.find(t=>t.pin===row.pin)?.number,coil,loss}
 })
 if(rows.length*peak>a.bank)errors.push('Simultaneous gate charge exceeds the available bank current.')
 const amps=rows.reduce((s,row)=>s+row.amps+bias,0)/1000
 return {a,rows,errors,gateV,peak,bias,amps}
}
function rbParts(r,add,header){
 for(const {n,net} of r.rows){
  const gate='GATE_'+n,coil='COIL_'+n
  add('RG'+n,r.a.gate+' ohm',[net,gate])
  add('RB'+n,r.a.pull+' ohm',[gate,'GND'])
  add('Q'+n,'NMOS GDS',[gate,coil,'GND'])
  add('DF'+n,'Flyback K A',['VCC',coil])
  header('JK'+n,'5V coil '+n,['VCC',coil])
 }
}
function rbFiles(r){
 const b=r.power.relays
 if(!b.rows.length)return {}
 return {...Object.fromEntries(b.rows.map(t=>['Relay '+t.n+'.svg',rbDiagram(b,t)])),'Relay outputs.csv':csvTable([['Net','MCU pin','U1 pad','Coil header','Maximum mA','Pickup V','Estimated V','FET mW','Min gate V','Gate peak mA'],...b.rows.map(t=>[t.net,t.pin,t.pad??'', 'JK'+t.n,t.amps,t.pickup,fmt(t.coil),fmt(t.loss),fmt(b.gateV),fmt(b.peak)])]),
 'Relay review.json':JSON.stringify({scope:rbScope,...b},null,2)}
}
function rbPanel(p,v,root,draw,review){
 const a=v.relays??rbDefaults()
 const number=(key,obj,fields)=>'<label>'+fields[key][0]+'<input type="number" step="any" data-rb="'+key+'" value="'+obj[key]+'"></label>'
 root.innerHTML='<h3>External 5 V relay coils</h3><p>Each output adds a gate resistor, pull-down, MOSFET, flyback diode and a two-pin header. Enter base 5 V demand excluding these coils under Power.</p>'+
 a.rows.map((row,i)=>'<div class="rbRow"><label>K'+(i+1)+' · GPIO<select data-pin="'+i+'">'+platforms[p.board][2].map(pin=>'<option '+(pin===row.pin?'selected':'')+'>'+pin+'</option>').join('')+'</select></label><div class="cbFields">'+Object.keys(rbCoil).map(k=>number(k,row,rbCoil)).join('')+'</div></div>').join('')+
 '<div class="row"><button id="rbAdd" '+(a.rows.length>=4?'disabled':'')+'>Add output</button><button id="rbRemove" '+(!a.rows.length?'disabled':'')+'>Remove last</button></div><p id="rbNote" role="status"></p>'+
 (a.rows.length?'<h3>Switch ratings · example values</h3><div class="cbFields">'+Object.keys(rbSpecs).map(k=>number(k,a,rbSpecs)).join('')+'</div>':'')+'<p>'+rbScope+'</p>'
 root.querySelector('#rbAdd').onclick=()=>{
  const pin=rbAvailable(p,v)[0]
  if(!pin){root.querySelector('#rbNote').textContent='No free GPIO. Review motion pins, bus settings and reservations.';return}
  v.relays=a;a.rows.push({pin,amps:70,pickup:3.75});draw();review()
 }
 root.querySelector('#rbRemove').onclick=()=>{
  a.rows.pop();if(!a.rows.length)delete v.relays
  draw();review()
 }
 root.querySelectorAll('[data-pin]').forEach(s=>s.onchange=()=>{a.rows[+s.dataset.pin].pin=s.value;review()})
 root.querySelectorAll('[data-rb]').forEach(x=>x.oninput=()=>{
  const row=x.closest('.rbRow')
  const obj=row?a.rows[+row.querySelector('select').dataset.pin]:a
  obj[x.dataset.rb]=x.valueAsNumber;review()
 })
}
function rbPins(p){
 return p.boardStudio?.integrated?.relays?.rows.map(t=>t.pin)||[]
}
function rbDiagram(r,t){
 const {n,pin,net}=t
 const text=(x,y,s)=>'<text x="'+x+'" y="'+y+'">'+esc(s)+'</text>'
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 218" role="img" aria-label="Relay channel ${n} signal path">
 <rect width="700" height="218" rx="10" fill="#102e40"/>
 <g stroke="#75d2c0" fill="none" stroke-width="2">
 <path d="M103 112H151 M235 112H340 M275 112V140 M275 174V191H397V142 M397 82V48H651 M565 48V85 M565 138V177H651V127 M651 48V106"/>
 <path d="M640 127H662 M640 106L651 127L662 106Z" fill="#102e40" stroke="#ffc866"/>
 <path d="M261 191H289 M267 197H283 M272 203H278 M383 191H411 M389 197H405 M394 203H400"/>
 <circle cx="275" cy="112" r="3" fill="#75d2c0"/>
 <rect x="28" y="92" width="75" height="40" rx="6"/>
 <rect x="151" y="100" width="84" height="24" rx="3"/>
 <rect x="263" y="140" width="24" height="34" rx="3"/>
 <rect x="340" y="82" width="114" height="60" rx="6"/>
 <rect x="527" y="85" width="76" height="53" rx="6" stroke-dasharray="4 3"/>
 </g>
 <g font-family="sans-serif" font-size="14" fill="#e0f5ff" text-anchor="middle">
 ${text(95,28,'K'+n+' · '+net)}${text(65,116,'U1 · '+pin)}${text(193,91,'RG'+n)}${text(193,117,r.a.gate+' Ω')}
 ${text(201,163,'RB'+n+' · '+r.a.pull+' Ω')}${text(402,117,'Q'+n+' NMOS')}${text(353,117,'G')}${text(397,97,'D')}${text(397,137,'S')}
 ${text(475,39,'COIL_'+n)}${text(565,107,'JK'+n)}${text(565,126,t.amps+' mA')}${text(627,91,'DF'+n)}${text(572,199,'+5 V')}
 </g></svg>`
}
