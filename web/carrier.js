// Signal carrier coordinates are millimetres from the top left, at pad 1.
// The existing KiCad drawing has a 5 mm page offset on both axes.
const carrierSignals=['STEP','DIR','ENABLE','LIMIT','GND']
function defaultCarrier(p){
 return {width:120,height:60,margin:20,logic:null,logicLimit:null,motor:null,motorLimit:null,
  parts:Array.from({length:p.axes+1},(_,i)=>({x:i?43+(i-1)*16:10,y:8,across:false,order:[0,1,2,3,4]}))}
}
function cleanCarrier(raw){
 if(!Array.isArray(raw?.parts)||raw.parts.length<3||raw.parts.length>6)throw Error('Check carrier connectors')
 const number=(v,max)=>{if(!Number.isFinite(v)||v<0||v>max)throw Error('Check carrier dimensions and ratings');return fmt(v)}
 const c={width:number(raw.width,240),height:number(raw.height,160),margin:number(raw.margin,100)}
 if(c.width<40||c.height<30)throw Error('Use a board 40–240 mm wide and 30–160 mm high')
 for(const k of ['logic','logicLimit','motor','motorLimit'])c[k]=raw[k]===null?null:number(raw[k],10000)
 c.parts=raw.parts.map(({x,y,across,order},i)=>{
  if(typeof across!=='boolean'||!Array.isArray(order)||order.length!==5||![0,1,2,3,4].every(n=>order.includes(n)))throw Error('Invalid header orientation or duplicate assignment')
  const pattern=raw.parts[i].pattern
  if(pattern!==undefined&&(!Number.isInteger(pattern)||!carrierLibrary[pattern]))throw Error('Unknown connector pattern')
  const load=raw.parts[i].enableMA
  return {...(load==null?{}:{enableMA:number(load,10000)}),...(pattern===undefined?{}:{pattern}),x:number(x,240),y:number(y,160),across,order:[...order]}
 })
 return c
}
function carrierPad(h,i){
 return [fmt(h.x+(h.across?i*carrierPattern(h).pitch:0)),fmt(h.y+(h.across?0:i*carrierPattern(h).pitch))]
}
function arrangeCarrier(p,headers,ports,issues){
 const c=cleanCarrier(p.carrier)
 if(c.parts.length!==headers.length){issues.push('Axis count changed. Reset the carrier layout.');return}
 const holes=[[9,9],[c.width+1,9],[9,c.height+1],[c.width+1,c.height+1]]
 const boxes=[]
 headers.forEach((h,i)=>{
  const part=c.parts[i?ports[i-1]+1:0]
  h.pattern=c.parts[i].pattern??0
  h.x=fmt(part.x+5);h.y=fmt(part.y+5);h.across=part.across
  if(i){
   const order=c.parts[i].order
   h.nets=order.map(k=>h.nets[k]);h.roles=order.map(k=>carrierSignals[k])
  }
  const [lastX,lastY]=carrierPad(h,h.nets.length-1)
  const left=h.x-2,right=lastX+2,top=h.y-4,bottom=lastY+2
  if(left<6||top<6||right>c.width+4||bottom>c.height+4)issues.push(h.ref+' violates the board edge margin.')
  if(holes.some(([x,y])=>Math.hypot(Math.max(left-x,0,x-right),Math.max(top-y,0,y-bottom))<3))issues.push(h.ref+' overlaps a mounting keepout.')
  for(const b of boxes)if(left<b.right&&right>b.left&&top<b.bottom&&bottom>b.top)issues.push(h.ref+' overlaps '+b.ref+'.')
  boxes.push({left,right,top,bottom,ref:h.ref})
 })
 return {...c,holes}
}
function carrierBudget(p,c){
 return [['Logic',p.board,platforms[p.board][1],c.logic,c.logicLimit],['Motor',p.driverType,p.components?.supply,c.motor,c.motorLimit]].map(([rail,label,volts,load,limit])=>{
  const required=load===null?null:load*(1+c.margin/100)
  const status=!volts||!load||!limit?'Missing rating':required>limit+1e-9?'Over budget':'Within entered budget'
  return {rail,label,volts,load,limit,required,status,watts:volts&&required!==null?volts*required:null}
 })
}
function carrierSummary(p){
 const d=checkedDesign(p),c=d.carrier
 if(!c)throw Error('Apply a custom carrier first')
 return [c.width+' × '+c.height+' mm · see connector BOM for pitch · 3.2 mm mounting holes',
  'External supplies · '+c.margin+'% added to entered loads',
  ...carrierBudget(p,c).map(r=>r.rail+' · '+(r.volts||'?')+' V · load '+(r.load??'?')+' A · required '+(r.required===null?'?':fmt(r.required))+' A · available '+(r.limit??'?')+' A · '+r.status),
  'No power distribution, isolation, driver stages or routing on this carrier. Review only.',
  'Shared ENABLE · '+(enableAudit(d.carrier).issue||enableAudit(d.carrier).total+' mA within entered pin limit'),
  carrierBOM(d),connectorTable(p)].join('\n')
}
function carrierDrawing(d,selected=-1){
 const {width,height,holes}=d.carrier
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(width+10)+' '+(height+10)+'" font-family="sans-serif" font-size="2.7" style="width:100%">'+
 '<rect x="5" y="5" width="'+width+'" height="'+height+'" fill="#123f40" stroke="#359382" stroke-width=".3"/>'+
 holes.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="none" stroke="#8cb7af" stroke-width=".2"/><circle cx="'+x+'" cy="'+y+'" r="1.6" fill="#edf6fa"/>').join('')+
 d.headers.map((h,i)=>{
  const [x,y]=carrierPad(h,h.nets.length-1),selectedColor=i===selected?'#ffbe4d':'#94d6cc'
  return '<g data-header="'+i+'"><rect x="'+(h.x-2)+'" y="'+(h.y-4)+'" width="'+(x-h.x+4)+'" height="'+(y-h.y+6)+'" fill="#0b292e" stroke="'+selectedColor+'" stroke-width=".35"/>'+
   '<text x="'+h.x+'" y="'+(h.y-1.5)+'" text-anchor="middle" font-size="2" fill="'+selectedColor+'">'+h.ref+'</text>'+
   h.nets.map((n,j)=>{
    const [px,py]=carrierPad(h,j)
    return '<rect x="'+fmt(px-.9)+'" y="'+fmt(py-.9)+'" width="1.8" height="1.8" rx="'+(j?.9:0)+'" fill="#f4d68d"><title>'+h.ref+'.'+(j+1)+' · '+esc(n)+'</title></rect><circle cx="'+px+'" cy="'+py+'" r="'+carrierPattern(h).drill/2+'" fill="#14353b"/>'
   }).join('')+'</g>'
 }).join('')+'<text x="5" y="'+(height+9)+'" fill="#37596b" font-size="2">'+width+' × '+height+' mm · UNROUTED</text></svg>'
}
function carrierView(){
 const field=(k,label)=>'<label>'+label+'<input id="cb_'+k+'" type="number" min="0" step="any"></label>'
 return '<div class="spread"><h2>Custom signal carrier</h2><div class="row"><button id="cb_reset">Reset placement</button><button class="primary" id="cb_apply">Apply carrier</button></div></div>'+
 '<p>Drag a header or set its first pad position from the top left in mm. Square pads mark pin 1. Switching signals swaps two pins on the selected header.</p>'+
 '<div id="cbGrid"><div class="panel"><div class="fields">'+field('width','Board width')+field('height','Board height')+'</div><label>Connector<select id="cb_select"></select></label><div class="fields">'+field('x','X · mm')+field('y','Y · mm')+'</div><label>Pin progression<select id="cb_across"><option>Down</option><option>Right</option></select></label><label>Pad pattern<select id="cb_pattern">'+carrierLibrary.map(a=>'<option>'+a.name+' · '+a.pitch+' mm</option>').join('')+'</select></label><label><span id="cb_current"></span><input type="number" min="0" step="any" id="cb_load"></label><div id="cb_order"></div></div>'+
 '<div class="panel"><div id="cb_art"></div><p id="cb_pins"></p><p id="cb_status" role="status"></p><div class="row"><button id="cb_pcb">KiCad PCB</button><button id="cb_sch">KiCad schematic</button><button id="cb_csv">Harness CSV</button><button id="cb_svg">Placement SVG</button></div></div></div>'+
 '<div class="panel"><h3>External supply budget</h3><p>Enter total simultaneous DC input loads and continuous supply ratings in amperes. Use the motor supply from Driver &amp; sensor setup. Do not substitute motor phase currents.</p><div class="fields">'+field('logic','Logic load · A')+field('logicLimit','Logic supply · A')+field('motor','Motor load · A')+field('motorLimit','Motor supply · A')+field('margin','Added reserve · %')+'</div><div id="cb_budget"></div></div>'+
 routingPanel()+
 '<p>Signal study only. No powered components, protection or safety functions. Do not fabricate or connect. Apply edits before leaving and save the project.</p>'
}
function startCarrier(){
 const el=k=>$('#cb_'+k),p=job,art=el('art'),base=design({...p,carrier:undefined})
 let c=p.carrier?.parts.length===p.axes+1?cleanCarrier(p.carrier):defaultCarrier(p)
 let selected=0,drag=null
 const part=()=>c.parts[selected?base.ports[selected-1]+1:0]
 const buttons=['apply','pcb','sch','csv','svg','run']
 const fields=['width','height','logic','logicLimit','motor','motorLimit','margin']
 el('select').replaceChildren(...base.headers.map((h,i)=>new Option(h.ref+' · '+h.value,i)))
 function refresh(){
  buttons.forEach(k=>el(k).disabled=true)
  el('budget').replaceChildren()
  el('result').replaceChildren()
  el('run').onclick=null
  art.replaceChildren()
  el('pins').replaceChildren()
  try{
   const next={...p,carrier:cleanCarrier(c)},d=design(next)
   art.innerHTML=carrierDrawing(d,selected)
   const h=d.headers[selected]
   el('pins').textContent=h.nets.map((net,j)=>h.ref+'.'+(j+1)+' '+net).join(' · ')
   el('budget').innerHTML=carrierBudget(next,next.carrier).map(r=>'<p class="note">'+r.rail+' · '+(r.volts||'?')+' V · '+(r.required===null?'?':fmt(r.required))+' A required · '+(r.watts===null?'?':fmt(r.watts))+' W · '+r.status+'</p>').join('')
   if(d.issues.length)throw Error(d.issues.join(' '))
   el('status').className=''
   el('status').textContent='No placement conflicts detected · '+d.headers.length+' headers · '+d.headers[0].nets.length+' nets'
   buttons.forEach(k=>el(k).disabled=false)
   el('run').onclick=()=>safe(()=>showRoutes(next,d,el))
   el('pcb').onclick=()=>download('OmegaCarrier.kicad_pcb',carrierPCB(next))
   el('sch').onclick=()=>download('OmegaCarrier.kicad_sch',carrierSchematic(next))
   el('csv').onclick=()=>download('OmegaHarness.csv',connectorTable(next),'text/csv')
   el('svg').onclick=()=>download('Carrier.svg',carrierDrawing(d),'image/svg+xml')
   el('apply').onclick=()=>safe(()=>{job=validate(next);markDirty();editor();toast('Carrier applied. Save the project.')})
  }catch(e){el('status').className='bad';el('status').textContent=e.message}
 }
 function select(i){
  selected=i;el('select').value=String(i)
  el('x').value=part().x;el('y').value=part().y
  el('current').textContent=i?'ENABLE input load · mA':'ENABLE pin limit · mA'
  el('load').value=c.parts[i].enableMA??''
  el('load').oninput=()=>{c.parts[i].enableMA=el('load').value===''?null:el('load').valueAsNumber;refresh()}
  el('pattern').selectedIndex=c.parts[i].pattern??0
  el('pattern').onchange=()=>{c.parts[i].pattern=el('pattern').selectedIndex;refresh()}
  el('across').selectedIndex=Number(part().across)
  el('order').innerHTML=i?c.parts[i].order.map((n,j)=>'<label>Pin '+(j+1)+'<select>'+carrierSignals.map((s,k)=>'<option '+(n===k?'selected':'')+'>'+s+'</option>').join('')+'</select></label>').join(''):'<p>J1 follows the MCU signal map. Edit controller pins in Electronics &amp; firmware.</p>'
  el('order').querySelectorAll('select').forEach((s,j)=>s.onchange=()=>{
   const a=c.parts[i].order,k=a.indexOf(s.selectedIndex)
   ;[a[j],a[k]]=[a[k],a[j]]
   select(i)
  })
  refresh()
 }
 for(const k of fields){
  el(k).value=c[k]??''
  el(k).oninput=()=>{c[k]=el(k).value===''&&!['width','height','margin'].includes(k)?null:el(k).valueAsNumber;refresh()}
 }
 for(const k of ['x','y'])el(k).oninput=()=>{part()[k]=el(k).valueAsNumber;refresh()}
 el('across').onchange=()=>{part().across=!!el('across').selectedIndex;refresh()}
 el('select').onchange=()=>select(+el('select').value)
 el('reset').onclick=()=>{
  const reset=defaultCarrier(p)
  c.width=reset.width;c.height=reset.height
  c.parts.forEach((a,i)=>Object.assign(a,{x:reset.parts[i].x,y:reset.parts[i].y,across:false}))
  el('width').value=c.width;el('height').value=c.height;select(0)
 }
 function point(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(art.querySelector('svg').getScreenCTM().inverse())}
 art.onpointerdown=e=>{
  const g=e.target.closest('[data-header]')
  if(!g||e.button!==0)return
  select(+g.dataset.header)
  const pt=point(e)
  drag={x:pt.x-part().x,y:pt.y-part().y}
  art.setPointerCapture(e.pointerId)
 }
 art.onpointermove=e=>{
  if(!drag)return
  const pt=point(e)
  for(const k of ['x','y']){
   part()[k]=Math.max(0,Math.min(c[k==='x'?'width':'height'],Math.round((pt[k]-drag[k])*2)/2))
   el(k).value=part()[k]
  }
  refresh()
 }
 art.onlostpointercapture=art.onpointerup=art.onpointercancel=()=>{drag=null}
 select(0)
}
