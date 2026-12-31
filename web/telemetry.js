// Decode only observed data. A USB bridge is not evidence of a firmware family.
const tmPinHeader=['Received ms','Line','Input','Observation']
const tmRegHeader=['Parameter','Function','Received','Baseline','Comparison']
function tmPins(f){
 if(!f||f.space==='XYZ')return []
 return Object.entries(linkPins).map(([code,name])=>[name,f.pins.includes(code)?'Reported':'Unlisted'])
}
function tmInspect(r){
 const {family,version,values}=r.report
 const identified=family!=='Unknown'&&!!version
 const grbl=['GRBL','FluidNC','grblHAL'].includes(family)
 const evidence=identified?family+' '+version+' · reported':family!=='Unknown'?family+' · version unresolved':
  r.frames.some(f=>f.space!=='XYZ')?'GRBL-style status · firmware unverified':'No unambiguous firmware evidence'
 const inputs=[]
 let prior=null
 for(const f of r.frames){
  const pins=tmPins(f)
  if(!pins.length){prior=null;continue}
  pins.forEach(([name,state],i)=>{
   if(!prior||prior[i][1]!==state)inputs.push([f.ms,f.line,name,state])
  })
  prior=pins
 }
 const settings=Object.entries(values).sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true})).map(([id,value])=>{
  const diff=r.comparison?.find(row=>row[0]===id)
  return [id,diff?.[1]||(grbl?linkLabel(id):id.split('.')[0]),value,diff?.[2]??'—',diff?.[4]||'No baseline']
 })
 const guide=[]
 const step=(title,action)=>guide.push([title,action])
 if(!r.text)step('No bytes','Verify the COM number, USB driver and baud in Device Manager. Close other serial tools and confirm that the controller streams reports.')
 if(r.pending)step('Partial record','Wait for a complete line or status frame before interpreting this capture.')
 if(r.issues.some(s=>/binary|malformed|invalid record/i.test(s)))step('Unreadable records','Confirm ASCII output, matching baud, 8 data bits, no parity and one stop bit. Use a single controller log.')
 if(!identified)step('Identify controller','Check the board label and firmware documentation. Import a log with a single startup banner. USB IDs identify adapters only.')
 if(!r.frames.length)step('No positions','Many GRBL controllers wait for status queries. This listener sends nothing. Import an existing status log or use an approved passive feed.')
 if(r.age>=2000)step('Stale positions','Check the last report time and source connection. Do not rely on historical coordinates for current machine state.')
 if(r.events.some(e=>e[2]==='Fault')||r.frames.some(f=>f.state.startsWith('Alarm')))step('Alarm or error','Keep equipment isolated. Review the event code and input history with the exact firmware manual before independent verification.')
 if(!settings.length)step('No settings','Import an existing settings report with its firmware banner. Missing or repeated registers are excluded.')
 if(r.changes.length)step('Settings changed','Compare changed values with the approved controller record. Verify the unit ID and revision independently.')
 if(!guide.length)step('Verify evidence','Check firmware, reporting units and physical identity independently. Received records cannot establish machine safety.')
 return {evidence,inputs,settings,guide}
}
function tmFiles(r){
 const info=tmInspect(r)
 return {'Input history.csv':csvTable([tmPinHeader,...info.inputs]),'Parameters.csv':csvTable([tmRegHeader,...info.settings]),
 'Connection review.txt':[info.evidence,lcmScope,'Unlisted inputs have no assertion in this status frame. They do not establish electrical levels.',...info.guide.map(([k,v])=>k+' · '+v)].join('\n')}
}
function tmView(){
 return `<div class="tmBar"><strong id="lmIdentity"></strong><div class="row">
 <button id="lmPlay">Play session</button><button id="lmBack">Previous batch</button><button id="lmNext">Next batch</button>
 <select id="lmSpeed" aria-label="Playback speed"><option value="0.25">¼×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>
 <span id="lmTime"></span></div><small>Playback uses host receive times. Export always includes the full session.</small></div>`
}
function tmPanel(){
 return `<details open><summary>Connection troubleshooting</summary><div id="lmGuide"></div>
 <div class="row"><label>Connection problem<select id="lmProblem"></select></label>
 <label><span id="lmQuestion"></span><select id="lmAnswer"><option value="">Choose</option><option>Yes</option><option>No</option></select></label></div>
 <p id="lmAction" role="status"></p></details>
 <details><summary>Received settings · <span id="lmCount"></span></summary>
 <label>Find parameter<input id="lmFind" type="search" placeholder="Register or function"></label><div id="lmRegs"></div></details>
 <details><summary>Input history · latest 80 changes and initial observations</summary><div id="lmEdges"></div></details>`
}
function tmPoint(f){
 const pins=tmPins(f)
 if(!pins.length)return 'No supported digital input report at this position.'
 const offset=f.offset
 let coordinates=''
 if(offset){
  const machine=f.space==='MPos'
  const xyz=f.xyz.map((n,i)=>Number((n+(machine?-1:1)*offset[i]).toFixed(9)))
  coordinates=(machine?'Work':'Machine')+' XYZ · '+xyz.join(' / ')+' · derived from this frame’s WCO'
 }
 const ov=f.overrides?'Overrides · feed '+f.overrides[0]+'% · rapid '+f.overrides[1]+'% · spindle '+f.overrides[2]+'%':''
 return `<div class="tmPins">${pins.map(([name,state])=>`<div class="${state==='Reported'?'tmOn':''}">${name}<b>${state}</b></div>`).join('')}</div>
 <small>Selected frame · Unlisted inputs do not establish electrical levels. Verify units independently.</small>
 <div>${esc([coordinates,ov].filter(Boolean).join(' · '))}</div>`
}
function tmPrefix(chunks,index){
 return chunks.slice(0,index+1)
}
const tmProblems=[
 ['Port missing','Does Device Manager list the adapter under Ports (COM & LPT)?','Refresh ports and match the COM number. A USB vendor ID alone cannot identify the board.','Check the data cable, USB driver and adapter documentation with the isolated fixture disconnected from machinery.'],
 ['Cannot open port','Is another application using this COM port?','Finish the other capture and close its serial connection before retrying.','Check Windows device status and permissions. A disconnected adapter may have a new COM number.'],
 ['No status reports','Does the device emit unsolicited position reports?','Check the documented baud and ASCII framing. Review the raw capture for complete status frames.','Use a previously recorded log. This passive listener cannot request positions.'],
 ['Unreadable data','Is the source documented as ASCII serial with 8 data bits, no parity and one stop bit?','Verify the exact baud and port. Preserve the raw log for review.','This listener cannot decode binary protocols or incompatible framing. Consult the equipment supplier.'],
 ['Alarm or input fault','Is the firmware family and version confirmed?','Review the event code and reported inputs with the matching manual. Keep motion isolated pending independent checks.','Preserve the capture and confirm the controller model before interpreting codes. Do not bypass protective inputs.']
]
function tmHelp(){
 const problem=$('#lmProblem'),answer=$('#lmAnswer')
 problem.replaceChildren(...tmProblems.map(row=>new Option(row[0],row[0])))
 function update(){
  const row=tmProblems[problem.selectedIndex]
  $('#lmQuestion').textContent=row[1]
  $('#lmAction').textContent=answer.value?row[answer.value==='Yes'?2:3]:'Choose an answer for the next check.'
 }
 problem.onchange=()=>{answer.value='';update()}
 answer.onchange=update
 update()
}
