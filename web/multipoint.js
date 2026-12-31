// Absolute linear positions from independent inspections. No motion or parameter writes.
const mpScope='Offline engineering review. No settings changed. Measurement results do not certify safety or authorize machine operation.'
const mpMeta={asset:'Machine asset',unit:'Controller unit',report:'Inspection ID',inspector:'Inspector',date:'Inspection date',instrument:'Instrument ID',due:'Calibration due'}
const mpLimits={travel:'Travel · mm',scale:'Readback · steps/mm',tol:'Position ± mm',gap:'Reversal limit · mm',spread:'Repeat range · mm'}
const mpColumns=['Target','F1','F2','F3','R1','R2','R3']
const mpNum=x=>x==null?'—':Number(x.toFixed(7))
function mpKey(p){
 return platformHash([fmKey(p),p.serial,p.make,p.model,p.firmware,p.sequenceCore,p.visualProgram,p.fwParams,p.fresh?.start?.unit,p.rehearsal?.unit])
}
function mpPlan(p,i){
 const row=p.wizardSpec?.rows[i]
 const travel=p['travel'+ucAxis[i]]||row?.travel||null
 const scale=guideScale(p,ucAxis[i])??(row?motorPlan(row,false).scale:null)
 return {travel,scale}
}
function mpBlank(p){
 const b=p.hardwareBench
 const current=b&&b.key===hbKey(p)?b:null
 return {key:mpKey(p),asset:p.acceptance?.asset||'',unit:p.fresh?.start?.unit||p.rehearsal?.unit||current?.unit||p.workspace?.journey?.unit||'',report:'',inspector:'',date:'',instrument:'',due:'',reviewer:'',reference:'',reviewKey:'',
  axes:Array.from({length:p.axes},(_,i)=>({travel:mpPlan(p,i).travel,scale:null,tol:null,gap:null,spread:null,points:Array.from({length:3},()=>Array(7).fill(null))}))}
}
function mpClean(raw){
 const x={}
 for(const k of ['key',...Object.keys(mpMeta),'reviewer','reference','reviewKey']){
  const s=raw?.[k]
  if(typeof s!=='string'||s.length>100||/[\x00-\x1f]/.test(s))throw Error('Check inspection fields · '+k)
  x[k]=s.trim()
 }
 if(!/^[a-f0-9]{8}$/.test(x.key)||x.reviewKey&&!/^[a-f0-9]{8}$/.test(x.reviewKey))throw Error('Invalid calibration reference.')
 if([x.date,x.due].some(s=>s&&!hbDate(s)))throw Error('Check inspection dates.')
 const number=n=>{
  if(n!==null&&(!Number.isFinite(n)||n<0||n>1e7))throw Error('Use nonnegative measurements and settings up to 10,000,000.')
  return n
 }
 if(!Array.isArray(raw.axes)||raw.axes.length<2||raw.axes.length>5)throw Error('Use 2–5 linear axes.')
 x.axes=raw.axes.map(a=>{
  if(!Array.isArray(a?.points)||a.points.length<3||a.points.length>20)throw Error('Use 3–20 points on each axis.')
  const limits=Object.fromEntries(Object.keys(mpLimits).map(k=>[k,number(a[k])]))
  return {...limits,points:a.points.map(row=>{
   if(!Array.isArray(row)||row.length!==7)throw Error('Each point requires a target and six readings.')
   return row.map(number)
  })}
 })
 return x
}
function mpAxis(a,plan,eligible){
 const {travel,scale,tol,gap,spread}=a,notes=[]
 function fail(s){return {status:'Review',notes:[s],points:[],suggested:null}}
 if(Object.keys(mpLimits).some(k=>a[k]===null)||a.points.some(row=>row.includes(null)))return {status:'Pending',notes:['Complete limits and all six readings per point.'],points:[],suggested:null}
 if(!travel||!scale||!tol||tol>=travel||spread>=travel||gap>=travel)return fail('Check travel, readback and limits.')
 if(plan.travel&&travel!==plan.travel||plan.scale&&Math.abs(scale-plan.scale)>1e-7)return fail('Travel or scale conflicts with the project.')
 const mean=xs=>xs.reduce((sum,n)=>sum+n,0)/xs.length
 const range=xs=>Math.max(...xs)-Math.min(...xs)
 const sd=xs=>Math.sqrt(xs.reduce((s,n)=>s+(n-mean(xs))**2,0)/(xs.length-1))
 const points=[]
 for(const [i,row] of a.points.entries()){
  const [x,...data]=row
  if(row.some(n=>n>travel))return fail('Point '+(i+1)+' exceeds travel.')
  if(i&&x<=points[i-1].x)return fail('Enter distinct target positions in increasing order.')
  const f=data.slice(0,3),r=data.slice(3),forward=mean(f),reverse=mean(r)
  points.push({x,forward,reverse,center:(forward+reverse)/2,delta:reverse-forward,range:Math.max(range(f),range(r)),sd:Math.max(sd(f),sd(r)),error:Math.max(...data.map(y=>Math.abs(y-x)))})
 }
 const span=points.at(-1).x-points[0].x
 if(span<=2*tol||span<1e-6)return fail('Increase the target span beyond twice the tolerance.')
 const peak=k=>Math.max(...points.map(pt=>Math.abs(pt[k])))
 const error=peak('error'),reversal=peak('delta'),repeat=peak('range')
 const mx=mean(points.map(t=>t.x)),my=mean(points.map(t=>t.center))
 const gain=points.reduce((s,t)=>s+(t.x-mx)*(t.center-my),0)/points.reduce((s,t)=>s+(t.x-mx)**2,0)
 const offset=my-gain*mx
 const linear=points.every((t,i)=>!i||t.forward>points[i-1].forward&&t.reverse>points[i-1].reverse)
 const predicted=Math.max(...a.points.flatMap(([x,...ys])=>ys.map(y=>Math.abs(y-gain*x))))
 const exceeded=(n,limit)=>n>limit+1e-10
 if(exceeded(error,tol))notes.push('Position error exceeds tolerance.')
 if(exceeded(reversal,gap))notes.push('Reversal exceeds limit. Inspect lost motion and approach effects.')
 if(exceeded(repeat,spread))notes.push('Repeat range exceeds limit. Investigate variation before scaling.')
 if(!linear)notes.push('Non-monotonic readings. Check direction and target order.')
 const coverage=100*span/travel
 const candidate=gain>0?scale/gain:null
 const suggest=eligible&&coverage>=50&&linear&&exceeded(error,tol)&&!exceeded(reversal,gap)&&!exceeded(repeat,spread)&&!exceeded(Math.abs(offset),tol)&&!exceeded(predicted,tol)&&candidate>=.001&&candidate<=1e7
 if(exceeded(error,tol)&&coverage<50)notes.push('Scale review requires at least 50% travel coverage.')
 if(exceeded(error,tol)&&!suggest)notes.push('Scale estimate withheld. Check references, offset, stability and residual error.')
 if(suggest)notes.push('Scale estimate for independent review only. Repeat the full inspection after any adjustment.')
 return {status:notes.length?'Review':'Within limits',notes,points,error,reversal,repeat,span,coverage,gain,offset,predicted,suggested:suggest?candidate:null}
}
function mpReview(p,raw){
 const v=mpClean(raw),stale=v.key!==mpKey(p)||v.axes.length!==p.axes
 const checks=[]
 const add=(label,status,detail)=>checks.push({label,status,detail})
 const today=new Date().toISOString().slice(0,10)
 if(stale)add('Configuration','Outdated','Archive this study and start a new one.')
 const units=[p.fresh?.start?.unit,p.rehearsal?.unit,p.hardwareBench?.unit].filter(Boolean)
 const inspector=Object.keys(mpMeta).every(k=>v[k])
 const valid=inspector&&v.date<=today&&v.due>=v.date&&units.every(u=>u===v.unit)&&(!p.acceptance?.asset||p.acceptance.asset===v.asset)
 add('Traceability',!inspector?'Pending':valid?'Recorded':'Review',!inspector?'Complete the inspection details.':valid?v.asset+' · '+v.report:'Check asset, controller unit, inspection date and gauge validity.')
 const acceptance=p.acceptance?acReview(p,p.acceptance):null
 const bench=p.hardwareBench?hbReview(p,p.hardwareBench):null
 const conflict=!acceptance?.stale&&p.acceptance?.rows.some((row,i)=>{
  const a=v.axes[i]
  return a&&(row.readback&&a.scale!=null&&Number(row.readback)!==a.scale||row.actual&&a.travel!=null&&Number(row.actual)!==a.travel)
 })
 if(conflict)add('Readback','Review','Resolve differences in scale or travel between worksheets.')
 const hold=stale||!valid||conflict||acceptance?.issues||acceptance?.stale||p.acceptance?.checks.includes('Issue')||bench?.stale||!!bench?.issues.length
 const axes=v.axes.map((a,i)=>mpAxis(a,stale?{}:mpPlan(p,i),!hold))
 axes.forEach((a,i)=>add(ucAxis[i]+' positioning',a.status,a.notes.join(' ')||a.points.length+' points within entered limits.'))
 add('Commissioning',!acceptance?'Pending':acceptance.stale||acceptance.issues?'Review':acceptance.pending?'Pending':'Recorded',acceptance?.status||'Complete the separate commissioning worksheet.')
 if(bench)add('Hardware bench',bench.issues.length?'Review':'Recorded',bench.issues[0]||'Bench record linked.')
 const reviewKey=platformHash([{...v,reviewKey:''},p.hardwareBench,p.acceptance])
 const independent=v.reviewer.toLowerCase().replace(/\s/g,'')!==v.inspector.toLowerCase().replace(/\s/g,'')
 const recorded=v.reviewer&&v.reference&&v.reviewKey===reviewKey&&independent
 add('Independent review',recorded?'Recorded':v.reviewKey||v.reviewer&&!independent?'Review':'Pending',recorded?v.reviewer+' · '+v.reference:'Record a separate reviewer and current report reference.')
 const status=stale?'Outdated':checks.some(x=>x.status==='Review')?'Review required':checks.some(x=>x.status==='Pending')?'Incomplete':'Recorded criteria met'
 return {v,stale,status,axes,checks,reviewKey,independent,acceptance,bench:bench?.checks}
}

const mpHeader='configuration,axis,travel_mm,steps_per_mm,position_tol_mm,reversal_limit_mm,repeat_limit_mm,target_mm,F1,F2,F3,R1,R2,R3'
function mpCSV(v){
 return [mpHeader,...v.axes.flatMap((a,i)=>a.points.map(row=>[v.key,ucAxis[i],...Object.keys(mpLimits).map(k=>a[k]),...row].join(',')))].join('\r\n')
}
function mpImport(raw,text){
 const v=mpClean(raw)
 if(typeof text!=='string'||text.length>65536)throw Error('Use a CSV up to 64 KiB.')
 const lines=text.trim().split(/\r?\n/)
 if(lines.shift()!==mpHeader||!lines.length||lines.length>100)throw Error('Download the worksheet first. Keep its header unchanged.')
 const groups=new Map()
 for(const [i,line] of lines.entries()){
  const [key,axis,...cells]=line.split(',').map(s=>s.trim())
  const index=ucAxis.indexOf(axis)
  if(key!==v.key||axis.length!==1||index<0||index>=v.axes.length||cells.length!==12)throw Error('Check configuration, axis and columns on line '+(i+2)+'.')
  const nums=cells.map(s=>{
   if(!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)||Number(s)>1e7)throw Error('Complete all numeric fields on line '+(i+2)+'.')
   return Number(s)
  })
  const limits=Object.fromEntries(Object.keys(mpLimits).map((k,n)=>[k,nums[n]]))
  if(!groups.has(index))groups.set(index,{...limits,points:[]})
  const a=groups.get(index)
  if(Object.keys(limits).some(k=>limits[k]!==a[k]))throw Error(axis+' limits differ between rows.')
  if(a.points.length&&nums[5]<=a.points.at(-1)[0])throw Error(axis+' targets must be strictly increasing.')
  a.points.push(nums.slice(5))
 }
 for(const [i,a] of groups)v.axes[i]=a
 return mpClean(v)
}
function mpTable(head,rows){
 return '<table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
function mpPlot(r,a){
 if(!r.points.length)return ''
 const pts=r.points,amp=Math.max(a.tol,r.error)*1.15
 const x=t=>82+475*(t.x-pts[0].x)/r.span,y=n=>123-87*n/amp
 const label=(px,py,t,align='middle')=>`<text x="${px}" y="${py}" text-anchor="${align}" fill="#28475e" font-size="13">${t}</text>`
 const curve=(k,color)=>`<polyline points="${pts.map(t=>x(t)+','+y(t[k]-t.x)).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="${k==='reverse'?'6 4':'none'}"/>${pts.map(t=>`<circle cx="${x(t)}" cy="${y(t[k]-t.x)}" r="3.5" fill="${color}"><title>${t.x} mm · ${k} error ${mpNum(t[k]-t.x)} mm</title></circle>`).join('')}`
 return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Position error by approach direction" viewBox="0 0 610 257" width="100%" style="max-width:760px">
 <rect width="610" height="257" fill="#f4f8fb" rx="12"/><rect x="82" y="${y(a.tol)}" width="475" height="${y(-a.tol)-y(a.tol)}" fill="#d7eee4"/>
 ${label(15,21,'Error · mm','start')}<path d="M184 16h25" stroke="#087c78" stroke-width="3"/>${label(216,21,'Forward mean','start')}<path d="M360 16h25" stroke="#aa5615" stroke-width="3" stroke-dasharray="6 4"/>${label(392,21,'Reverse mean','start')}
 ${[amp,0,-amp].map(n=>`<path d="M82 ${y(n)}h475" stroke="#9aafbd" stroke-dasharray="4 3"/>${label(75,y(n)+4,mpNum(n),'end')}`).join('')}
 ${curve('forward','#087c78') + curve('reverse','#aa5615')}
 ${label(82,240,pts[0].x)}${label(320,240,'Target position · mm')}${label(557,240,pts.at(-1).x)}</svg>`
}
const mpSummary=['Axis','Result','Peak error mm','Reversal mm','Repeat range mm','Gain','Offset mm','Predicted peak mm','Review steps/mm']
function mpRow(a,i){
 return [ucAxis[i],a.status,...['error','reversal','repeat','gain','offset','predicted','suggested'].map(k=>mpNum(a[k]))]
}
function mpFiles(p,raw=p.multiPoint){
 const r=mpReview(p,raw),v=r.v
 const checks=r.checks.map(a=>[a.label,a.status,a.detail])
 const columns=['Target','F mean','R mean','R − F','Max range','Max sample SD','Peak error']
 const points=a=>a.points.map(t=>[t.x,t.forward,t.reverse,t.delta,t.range,t.sd,t.error].map(mpNum))
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Machine acceptance · ${esc(v.asset)}</title>
 <style>body{font:14px/1.5 Arial;color:#173349;margin:30px auto;max-width:1100px}h1,h2{color:#10695f}table{border-collapse:collapse;width:100%}td,th{padding:6px;text-align:left;border-bottom:1px solid #c2d3df;overflow-wrap:anywhere}th{background:#e8f2f3}tr,svg{break-inside:avoid}section{break-before:page}@media print{body{margin:0;font-size:9pt}}</style>
 <h1>Machine acceptance · ${r.status}</h1><p>${mpScope}</p><p>Current project · ${esc(p.name)} · ${esc(p.board)} · ${esc(p.revision)} · ${mpKey(p)}<br>Inspection configuration · ${v.key}</p>
 ${mpTable(['Inspection','Record'],[...Object.entries(mpMeta).map(([k,label])=>[label,v[k]]),['Independent reviewer',v.reviewer],['Review report',v.reference]])}
 <h2>Acceptance checks</h2>${mpTable(['Check','Result','Finding'],checks)}
 <h2>Axis summary</h2>${mpTable(mpSummary,r.axes.map(mpRow))}
 <p>Limits use the worst individual absolute error, the greatest difference between forward and reverse means and the largest same-direction range. The green band shows the position tolerance. Scale estimates divide the readback by the fitted gain. Predicted error assumes constant linear gain and unchanged residuals. Independent retesting is required.</p>
 ${r.acceptance?'<h2>Commissioning worksheet</h2>'+mpTable(['Check','Result','Detail'],r.acceptance.results.map(a=>[a.name,a.status,a.detail])):''}
 ${r.bench?'<h2>Bench evidence</h2>'+mpTable(['Check','Result','Detail'],r.bench):''}
 ${r.axes.map((a,i)=>`<section><h2>${ucAxis[i]} axis · ${a.status}</h2><p>${a.points.length?a.coverage.toFixed(1)+'% of travel sampled. Results apply only to measured points.':''}</p><p>${esc(a.notes.join(' '))}</p>
 ${mpTable(Object.values(mpLimits),[Object.keys(mpLimits).map(k=>v.axes[i][k])])}
 ${mpPlot(a,v.axes[i])}${mpTable(columns,points(a))}<h3>Absolute readings · mm</h3>${mpTable(mpColumns,v.axes[i].points)}</section>`).join('')}</html>`
 return {'Acceptance.html':html,'Readings.csv':mpCSV(v),'Summary.csv':csvTable([mpSummary,...r.axes.map(mpRow)]),
  'Position errors.csv':csvTable([['Axis',...columns],...r.axes.flatMap((a,i)=>points(a).map(row=>[ucAxis[i],...row]))]),
  'Inspection.json':JSON.stringify(r,null,2)}
}

function mpState(p){
 const r=mpReview(p,p.multiPoint)
 return [r.stale?'Outdated':r.status==='Incomplete'?'Pending':r.status==='Recorded criteria met'?'Recorded':'Review',r.status]
}
function mpStudio(){
 const p=validate(job)
 let v=p.multiPoint?mpClean(p.multiPoint):mpBlank(p),axis=0,dirtyStudy=false
 const el=k=>$('#mp'+k)
 const formFields={...mpMeta,reviewer:'Independent reviewer',reference:'Review report ID'}
 show('Multi-point calibration & acceptance',`<style>
 dialog:has(#mpHome){width:min(1430px,97vw);max-height:96vh}
 #mpHome{font-size:14px;color:#15304a}
 #mpHome .row{gap:6px;flex-wrap:wrap}
 #mpHome button{display:inline-block;padding:8px 12px;width:auto;margin:0}
 #mpHome input{min-width:0;width:100%;padding:7px}
 #mpHome table{border-collapse:collapse;width:100%;font-size:13px}
 #mpHome th,#mpHome td{padding:6px;text-align:left;border-bottom:1px solid #d1dee5;overflow-wrap:anywhere}
 #mpHome th{background:#eaf2f5}
 #mpHome summary{cursor:pointer;font-weight:bold;padding:10px 0}
 #mpHome .mpFields{display:grid;grid-template-columns:repeat(auto-fit,minmax(126px,1fr));gap:9px;margin-bottom:10px}
 #mpHome .mpGrid{display:grid;grid-template-columns:1.35fr 1fr;gap:20px;margin-top:14px}
 #mpHome section{min-width:0}
 #mpBanner{background:#132f44;color:white;border-radius:10px;padding:14px;margin:10px 0}
 #mpHome button[aria-pressed=true],#mpHome #mpApply{background:#12685d;color:white}
 #mpHome #mpRows td{padding:4px 2px}
 #mpRows{overflow:auto}
 #mpRows input{min-width:68px}
 #mpHome #mpWarning{color:#9c3d21;font-weight:bold}
 #mpHome #mpFacts{background:#edf6f5;padding:12px;line-height:1.6;border-radius:10px}
 #mpHome #mpActions{position:sticky;bottom:0;background:white;padding:10px 0;border-top:1px solid #cedae4}
 @media(max-width:980px){#mpHome .mpGrid{grid-template-columns:1fr}}
 </style><div id="mpHome">
 <div id="mpBanner"></div>
 <details id="mpMeta"><summary>Inspection, gauge and independent review</summary>
 <div class="mpFields" id="mpIdentity"></div>
 <button id="mpRecord">Record independent review</button> <small>Reference an existing review of these readings. Any edits require review again.</small></details>
 <div class="mpGrid"><section>
 <div class="spread"><div class="row" id="mpAxes"></div><div class="row"><button id="mpTemplate">Worksheet CSV</button><button id="mpLoad">Import CSV</button><input id="mpFile" type="file" accept=".csv" hidden></div></div>
 <p id="mpPlan"></p><div class="mpFields" id="mpLimits"></div>
 <p>Enter absolute positions in mm at increasing targets. F and R are three independent readings approaching each target from opposite directions. Use the same datum throughout.</p>
 <div id="mpRows"></div>
 <div class="row"><button id="mpAdd">Add point</button><button id="mpRemove">Remove last</button></div>
 <p id="mpWarning" role="alert"></p>
 <div id="mpFacts"></div>
 </section><section>
 <div id="mpPlot"></div><div id="mpReview"></div>
 <details><summary>Method and limits</summary>
 <p>Peak error uses individual readings. Reversal is the absolute difference between directional means. It can include backlash, compliance and other effects. Repeatability uses the largest range within one direction. The report includes sample standard deviations.</p>
 <p>The graph shows mean position errors and the tolerance band. A straight line fitted to bidirectional means estimates gain and offset. The proposed steps/mm equal readback divided by gain. Scale review requires at least half the travel. This estimate assumes the trend continues over the sampled range. Recheck the entire axis after any adjustment.</p></details>
 </section></div><div class="spread" id="mpActions"><div class="row">
 <button id="mpApply">Apply study</button><button id="mpExport">Acceptance ZIP</button><button id="mpNew">New inspection</button></div>
 <small id="mpNote" role="status"></small></div><small>${mpScope}</small></div>`)
 const note=s=>el('Note').textContent=s
 function numeric(x){
  if(x.validity.badInput)throw Error('Check the numeric entry.')
  return x.value===''?null:x.valueAsNumber
 }
 function read(){
  const a=v.axes[axis]
  const copy=structuredClone(v)
  for(const k of Object.keys(formFields))copy[k]=el(k).value
  for(const k of Object.keys(mpLimits))copy.axes[axis][k]=numeric(el(k))
  copy.axes[axis].points=a.points.map((row,i)=>row.map((_,j)=>numeric(el('P'+i+'_'+j))))
  return mpClean(copy)
 }
 function review(){
  try{
   v=read()
   const r=mpReview(p,v),a=r.axes[axis]
   el('Banner').textContent=r.status+' · '+(v.asset||p.name)+' · '+v.key+' · '+r.axes.filter(t=>t.status==='Within limits').length+' / '+r.axes.length+' axes within limits'
   el('Warning').textContent=r.stale?'Setup changed. Export this inspection and start a new one.':a.notes.join(' ')
   el('Plot').innerHTML=mpPlot(a,v.axes[axis])
   el('Facts').innerHTML=a.points.length?`<b>Peak error ${mpNum(a.error)} mm · Reversal ${mpNum(a.reversal)} mm · Repeat range ${mpNum(a.repeat)} mm</b><br>
   Gain ${mpNum(a.gain)} · Offset ${mpNum(a.offset)} mm · Span ${mpNum(a.span)} mm (${a.coverage.toFixed(1)}% of travel)<br>
   ${a.suggested?'<strong>Review '+mpNum(a.suggested)+' steps/mm · predicted peak '+mpNum(a.predicted)+' mm</strong>':'No scale change proposed.'}`:'Enter 3–20 complete points to calculate errors.'
   el('Review').innerHTML=mpTable(['Review','Result'],r.checks.map(x=>[x.label,x.status]))+'<small>'+esc(r.checks.filter(x=>x.status==='Pending'||x.status==='Review').filter(x=>!x.label.endsWith(' positioning')).map(x=>x.detail).join(' · '))+'</small>'
   el('Apply').disabled=el('Record').disabled=r.stale
   el('Export').disabled=false
   return r
  }catch(e){
   el('Banner').textContent='Invalid draft'
   el('Warning').textContent=e.message
   for(const k of ['Plot','Facts','Review'])el(k).textContent=''
   el('Apply').disabled=el('Record').disabled=el('Export').disabled=true
  }
 }
 function paint(){
  el('Identity').innerHTML=Object.entries(formFields).map(([k,label])=>`<label>${label}<input type="${k==='date'||k==='due'?'date':'text'}" maxlength="100" id="mp${k}" value="${esc(v[k])}"></label>`).join('')
  const a=v.axes[axis],plan=mpPlan(p,axis)
  el('Plan').textContent='Project · '+(plan.travel?plan.travel+' mm travel':'travel unassigned')+' · '+(plan.scale?plan.scale+' steps/mm planned':'scale unassigned')+'. Enter actual controller readback.'
  el('Axes').innerHTML=v.axes.map((_,i)=>`<button aria-pressed="${axis===i}">${ucAxis[i]} axis</button>`).join('')
  Array.from(el('Axes').children).forEach((b,i)=>b.onclick=()=>{if(review()){axis=i;paint()}})
  el('Limits').innerHTML=Object.entries(mpLimits).map(([k,label])=>`<label>${label}<input id="mp${k}" type="number" min="0" step="any" value="${a[k]??''}"></label>`).join('')
  el('Rows').innerHTML='<table><thead><tr>'+mpColumns.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+a.points.map((row,i)=>'<tr>'+row.map((x,j)=>`<td><input id="mpP${i}_${j}" aria-label="${ucAxis[axis]} point ${i+1} ${mpColumns[j]}" type="number" min="0" step="any" value="${x??''}"></td>`).join('')+'</tr>').join('')+'</tbody></table>'
  el('Add').disabled=a.points.length>=20;el('Remove').disabled=a.points.length<=3
  review()
 }
 function changed(){
  dirtyStudy=true;note('Draft · apply and save the project to retain changes.')
 }
 el('Home').oninput=e=>{if(e.target!==el('File')){changed();review()}}
 el('Record').onclick=()=>{
  const r=review()
  if(!r)return
  if(!v.reference||!v.reviewer||!v.inspector||!r.independent){note('Enter an inspector, a separate reviewer and a report reference.');return}
  v.reviewKey=r.reviewKey;changed();review()
 }
 el('Add').onclick=()=>{if(review()){v.axes[axis].points.push(Array(7).fill(null));changed();paint()}}
 el('Remove').onclick=()=>{
  if(!review())return
  const rows=v.axes[axis].points
  if(rows.at(-1).some(x=>x!==null)&&!confirm('Remove this measurement point?'))return
  rows.pop();changed();paint()
 }
 el('Template').onclick=()=>{if(review())download('Position-study.csv',mpCSV(v),'text/csv')}
 el('Load').onclick=()=>el('File').click()
 el('File').onchange=async()=>{
  const file=el('File').files[0],node=el('Home')
  if(!file||!review())return
  try{
   if(file.size>65536)throw Error('Use a worksheet up to 64 KiB.')
   const text=await file.text()
   if(!node.isConnected||!review())return
   const next=mpImport(v,text)
   if(!confirm('Replace the axes listed in this file?'))return
   v=next;changed();paint()
  }catch(e){if(node.isConnected)note(e.message)}
  finally{if(node.isConnected)el('File').value=''}
 }
 el('New').onclick=()=>{
  if(!confirm('Clear this draft? Archive the current report before replacing it.'))return
  v=mpBlank(p);axis=0;changed();paint()
 }
 el('Apply').onclick=()=>{
  const r=review()
  if(!r||r.stale||mpKey(job)!==v.key)return
  job.multiPoint=mpClean(v);markDirty();dirtyStudy=false
  note('Applied. Save the project to retain the study.')
 }
 el('Export').onclick=()=>safe(()=>{if(review())download('Machine-acceptance.zip',engineeringZip(mpFiles(p,v)),'application/zip')})
 const discard=()=>!dirtyStudy||confirm('Discard unapplied measurement changes?')
 modal.querySelector('button').onclick=()=>{if(discard())modal.close()}
 const cancel=e=>{if(!discard())e.preventDefault()}
 modal.addEventListener('cancel',cancel)
 modal.addEventListener('close',()=>modal.removeEventListener('cancel',cancel),{once:true})
 el('Meta').open=!p.multiPoint
 paint()
}
