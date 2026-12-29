// Offline design notes. No programmer transport or hardware access.
const freshScope='Engineering study only. No device writes, fuse changes or live tests. Pin links and unrouted footprints require independent electrical and mechanical review. Do not fabricate or connect.'
const freshPackages={
 [unoTarget]:'DIP-28','Nano Classic · ATmega328P':'DIP-28',PIC:'DIP-40',
 'Mega 2560':'TQFP-100',RP2040:'QFN-56','Pico W':'QFN-56',STM32:'LQFP-48',
 ESP32:'WROOM-32 module',Teensy:'Teensy 4.1 assembly'
}
const freshFields={
 load:['Peak load · mA',10000],capacity:['Supply limit · mA',10000],reserve:['Reserve · %',200],
 input:['Linear input · V',60],drop:['Dropout · V',20],thermal:['Loss budget · W',100],
 bypass:['Bypass each · nF',10000],bulk:['Bulk · µF',10000],pull:['Reset pull-up · kΩ',1000],
 cl:['Crystal load · pF',100],stray:['Stray · pF',100],railRead:['Observed rail · V',60],freqRead:['Observed clock · MHz',1000],tol:['Review tolerance · %',20]
}
function freshKey(p){
 return ebCRC(new TextEncoder().encode(JSON.stringify([p.id,p.board,p.axes,p.ioMap,p.revision,p.firmware,p.controller,p.carrier,p.fwScript?.targets,p.embedded?.board,p.sequenceCore?.board])))
}
function freshDefault(p){
 const [probes,mhz]=boardPaths[p.board],voltage=String(platforms[p.board][1])
 const module=['ESP32','Teensy'].includes(p.board)
 const plan={...blankPlan(),form:module?'Assembled board':'Fresh chip',probe:probeChoices[probes[0]],rail:'External regulated supply',
  source:module?'Board or module clock':'Crystal',reset:module?'Onboard reset circuit':'External reset network',voltage,reference:voltage,clock:String(mhz||''),expected:String(mhz||'')}
 return {key:freshKey(p),plan:p.preparation?.plan?cleanPlan(p.preparation.plan):plan,
  ...Object.fromEntries(Object.keys(freshFields).map(k=>[k,null])),reserve:p.carrier?.margin??20,load:p.carrier?.logic?fmt(p.carrier.logic*1000):null,
  capacity:p.carrier?.logicLimit?fmt(p.carrier.logicLimit*1000):null,bypass:100,bulk:10,pull:10,tol:2}
}
function freshClean(v){
 if(typeof v?.key!=='string'||!/^[a-f0-9]{8}$/.test(v.key))throw Error('Invalid chip study')
 const out={key:v.key,plan:cleanPlan(v.plan)}
 for(const [k,[label,max]] of Object.entries(freshFields)){
  const n=v[k]
  if(n!==null&&(!Number.isFinite(n)||n>max||n<0||!n&&!['reserve','stray','drop'].includes(k)))throw Error('Check '+label+' · maximum '+max)
  out[k]=n
 }
 if(v.start!==undefined)out.start=firstClean(v.start)
 return out
}
function freshPins(p,d){
 const pkg=freshPackages[p.board],avr=pkg==='DIP-28',pic=pkg==='DIP-40'
 const pins=avr?'RESET D0 D1 D2 D3 D4 VCC GND XTAL1 XTAL2 D5 D6 D7 D8 D9 D10 D11 D12 D13 VCC AREF GND A0 A1 A2 A3 A4 A5':
  pic?'MCLR RA0 RA1 RA2 RA3 RA4 RA5 RE0 RE1 RE2 VCC GND XTAL1 XTAL2 RC0 RC1 RC2 RC3 RD0 RD1 RD2 RD3 RC4 RC5 RC6 RC7 RD4 RD5 RD6 RD7 GND VCC RB0 RB1 RB2 RB3 RB4 RB5 RB6 RB7':p.board==='STM32'?'VBAT PC13 PC14 PC15 PD0 PD1 NRST VSSA VDDA PA0 PA1 PA2 PA3 PA4 PA5 PA6 PA7 PB0 PB1 PB2 PB10 PB11 VSS VDD PB12 PB13 PB14 PB15 PA8 PA9 PA10 PA11 PA12 PA13 VSS VDD PA14 PA15 PB3 PB4 PB5 PB6 PB7 BOOT0 PB8 PB9 VSS VDD':''
 const shared=avr?{D11:'MOSI',D12:'MISO',D13:'SCK'}:pic?{RB6:'PGC',RB7:'PGD'}:p.board==='STM32'?{PA13:'SWDIO',PA14:'SWCLK',NRST:'Reset'}:{}
 const labels=pins?pins.split(' '):Object.values(d.map)
 return labels.map((pin,i)=>{
  const signal=d.keys.find(k=>d.map[k]===pin)||''
  const pad=avr?('PC6 PD0 PD1 PD2 PD3 PD4 VCC GND PB6 PB7 PD5 PD6 PD7 PB0 PB1 PB2 PB3 PB4 PB5 AVCC AREF GND PC0 PC1 PC2 PC3 PC4 PC5').split(' ')[i]:pin
  return {number:pins?i+1:null,pin,pad,signal,probe:shared[pin]||'',net:signal?pin+'_'+signal:pin}
 })
}
function freshReview(p,raw){
 const v=freshClean(raw),q=v.plan
 if(v.key!==freshKey(p))throw Error('Project changed. Reload the chip study and recheck measurements.')
 const d=checkedDesign(p),pins=freshPins(p,d),test=programmingPlan(p,q),issues=[...test.issues]
 const dip=freshPackages[p.board].startsWith('DIP-'),bare=q.form==='Fresh chip',linear=q.rail==='Onboard regulator'
 if(dip&&bare&&q.probe!==probeChoices[p.board==='PIC'?5:0])issues.push('Check the programming interface against the draft J2 pin list.')
 if(!pins[0].number)issues.push('Only logical signals are available. Verify package numbering separately.')
 if(p.board==='Pico W'&&bare)issues.push('Bare RP2040 excludes the Pico W radio and external flash design.')
 if(p.preparation?.target&&p.preparation.target!==p.board)issues.push('Chip setup targets a different board.')
 if(p.fwScript&&!p.fwScript.targets.includes(p.board))issues.push('Firmware program excludes this target.')
 if(p.embedded&&p.embedded.board!==p.board)issues.push('Embedded build targets a different device. Reload its profile.')
 if(p.sequenceCore&&p.sequenceCore.board!==p.board)issues.push('Sequence firmware targets another board.')
 if(p.preparation?.identity){
  const id=p.preparation.identity.trim().toUpperCase(),signature=chipProfiles[p.board][2]
  if(signature?id.replace(/^0X/,'').replace(/[\s:-]/g,'')!==signature:id!==chipProfiles[p.board][0].toUpperCase())issues.push('Chip setup identity differs from the selected device.')
 }
 if(p.boardStudio)issues.push(...mbInspect(p).errors)
 if(bare&&q.reset!=='External reset network')issues.push('Review the external reset circuit for a blank device.')
 if(bare&&q.reset==='External reset network'&&!v.pull)issues.push('Enter the proposed reset pull-up.')
 for(const a of pins)if(a.signal&&a.probe&&q.probe==='AVR ISP')issues.push(a.pin+' shares '+a.signal+' with '+a.probe+'. Review isolation during programming.')
 if(p.carrier?.logic&&v.load!==fmt(p.carrier.logic*1000))issues.push('Peak current differs from the carrier logic budget. Check the load scope.')
 if(p.carrier?.logicLimit&&v.capacity!==fmt(p.carrier.logicLimit*1000))issues.push('Capacity differs from the carrier logic supply.')
 const required=v.load&&v.reserve!==null?v.load*(1+v.reserve/100):null
 if(!required||!v.capacity)issues.push('Enter peak load, supply capacity and reserve.')
 else if(required>v.capacity+1e-8)issues.push('Peak demand plus reserve exceeds the supply rating.')
 const volts=platforms[p.board][1]
 let loss=null,cap=null
 if(linear){
  if(!v.input||v.drop===null||!v.thermal)issues.push('Enter input, dropout and loss budget for the linear regulator estimate.')
  if(v.input&&v.drop!==null&&v.input<volts+v.drop)issues.push('Insufficient regulator headroom.')
  if(required&&v.input>=volts){
   loss=(v.input-volts)*required/1000
   if(v.thermal&&loss>v.thermal)issues.push('Estimated regulator dissipation exceeds the entered loss budget.')
  }
 }
 if(!v.bypass||!v.bulk)issues.push('Review local bypass and bulk capacitance.')
 if(q.source==='Crystal'){
  if(!v.cl||v.stray===null||v.cl<=v.stray)issues.push('Crystal load must exceed stray capacitance. Check the oscillator datasheet.')
  else cap=2*(v.cl-v.stray)
 }
 const readings=[['Rail',volts,v.railRead],['Clock',Number(q.clock)||null,v.freqRead]].map(([name,target,value])=>{
  const error=target&&value?100*(value-target)/target:null
  const state=error===null||!v.tol?'Unreviewed':Math.abs(error)>v.tol+1e-9?'Outside tolerance':'Within entered tolerance'
  if(state!=='Within entered tolerance')issues.push(name+' · '+state)
  return [name,target,value,error===null?'':fmt(error),state]
 })
 const cad=dip&&bare&&q.rail==='External regulated supply'&&q.reset==='External reset network'&&q.source==='Crystal'&&Number(q.voltage)===volts&&/^\d+(?:\.\d+)?$/.test(q.clock)&&Number(q.clock)>0&&Number(q.clock)<=1000&&v.pull&&v.bypass&&v.bulk
 const start=v.start?firstAudit(p,v,v.start):null
 if(start)issues.push(...start.issues)
 return {v,pins,required,loss,cap,readings,start,issues:[...new Set(issues)],cad:!!cad,pkg:freshPackages[p.board],part:chipProfiles[p.board][0]}
}
function freshCad(p,r,preview=false){
 const {pins,v}=r,headers=[],files={}
 const avr=pins.length===28
 const add=(ref,value,nets,x,y,sx,sy)=>headers.push({ref,value,nets,x,y,sx,sy,footprint:'Omega:'+ref})
 const net=pin=>pins.find(a=>a.pin===pin).net
 const reset=avr?'RESET':'MCLR'
 add('U1',r.part,pins.map(a=>a.net),45,30,25.4,30.48)
 add('J1','Carrier link',checkedDesign(p).headers[0].nets,20,avr?30:40,96.52,30.48)
 add('J2',avr?'ISP signals':'ICSP signals',avr?[reset,net('D11'),net('D12'),net('D13'),'VCC','GND']:[reset,'VCC','GND','RB7','RB6'],92,30,96.52,99.06)
 add('J3','Regulated input',['VCC','GND'],92,65,96.52,139.7)
 add('R1',v.pull+' kOhm',[reset,'VCC'],35,30,165.1,30.48)
 add('C1',v.bypass+' nF',['VCC','GND'],40,avr?45.24:55.4,165.1,55.88)
 add('C2',v.bypass+' nF',['VCC','GND'],avr?57.62:65.24,50.32,165.1,81.28)
 add('C3',v.bulk+' uF',['VCC','GND'],83,65,165.1,106.68)
 add('Y1',Number(v.plan.clock)+' MHz',['XTAL1','XTAL2'],39,avr?50.32:60.48,223.52,30.48)
 for(const i of [1,2])add('C'+(3+i),r.cap?fmt(r.cap)+' pF':'Load TBD',['XTAL'+i,'GND'],34,(avr?49:59)+(i-1)*6,223.52,30.48+i*25.4)
 const all=headers.flatMap(h=>h.nets)
 const unused=new Set(all.filter(n=>all.indexOf(n)===all.lastIndexOf(n)))
 headers[0].unused=unused
 const nets=[...new Set(all.filter(n=>!unused.has(n)))]
 const pads=motherPads(headers)
 const route=motherRoute(pads,nets)
 const model={route,pads,nets,audit:motherAudit(pads,nets,route,r)}
 if(preview)return model
 Object.assign(files,motherReports(model))
 const bind=n=>'(net '+(nets.indexOf(n)+1)+' "/'+n+'")'
 function footprint(h,lib){
  const refY=['Y1','C5'].includes(h.ref)?5.08:-2.54
  const local=pads.filter(a=>a.ref.startsWith(h.ref+'.'))
  const shapes=h.nets.map((n,i)=>{
   const {dx:x,dy:y}=local[i]
   return '(pad "'+(i+1)+'" thru_hole '+(i?'circle':'rect')+' (at '+x+' '+y+') (size 1.8 1.8) (drill 0.9) (layers "*.Cu" "*.Mask") '+(lib||unused.has(n)?'':bind(n))+')'
  })
  return ['(footprint "'+(lib?h.ref:h.footprint)+'" '+(lib?'(version 20240108) (generator "Omega")':'')+' (layer "F.Cu")',lib?'':'(at '+h.x+' '+h.y+')','(attr through_hole)',
   '(fp_text reference "'+(lib?'REF**':h.ref)+'" (at 0 '+refY+') (layer "F.SilkS") (effects (font (size 1 1))))',
   '(fp_text value "'+h.value+'" (at 0 -5) (layer "F.SilkS") hide (effects (font (size 1 1))))',...shapes,')'].join('\n')
 }
 for(const h of headers)files['Omega.pretty/'+h.ref+'.kicad_mod']=footprint(h,true)
 files['Motherboard.kicad_pcb']=['(kicad_pcb (version 20240108) (generator "Omega") (general (thickness 1.6)) (paper "A4")',
  '(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user "b.silkscreen") (37 "F.SilkS" user "f.silkscreen") (44 "Edge.Cuts" user)) (setup (pad_to_mask_clearance 0))',
  ...nets.map(bind),...headers.map(h=>footprint(h,false)),'(gr_rect (start 10 20) (end 105 90) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts")))'].join('\n')
 files['Trial.kicad_pcb']=files['Motherboard.kicad_pcb'].slice(0,-1)+motherCopper(route)+')'
 files['Trial.kicad_pro']='{}'
 files['Routing.json']=JSON.stringify(route)
 files['Motherboard.kicad_sch']=omegaSchematic({headers},false)
 files['Omega.kicad_sym']=omegaSchematic({headers},true)
 files['Motherboard.kicad_pro']='{}'
 files['fp-lib-table']='(fp_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.pretty")(options "")(descr "Study")) )'
 files['sym-lib-table']='(sym_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.kicad_sym")(options "")(descr "Study")) )'
 files['Components.csv']=csvTable([['Ref','Study value','Pin order'],...headers.map(h=>[h.ref,h.value,h.nets.join(' / ')])])
 return files
}
const freshCadNote='KiCad requires a fresh DIP-28 or DIP-40 target, external regulated profile supply, crystal frequency, external reset pull-up and bypass values. All footprints are placeholders. Motherboard is unrouted. Trial contains proposed tracks. Manufacturing remains blocked. J2 is a signal list with custom order. Check package, reset, programming isolation, oscillator, protection and analog pins independently.'
function freshFiles(p,v,files={}){
 const r=freshReview(p,v)
 return {...(r.start?firstFiles(p,r,files):{}),...(r.pins[0].number?{'Package.svg':freshDiagram(r)}:{}),...(r.cad?freshCad(p,r):{}),'Study.json':JSON.stringify(r,null,2),
 'Pins.csv':csvTable([['Physical pin','Pad','Label','Signal','Programmer','Net'],...r.pins.map(a=>[a.number??'',a.pad,a.pin,a.signal,a.probe,a.net])]),
 'Measurements.csv':csvTable([['Reading','Target','Observed','Error %','Status'],...r.readings.map(row=>row.map(x=>x??''))]),
 'Readme.txt':[freshScope,freshCadNote,r.part+' · '+r.pkg,'Open findings',...r.issues].join('\r\n')}
}
function freshView(){
 return `<div class="spread"><h2>Fresh chip · ${esc(chipProfiles[job.board][0])}</h2><div class="row">
 <button id="fcStart">First start</button><button id="fcReload">Reload project</button><button id="fcZip">Chip ZIP</button>
 <button id="fcSave" class="primary">Apply study</button><button id="fcTransfer">Apply and open chip setup</button></div></div>
 <p>${freshScope}</p><div class="mbGrid"><div class="panel"><div class="row" id="fcSteps"></div><div id="fcInputs"></div></div>
 <div><div class="panel"><h3 id="fcTitle"></h3><div id="fcStats"></div><div id="fcAlert" role="status"></div></div>
 <div id="fcRouting"></div><div class="panel"><h3>Package and signals</h3><div id="fcPins"></div><p>${freshCadNote}</p></div></div></div>`
}
function startFresh(){
 const p=job,el=k=>$('#fc'+k)
 let v=p.fresh?freshClean(p.fresh):freshDefault(p),step=0
 const groups=[['Target',['form','probe','rail','reset','voltage','reference']],['Clock',['source','clock','expected','cl','stray','pull']],['Power',['load','capacity','reserve','input','drop','thermal','bypass','bulk']],['Bench',['railRead','freqRead','tol']]]
 const hints=['Choose the controller in Board studio first. Defaults describe the intended application profile. Check the actual blank chip clock and boot state separately.',
 'Equal crystal capacitors use twice the difference between load and stray capacitance. Verify oscillator drive, series resistance and startup separately.',
 'Use total peak current. Onboard regulator mode estimates linear loss at the reserved load. Omit regulator fields for external supplies. Bypass and bulk values are examples.',
 'Enter observations from independent records. The clock reading must use the same reference point as the selected source. Tolerance is a screening preference. Applying to chip setup replaces its plan and resets its review stages.']
 const table=(head,rows)=>'<div class="cabTable"><table><thead><tr>'+head.map(a=>'<th>'+a+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(a=>'<td>'+esc(a??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 function review(){
  const buttons=['Start','Zip','Save','Transfer']
  buttons.forEach(k=>el(k).disabled=true)
  for(const k of ['Stats','Title','Pins','Routing'])el(k).textContent=''
  try{
   const r=freshReview(p,v)
   el('Title').textContent=r.pkg+' · '+(r.cad?'KiCad layout and routing trial':'Worksheet only')+' · '+r.issues.length+' findings'
   const metric=(x,u)=>x===null?'—':fmt(x)+' '+u
   el('Stats').innerHTML='<p>Demand with reserve · '+metric(r.required,'mA')+' &nbsp; Linear loss · '+metric(r.loss,'W')+' &nbsp; Crystal capacitor each · '+metric(r.cap,'pF')+'</p>'+
    table(['Reading','Target','Observed','Error %','Assessment'],r.readings)+(r.start?'<p>First start · '+esc(r.start.x.unit||'Unit missing')+' · '+esc(r.start.x.build||'Build missing')+' · Reload memory evidence for comparison.</p>':'')
   el('Pins').innerHTML=(r.pins[0].number?freshDiagram(r):'')+table(['Pin','Pad','Label','Assignment','Programming'],r.pins.map(a=>[a.number,a.pad,a.pin,a.signal,a.probe]))
   if(r.cad){
    el('Routing').innerHTML='<div class="panel"><button class="primary" id="fcRun">Route motherboard</button><div id="fcTrial"></div></div>'
    el('Run').onclick=()=>safe(()=>motherPanel(freshCad(p,r,true),el('Trial'),table))
   }
   el('Alert').innerHTML=r.issues.map(x=>'<p class="mbError">'+esc(x)+'</p>').join('')
   buttons.forEach(k=>el(k).disabled=false)
  }catch(e){el('Alert').textContent=e.message}
 }
 function render(){
  el('Steps').innerHTML=groups.map(([name],i)=>'<button class="'+(i===step?'primary':'')+'">'+name+'</button>').join('')
  Array.from(el('Steps').children).forEach((b,i)=>b.onclick=()=>{step=i;render()})
  const fields=groups[step][1]
  el('Inputs').innerHTML=fields.map(k=>{
   const choices=planOptions[k],title=planLabels[k]||freshFields[k][0]
   return '<label>'+title+(choices?'<select id="fc_'+k+'"><option value="">Choose</option>'+choices.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select>':'<input type="number" step="any" id="fc_'+k+'">')+'</label>'
  }).join('')+'<p>'+hints[step]+'</p>'
  for(const k of fields){
   const field=el('_'+k),obj=planLabels[k]?v.plan:v
   field.value=obj[k]??''
   field.oninput=()=>{
    if(v.start&&obj===v.plan)delete v.start
    obj[k]=obj===v.plan?field.value:field.value===''&&!field.validity.badInput?null:field.valueAsNumber
    if(['form','source','clock','rail','voltage','reset','cl','stray','bypass','bulk','pull','input','load','drop'].includes(k)){v.railRead=null;v.freqRead=null}
    review()
   }
  }
  review()
 }
 el('Start').onclick=()=>safe(()=>firstPanel(p,v,next=>{v=next;apply(false)}))
 el('Reload').onclick=()=>{v=freshDefault(p);step=0;render()}
 el('Zip').onclick=()=>safe(()=>download('Chip-study.zip',engineeringZip(freshFiles(p,v)),'application/zip'))
 function apply(transfer){
  freshReview(p,v)
  const next=validate({...p,fresh:v})
  if(transfer){
   if(p.preparation&&(p.preparation.done||p.preparation.plan)&&!confirm('Replace the chip setup plan and reset its review stages?'))return
   next.preparation=cleanPrep({...p.preparation||blankPrep(),plan:v.plan,key:'',done:0})
   tab=16
  }
  job=next;markDirty();editor();toast('Chip study applied. Save the project.')
 }
 el('Save').onclick=()=>safe(()=>apply(false))
 el('Transfer').onclick=()=>safe(()=>apply(true))
 render()
}
function freshDiagram(r){
 if(r.pkg==='LQFP-48')return motherQuad(r)
 const half=r.pins.length/2,height=half*21+50
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 ${height}" style="width:100%;max-height:460px" role="img" aria-label="Top view of ${r.pkg}" font-family="Arial,sans-serif" font-size="13">
 <rect width="620" height="${height}" rx="9" fill="#f2f6fa"/>
 <rect x="232" y="14" width="156" height="${height-28}" rx="7" fill="#13324a"/>
 <path d="M297 14 a13 13 0 0 0 26 0" fill="#f2f6fa"/>
 <circle cx="250" cy="33" r="4" fill="#ffcf7b"/>
 <g fill="white" text-anchor="middle"><text x="310" y="${height/2-4}" font-size="16">${r.part}</text>
 <text x="310" y="${height/2+17}">${r.pkg} · Top</text></g>
 ${r.pins.map((a,i)=>{
  const left=i<half,y=32+21*(left?i:r.pins.length-i-1)
  const color=a.probe?'#a64a0b':a.signal?'#006f67':'#415771'
  return `<rect x="${left?202:388}" y="${y-9}" width="30" height="17" rx="3" fill="${color}"/>
  <text fill="white" text-anchor="middle" x="${left?217:403}" y="${y+4}">${a.number}</text>
  <text fill="${color}" x="${left?194:426}" text-anchor="${left?'end':'start'}" y="${y+4}">${[a.pad,a.pin===a.pad?'':a.pin,a.signal,a.probe].filter(Boolean).join(' · ')}</text>`
 }).join('')}</svg>`
}
