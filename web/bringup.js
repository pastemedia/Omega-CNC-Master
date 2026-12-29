// Programming paths describe interfaces, never commands or verified hardware.
const probeChoices=['AVR ISP','AVR serial bootloader','SWD','RP2040 USB boot ROM','ESP UART boot ROM','PIC ICSP','Teensy Loader','JTAG']
const boardPaths={
 [unoTarget]:[[0,1],16,'ATmega328P'],
 'Nano Classic · ATmega328P':[[0,1],16,'ATmega328P'],
 'Mega 2560':[[0,1],16,'ATmega2560'],
 RP2040:[[2,3],12,'RP2040 with external QSPI flash'],
 'Pico W':[[2,3],12,'RP2040 with external QSPI flash'],
 ESP32:[[4,7],40,'ESP32-WROOM-32 module'],
 STM32:[[2,7],8,'STM32F103C8'],
 PIC:[[5],null,'PIC16F887'],
 Teensy:[[6],null,'Teensy 4.1 assembly']
}
const planOptions={
 form:['Fresh chip','Assembled board','Existing bootloader'],
 probe:probeChoices,
 rail:['Onboard regulator','External regulated supply'],
 source:['Crystal','Oscillator module','Internal oscillator','Board or module clock'],
 reset:['External reset network','Onboard reset circuit','Internal reset only']
}
const planLabels={form:'Target condition',probe:'Programming interface',rail:'Logic supply',source:'Clock component',reset:'Reset circuit',voltage:'Target logic · V',reference:'Programmer I/O logic · V',clock:'Hardware clock reference · MHz',expected:'Build reference · MHz'}
function blankPlan(){
 return {form:'',probe:'',rail:'',source:'',reset:'',voltage:'',reference:'',clock:'',expected:'',settings:''}
}
function cleanPlan(raw){
 const plan=blankPlan()
 for(const k of Object.keys(plan)){
  const v=raw?.[k]
  if(typeof v!=='string'||v.length>(k==='settings'?4096:60)||v&&planOptions[k]&&!planOptions[k].includes(v))throw Error('Invalid programming plan · '+k)
  plan[k]=v
 }
 return plan
}
function compareRegisters(text,settings){
 const seen=new Map()
 for(const [i,line] of text.split(/\r?\n/).entries()){
  const s=line.trim()
  if(!s||s==='ok'||s==='$$')continue
  const m=/^(\$(?:0|[1-9]\d{0,3}))=(\d{1,9}(?:\.\d{1,9})?)$/.exec(s)
  if(!m||seen.has(m[1]))throw Error('Invalid or repeated GRBL setting on line '+(i+1)+'. Use one saved report.')
  seen.set(m[1],Number(m[2]))
 }
 return Object.entries(settings).map(([id,planned])=>({id,planned,observed:seen.get(id)??null,
  state:!seen.has(id)?'Missing':seen.get(id)===planned?'Match':'Different'}))
}
function programmingPlan(p,raw){
 const q=cleanPlan(raw),[interfaces,mhz,part]=boardPaths[p.board],logic=platforms[p.board][1]
 const issues=[],paths=interfaces.map(i=>probeChoices[i]),bare=q.form==='Fresh chip'
 const numeric=s=>/^\d+(?:\.\d+)?$/.test(s)&&+s>0&&+s<=1000?+s:null
 if(!q.form)issues.push('Choose the physical target condition.')
 if(!paths.includes(q.probe))issues.push('Choose a supported interface · '+paths.join(' or ')+'.')
 if(q.probe===probeChoices[1]&&q.form!=='Existing bootloader')issues.push('AVR serial upload requires a confirmed existing bootloader.')
 if(bare&&['Teensy','ESP32'].includes(p.board))issues.push('This profile requires the assembled board or module.')
 if(bare&&q.probe===probeChoices[3])issues.push('Use an assembled Pico for this USB boot ROM profile.')
 if(!q.rail||!q.reset||!q.source)issues.push('Select supply, clock and reset components.')
 if(bare&&q.source==='Board or module clock')issues.push('Identify the actual clock component on the new motherboard.')
 if(numeric(q.voltage)!==logic)issues.push('Target logic must match the '+logic+' V profile.')
 if(numeric(q.reference)!==logic)issues.push('Check programmer I/O levels against '+logic+' V logic. USB supply and programming voltages are separate.')
 const clock=numeric(q.clock)
 if(!clock||clock!==numeric(q.expected))issues.push('Hardware and build clock references must agree.')
 if(mhz&&clock!==mhz)issues.push('This board profile assumes a '+mhz+' MHz reference.')
 if(interfaces.includes(0)&&q.source==='Internal oscillator')issues.push('The standard 16 MHz AVR profile requires an external clock reference.')
 let config=null,registers=[]
 try{
  const axis=axisExport(p)
  config={controller:p.controller,pins:checkedDesign(p).map,settings:axis.grbl,joints:axis.joints,units:axis.units}
  if(axis.grbl&&p.components){
   const review=componentReview({...p,preparation:undefined},p.components)
   config.settings=review.parameters?.settings||axis.grbl
   issues.push(...review.rows.flatMap(a=>a.findings.map(s=>a.axis+' · '+s)))
   if(!Object.hasOwn(config.settings,'$0')||!Object.hasOwn(config.settings,'$5'))issues.push('Resolve STEP time and common limit polarity.')
  }
  if(axis.grbl){
   if(!p.components)issues.push('Complete Driver & sensor setup for STEP and limit settings.')
   registers=compareRegisters(q.settings,config.settings)
   const n=registers.filter(r=>r.state!=='Match').length
   if(n)issues.push(n+' planned GRBL settings missing or different.')
  }else issues.push('Recorded register comparison is available only for the Uno GRBL XYZ worksheet. Review the controller configuration externally.')
 }catch(e){issues.push(e.message)}
 return {part,paths,profileMHz:mhz,logicV:logic,plan:q,config,registers,issues}
}
function planPanel(p){
 const [paths,mhz,part]=boardPaths[p.board]
 return '<div class="panel"><div class="spread"><h3>Fresh-chip wizard</h3><button id="bp_start">Start plan</button></div>'+
 '<p>'+part+' · '+paths.map(i=>probeChoices[i]).join(' or ')+' · '+platforms[p.board][1]+' V logic'+(mhz?' · '+mhz+' MHz reference':'')+'</p>'+
 '<div id="bp_panel" hidden><p>Use the schematic and build manifest. Enter the reference clock before PLL multiplication. For USB use the board-side logic voltage. Confirm exact component ratings and decoupling separately.</p><div class="fields">'+
 Object.entries(planLabels).map(([k,label])=>'<label>'+label+(planOptions[k]?'<select id="bp_'+k+'"><option value="">Choose</option>'+planOptions[k].map(v=>'<option>'+v+'</option>').join('')+'</select>':'<input id="bp_'+k+'" inputmode="decimal" maxlength="12">')+'</label>').join('')+
 '</div><label '+(axisMode(p)==='grblSetup'?'':'hidden')+'>Saved GRBL settings · one $number=value per line<textarea id="bp_settings" rows="4" maxlength="4096"></textarea></label>'+
 '<div id="bp_summary" role="status"></div><div class="row"><button id="bp_export">Programming review JSON</button><button id="bp_remove">Remove plan</button></div><p>Apply setup before leaving and save the project. This plan cannot detect hardware, change fuses or write firmware.</p></div></div>'
}
function bindPlan(p,c,render){
 const el=k=>$('#bp_'+k)
 function bind(){
  el('panel').hidden=!c.plan;el('start').hidden=!!c.plan
  if(!c.plan)return
  for(const k of Object.keys(c.plan)){
   const field=el(k)
   field.value=c.plan[k]
   field.oninput=()=>{c.plan[k]=field.value;render()}
  }
 }
 el('start').onclick=()=>{c.plan=blankPlan();bind();render()}
 el('remove').onclick=()=>{delete c.plan;bind();render()}
 bind()
}
function renderPlan(p,c,a,evidence){
 $('#bp_checks').replaceChildren()
 if(!c.plan)return
 const r=programmingPlan(p,c.plan)
 $('#bp_checks').innerHTML='<h3>Commissioning record</h3>'+planChecks(p,c,a,evidence).map(([label,state])=>'<div class="spread"><span>'+label+'</span><b>'+state+'</b></div>').join('')+'<p>Use Setup guide for the simulation and calibration records. Hardware remains unverified.</p>'
 $('#bp_summary').innerHTML='<h3>Configuration · '+r.issues.length+' findings</h3>'+r.issues.map(s=>'<p class="note">'+esc(s)+'</p>').join('')+
 (r.registers.length?'<details><summary>'+r.registers.filter(v=>v.state==='Match').length+' of '+r.registers.length+' planned settings match</summary><table><thead><tr><th>ID</th><th>Plan</th><th>Observed</th><th>Result</th></tr></thead><tbody>'+r.registers.map(v=>'<tr><td>'+v.id+'</td><td>'+v.planned+'</td><td>'+(v.observed??'—')+'</td><td>'+v.state+'</td></tr>').join('')+'</tbody></table></details>':'')
}
function planReport(p,c,evidence){
 const a=prepAudit(p,c),r=programmingPlan(p,c.plan)
 const checks=planChecks(p,c,a,evidence)
 return {format:'Omega programming review',version:1,scope:'Offline evidence only. No hardware verification or motion authorization.',board:p.board,build:c.build,revision:c.revision,identity:c.identity,...r,issues:a.issues,checks,evidence}
}
function planChecks(p,c,a,evidence){
 return [['Identity and configuration',a.issues.length?'Review':'Recorded'],['File comparison',evidence?.match?(evidence.warnings.length?'Review warnings':'Bytes match'):evidence?.format?'Different':'Pending'],['Manual review',a.done===setupStages.length?'Recorded':'Pending'],['Virtual commissioning',guideRecord(p).test===guideKey({...p,preparation:c})?'Recorded':'Pending'],['Axis calibration',calibrationRows({...p,preparation:c}).every(row=>row.status==='Within tolerance')?'Recorded':'Pending']]
}
function compareImages(board,build,copy){
 // -1 marks an absent address, including where a programmed byte could be 0xFF.
 const expected=new Int16Array(imageTargets[board][1]).fill(-1)
 const a=imageReview(board,build,(at,data)=>expected.set(data,at))
 let different=0,extra=0,first=null,missing=a.size
 function note(at){if(first===null||at<first)first=at}
 const b=imageReview(board,copy,(at,data)=>data.forEach((v,i)=>{
  const address=at+i,value=expected[address]
  if(value<0){extra++;note(address);return}
  missing--;expected[address]=-1
  if(value!==v){different++;note(address)}
 }))
 if(missing)note(expected.findIndex(v=>v>=0))
 return {format:a.format,bytes:a.size,missing,different,extra,first,match:!(missing||different||extra),warnings:[...new Set([...a.warnings,...b.warnings])]}
}
