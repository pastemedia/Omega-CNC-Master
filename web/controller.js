// Logic-only breakout studies. No physical I/O or programming transport.
const pinNames=(prefix,values)=>values.map(n=>prefix+n)
const platforms={
 'Nano Classic · ATmega328P':['Nano Classic',5,[...pinNames('D',[2,3,4,5,6,7,8,9,10,11,12]),...pinNames('A',[0,1,2,3,4,5])]],
 'Pico W':['Pico W',3.3,pinNames('GP',Array.from({length:23},(_,i)=>i))],
 'Uno R3 · ATmega328P':['Uno R3',5,[...pinNames('D',[2,3,4,5,6,7,8,9,10,11,12]),...pinNames('A',[0,1,2,3,4,5])]],
 'Mega 2560':['Mega 2560 R3',5,pinNames('D',Array.from({length:32},(_,i)=>22+i))],
 ESP32:['ESP32-WROOM-32 DevKitC',3.3,pinNames('GPIO',[4,13,14,16,17,18,19,21,22,23,25,26,27,32,33,34,35,36,39])],
 STM32:['STM32F103C8 Blue Pill',3.3,[...pinNames('PA',[0,1,2,3,4,5,6,7,8]),...pinNames('PB',[0,1,5,6,7,8,9,10,11,12,13,14,15])]],
 RP2040:['Pico',3.3,pinNames('GP',Array.from({length:23},(_,i)=>i))],
 PIC:['PIC16F887 DIP-40',5,[...pinNames('RD',[0,1,2,3,4,5,6,7]),...pinNames('RC',[0,1,2,3,4,5,6,7])]],
 Teensy:['Teensy 4.1',3.3,pinNames('D',Array.from({length:22},(_,i)=>i+2))]
}
const driveTypes=['STEP/DIR module','Closed-loop STEP/DIR','Servo pulse/direction']
const switchTypes=['Normally closed','Normally open']
function signals(p){
 const axes=[...'XYZAB'.slice(0,p.axes)]
 return [...axes.flatMap(a=>[a+'_STEP',a+'_DIR']),'ENABLE',...axes.map(a=>a+'_LIMIT')]
}
function checkDesign(p){
 if(![2,3,4,5].includes(p.axes))throw Error('Use 2–5 axes')
 const pins=platforms[p.board]?.[2]||[]
 if(!driveTypes.includes(p.driverType)||!switchTypes.includes(p.limitType)||!Array.isArray(p.ioMap)||p.ioMap.length&&
 (p.ioMap.length!==signals(p).length||p.ioMap.some(v=>!pins.includes(v))))throw Error('Invalid controller profile or pin list')
 if(!Array.isArray(p.ports)||p.ports.length&&(p.ports.length!==p.axes||new Set(p.ports).size!==p.axes||p.ports.some(n=>!Number.isInteger(n)||n<0||n>=p.axes)))throw Error('Invalid connector positions')
 if(!Array.isArray(p.partCosts)||p.partCosts.length!==5||p.partCosts.some(n=>!Number.isFinite(n)||n<0||n>1e7))throw Error('Check component unit costs')
}
function design(p){
 checkDesign(p)
 const profile=platforms[p.board]
 if(!profile)throw Error('Choose a supported microcontroller')
 const [name,volts,pool]=profile,keys=signals(p)
 const pins=p.ioMap.length?p.ioMap.slice():pool.slice(0,keys.length)
 const ports=p.ports.length?p.ports.slice():Array.from({length:p.axes},(_,i)=>i)
 const issues=[]
 const map=Object.fromEntries(keys.map((k,i)=>[k,pins[i]]))
 for(const [i,pin] of pins.entries()){
  if(pins.indexOf(pin)!==i)issues.push(pin+' assigned to '+keys[pins.indexOf(pin)]+' and '+keys[i])
  if(p.board==='ESP32'&&['GPIO34','GPIO35','GPIO36','GPIO39'].includes(pin)&&!keys[i].endsWith('_LIMIT'))issues.push(pin+' is input only')
 }
 const axes=[...'XYZAB'.slice(0,p.axes)]
 const headers=[{ref:'J1',value:'MCU harness',x:15,y:13,nets:[...keys.map(k=>map[k]+'_'+k),'GND']}]
 axes.forEach((a,i)=>headers.push({ref:'J'+(2+i),value:a+' axis',x:48+ports[i]*16,y:13,nets:[a+'_STEP',a+'_DIR','ENABLE',a+'_LIMIT'].map(k=>map[k]+'_'+k).concat('GND')}))
 const bom=[[name,1],[p.driverType,p.axes],[p.limitType+' limit',p.axes],['Header set',1],['Carrier PCB',1]].map(([part,qty],i)=>({part,qty,unit:p.partCosts[i],amount:fmt(qty*p.partCosts[i])}))
 const carrier=p.carrier?arrangeCarrier(p,headers,ports,issues):null
 return {carrier,name,volts,pool,keys,pins,ports,map,issues,axes,headers,bom,total:fmt(bom.reduce((s,b)=>s+b.amount,0))}
}
function checkedDesign(p){
 const d=design(p)
 if(d.issues.length)throw Error(d.issues.join(' · '))
 return d
}
function virtualCycle(p,levels,stop){
 const d=checkedDesign(p)
 if(levels.length!==p.axes||levels.some(x=>typeof x!=='boolean'))throw Error('Set each virtual input')
 const trips=d.axes.filter((_,i)=>levels[i]===(p.limitType==='Normally closed'))
 const state=stop?'STOP':trips.length?'LIMIT '+trips.join(' + '):'READY'
 return {state,steps:state==='READY'?d.axes.map(a=>a+' virtual pulse on '+d.map[a+'_STEP']):[]}
}
function virtualSketch(p){
 const d=checkedDesign(p)
 return ['// OmegaVirtual.ino | '+d.name+' | simulation only, no GPIO',
  '// '+p.driverType+' / '+p.limitType+' / assumed pull-ups. Send axis letter to toggle, ! to toggle stop.',
  ...d.keys.map(k=>'// '+k+' = '+d.map[k]),
  'const char axes[] = "'+d.axes.join('')+'";',
  'const bool normallyClosed = '+(p.limitType==='Normally closed')+';',
  'bool highLevel[] = {'+d.axes.map(()=>p.limitType!=='Normally closed').join(',')+'};',
  'bool stopped = false;',
  'void setup() { Serial.begin(115200); }',
  'void loop() {',
  '  if (!Serial.available()) return;',
  '  char key = Serial.read();',
  "  if (key == '!') stopped = !stopped;",
  '  bool blocked = false;',
  '  for (int i=0; axes[i]; ++i) {',
  '    if (key == axes[i]) highLevel[i] = !highLevel[i];',
  '    if (highLevel[i] == normallyClosed) blocked = true;',
  '  }',
  '  Serial.println(stopped ? "STOP" : blocked ? "LIMIT" : "READY");',
  '  if (!stopped && !blocked) {',
  ...d.axes.map(a=>'    Serial.println("'+a+' virtual pulse on '+d.map[a+'_STEP']+'");'),
  '  }','}',''].join('\n')
}
function carrierPCB(p,library=false){
 const d=checkedDesign(p)
 return omegaPCB(d,d.headers[0].nets,library)
}
function omegaPCB(d,nets,library){
 const net=n=>'(net '+(nets.indexOf(n)+1)+' "/'+n+'")'
 const footprints=[
 ...(d.carrier?.holes||carrierHoles).map(([x,y])=>'(footprint "Omega:Mount_3.2mm" (layer "F.Cu") (at '+x+' '+y+') (attr exclude_from_pos_files exclude_from_bom) (pad "" np_thru_hole circle (at 0 0) (size 3.2 3.2) (drill 3.2) (layers "*.Cu" "*.Mask")))'),
 ...d.headers.map(h=>'(footprint "'+(h.footprint||carrierFootprint(h))+'" (layer "F.Cu") (at '+h.x+' '+h.y+') (attr through_hole) (fp_text reference "'+h.ref+'" (at '+(h.labelAt||'0 -3')+') (layer "F.SilkS") (effects (font (size 1 1)))) (fp_text value "'+h.value+'" (at 0 -5) (layer "F.SilkS") hide (effects (font (size 1 1)))) '+h.nets.map((n,i)=>'(pad "'+(i+1)+'" thru_hole '+(i?'circle':'rect')+' (at '+(h.across?fmt(i*(h.pitch??carrierPattern(h).pitch))+' 0':'0 '+fmt(i*(h.pitch??carrierPattern(h).pitch)))+') (size 1.8 1.8) (drill '+carrierPattern(h).drill+') (layers "*.Cu" "*.Mask") '+net(n)+')').join('\n')+')'),
 ]
 if(library){
  const files={}
  for(const part of footprints){
   const name=part.split('"')[1].slice(6)
   // Strip instance coordinates, identifiers and net bindings from our own generated patterns.
   files['Omega.pretty/'+name+'.kicad_mod']=part.replace('"Omega:'+name+'"','"'+name+'" (version 20240108) (generator "Omega")')
    .replace(/ \(at [^)]*\)/,'').replace(/ \(net [^)]*\)/g,'')
    .replace(/reference "[^"]*"/,'reference "REF**"').replace(/value "[^"]*"/,'value "'+name+'"')
  }
  return files
 }
 return ['(kicad_pcb (version 20240108) (generator "Omega")',
 '(general (thickness 1.6)) (paper "A4") (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user "b.silkscreen") (37 "F.SilkS" user "f.silkscreen") (44 "Edge.Cuts" user)) (setup (pad_to_mask_clearance 0))',
 ...nets.map(net),
 ...footprints,
 '(gr_rect (start 5 5) (end '+fmt((d.carrier?.width||120)+5)+' '+fmt((d.carrier?.height||60)+5)+') (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts"))',')'].join('\n')
}
function carrierSchematic(p,library=false){
 return omegaSchematic(checkedDesign(p),library)
}
function omegaSchematic(d,library){
 const font='(effects (font (size 1.27 1.27)))'
 let counter=0
 const uuid=()=>'00000000-0000-4000-8000-'+String(++counter).padStart(12,'0')
 const root=uuid()
 function props(h,x,y){
  return ['Reference','Value','Footprint'].map((k,i)=>'(property "'+k+'" "'+[h.ref,h.value,h.footprint||carrierFootprint(h)][i]+'" (at '+x+' '+fmt(y-7+i*2.54)+' 0) '+(i===2?'(effects (font (size 1 1)) hide)':font)+')').join('\n')
 }
 const lib=d.headers.map(h=>'(symbol "Omega:'+h.ref+'" (in_bom yes) (on_board yes) '+props(h,0,0)+
  ' (symbol "'+h.ref+'_0_1" (rectangle (start -6.35 2.54) (end 6.35 '+fmt(-h.nets.length*2.54)+') (stroke (width 0.254) (type default)) (fill (type background))))'+
  ' (symbol "'+h.ref+'_1_1" '+h.nets.map((_,i)=>'(pin passive line (at 12.7 '+fmt(-2.54*i)+' 180) (length 6.35) (name "'+h.nets[i]+'" '+font+') (number "'+(i+1)+'" '+font+'))').join('\n')+'))')
 if(library)return ['(kicad_symbol_lib (version 20231120) (generator "Omega")',...lib.map(x=>x.replace('"Omega:', '"')),')'].join('\n')
 const body=d.headers.map(h=>{
  const x=h.sx??(h.ref==='J1'?25.4:101.6+Math.floor(d.ports[d.headers.indexOf(h)-1]/3)*76.2)
  const y=h.sy??(h.ref==='J1'?30.48:30.48+(d.ports[d.headers.indexOf(h)-1]%3)*40.64)
  return '(symbol (lib_id "Omega:'+h.ref+'") (at '+x+' '+fmt(y)+' 0) (unit 1) (in_bom yes) (on_board yes) (uuid '+uuid()+') '+props(h,x,y)+
  h.nets.map((_,i)=>'(pin "'+(i+1)+'" (uuid '+uuid()+'))').join('')+
  '(instances (project "OmegaCarrier" (path "/'+root+'" (reference "'+h.ref+'") (unit 1)))))\n'+
  h.nets.map((n,i)=>h.unused?.has(n)?'(no_connect (at '+fmt(x+12.7)+' '+fmt(y+i*2.54)+') (uuid '+uuid()+'))':'(label "'+n+'" (at '+fmt(x+12.7)+' '+fmt(y+i*2.54)+' 0) (effects (font (size 1 1)) (justify left bottom)) (uuid '+uuid()+'))').join('\n')
 })
 return ['(kicad_sch (version 20231120) (generator "Omega") (uuid '+root+') (paper "A4")','(lib_symbols',...lib,')',...body,'(sheet_instances (path "/" (page "1"))))'].join('\n')
}

function wiringSVG(p){
 const d=checkedDesign(p),height=106+114*p.axes
 const label=(x,y,t,size=13)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="#173549">'+t+'</text>'
 const rows=d.axes.map((a,i)=>{
  const y=62+i*114,h=d.headers[i+1]
  return '<rect x="450" y="'+y+'" width="228" height="106" rx="8" fill="#d8efe9"/>'+
   label(462,y+19,h.ref+' · '+a+' axis · slot '+(d.ports[i]+1),15)+
   h.nets.map((n,j)=>{
    const yy=y+35+j*15,pin=d.headers[0].nets.indexOf(n)+1
    return label(18,yy,'J1.'+pin+'   '+n)+'<path d="M210 '+(yy-4)+'H450" stroke="'+['#137f76','#236ebb','#ac5806','#8158bb','#516070'][j]+'" stroke-width="2"/>'+label(462,yy,(j+1)+'   '+(h.roles||['STEP','DIR','ENABLE','LIMIT','GND'])[j])
   }).join('')
 }).join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 '+height+'" font-family="sans-serif"><rect width="100%" height="100%" fill="#f4f8fa"/>'+label(18,24,d.name+' · '+d.volts+' V logic · '+p.driverType,16)+label(18,45,'J1 harness · '+p.limitType+' inputs · shared enable and ground')+rows+label(18,height-12,'Signal plan only · no power, isolation, protection or safety circuits')+'</svg>'
}
function controllerBoard(d){
 if(d.carrier)return carrierDrawing(d)
 return '<svg viewBox="0 0 130 70" style="width:100%" xmlns="http://www.w3.org/2000/svg"><rect x="5" y="5" width="120" height="60" rx="3" fill="#12534b"/>'+
  carrierHoles.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="1.6" fill="white"/>').join('')+
  d.headers.map(h=>'<g transform="translate('+h.x+' '+h.y+')"><text fill="white" font-size="3" y="-3">'+h.ref+'</text>'+h.nets.map((n,i)=>'<circle cy="'+i*2.54+'" r=".94" fill="#ffd694"><title>'+h.ref+'.'+(i+1)+' · '+n+'</title></circle>').join('')+'<text x="3" y="2" font-size="2.8" fill="#d4f8e8">'+h.value+'</text></g>').join('')+
  '<text x="48" y="53" font-size="4" fill="white">OMEGA   /   LOGIC CARRIER</text><text x="48" y="59" font-size="3" fill="#d4f8e8">120 × 60 mm · UNROUTED</text></svg>'
}
function designChange(change){
 safe(()=>{job=validate({...job,...change});markDirty();editor()})
}
function movePort(i,slot){
 const a=design(job).ports,j=a.indexOf(slot)
 ;[a[i],a[j]]=[a[j],a[i]]
 designChange({ports:a})
}
function assignPin(i,pin){
 const a=design(job).pins;a[i]=pin
 designChange({ioMap:a})
}
function carrierDownload(id){
 safe(()=>{
  const d=checkedDesign(job)
  const files=[
   ['OmegaCarrier.kicad_sch',()=>carrierSchematic(job)],
   ['OmegaCarrier.kicad_pcb',()=>carrierPCB(job)],
   ['OmegaWiring.svg',()=>wiringSVG(job)],
   ['OmegaVirtual.ino',()=>virtualSketch(job)],
   ['OmegaLogic.json',()=>JSON.stringify(firmwareProfile(job),null,2)],
   ['OmegaPins.h',()=>firmwareHeader(job)],
   ['OmegaConnectors.csv',()=>connectorTable(job)],
   ['OmegaParts.csv',()=>['Component,Quantity,Unit '+job.currency+',Amount '+job.currency,...d.bom.map(b=>[b.part,b.qty,b.unit,b.amount].join(',')),'Subtotal,,,'+d.total].join('\r\n')]
  ]
  const [name,make]=files[id];download(name,make())
 })
}
function controllerView(){
 const fields='<div class="fields">'+field('board','Platform',Object.keys(boards),true)+field('axes','Axes',[2,3,4,5])+field('driverType','Drive interface',driveTypes)+field('limitType','Limit contacts',switchTypes)+field('currency','Currency',['INR','USD','EUR','GBP'])+'</div>'
 const top=(job.board===unoTarget&&job.axes===3&&mill(job)&&!job.model?'<button onclick="boardSetup()">GRBL motherboard setup</button>':'')+'<div class="spread"><h2>Controller designer</h2>'+(platforms[job.board]?'<button class="primary" onclick="safe(()=>wiringLab())">Wiring and tests</button>':'')+'<button onclick="loadLogic()">Load logic profile</button><button onclick="tab=2;editor()">Electronics &amp; firmware</button></div>'+fields+'<p>Changing platform or axis count resets pins and positions. Recheck prices after changes. The fixed AVR study and LED test are separate.</p>'
 if(!platforms[job.board])return '<div class="panel">'+top+'<p>PLC / OEM is reference only. Select a microcontroller to design a carrier.</p></div>'
 const d=design(job)
 const select=(label,options,value,action)=>'<label>'+label+'<select aria-label="'+label+'" onchange="'+action+'">'+options.map(v=>'<option '+(value===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
 const mismatch=job.grblSetup&&(d.keys.some(k=>d.map[k]!==grblMap[k])||job.driverType!==job.grblSetup.drive||job.limitType!==job.grblSetup.contact||job.grblSetup.rows.some((a,i)=>a.travel!==job['travel'+'XYZ'[i]])||job.maxFeed!==Math.min(...job.grblSetup.rows.map(a=>a.rate)))
 const warnings=(mismatch?'<div class="bad">Controller differs from the last GRBL worksheet. Recheck the setup.</div>':'')+(d.issues.length?'<div class="bad" role="alert">Exports blocked · '+d.issues.join(' · ')+'</div>':'<p>Unique pins · '+d.keys.length+' assigned · '+(d.pool.length-d.keys.length)+' spare in this profile</p>')
 const pins='<div class="panel"><div class="spread"><h2>Pin assignment</h2><button onclick="designChange({ioMap:[]})">Auto assign</button></div>'+warnings+
  '<div class="fields">'+d.keys.map((k,i)=>select(k,d.pool,d.pins[i],'assignPin('+i+',this.value)')).join('')+'</div><p>Check board revision, voltage, pin functions and reserved peripherals independently.</p></div>'
 const layout='<div class="panel"><div class="spread"><h2>'+d.name+'</h2><span class="badge">'+d.volts+' V logic</span></div>'+controllerBoard(d)+'<p>Choose a slot to swap two axis headers. J1 connects to the external controller harness. Hover over pads for signals.</p><div class="fields">'+d.axes.map((a,i)=>select(a+' slot',d.axes.map((_,j)=>j+1),d.ports[i]+1,'movePort('+i+',Number(this.value)-1)')).join('')+'</div>'+
 '<div class="note">Unrouted connector study with four 3.2 mm mounting holes. Pin labels are for firmware planning only. No power, driver stages, isolation or safety circuits. Do not fabricate or connect.</div><div class="row">'+['KiCad schematic','Carrier PCB','Wiring SVG','Virtual sketch','Logic profile','Pin labels .h','Connector CSV','Cost CSV'].map((v,i)=>'<button '+(d.issues.length?'disabled':'')+' onclick="carrierDownload('+i+')">'+v+'</button>').join('')+'</div></div>'
 const bench=d.issues.length?'':'<div class="panel"><h2>Virtual inputs</h2><p>Assumed pull-ups. Toggle a limit or stop to block the simulated cycle. No hardware outputs.</p><div class="row">'+d.axes.map(a=>'<label><input type="checkbox" style="width:auto" id="limit'+a+'" onchange="testController()"> '+a+' limit</label>').join('')+'<label><input type="checkbox" style="width:auto" id="virtualStop" onchange="testController()"> Stop</label><button onclick="testController()">Test cycle</button></div><pre id="virtualResult">Waiting for test</pre><details><summary>Signal wiring</summary>'+wiringSVG(job)+'</details></div>'
 const cost='<div class="panel"><h2>Component estimate · '+job.currency+'</h2><p>Enter a unit price for each item. Zero is unpriced. Assembly, protection, shipping and taxes excluded.</p><div class="fields">'+d.bom.map((b,i)=>'<label>'+b.part+' × '+b.qty+'<input type="number" min="0" step="any" id="price'+i+'" value="'+b.unit+'" oninput="priceController()"></label>').join('')+'</div><b id="componentTotal">'+priceText(d)+'</b></div>'
 return '<div class="work"><div><div class="panel">'+top+'</div>'+pins+'</div><div>'+layout+bench+cost+'</div></div>'
}
function priceText(d){
 const n=d.bom.filter(b=>!b.unit).length
 return 'Subtotal · '+job.currency+' '+d.total.toFixed(2)+(n?' · '+n+' unpriced':'')
}
function priceController(){
 const costs=job.partCosts.map((_,i)=>$('#price'+i).valueAsNumber)
 const bad=costs.some(n=>!Number.isFinite(n)||n<0||n>1e7)
 if(!bad){job.partCosts=costs;markDirty()}
 $('#componentTotal').textContent=bad?'Invalid cost · last valid prices retained':priceText(design(job))
}
function testController(){
 const d=checkedDesign(job)
 const levels=d.axes.map(a=>$('#limit'+a).checked===(job.limitType==='Normally closed'))
 const result=virtualCycle(job,levels,$('#virtualStop').checked)
 $('#virtualResult').textContent=[result.state,...d.axes.map((a,i)=>a+' · '+d.map[a+'_LIMIT']+' · '+(levels[i]?'HIGH':'LOW')),...result.steps].join('\n')
}

const carrierHoles=[[9,9],[121,9],[9,61],[121,61]]
function connectorTable(p){
 const d=checkedDesign(p),trunk=d.headers[0].nets
 const rows=['Axis connector,Pin,Net,MCU header,MCU pin,KiCad X mm,KiCad Y mm,Board X mm,Board Y mm,MCU board X mm,MCU board Y mm,Signal']
 for(const h of d.headers.slice(1))h.nets.forEach((net,i)=>{
  const pin=trunk.indexOf(net)+1
  if(!pin)throw Error('Missing MCU net '+net)
  const at=carrierPad(h,i),mcu=carrierPad(d.headers[0],pin-1)
  rows.push([h.ref,i+1,net,'J1',pin,...at,...[...at,...mcu].map(x=>fmt(x-5)),(h.roles||carrierSignals)[i]].join(','))
 })
 return rows.join('\r\n')
}
function firmwareProfile(p){
 const d=checkedDesign(p)
 return {format:'Omega logic profile',version:1,board:p.board,axes:p.axes,driverType:p.driverType,limitType:p.limitType,pins:d.map,ports:d.ports}
}
function applyLogic(p,data){
 if(data?.format!=='Omega logic profile'||data.version!==1||!Object.hasOwn(platforms,data.board)||
  ![2,3,4,5].includes(data.axes)||!Array.isArray(data.ports)||data.ports.length!==data.axes||
  !data.pins||Object.keys(data.pins).length!==signals(data).length)throw Error('Invalid Omega logic profile')
 const {board,axes,driverType,limitType,ports}=data
 const next=validate({...p,board,axes,driverType,limitType,ports,ioMap:signals(data).map(k=>data.pins[k]),partCosts:[0,0,0,0,0]})
 checkedDesign(next)
 return next
}
function loadLogic(){
 pick('.json',s=>{
  const next=applyLogic(job,JSON.parse(s))
  if(!confirm('Use '+next.board+' with '+next.axes+' axes? This replaces the pin map, connectors, drive and limit types and clears component prices.'))return
  designChange(next)
 })
}
function firmwareHeader(p){
 const d=checkedDesign(p)
 return ['#pragma once','// Planning labels only. Verify board revision and electrical interfaces.',
  '#define OMEGA_AXIS_COUNT '+p.axes,'#define OMEGA_LIMIT_NC '+Number(p.limitType==='Normally closed'),
  '#define OMEGA_PLATFORM "'+d.name+'"','#define OMEGA_DRIVER "'+p.driverType+'"',
  ...d.keys.map(k=>'#define OMEGA_'+k+'_LABEL "'+d.map[k]+'"'),''].join('\n')
}
