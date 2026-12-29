// Separate DIP study. No programming transport, automatic routing or fabrication outputs.
const ibScope='Unrouted engineering study. Generic footprints and passive schematic symbols require independent review. Do not fabricate, connect or energize.'
const ibOptions={
 regulator:['Buck module','Linear regulator'],serial:['None','UART header','USB to UART'],network:['None','CAN over SPI','Ethernet over SPI','CAN + Ethernet'],
 input:['Dry contact','Optocoupler'],pitch:['2.54','3.5','5.08']
}
const ibFields={
 width:['Board width · mm',60,300],height:['Height · mm',50,220],gap:['Body gap · mm',0,10],
 vin:['DC bus · V',1,60],maximum:['Regulator max input · V',1,100],drop:['Min headroom · V',0,20],
 load:['Total 5 V load · A',.001,30],capacity:['Regulator limit · A',.001,30],reserve:['Reserve · %',0,100],
 efficiency:['Efficiency · %',1,100],loss:['Loss budget · W',.001,100],busLimit:['DC source limit · A',.001,100],
 field:['Field input · V',1,60],vf:['LED drop · V',.1,5],resistor:['Series resistor · Ω',1,100000],
 wattage:['Resistor rating · W',.001,20],ctr:['Minimum CTR · %',1,1000],ledMax:['LED limit · mA',.1,100],
 pull:['Collector pull-up · Ω',1,100000],clock:['Crystal · MHz',.1,20],cap:['Crystal capacitors · pF',1,200]
}
function ibSupported(p){return ['DIP-28','DIP-40'].includes(freshPackages[p.board])}
function ibDefault(p){
 return {regulator:'Buck module',serial:'UART header',network:'None',input:'Dry contact',pitch:'2.54',
  width:180,height:p.axes===5?150:120,gap:2,vin:p.components.supply||24,maximum:36,drop:2,load:p.carrier.logic||.25,
  capacity:p.carrier.logicLimit||1,reserve:p.carrier.margin,efficiency:85,loss:1,busLimit:5,
  field:24,vf:1.2,resistor:4700,wattage:.25,ctr:50,ledMax:10,pull:10000,clock:p.board==='PIC'?8:16,cap:22,placements:[]}
}
function ibClean(v){
 const out=v?.routing===undefined?{}:{routing:fabClean(v.routing)}
 if(v?.relays!==undefined)out.relays=rbClean(v.relays)
 if(v?.production!==undefined)out.production=prodClean(v.production)
 for(const [k,choices] of Object.entries(ibOptions)){
  if(!choices.includes(v?.[k]))throw Error('Check '+k+' selection.')
  out[k]=v[k]
 }
 for(const [k,[name,min,max]] of Object.entries(ibFields)){
  if(!Number.isFinite(v[k])||v[k]<min||v[k]>max)throw Error(name+' must be between '+min+' and '+max+'.')
  out[k]=v[k]
 }
 if(!Array.isArray(v.placements)||v.placements.length>100)throw Error('Invalid placement list.')
 const seen=new Set()
 out.placements=v.placements.map(t=>{
  if(typeof t?.ref!=='string'||!/^[A-Z][A-Z0-9]{0,9}$/.test(t.ref)||seen.has(t.ref)||![t.x,t.y].every(n=>Number.isFinite(n)&&n>=0&&n<=300))throw Error('Invalid or repeated placement.')
  seen.add(t.ref)
  return {ref:t.ref,x:fmt(t.x),y:fmt(t.y)}
 })
 return out
}
function ibPorts(p,v){
 const pic=p.board==='PIC',ports=[]
 const add=(ref,value,pins,names)=>ports.push({ref,value,pins,names})
 if(v.serial!=='None')add('J10',v.serial,pic?['RC7','RC6']:['D0','D1'],['UART_RX','UART_TX'])
 const bus=pic?['RC5','RC4','RC3']:['D11','D12','D13']
 if(v.network.includes('CAN'))add('J11','CAN controller + transceiver',[...bus,pic?'RC2':'A4'],['MOSI','MISO','SCK','CAN_CS'])
 if(v.network.includes('Ethernet'))add('J12','Ethernet controller + magnetics',[...bus,pic?'RC1':'A5'],['MOSI','MISO','SCK','ETH_CS'])
 return ports
}
function ibAllocate(p,v){
 const pins=ibPorts(p,v).flatMap(a=>a.pins).filter(n=>platforms[p.board][2].includes(n))
 const reserved=[...new Set([...p.boardStudio.reserved,...pins,...(v.relays?.rows||[]).map(t=>t.pin).filter(pin=>platforms[p.board][2].includes(pin))])]
 return mbAllocate({...p,boardStudio:{...p.boardStudio,integrated:undefined,reserved}})
}
function ibPower(p,v){
 const issues=[],linear=v.regulator==='Linear regulator'
 const relays=rbReview(p,v)
 const factor=1+v.reserve/100,required=(v.load+relays.amps)*factor,watts=5*required
 const input=linear?required:watts/(v.efficiency/100)/v.vin
 const loss=linear?(v.vin-5)*required:watts*(100/v.efficiency-1)
 const total=p.carrier.motor>0?input+p.carrier.motor*factor:null
 if(v.vin<=5||v.vin<5+v.drop)issues.push('Insufficient regulator input headroom for 5 V.')
 if(v.vin>v.maximum)issues.push('DC bus exceeds regulator input rating.')
 if(required>v.capacity+1e-9)issues.push('Logic load with reserve exceeds regulator current.')
 if(loss>v.loss+1e-9)issues.push('Estimated regulator dissipation exceeds loss budget.')
 if(total===null)issues.push('Enter aggregate motor supply draw under Power to check the DC source.')
 else if(total>v.busLimit+1e-9)issues.push('Combined load exceeds DC source capacity.')
 if(p.carrier.logic!=null&&v.load!==p.carrier.logic)issues.push('Reconcile logic load with the carrier budget.')
 if(p.components.supply!==v.vin)issues.push('Reconcile DC bus with the driver supply in Modules.')
 const led=Math.max(0,(v.field-v.vf)/v.resistor),heat=led*led*v.resistor,sink=led*v.ctr/100
 const isolated=v.input==='Optocoupler'
 if(isolated){
  if(!led||led*1000>v.ledMax)issues.push('Field LED current is zero or above the entered limit.')
  if(heat>v.wattage)issues.push('Input resistor exceeds its power rating.')
  if(sink<5/v.pull)issues.push('Minimum CTR cannot sink the assumed collector pull-up current.')
 }
 return {issues,relays,required,watts,input,total,loss:loss<0?null:loss,isolated,led,heat,sink}
}
function ibReview(p,raw){
 if(!ibSupported(p))throw Error('Select Uno, Nano Classic or PIC for an onboard DIP study.')
 const v=ibClean(raw),d=design(p),pic=p.board==='PIC',pins=freshPins(p,d),ports=ibPorts(p,v)
 const power=ibPower(p,v),errors=[...d.issues],notes=[],parts=[],assigned=new Map()
 errors.push(...power.relays.errors)
 for(const row of power.relays.rows)assigned.set(row.pin,row.net)
 if(power.relays.rows.length)notes.push(rbScope,'Verify coil energy, transient suppression, startup states, switch ratings, shared returns and actual GPIO assignments independently.')
 for(const issue of power.issues)(issue.startsWith('Reconcile')||issue.startsWith('Enter aggregate')?notes:errors).push(issue)
 if(p.boardStudio.logic!==null&&p.boardStudio.logic!==5)errors.push('DIP study requires a 5 V logic profile.')
 if(!pic&&v.clock>16)notes.push('Check oscillator and device speed grade above 16 MHz.')
 for(const port of ports)port.pins.forEach((pin,i)=>{
  const signal=pins.find(t=>t.pin===pin)?.signal
  if(signal||p.boardStudio.reserved.includes(pin))errors.push(pin+' · '+port.names[i]+' conflicts with '+(signal||'a reservation')+'.')
  assigned.set(pin,port.names[i])
 })
 for(const k of d.keys){
  if(!pins.some(t=>t.signal===k))errors.push(k+' has no unique package pad.')
  if(!mbAllowed(p,k,d.map[k])||p.boardStudio.reserved.includes(d.map[k])||p.boardStudio.locks.some(t=>t.signal===k&&t.pin!==d.map[k]))errors.push(k+' conflicts with the board pin constraints.')
 }
 if(!pic&&v.network!=='None')notes.push('SPI shares ISP pads. Review programming isolation and AVR SS mode.')
 if(!pic&&p.controller.startsWith('GRBL')&&v.network!=='None')notes.push('Standard GRBL peripheral assignments require a separate firmware review.')
 if(ports.length)notes.push('Communication headers assume external 5 V compatible adapters. Verify level shifting, bus termination and firmware support.')
 const reset=pic?'MCLR':'RESET'
 const net=t=>assigned.get(t.pin)||t.signal||t.pin
 const pad=n=>net(pins.find(t=>t.pin===n))
 let group='Core'
 const add=(ref,value,nets,span=0,pitch=2.54)=>{
  const rows=span?nets.length/2:nets.length
  const width=fmt(span+4),height=fmt((rows-1)*pitch+4)
  parts.push({ref,value,nets,span,pitch,width,height,group,footprint:'Omega:'+ref})
 }
 const header=(ref,value,nets)=>add(ref,value,nets,0,+v.pitch)
 add('U1',chipProfiles[p.board][0],pins.map(net),pic?15.24:7.62)
 add('J1',pic?'ICSP study':'ISP study',pic?[reset,'VCC','GND',pad('RB7'),pad('RB6')]:[reset,pad('D11'),pad('D12'),pad('D13'),'VCC','GND'])
 header('J2','DC input',['VMOT','GND'])
 add('U2',v.regulator,['VMOT','GND','VCC'])
 add('C1','Logic bypass',['VCC','GND']);add('C2','Logic bypass',['VCC','GND'])
 add('C3','Bus bulk',['VMOT','GND'])
 add('R1','Reset pull-up',[reset,'VCC'])
 add('Y1',v.clock+' MHz',['XTAL1','XTAL2'])
 for(const i of [1,2])add('CY'+i,v.cap+' pF',['XTAL'+i,'GND'])
 add('R2','Enable pull-up',['ENABLE','VCC'])
 for(const port of ports){
  add(port.ref,port.value,[...port.names,'VCC','GND'])
  if(port.names.length===4)add('R'+port.ref.slice(1),'CS pull-up',[port.names[3],'VCC'])
 }
 d.axes.forEach((axis,i)=>{
  group=axis
  const n=i+1,row=p.components.rows[i],k=axis+'_',spec=driverParts[row.part],limit=k+'LIMIT'
  if(spec){
   if(v.vin<spec.low||v.vin>spec.high)errors.push(axis+' · '+row.part+' supply outside nominal range.')
   if(p.driverType!==driveTypes[0])errors.push(axis+' · incompatible drive type for stepper socket.')
   if(!p.components.width||p.components.width<spec.min)notes.push(axis+' · verify minimum STEP timing.')
   const coils=['1B','1A','2A','2B'].map(x=>k+x)
   const modes=['M0','M1','M2'].map(x=>k+x)
   add('D'+n,row.part+' socket',['ENABLE',...modes,'VCC','VCC',k+'STEP',k+'DIR','GND',row.part==='A4988'?'VCC':k+'FAULT',...coils,'GND','VMOT'],12.7)
   add('M'+n,'Mode selection',[...modes,'GND','VCC'])
   header('JM'+n,axis+' motor',coils)
   add('CM'+n,'Local bulk',['VMOT','GND'])
  }else header('JM'+n,axis+' external drive',[k+'STEP',k+'DIR','ENABLE','GND'])
  if(power.isolated){
   header('JS'+n,axis+' field input',[k+'FIELD',k+'RETURN'])
   add('RF'+n,v.resistor+' ohm',[k+'FIELD',k+'LED'])
   add('O'+n,'Phototransistor DIP4',[k+'LED',k+'RETURN','GND',limit],7.62)
  }else{
   header('JS'+n,axis+' contact',[limit,'GND'])
   if(row.sensor!=='Dry contact')errors.push(axis+' · powered sensor selected for dry contact input.')
  }
  if((row.input==='Isolated input')!==power.isolated||row.input==='Level converter')notes.push(axis+' · reconcile input conditioning with Modules.')
  add('RP'+n,v.pull+' ohm',['VCC',limit])
 })
 group='Outputs'
 rbParts(power.relays,add,header)
 const nets=new Map()
 let x=5,y=5,tall=0
 for(const t of parts){
  const span=parts.filter(a=>a.group===t.group).reduce((s,a)=>s+a.width+v.gap+1,0)
  const first=parts.find(a=>a.group===t.group)===t
  if(x+t.width>v.width-4||first&&t.group!=='Core'&&(t.group==='X'||x+span>v.width-4)){x=5;y+=tall+v.gap+1;tall=0}
  const pos=v.placements.find(a=>a.ref===t.ref)
  t.x=fmt(pos?.x??x);t.y=fmt(pos?.y??y)
  x+=t.width+v.gap+1;tall=Math.max(tall,t.height)
  if(t.x<3||t.y<3||t.x+t.width>v.width-3||t.y+t.height>v.height-3)errors.push(t.ref+' violates 3 mm edge margin.')
  t.pads=t.nets.map((name,i)=>{
   const right=t.span&&i>=t.nets.length/2
   const pin={name,ref:t.ref+'.'+(i+1),x:fmt(t.x+2+(right?t.span:0)),y:fmt(t.y+2+(right?t.nets.length-1-i:i)*t.pitch)}
   if(!nets.has(name))nets.set(name,[])
   nets.get(name).push(pin)
   return pin
  })
 }
 for(const [i,a] of parts.entries())for(const b of parts.slice(i+1)){
  if(Math.max(a.x-b.x-b.width,b.x-a.x-a.width,a.y-b.y-b.height,b.y-a.y-a.height)<v.gap-1e-8)errors.push(a.ref+' and '+b.ref+' violate the body gap.')
 }
 for(const t of parts)t.unused=new Set(t.nets.filter(n=>nets.get(n).length===1))
 for(const [name,list] of nets)if(list.length===1&&list[0].ref.startsWith('U1.')&&pins.some(t=>t.signal===name))errors.push(name+' is unconnected.')
 for(const t of pins)if(t.probe&&t.signal)notes.push(t.pin+' shares '+t.signal+' and '+t.probe+'.')
 notes.push('Verify reset, clock, decoupling, regulator pin order, socket orientation, mode straps and thermal design.')
 if(power.isolated)notes.push('Check isolation spacing, reverse protection, leakage and CTR over temperature. No isolation rating inferred.')
 return {v,power,parts,nets,pins,errors:[...new Set(errors)],notes:[...new Set(notes)]}
}

function ibArt(r,selected='',trace=''){
 const {v,parts,nets}=r
 const lines=trace&&nets.has(trace)?nets.get(trace):[]
 const body=parts.map(t=>{
  const active=t.ref===selected,hit=t.nets.includes(trace)
  const color=active?'#ffd379':hit?'#81f7cb':'#99c6cc'
  const fill=t.span?'#133148':'#123c3d'
  return '<g data-ib="'+t.ref+'"><title>'+esc(t.ref+' · '+t.value)+'</title><rect x="'+t.x+'" y="'+t.y+'" width="'+t.width+'" height="'+t.height+'" rx=".7" fill="'+fill+'" stroke="'+color+'" stroke-width="'+(active?.6:.24)+'"/><text x="'+(t.x+t.width/2)+'" y="'+(t.y-.45)+'" font-size="1.85" text-anchor="middle" fill="'+color+'">'+t.ref+'</text>'+
   (t.span?'<text transform="translate('+(t.x+t.width/2)+' '+(t.y+t.height/2)+') rotate(-90)" text-anchor="middle" font-size="2.1" fill="#e3ffff">'+esc(t.ref==='U1'?t.value:t.ref)+'</text>':'')+
   t.pads.map((a,i)=>'<g><title>'+esc(a.ref+' · '+a.name)+'</title><rect x="'+(a.x-.9)+'" y="'+(a.y-.9)+'" width="1.8" height="1.8" rx="'+(i?.9:0)+'" fill="'+(trace===a.name?'#71ffcd':'#eebe71')+'"/><circle cx="'+a.x+'" cy="'+a.y+'" r=".4" fill="#102731"/></g>').join('')+'</g>'
 }).join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 '+(v.width+2)+' '+(v.height+2)+'" font-family="sans-serif"><rect width="'+v.width+'" height="'+v.height+'" rx="2" fill="#0e4a48"/><rect x="3" y="3" width="'+(v.width-6)+'" height="'+(v.height-6)+'" rx="1" fill="none" stroke="#63948c" stroke-width=".2" stroke-dasharray="1 .7"/>'+body+
 lines.slice(1).map(t=>'<path d="M'+lines[0].x+' '+lines[0].y+' L'+t.x+' '+t.y+'" stroke="#5dffd7" stroke-dasharray="1.1 .6" stroke-width=".42"/>').join('')+'</svg>'
}
function ibCad(r){
 if(r.errors.length)throw Error('Resolve motherboard conflicts before CAD export.')
 const files={}
 const padNet=(t,a,i)=>t.unused.has(a.name)?'unconnected-('+t.ref+'-'+a.name+'-Pad'+(i+1)+')':'/'+a.name
 const nets=[...new Set(r.parts.flatMap(t=>t.pads.map((a,i)=>padNet(t,a,i))))]
 const net=n=>'(net '+(nets.indexOf(n)+1)+' "'+n+'")'
 function pattern(t,library){
  const pads=t.pads.map((a,i)=>'(pad "'+(i+1)+'" thru_hole '+(i?'circle':'rect')+' (at '+fmt(a.x-t.x)+' '+fmt(a.y-t.y)+') (size 1.8 1.8) (drill 0.9) (layers "*.Cu" "*.Mask") '+(library?'':net(padNet(t,a,i)))+')')
  return ['(footprint "'+(library?t.ref:t.footprint)+'" '+(library?'(version 20240108) (generator "Omega")':'')+' (layer "F.Cu")',library?'':'(at '+(t.x+10)+' '+(t.y+10)+')','(attr through_hole)',
   '(fp_text reference "'+(library?'REF**':t.ref)+'" (at 2 -1) (layer "F.SilkS") (effects (font (size 1 1))))',
   '(fp_text value "'+t.value+'" (at 0 -4) (layer "F.SilkS") hide (effects (font (size 1 1))))',...pads,')'].join('\n')
 }
 let col=0,y=25.4
 const headers=r.parts.map(t=>{
  const h=2.54*(t.nets.length+7)
  if(y+h>530){col++;y=25.4}
  const header={...t,sx:fmt(25.4+col*81.28),sy:fmt(y)}
  y+=h
  files['Omega.pretty/'+t.ref+'.kicad_mod']=pattern(t,true)
  return header
 })
 files['Integrated.kicad_pcb']=['(kicad_pcb (version 20240108) (generator "Omega") (general (thickness 1.6)) (paper "A3")',
 '(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user "b.silkscreen") (37 "F.SilkS" user "f.silkscreen") (44 "Edge.Cuts" user)) (setup (pad_to_mask_clearance 0))',
 ...nets.map(net),...headers.map(t=>pattern(t,false)),'(gr_rect (start 10 10) (end '+(10+r.v.width)+' '+(10+r.v.height)+') (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts")))'].join('\n')
 files['Integrated.kicad_sch']=omegaSchematic({headers},false).replace('(paper "A4")','(paper "A1")').replaceAll('"OmegaCarrier"','"Integrated"')
 const ids=new Map(Array.from(files['Integrated.kicad_sch'].matchAll(/\(symbol \(lib_id "Omega:(\w+)"\)[^\n]*?\(uuid ([0-9a-f-]+)\)/g),m=>[m[1],m[2]]))
 if(ids.size!==headers.length)throw Error('Check integrated schematic references.')
 files['Integrated.kicad_pcb']=files['Integrated.kicad_pcb'].replace(/\(fp_text reference "(\w+)"/g,(token,ref)=>'(path "/'+ids.get(ref)+'") (sheetname "") (sheetfile "Integrated.kicad_sch") '+token)
 files['Integrated.kicad_pro']='{}'
 files['Omega.kicad_sym']=omegaSchematic({headers},true)
 files['fp-lib-table']='(fp_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.pretty")(options "")(descr "Study")))'
 files['sym-lib-table']='(sym_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.kicad_sym")(options "")(descr "Study")))'
 return files
}
function ibFiles(p,v){
 const r=ibReview(p,v),w=r.power
 return {...rbFiles(r),...(r.errors.length?{}:ibCad(r)),
 'Readme.txt':[ibScope,'This DIP layout is independent of the signal carrier. All drawings use assumed pin orders. Verify regulator and StepStick-style sockets against exact parts. UART, USB bridge and SPI network connectors require external interfaces. No routed tracks, fabrication files or safety certification.',
 'Logic supply calculations assume 5 V. Motor load is aggregate DC draw from the carrier budget. The reserve applies once. Power and CTR results are nominal estimates.',
 r.errors.length?'CAD omitted. Resolve conflicts.':'Run KiCad ERC and DRC after replacing generic footprints and symbols.',...r.errors,...r.notes].join('\r\n'),
 'Layout.svg':ibArt(r),'Study.json':JSON.stringify({board:p.board,axes:p.axes,components:p.components,pinMap:design(p).map,settings:r.v,power:w,errors:r.errors,notes:r.notes},null,2),
 'Footprints.csv':csvTable([['Reference','Description','Study footprint','Pads','Pitch mm','Row spacing mm','Body X mm','Body Y mm','W mm','H mm'],...r.parts.map(t=>[t.ref,t.value,t.footprint,t.nets.length,t.pitch,t.span,t.x,t.y,t.width,t.height])]),
 'Nets.csv':csvTable([['Net','Pad','X mm','Y mm','Use'],...r.parts.flatMap(t=>t.pads.map(a=>[a.name,a.ref,a.x,a.y,t.unused.has(a.name)?'Unconnected':'Assigned']))]),
 'Power.csv':csvTable([['Required A at 5 V','Output W','Bus input A for logic','Loss W','Combined bus A','LED mA','Series resistor W','Collector mA'],[w.required,w.watts,w.input,w.loss??'',w.total??'',...(w.isolated?[1000*w.led,w.heat,1000*w.sink]:['','',''])]])}
}
function ibBundle(p){
 if(!p.boardStudio.integrated)return {}
 return Object.fromEntries(Object.entries(ibFiles(p,p.boardStudio.integrated)).map(([k,v])=>['Integrated/'+k,v]))
}

function ibStudio(p,accept){
 const box=$('#ibStudio'),el=k=>$('#ib'+k),work=$('#mbWorkbench')
 const v=structuredClone(p.boardStudio.integrated||ibDefault(p))
 const sections=['Processor & buses','Power','Inputs & drives','Footprints','Relay outputs']
 let selected='U1',trace='X_STEP',page=0,r,drag=null
 box.innerHTML='<div class="cbTop"><div><small>INTEGRATED MOTHERBOARD &nbsp; / &nbsp; DESIGN STUDY</small><h2>'+chipProfiles[p.board][0]+' · '+freshPackages[p.board]+' · '+p.axes+' axes</h2></div><div class="row"><button id="ibRoute">PCB routing</button><button id="ibClose">Cancel</button><button id="ibZip">Study ZIP</button><button id="ibUse">Use motherboard draft</button></div></div>'+
 '<div class="row" id="ibTabs"></div><div class="ibGrid"><div class="panel"><div id="ibFields"></div><p id="ibMessage" role="status"></p></div>'+
 '<div class="panel"><div class="spread"><strong id="ibSize"></strong><label>Highlight net <select id="ibNet"></select></label></div><div id="ibBoard"></div><small>Drag a body to move it. Dashed lines show logical connections. All footprints are provisional.</small><div id="ibMetrics"></div><div id="ibRelayTable"></div></div></div>'+
 '<div id="ibResults" class="panel" role="status"></div><p>'+ibScope+' Update driver types and pulse timing in Board studio under Modules.</p>'
 function close(){box.hidden=true;box.innerHTML='';work.hidden=false}
 function field(k,label){
  const choices=ibOptions[k]
  return '<label>'+esc(label||ibFields[k][0])+(choices?'<select data-ibfield="'+k+'">'+choices.map(x=>'<option '+(v[k]===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>':'<input type="number" step="any" data-ibfield="'+k+'" value="'+(v[k]??'')+'">')+'</label>'
 }
 function placement(ref,x,y){
  v.placements=v.placements.filter(t=>t.ref!==ref)
  v.placements.push({ref,x,y})
 }
 function panel(){
  el('Tabs').innerHTML=sections.map((t,i)=>'<button class="'+(page===i?'primary':'')+'">'+t+'</button>').join('')
  Array.from(el('Tabs').children).forEach((b,i)=>b.onclick=()=>{page=i;panel();review()})
  const fields=(...keys)=>'<div class="cbFields">'+keys.map(k=>field(k)).join('')+'</div>'
  let html=''
  if(page===0)html='<h3>Onboard MCU · 5 V</h3>'+fields('clock','cap')+field('serial','Serial link')+field('network','SPI expansion')+'<p>Interfaces use headers for external adapters. Check logic levels and shared programming pins.</p><button id="ibAllocate">Reassign motion pins</button><p>Respects fixed maps, reservations and locks. Updates this draft only.</p><div id="ibPorts"></div>'
  if(page===1)html='<h3>DC bus to 5 V</h3>'+field('regulator','Conversion')+fields('vin','maximum','drop','load','capacity','reserve',...(v.regulator==='Buck module'?['efficiency']:[]),'loss','busLimit')+'<p>Logic load includes peripherals. Combined DC demand uses the motor supply draw from Board studio. Verify example ratings against datasheets.</p>'
  if(page===2)html='<h3>Limit inputs</h3>'+field('input','Input stage')+(v.input==='Optocoupler'?fields('field','vf','resistor','wattage','ctr','ledMax','pull'):'<p>Dry contacts connect to logic ground.</p>'+field('pull'))+'<h3>Driver sockets</h3>'+assistTable(['Axis','Stage','Limit pin'],p.components.rows.map((a,i)=>['XYZAB'[i],a.part,design(p).map['XYZAB'[i]+'_LIMIT']]))+'<p>A4988 and DRV8825 use assumed 16-pin module sockets. External drives use signal headers.</p>'
  if(page===3)html='<h3>Board envelope</h3>'+fields('width','height','gap')+field('pitch','Field header pitch · mm')+'<label>Body<select id="ibPart"></select></label><div class="cbFields"><label>Left · mm<input type="number" step=".1" id="ibX"></label><label>Top · mm<input type="number" step=".1" id="ibY"></label></div><p id="ibBody"></p><button id="ibPack">Reset placement</button><p>Positions use the upper left of each assumed body. The dashed outline reserves 3 mm around the board edge.</p>'
  if(page===4){rbPanel(p,v,el('Fields'),panel,review);return}
  el('Fields').innerHTML=html
  box.querySelectorAll('[data-ibfield]').forEach(a=>a.oninput=()=>{
   const k=a.dataset.ibfield
   v[k]=ibOptions[k]?a.value:a.valueAsNumber
   if(['regulator','input'].includes(k))panel()
   review()
  })
  if(page===0)el('Allocate').onclick=()=>{
   try{p.ioMap=ibAllocate(p,v);review();el('Message').textContent='Motion pin assignments recalculated.'}
   catch(e){el('Message').textContent=e.message}
  }
  if(page===3){
   el('Pack').onclick=()=>{v.placements=[];review()}
   el('Part').onchange=e=>{selected=e.target.value;review()}
   for(const k of ['X','Y'])el(k).onchange=()=>{
    placement(selected,el('X').valueAsNumber,el('Y').valueAsNumber)
    review()
   }
  }
 }
 function review(){
  el('Message').textContent=''
  try{
   r=ibReview(p,v)
   if(!r.parts.some(t=>t.ref===selected))selected='U1'
   if(!r.nets.has(trace))trace=''
   const w=r.power,body=r.parts.find(t=>t.ref===selected)
   el('Net').replaceChildren(new Option('None',''),...[...r.nets].filter(([,pads])=>pads.length>1).map(([name])=>new Option(name,name)))
   el('Net').value=trace
   el('Size').textContent=v.width+' × '+v.height+' mm · '+r.parts.length+' parts · unrouted'
   el('Board').innerHTML=ibArt(r,selected,trace)
   const metric=(title,n,suffix)=>'<div>'+title+'<b>'+(n===null?'Unknown':fmt(n)+' '+suffix)+'</b></div>'
   el('Metrics').innerHTML=metric('5 V demand',w.required,'A')+metric('Regulator loss',w.loss,'W')+metric('Combined bus',w.total,'A')+
    (w.isolated?metric('LED per axis',w.led*1000,'mA')+metric('Series resistor',w.heat,'W')+metric('Min collector',w.sink*1000,'mA'):'')
   const b=w.relays
   if(b.rows.length){
    el('Metrics').innerHTML+=metric('Outputs at 5 V',b.amps*1000,'mA')+metric('Min gate voltage',b.gateV,'V')+metric('Gate peak per pin',b.peak,'mA')
   }
   el('RelayTable').innerHTML=page===4&&b.rows.length?assistTable(['Coil','Pin','Pad','MCU net','Coil V','FET mW'],b.rows.map(t=>['JK'+t.n,t.pin,t.pad??'—',t.net,fmt(t.coil),fmt(t.loss)])):''
   if(page===4&&b.rows.length){
    const t=b.rows.find(a=>[a.net,'COIL_'+a.n,'GATE_'+a.n].includes(trace))||b.rows[0]
    el('RelayTable').insertAdjacentHTML('beforeend','<div class="row" id="rbTraces"></div>'+rbDiagram(b,t))
    for(const a of b.rows){
     const button=document.createElement('button')
     button.textContent='Show K'+a.n;button.className=a===t?'primary':''
     button.onclick=()=>{trace='COIL_'+a.n;review()}
     $('#rbTraces').append(button)
    }
   }
   if(page===0)el('Ports').innerHTML=assistTable(['Interface','MCU pads'],ibPorts(p,v).map(t=>[t.value,t.pins.join(' · ')]))
   if(page===3){
    el('Part').replaceChildren(...r.parts.map(t=>new Option(t.ref+' · '+t.value,t.ref)))
    el('Part').value=selected
    el('Body').textContent=body.width+' × '+body.height+' mm · '+body.pads.length+' pads'
    el('X').value=body.x;el('Y').value=body.y
   }
   el('Results').innerHTML='<h3>'+r.errors.length+' conflicts · '+r.notes.length+' review notes</h3>'+r.errors.map(x=>'<p class="mbError">'+esc(x)+'</p>').join('')+'<ul>'+r.notes.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'
   el('Route').disabled=el('Use').disabled=!!r.errors.length;el('Zip').disabled=false
   el('Zip').textContent=r.errors.length?'Findings ZIP':'Study ZIP'
  }catch(e){
   el('Message').textContent=e.message;el('Results').textContent='Resolve invalid input before exporting.'
   el('Board').innerHTML=el('RelayTable').innerHTML=el('Metrics').innerHTML=''
   el('Route').disabled=el('Use').disabled=el('Zip').disabled=true
  }
 }
 el('Route').onclick=()=>safe(()=>fabStudio(p,r,next=>{
  Object.assign(v,next);panel();review()
 }))
 el('Close').onclick=close
 el('Net').onchange=e=>{trace=e.target.value;review()}
 const board=el('Board')
 function point(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(board.querySelector('svg').getScreenCTM().inverse())}
 board.onpointerdown=e=>{
  const g=e.target.closest('[data-ib]')
  if(!g||e.button!==0)return
  selected=g.dataset.ib
  const t=r.parts.find(a=>a.ref===selected),q=point(e)
  drag={dx:q.x-t.x,dy:q.y-t.y}
  board.setPointerCapture(e.pointerId)
  page=3;panel();review()
 }
 board.onpointermove=e=>{
  if(!drag)return
  const q=point(e)
  placement(selected,Math.min(v.width,Math.max(0,fmt(q.x-drag.dx))),Math.min(v.height,Math.max(0,fmt(q.y-drag.dy))))
  review()
 }
 board.onpointerup=board.onpointercancel=board.onlostpointercapture=()=>{drag=null}
 el('Zip').onclick=()=>safe(()=>download('Integrated-study.zip',engineeringZip(ibFiles(p,v)),'application/zip'))
 el('Use').onclick=()=>safe(()=>{
  if(ibReview(p,v).errors.length)throw Error('Resolve placement and interface conflicts.')
  p.boardStudio.integrated=ibClean(v)
  accept(validate(p));close()
 })
 panel();review();work.hidden=true;box.hidden=false
}
