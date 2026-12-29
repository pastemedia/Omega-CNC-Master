// Linked carrier studies share one connector map with the firmware review.
// The generic footprints represent signal connectors, not populated driver circuitry.
function bxDraft(p,board){
 const same=p.board===board
 const q=mbDraft(mvProject(p,board))
 if(!same||!p.ioMap?.length)q.ioMap=mbAllocate(q)
 if(!same||!p.carrier)q.carrier=mbArrange(q)
 const source=p.sequenceCore?.board===p.board?p.sequenceCore:null
 q.sequenceCore=source?scClean(same?source:{...source,...scBase(board),period:source.period,repeat:source.repeat,watch:source.watch,stable:source.stable}):genTemplate(q)
 q.embedded={...(same&&p.embedded?.board===board?p.embedded:ebDefault(q)),studio:true}
 delete q.embedded.elf
 return q
}
function bxContacts(d){
 const root=d.headers[0]
 return d.headers.slice(1).flatMap((h,i)=>h.nets.map((net,j)=>{
  const k=root.nets.indexOf(net)
  if(k<0)throw Error('Missing harness connection for '+net)
  const role=h.roles[j],axis=d.axes[i]
  const signal=['ENABLE','GND'].includes(role)?role:axis+'_'+role
  const pin=signal==='GND'?'GND':d.map[signal]
  if(net!==(signal==='GND'?'GND':pin+'_'+signal))throw Error('Signal map differs at '+h.ref+'.'+(j+1))
  return {axis,signal,role,pin,net,ref:h.ref,pad:j+1,root:k+1,from:carrierPad(root,k),to:carrierPad(h,j)}
 }))
}
function bxReview(raw){
 const p=validate(raw),d=design(p),r=mbInspect(p),errors=r.errors.slice()
 const contacts=bxContacts(d)
 let recipe=null,components=null
 if(!errors.length){
  components=componentReview(p,p.components)
  const s=p.boardStudio
  if(s.logic!==null&&s.logic!==d.volts)errors.push('Logic supply does not match '+d.volts+' V.')
  if(s.high!==null&&(s.high>d.volts||s.threshold!==null&&s.high<=s.threshold))errors.push('Check the guaranteed logic high and driver threshold.')
  for(const rail of r.power)if(rail.status==='Over budget')errors.push(rail.rail+' supply exceeds the entered current budget.')
  if(r.enable.total>r.enable.limit)errors.push(r.enable.issue)
  for(const row of components.rows)for(const issue of row.findings)errors.push(row.axis+' · '+issue)
  if(!p.components.width||!p.components.supply)errors.push('Enter motor supply and STEP high time.')
  if(p.controller.startsWith('GRBL')&&(!Number.isInteger(p.components.width)||p.components.width<3||p.components.width>255))errors.push('GRBL pulse width requires 3–255 whole microseconds.')
  if(!errors.length)try{recipe=ebRecipe(p,p.embedded)}catch(e){errors.push(e.message)}
 }
 const warnings=r.warnings.filter(x=>!errors.includes(x))
 return {p,d,r,contacts,errors:[...new Set(errors)],warnings,recipe,components}
}
function bxSwap(p,key,pin){
 const keys=signals(p),index=keys.indexOf(key),other=p.ioMap.indexOf(pin)
 if(rbPins(p).includes(pin))throw Error(pin+' is assigned to a relay output.')
 if(index<0||!platforms[p.board][2].includes(pin))throw Error('Select a valid pin and signal.')
 const map=p.ioMap.slice()
 if(other!==-1)map[other]=map[index]
 map[index]=pin
 for(const i of new Set([index,other]))if(i>=0){
  if(!mbAllowed(p,keys[i],map[i])||p.boardStudio.reserved.includes(map[i])||
     p.boardStudio.locks.some(l=>l.signal===keys[i]&&l.pin!==map[i]))throw Error('Cannot move '+keys[i]+'. Review locks, fixed pins, reservations and pin direction.')
 }
 return map
}
function bxBoardFiles(p){
 const files=mbFiles(p),original=files['Carrier.kicad_sch']
 // Link placed connector instances to root-sheet schematic UUIDs in both projects.
 for(const name of ['Carrier','Study']){
  const schematic=original.replaceAll('(project "OmegaCarrier"', '(project "'+name+'"')
  const ids=new Map(Array.from(schematic.matchAll(/\(symbol \(lib_id "Omega:(J\d+)"\)[^\n]*?\(uuid ([0-9a-f-]+)\)/g),m=>[m[1],m[2]]))
  if(ids.size!==p.axes+1)throw Error('Missing schematic connector identifiers.')
  files[name+'.kicad_sch']=schematic
  let hole=0
  const layout=files[name+'.kicad_pcb'].replaceAll('(attr exclude_from_pos_files exclude_from_bom)',()=>
   '(attr board_only exclude_from_pos_files exclude_from_bom) (fp_text reference "H'+(++hole)+'" (at 0 -3) (layer "F.SilkS") hide (effects (font (size 1 1))))')
  files[name+'.kicad_pcb']=layout.replace(/\(fp_text reference "(J\d+)"/g,(token,ref)=>{
   if(!ids.has(ref))throw Error('No matching symbol for '+ref)
   return '(path "/'+ids.get(ref)+'") (sheetname "") (sheetfile "'+name+'.kicad_sch") '+token
  })
 }
 return files
}
function bxFiles(raw){
 const {p,d,r,contacts,errors,warnings,recipe,components}=bxReview(raw)
 if(errors.length)throw Error(errors[0])
 const out={},header=['/* Offline connector map. No GPIO operations. */','#pragma once',
  '#define OMEGA_LOGIC_MV '+Math.round(d.volts*1000)+'u','#define OMEGA_STEP_NS '+Math.round(p.components.width*1000)+'u']
 for(const key of d.keys)header.push('#if !defined(OMEGA_PIN_'+key+') || OMEGA_PIN_'+key+' != '+d.pool.indexOf(d.map[key])+'u','#error "Mismatched '+key+' pin"','#endif')
 for(const [i,row] of components.rows.entries()){
  const prefix='OMEGA_'+row.axis+'_'
  header.push('#define '+prefix+'DRIVER "'+row.driver+'"','#define '+prefix+'LIMIT_ACTIVE_HIGH '+Number(row.active==='High')+'u')
  for(const c of contacts.filter(c=>c.axis===row.axis))header.push('#define '+prefix+c.role+'_PAD '+c.pad+'u')
 }
 const board=bxBoardFiles(p)
 for(const [name,data] of Object.entries(board))out['Board/'+name]=data
 if(p.boardStudio.fieldLoop)for(const [name,data] of Object.entries(flFiles(p,p.boardStudio.fieldLoop)))out['Electrical/'+name]=data
 const fw=ebFiles(p,p.embedded)
 for(const [name,data] of Object.entries(fw))out['Firmware/'+name]=data
 out['Firmware/Carrier.h']=header.join('\n')+'\n'
 out['Firmware/Verify.c']='#include "Replay.c"\n#include "Carrier.h"\n'
 out['Machine.ocnc']=JSON.stringify({version:7,project:p},null,2)
 out['Wiring.svg']=wiringSVG(p)
 out['Harness.csv']=csvTable([['Axis','Signal','MCU pin','Harness','Connector','Net','From X mm','From Y mm','To X mm','To Y mm'],...contacts.map(c=>[c.axis,c.signal,c.pin,'J1.'+c.root,c.ref+'.'+c.pad,c.net,...[...c.from,...c.to].map(n=>fmt(n-5))])])
 out['Electrical.json']=JSON.stringify({sourceID:recipe.key,components,power:r.power,enable:r.enable,warnings},null,2)
 out['Start here.txt']=[p.board+' · '+r.part+' · '+recipe.key,bldScope,
 'Signal carrier only. The MCU, drivers, power circuitry and sensor interfaces are external. Do not fabricate or connect.',
 'Open Board/Carrier.kicad_pro for placement or Board/Study.kicad_pro for the routing trial. Check ERC, DRC, open connections, pin numbering, footprints and clearances independently.',
 ...(p.boardStudio.filterBoard?['Review Board/Limit board/Review.txt before opening the separate passive input study.']:[]),
 'Harness coordinates measure pad centers from the top-left board corner. ENABLE and GND are shared.',
 'In Firmware compile gcc -std=c99 -Wall -Werror Verify.c -o verify and run the desktop replay. Carrier.h checks controller pin indices against the generated source. Sequence requests remain virtual.',
 ...warnings].join('\n')
 return out
}
function bxStudio(base,accept){
 const el=k=>document.getElementById('bx'+k)
 const opts=rows=>rows.map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('')
 const choices=list=>opts(list.map(x=>[x,x]))
 const number=(k,name)=>'<label>'+name+'<input type="number" step="any" min="0" id="bx'+k+'"></label>'
 const field=(k,name,options)=>'<label>'+name+'<select id="bx'+k+'">'+options+'</select></label>'
 const start=mvBoards.includes(base.board)?base.board:'Mega 2560'
 const drafts=new Map()
 let q=bxDraft(base,start),axis=0,role='STEP',header=1,drag=null,review=null
 show('Motherboard designer',`<section id="bxHome">
 <div class="spread"><div><strong>${esc(base.id)} · ${base.axes} axes</strong><p>External driver and sensor study · No power routing or machine control. Do not fabricate or connect.</p></div>
 <div class="row"><button id="lfToggle">Limit board</button><button id="flToggle">Electrical study</button><button id="bxAuto">Auto assign pins</button><button id="bxApply">Use design</button><button class="primary" id="bxZip">KiCad + firmware ZIP</button></div></div>
 <div id="lfPanel" hidden></div><div id="flPanel" hidden></div><div class="bxGrid"><div>
 ${field('Board','Processor and board',opts(mvBoards.map(b=>[b,chipProfiles[b][0]+' · '+b])))}
 <div class="spread"><h3>Signal carrier</h3><div class="row"><button id="bxArrange">Arrange</button><button id="bxRotate">Rotate</button></div></div>
 <div id="bxCanvas"></div><div id="bxPath"></div>
 <p>Drag a header to move it. Select a signal to highlight every matching connection. Lines show logical connections only.</p>
 <div id="bxSignals"></div><p id="bxMessage" role="status"></p></div>
 <div><h3>Connector and MCU pins</h3>
 <div class="bxFields">
 ${field('Axis','Channel','')}${field('Role','Signal',choices(carrierSignals))}
 ${field('Pin','MCU pin','')}${field('Pad','Axis contact',opts(carrierSignals.map((_,i)=>[i,i+1])))}
 ${field('Header','Placement','')}${field('Pattern','Footprint',opts(carrierLibrary.map((h,i)=>[i,h.pitch+' mm · '+h.name])))}
 ${number('X','Pad 1 X · mm')}${number('Y','Pad 1 Y · mm')}</div>
 <label class="bxLock"><input type="checkbox" id="bxLock">Keep MCU pin during auto assignment</label>
 <h3>Drive and limit input</h3><div class="bxFields">
 ${field('Drive','Driver',choices(Object.keys(driverParts)))}${field('Sensor','Sensor',choices(limitParts))}
 ${field('Input','Interface',choices(inputParts))}${number('Peak','MCU peak · V')}
 ${number('Min','Drive min · V')}${number('Max','Drive max · V')}${number('Timing','Min pulse · µs')}
 ${number('Supply','Motor supply · V')}${number('Pulse','STEP high · µs')}</div>
 <details><summary>Power and logic margins</summary><div class="bxFields">
 ${number('Logic','Logic rail · V')}${number('High','Output high · V')}${number('Threshold','Driver threshold · V')}${number('Margin','Reserve · %')}
 ${number('LogicA','Logic load · A')}${number('LogicLimit','Available · A')}${number('Motor','Motor load · A')}${number('MotorLimit','Available · A')}
 ${number('Enable','ENABLE per drive · mA')}${number('Budget','MCU limit · mA')}</div></details></div>
 <div><h3>Design review</h3><div id="bxResult" role="status"></div><div id="bxPower"></div><div id="bxFindings"></div>
 <p>Changing a pin or contact swaps its current assignment. Alternative boards are separate studies with example wiring. Use the exported project to review them.</p>
 <p>Use design updates the current board and analysis firmware profile. Recompile after applying. Existing compiled output is cleared.</p></div></div></section>`)
 const refreshFilter=lbFilterEditor(()=>q,inspect)
 const refreshLoop=flEditor(()=>q,inspect)
 const notify=msg=>el('Message').textContent=msg
 const slot=()=>header?(q.ports.length?q.ports[header-1]+1:header):0
 const part=()=>q.carrier.parts[slot()]
 const row=()=>q.components.rows[axis]
 const key=()=>['ENABLE','GND'].includes(role)?role:'XYZAB'[axis]+'_'+role
 function paint(d,contacts){
  const active=contacts.filter(c=>c.signal===key())
  const paths=contacts.map(c=>{
   const on=c.signal===key()
   return '<line x1="'+c.from[0]+'" y1="'+c.from[1]+'" x2="'+c.to[0]+'" y2="'+c.to[1]+'" stroke="'+(on?'#ffc463':'#79acaa')+'" opacity="'+(on?1:.35)+'" stroke-width="'+(on?.55:.17)+'"/>'
  })
  const dots=active.flatMap(c=>[c.from,c.to]).map(a=>'<circle cx="'+a[0]+'" cy="'+a[1]+'" r="1.2" stroke="#ffcb72" stroke-width=".4" fill="#ffa937"/>')
  el('Canvas').innerHTML=carrierDrawing(d,header).replace('</svg>','<g pointer-events="none">'+paths.join('')+dots.join('')+'</g></svg>')
  el('Path').textContent=active[0].pin+' · J1.'+active[0].root+' → '+active.map(c=>c.ref+'.'+c.pad).join(', ')+' · '+key()
  el('Signals').replaceChildren(...contacts.filter(c=>c.axis===d.axes[axis]).map(c=>{
   const b=document.createElement('button')
   b.setAttribute('aria-pressed',role===c.role)
   b.innerHTML='<small>'+c.ref+'.'+c.pad+'</small><strong>'+c.role+'</strong>'+esc(c.pin)
   b.onclick=()=>{role=c.role;header=axis+1;load()}
   return b
  }))
 }
 function inspect(){
  refreshFilter()
  refreshLoop()
  review=null
  try{
   const d=design(q)
   paint(d,bxContacts(d))
   review=bxReview(q)
   const {recipe,r,errors,warnings}=review
   el('Result').className=errors.length?'bad':''
   el('Result').textContent=errors.length?errors.length+' blocking issues':r.part+' · '+recipe.key+' · '+d.keys.length+' signals · '+warnings.length+' notes'
   el('Power').innerHTML=r.power.map(a=>'<p><strong>'+a.rail+'</strong> · '+(a.required===null?'Load unknown':fmt(a.required)+' A required')+' · '+a.status+'</p>').join('')
   if(r.enable.total!=null)el('Power').innerHTML+='<p><strong>ENABLE</strong> · '+r.enable.total+' of '+r.enable.limit+' mA</p>'
   const loop=q.boardStudio.fieldLoop?flReview(q,q.boardStudio.fieldLoop):null
   el('Findings').innerHTML=(loop?'<p>Electrical study · '+loop.issues.length+' findings · Hold for engineering review.</p>':'')+errors.map(x=>'<p class="bad">'+esc(x)+'</p>').join('')+'<details open><summary>Review notes</summary><ul>'+warnings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></details>'
  }catch(e){
   el('Canvas').replaceChildren();el('Signals').replaceChildren();el('Path').textContent='Check connector positions and ratings.'
   el('Result').textContent=e.message;el('Result').className='bad'
   el('Power').textContent=el('Findings').textContent=''
  }
  el('Zip').disabled=!review?.recipe
  el('Apply').disabled=!review?.recipe||q.board!==base.board
 }
 function load(){
  const d=design({...q,carrier:undefined}),s=q.boardStudio,c=q.carrier,a=row(),signal=key()
  el('Board').value=q.board
  el('Axis').innerHTML=opts(d.axes.map((x,i)=>[i,x+' axis']))
  el('Axis').value=axis;el('Role').value=role
  el('Header').innerHTML=opts(d.headers.map((h,i)=>[i,h.ref+' · '+h.value]))
  el('Header').value=header;el('Pattern').value=c.parts[header].pattern??0
  el('Pin').innerHTML=choices(role==='GND'?['GND']:d.pool)
  el('Pin').value=d.map[signal]||'GND'
  el('Lock').checked=s.locks.some(l=>l.signal===signal)
  el('Lock').disabled=role==='GND'||!!fixedAxisPins(q)
  el('Pin').disabled=el('Lock').disabled||el('Lock').checked
  el('Pad').value=c.parts[axis+1].order.indexOf(carrierSignals.indexOf(role))
  el('Drive').value=a.part;el('Sensor').value=a.sensor;el('Input').value=a.input
  for(const k of ['Min','Max','Timing'])el(k).parentElement.hidden=!!driverParts[a.part]
  el('Peak').disabled=a.input===inputParts[0]&&a.sensor===limitParts[0]
  for(const [id,obj,k] of [['X',part(),'x'],['Y',part(),'y'],['Supply',q.components,'supply'],['Pulse',q.components,'width'],['Peak',a,'peak'],['Min',a,'min'],['Max',a,'max'],['Timing',a,'timing'],['Logic',s,'logic'],['High',s,'high'],['Threshold',s,'threshold'],['Margin',c,'margin'],['LogicA',c,'logic'],['LogicLimit',c,'logicLimit'],['Motor',c,'motor'],['MotorLimit',c,'motorLimit'],['Enable',c.parts[axis+1],'enableMA'],['Budget',c.parts[0],'enableMA']]){
   const field=el(id)
   field.value=obj[k]??''
   field.oninput=()=>{obj[k]=field.value===''&&!['X','Y','Margin'].includes(id)?null:field.valueAsNumber;inspect()}
  }
  inspect()
 }
 function change(fn){
  try{notify('');fn()}catch(e){notify(e.message)}
  load()
 }
 el('Board').onchange=()=>change(()=>{
  const board=el('Board').value
  drafts.set(q.board,q);q=drafts.get(board)||bxDraft(base,board)
  axis=0;header=1;role='STEP'
 })
 el('Axis').onchange=()=>change(()=>{axis=+el('Axis').value;header=axis+1})
 el('Header').onchange=()=>change(()=>{header=+el('Header').value;if(header)axis=header-1})
 el('Role').onchange=()=>change(()=>{role=el('Role').value})
 el('Pin').onchange=()=>change(()=>{q.ioMap=bxSwap(q,key(),el('Pin').value)})
 el('Lock').onchange=()=>change(()=>{
  const s=q.boardStudio
  s.locks=s.locks.filter(l=>l.signal!==key())
  if(el('Lock').checked)s.locks.push({signal:key(),pin:el('Pin').value})
 })
 el('Pad').onchange=()=>change(()=>{
  const order=q.carrier.parts[axis+1].order,i=order.indexOf(carrierSignals.indexOf(role)),j=+el('Pad').value
  ;[order[i],order[j]]=[order[j],order[i]]
 })
 for(const [id,k] of [['Drive','part'],['Sensor','sensor'],['Input','input']])el(id).onchange=()=>change(()=>{row()[k]=el(id).value})
 el('Auto').onclick=()=>change(()=>{q.ioMap=mbAllocate(q);notify('Assigned available pins with locks and reservations preserved.')})
 el('Pattern').onchange=()=>change(()=>{q.carrier.parts[header].pattern=+el('Pattern').value})
 el('Arrange').onclick=()=>change(()=>{q.carrier=mbArrange(q)})
 el('Rotate').onclick=()=>change(()=>{part().across=!part().across})
 const canvas=el('Canvas')
 function point(e){
  const svg=canvas.querySelector('svg')
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
 }
 canvas.onpointerdown=e=>{
  const g=e.target.closest('[data-header]')
  if(!g||e.button!==0)return
  header=+g.dataset.header;if(header)axis=header-1
  const pos=point(e)
  drag={id:e.pointerId,dx:pos.x-part().x,dy:pos.y-part().y}
  canvas.setPointerCapture(e.pointerId);load()
 }
 canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const pos=point(e)
  part().x=Math.max(0,Math.min(q.carrier.width,Math.round(pos.x-drag.dx)))
  part().y=Math.max(0,Math.min(q.carrier.height,Math.round(pos.y-drag.dy)))
  el('X').value=part().x;el('Y').value=part().y;inspect()
 }
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=()=>{drag=null}
 el('Zip').onclick=()=>safe(()=>download('Motherboard-study.zip',engineeringZip(bxFiles(q)),'application/zip'))
 el('Apply').onclick=()=>safe(()=>{
  const final=bxReview(q)
  if(!final.recipe||q.board!==base.board)throw Error('Resolve the current board design first.')
  if(!confirm('Use this design and firmware profile? Recheck previous wiring and commissioning records. Compiled results will be cleared.'))return
  accept(final.p);modal.close()
 })
 load()
}
