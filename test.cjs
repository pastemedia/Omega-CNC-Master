const ClipperLib=require('clipper-lib')
const fs=require('node:fs'), assert=require('node:assert/strict')
const src=['catalog','artwork','cam','process','plc','nest','engine','art','hardware','controller','traces','studio','camview','cad','workflow','stable','commission','program','verify','builder','layout','backplane','preflight','axis','guide','finishing','line','components','carrier','routing','bringup','configurator','cyclelab','engineering','stations','assembly','cell','homing','firmware','acceptance','maintenance','motionlab','pcbcheck','boardstudio','customboard','integrated','fabrication','production','deployment','connectivity','platform','iointegration','mcustudio','diagnostics','setupwizard','automation','hmi','modbus','fieldio','drivebench','drivetune','commissionhub','devicecheck','connectiondesk','fwparams','visuallogic','linebench','modular','lineproject','benchdesk','generator','buildmanager','twinlab','feedback','plcbench','pinbridge','rehearsal','monitor','telemetry','vault','journey','compatibility','workspace','profiles','sequencecore','targets','embedded','variants','boardlink','fieldloop','chipdesk','hardwarewatch','recoverylab','firstmotion','cycleflow','platformdesk','controllerwizard','verificationdesk','limitboard','relayboard','procell','families','custommachine','visualprogram','sequencing','visualcompiler','hardwarebench','multipoint','health','twin','harness','distribution','cabinet','motherroute','firststart','fresh','blocks','comms','assistant','suite','unified','app'].map(f=>fs.readFileSync(__dirname+'/web/'+f+'.js','utf8')).join('\n').split("$('#open').innerHTML")[0].replace("/*OMEGA_LD*/''",JSON.stringify(fs.readFileSync(__dirname+'/web/analysis.ld','utf8')))
const document={querySelector:()=>({})}
eval(src+`
assert.equal(library.length,225)
assert.equal(new Set(library.map(t=>t.id)).size,225)
const stats={}
for(let t of library){
 const p=defaults(t.id),r=plan(p)
 assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),p)
 assert.ok(!/NaN|undefined/.test(drawing(p,r)))
 stats[r.k]=(stats[r.k]||0)+1
}
console.log(stats)
const p=defaults('PAP-001')
assert.equal(plan(p).n,8)
assert(drawing(p,plan(p)).includes('x="635" y="302"'))
for(let shape of ["Ellipse","Rectangle"])for(let W of [330,650,900,1200]){let c={...defaults("CNC-002"),shape,W},r=plan(c);for(let [x,y] of contours(c,r).flat())assert(x>=c.m&&y>=c.m&&x<=W-c.m&&y<=c.H-c.m)}
assert.throws(()=>plan({...p,w:1000}))
assert.throws(()=>plan({...p,q:0}))
assert.throws(()=>validate({...p,sequence:['run arbitrary']}))
assert.throws(()=>plan({...defaults('SIG-001'),model:'Summa S1D60'}))
assert.equal(plan(defaults('BND-013')).spine,6.4)
assert.throws(()=>dryRun(defaults('CNC-002')))
const nc=dryRun({...defaults('CNC-002'),controller:'GRBL 1.1',travelX:900,travelY:640})
assert(!/M[34]/.test(nc));assert(nc.includes('G1'))
for(let i=1;i<=60;i++)for(const row of blink(i).trim().split('\\n')){
 const b=Buffer.from(row.slice(1),'hex')
 assert.equal(b[0]+5,b.length)
 assert.equal(b.reduce((a,v)=>a+v,0)%256,0)
}
assert.equal(boardParts(p)[0].pins.length,28)
assert.throws(()=>pcb({...p,axes:5}))
const router={...defaults('CNC-002'),controller:'GRBL 1.1',travelX:900,travelY:640}
for(const t of library){
 const j=defaults(t.id)
 assert.deepEqual(compileCycle(j).map(e=>e.op),j.sequence)
 if(kind(t)==='path')assert(motion(j).paths.length)
}
for(const changes of [
 {sequence:['Stop']},{sequence:['Route','Stop']},{sequence:['Inspect']},
 {sequence:['Wait for sensor','Route'],sensor:'Off'},
 {sequence:['Repeat','Route']},{sequence:['End repeat']},
 {sequence:['Eject','Route']},{travelX:20},{travelY:1},{limits:'20 × 20 mm'},
 {limits:'not a measurement'},{maxFeed:99},{travelZ:1,cutDepth:2},
 {side:'Outside',diameter:8},{travelY:0},{feed:0},{passDepth:0}
])assert.throws(()=>dryRun({...router,...changes}),undefined,JSON.stringify(changes))
assert(station('CNC-016').includes('Drill'))
assert(station('LAS-004').includes('Mark'))
assert.deepEqual(station('PKG-007'),['Fold','Glue'])
const loop={...router,q:1,sequence:['Repeat','Route','Count','End repeat','Delay'],delay:900}
assert.equal(compileCycle(loop).at(-1).count,2)
assert.equal(compileCycle(loop).at(-1).elapsed,900)
assert.equal(dryRun(loop).match(/G0 X/g).length,2)
assert.equal(dryRun({...router,q:1,thickness:5,cutDepth:4,passDepth:1.5}).match(/G0 X/g).length,3)
assert.equal(compileCycle({...router,sequence:['If sensor','Route','End if','Inspect'],sensor:'Off'}).length,2)
assert.throws(()=>compileCycle({...router,sequence:['Repeat','Repeat','Route','End repeat','End repeat'],repeat:100}))
const disc={...router,W:100,H:100,w:100,h:100,m:0,q:1,shape:'Ellipse'}
assert.equal(plan(disc).metrics[2][1],'78.54%')
assert.equal(plan({...disc,shape:'Polyline',points:[[0,0],[1,0],[1,1],[0,0]]}).metrics[2][1],'50%')
assert.equal(plan({...disc,shape:'Polyline',points:[[0,0],[1,1]]}).metrics[2][1],'Open path')
assert.equal(motion({...router,diameter:2,side:'Inside'}).paths[0].length,5)
assert.equal(Math.min(...motion({...router,diameter:2,side:'Outside'}).paths[0].map(v=>v[0])),4)
const tiled={...router,W:100,H:100,w:60,h:40,gap:0,m:0,layout:'Mixed rows'}
assert.equal(plan(tiled).n,3)
assert.equal(plan({...tiled,grain:'Fixed'}).n,2)
const booklet=defaults('BND-013')
assert.equal(signatureCSV(booklet).split(String.fromCharCode(10))[1].trim(),'1,1,16,1,2,15,0')
assert.equal(plan({...defaults('BND-001'),foldType:'Roll',shorten:3}).panel,301)
assert.throws(()=>plan({...defaults('PRT-003'),registration:true}))
assert.equal(plan({...defaults('PRT-003'),gripper:100}).n,4)
assert.equal(quote({...p,markup:20,mediaCost:10},plan(p)).total,156)
assert.equal(controllerReport(['$130=200','$131=400','$132=10'].join(String.fromCharCode(10)))[1].travel,400)
assert.throws(()=>controllerReport('bad data'))
const legacy=structuredClone(router)
for(const k of Object.keys(extra))delete legacy[k]
assert.equal(validate(legacy).travelX,0)
for(const axes of [2,3]){
 const design=pcb({...p,axes})
 assert(design.includes('(segment'))
 assert(!design.includes('NaN'))
}
const cut=points=>({layer:'Cut',points})
const outside=cut([[10,10],[110,10],[110,110],[10,110],[10,10]])
const hole=cut([[30,30],[30,50],[50,50],[50,30],[30,30]])
const score={layer:'Score',points:[[10,60],[110,60]]}
const guideSample={layer:'Guide',points:[[0,0],[500,400]]}
const composite={...router,...bundle([outside,hole,score,guideSample]),q:2}
assert.equal(composite.paths.length,3)
assert.equal(composite.w,100)
assert.equal(composite.h,100)
assert.equal(area(composite,'path'),9600)
assert.equal(contours(composite,plan(composite)).length,6)
assert.equal(layerAt(composite,5),'Score')
assert.throws(()=>dryRun(composite),/Mixed operations/)
assert.equal(dryRun({...router,...bundle([outside,hole]),q:1}).match(/G0 X/g).length,2)
assert.equal(bundle([outside]).shape,'Polyline')
assert.throws(()=>bundle([guideSample]))
assert.throws(()=>validate({...router,roles:['Cut']}))
assert.throws(()=>validate({...composite,paths:[{layer:'Other',points:[]}]}))
assert.throws(()=>validate({...composite,paths:[cut([[2,3],[0,0]])]}))
assert.throws(()=>validate({...composite,paths:[]}))
assert.deepEqual(validate(JSON.parse(JSON.stringify(composite))),composite)
const dxfFile=[0,'SECTION',2,'ENTITIES',0,'LINE',8,'SCORE_REVIEW',10,10,20,25,11,40,21,5,0,'LWPOLYLINE',90,3,70,1,10,10,20,25,10,20,20,5,10,40,20,25,0,'ENDSEC']
const asLines=a=>a.join(String.fromCharCode(10))
assert.deepEqual(dxfGeometry(asLines(dxfFile))[0],{points:[[0,0],[30,20]],closed:false,role:'Score'})
assert.equal(dxfGeometry(asLines(dxfFile))[1].closed,true)
assert.throws(()=>dxfGeometry(asLines(dxfFile).replace('LINE','ARC')))
assert.equal(dxfGeometry(asLines([9,'$INSUNITS',70,1,...dxfFile]))[0].points[1][0],762)
assert.throws(()=>dxfGeometry(asLines([9,'$INSUNITS',70,2,...dxfFile])))
const sampleMill={...router,diameter:4,cutDepth:3,passDepth:1.25,travelZ:10,controller:'GRBL 1.1 XYZ',q:1,w:60,h:35,m:10}
const detail=motion(sampleMill)
assert.deepEqual(detail.moves.filter(v=>v.kind==='plunge').map(v=>v.z),[-1.25,-2.5,-3])
assert.equal(detail.moves.at(-1).z,3)
assert.equal(detail.stats.cut,570)
assert(detail.moves.every((v,i,a)=>!i||v.minutes>=a[i-1].minutes))
assert(dryRun(sampleMill).includes('G1 Z-3 F100'))
assert(dryRun({...sampleMill,controller:'LinuxCNC XYZ'}).endsWith('M30'))
assert.throws(()=>dryRun({...sampleMill,travelZ:0}),/Z travel/)
assert.throws(()=>motion({...sampleMill,travelZ:5}),/Z travel/)
assert.throws(()=>motion({...sampleMill,keepX:30,keepY:8,keepW:10,keepH:10}),/exclusion/)
assert.throws(()=>motion({...sampleMill,keepX:4,keepY:310,keepW:10,keepH:30}),/rapid/)
const bridge=motion({...sampleMill,tabCount:4,tabHeight:.75})
assert.equal(bridge.moves.filter(v=>v.kind==='bridge'&&v.z===-2.25).length,8)
assert.throws(()=>dryRun({...sampleMill,controller:'GRBL 1.1',tabCount:2}),/XYZ/)
const pocket=motion({...sampleMill,strategy:'Pocket'})
assert(pocket.paths.length>2)
assert(pocket.paths.flat().every(([x,y])=>x>=12&&x<=68&&y>=12&&y<=43))
assert.throws(()=>motion({...sampleMill,strategy:'Pocket',diameter:40}),/large|fits/)
assert.throws(()=>motion({...sampleMill,strategy:'Pocket',stepOver:99}))
const island=motion({...sampleMill,...bundle([outside,hole]),strategy:'Pocket'})
assert(island.paths.flat().every(([x,y])=>x<=30||x>=50||y<=30||y>=50))
const drillJob={...sampleMill,strategy:'Drill',shape:'Ellipse',w:4,h:4}
const drill=motion(drillJob)
assert.deepEqual(drill.paths[0],[[12,12],[12,12]])
assert.equal(drill.stats.cut,0)
assert.throws(()=>motion({...drillJob,h:9}),/circles/)
assert.throws(()=>motion({...drillJob,shape:'Rectangle'}),/circular/)
assert.throws(()=>dryRun({...sampleMill,sequence:['Stop']}))
assert.throws(()=>dryRun({...sampleMill,sequence:['Wait for sensor','Route'],sensor:'Off'}))
const plot={...defaults('SIG-001'),controller:'HP-GL review',travelX:900,travelY:640,W:600,q:1}
assert(dryRun(plot).startsWith('IN;PA;'))
assert.throws(()=>dryRun({...plot,W:900}),/HP-GL/)
const last={...router,q:9,m:5,gap:0,sheetIndex:2}
assert.equal(motion(last).paths.length,1)
assert.throws(()=>motion({...last,sheetIndex:3}),/sheet/)
const smallGroup=motion({...composite,diameter:2,side:'Outside',q:1})
assert.equal(smallGroup.items[0].layer,'Score')
assert.equal(bounds(smallGroup.paths[1]).X-bounds(smallGroup.paths[1]).x,18)
assert.equal(bounds(smallGroup.paths[2]).X-bounds(smallGroup.paths[2]).x,102)
assert.equal(motion({...composite,camLayer:'Score',q:1}).paths.length,1)
assert.throws(()=>motion({...composite,camLayer:'Engrave'}),/layer/)
assert(dryRun({...composite,camLayer:'Cut'}).includes('G21'))
const fast={...router,q:8,order:'Nearest eligible'}
assert(motion(fast).stats.rapid<motion({...fast,order:'Drawing order'}).stats.rapid)
assert(motion({...sampleMill,direction:'Clockwise'}).paths[0][1][0]>10)
assert(motion({...sampleMill,direction:'Counterclockwise'}).paths[0][1][1]>10)
const filled={...sampleMill,strategy:'Hatch',hatchPitch:3,...bundle([outside,hole])}
const fillPlan=motion(filled)
assert(fillPlan.paths.length>30)
for(const [[x,y],[X,Y]] of fillPlan.paths){
 assert.equal(y,Y)
 if(y>30&&y<50)assert(Math.max(x,X)<=30||Math.min(x,X)>=50)
}
assert(motion({...filled,hatchAxis:'Vertical'}).paths.every(a=>a[0][0]===a[1][0]))
assert.throws(()=>motion({...filled,hatchPitch:0}))
assert.throws(()=>dryRun({...composite,camLayer:'Score'}),/Engrave/)
assert(dryRun({...composite,camLayer:'Score',strategy:'Engrave'}).includes('G1'))
const headStart=sampleMove(sampleMill,detail,0)
assert.deepEqual([headStart.x,headStart.y,headStart.z],[0,sampleMill.H,sampleMill.clearance])
assert.equal(sampleMove(sampleMill,detail,1).z,3)
const raised=bridge.moves.find(v=>v.kind==='bridge')
assert.equal(sampleMove(sampleMill,bridge,raised.minutes/bridge.minutes).z,-2.25)
assert.deepEqual(validate(JSON.parse(JSON.stringify(filled))),filled)
const signJob=JSON.parse(fs.readFileSync('examples/06-Layered-sign.ocnc')).project
const sheet=operationPlan(validate(signJob),true)
assert.equal(sheet.rows.length,3)
assert.equal(sheet.changes,1)
assert.equal(sheet.rows[2].settings.camLayer,'Cut')
assert.equal(sheet.minutes,sheet.rows.reduce((sum,row)=>sum+row.minutes,0))
assert(sheet.rows.every(row=>row.simulation.includes('G21')))
assert.throws(()=>operationPlan({...signJob,travelZ:4}),/Operation 3/)
assert.throws(()=>operationPlan({...signJob,controller:'Unspecified'},true),/Operation 1/)
assert.throws(()=>operationPlan({...signJob,paths:signJob.paths.filter(a=>a.layer!=='Score')}),/Operation 2/)
assert.throws(()=>operationPlan({...signJob,operations:Array(13).fill(signJob.operations[0])}),/12/)
assert.throws(()=>validate({...signJob,operations:[{...signJob.operations[0],keepW:0}]}),/Invalid CAM/)
assert.throws(()=>validate({...signJob,operations:[{...signJob.operations[0],feed:NaN}]}),/Invalid CAM/)
assert.throws(()=>operationPlan({...signJob,operations:[{...signJob.operations[0],camLayer:'All'}]}),/one CAM layer/)
const oldSign={...signJob}
delete oldSign.operations
assert.deepEqual(validate(oldSign).operations,[])
const batchJob=validate(JSON.parse(fs.readFileSync('examples/07-Mixed-sign-batch.ocnc')).project)
const packing=nestPlan(batchJob)
assert.equal(packing.count,5)
assert.equal(packing.cost,72)
assert.equal(packing.used,22875)
assert.equal(packing.sheets[0].items.length,2)
assert(nestSVG(packing.sheets[0]).includes('polygon'))
assert(nestCSV(batchJob,packing).includes('Corner bracket'))
for(const s of packing.sheets)for(const [i,a] of s.items.entries()){
 assert(a.pts.every(([x,y])=>x>=5000&&x<=(s.w-5)*1000&&y>=5000&&y<=(s.h-5)*1000))
 assert(!s.items.slice(i+1).some(b=>nestOverlap(a,b,3000)))
}
assert.throws(()=>nestPlan({...batchJob,gap:6}),/No layout/)
assert.throws(()=>nestPlan({...batchJob,stockSizes:batchJob.stockSizes.slice(0,1)}),/No layout/)
assert.throws(()=>nestPlan({...batchJob,material:'Paper'}),/matching material/)
assert.throws(()=>nestPlan({...batchJob,gap:0}),/gap/)
assert.throws(()=>validate({...batchJob,batch:[{...batchJob.batch[0],points:[[0,0],[5000,3000],[0,3000],[4000,0]]}]}),/self-intersections/)
const narrow={...batchJob,batch:[nestPart({...batchJob,rotate:true,shape:'Rectangle',w:50,h:20,q:1})],stockSizes:[{w:30,h:60,qty:1,cost:8}]}
assert.equal(nestPlan(narrow).sheets[0].items[0].angle,90)
assert.throws(()=>nestPlan({...narrow,grain:'Fixed'}),/No layout/)
const cheap={...narrow,stockSizes:[...narrow.stockSizes,{w:90,h:90,qty:1,cost:3}]}
assert.equal(nestPlan(cheap).cost,3)
assert.equal(nestPlan({...cheap,stockSizes:cheap.stockSizes.map(s=>({...s,cost:0}))}).area,1800)
assert.deepEqual(nestPlan(batchJob),packing)
const circleFile=asLines([0,'SECTION',2,'ENTITIES',0,'CIRCLE',8,'Engrave',10,40,20,50,40,10,0,'ARC',10,40,20,50,40,10,50,270,51,90,0,'ENDSEC'])
const [importedCircle,half]=dxfGeometry(circleFile)
assert.equal(importedCircle.closed,true)
assert.equal(importedCircle.role,'Engrave')
assert.equal(half.closed,false)
assert(Math.abs(dist(half.points[0],half.points.at(-1))-20)<.001)
assert.throws(()=>trayNet(30,20,10,11))
assert.throws(()=>registrationGuides(20,20,1,4))
const die=validate(JSON.parse(fs.readFileSync('examples/08-Tray-and-guides.ocnc')).project)
assert.equal(die.roles.filter(k=>k==='Guide').length,8)
assert.equal(motion(die).paths.length,5)
assert.equal(motion({...die,camLayer:'Score',strategy:'Engrave'}).paths.length,8)
for(const [i,s] of packing.sheets.entries()){
 const transferred=sheetCAM(batchJob,s,i+1)
 assert.equal(transferred.controller,'Unspecified')
 assert.deepEqual(contours(transferred,plan(transferred)),s.items.map(a=>realRing(a.pts.map(([X,Y])=>({X,Y})))))
 assert.equal(motion(transferred).paths.length,s.items.length)
}
for(const board of Object.keys(platforms))for(const axes of [2,3,4,5]){
 const config=validate({...router,board,axes}),d=checkedDesign(config)
 assert.equal(new Set(d.pins).size,axes*3+1)
 assert.equal(d.headers.length,axes+1)
 assert.equal(virtualCycle(config,Array(axes).fill(false),false).steps.length,axes)
 assert.equal(virtualCycle(config,Array(axes).fill(true),false).steps.length,0)
 assert.equal(virtualCycle(config,Array(axes).fill(false),true).state,'STOP')
 assert.equal(virtualCycle({...config,limitType:'Normally open'},Array(axes).fill(true),false).state,'READY')
 assert(!/digitalWrite|pinMode|analogWrite/.test(virtualSketch(config)))
 const dup={...config,ioMap:d.pins.map((v,i)=>i? v:d.pins[1])}
 for(const emit of [carrierSchematic,carrierPCB,virtualSketch,wiringSVG])assert.throws(()=>emit(dup),/assigned/)
}
const espJob={...router,board:'ESP32'}
assert.throws(()=>checkedDesign({...espJob,ioMap:design(espJob).pins.map((v,i)=>i?v:'GPIO34')}),/input only/)
assert.throws(()=>validate({...router,ports:[1,0,0]}))
assert.throws(()=>validate({...router,partCosts:[0,-1,2,3,4]}))
assert.throws(()=>validate({...router,ioMap:['D99']}))
const carrierExample=validate(JSON.parse(fs.readFileSync('examples/09-Pico-controller.ocnc')).project)
assert.equal(checkedDesign(carrierExample).total,2415)
assert.equal(checkedDesign(carrierExample).headers[1].x,64)
assert(carrierPCB(carrierExample).includes('/GP0_X_STEP'))
assert(carrierSchematic(carrierExample).includes('GP0_X_STEP'))
const logicJob=validate(JSON.parse(fs.readFileSync('examples/10-Feeder-PLC.ocnc')).project)
const benchPLC=newScan()
const scans=(n=1)=>{for(let i=0;i<n;i++)scanPLC(logicJob,benchPLC)}
const virtual=benchPLC.bits
virtual.I0=true;scans(6);assert(!virtual.M0&&!virtual.Q0)
virtual.I1=true;scans(4);assert.equal(benchPLC.values.T0,400);assert(!virtual.Q0)
scans();assert(virtual.Q0&&virtual.T0)
virtual.I2=true;scans(10);assert.equal(benchPLC.values.C0,1)
for(let j=0;j<2;j++){virtual.I2=false;scans();virtual.I2=true;scans()}
assert(virtual.C0&&!virtual.Q0&&virtual.Q1)
virtual.I4=true;scans();virtual.I4=false;scans()
assert.equal(benchPLC.values.C0,0)
virtual.I5=true;scans();assert(virtual.Q1)
virtual.I3=true;scanPLC(logicJob,benchPLC,true)
assert(virtual.A0&&!virtual.Q0&&!virtual.Q1)
virtual.I3=false;scans();assert(virtual.A0&&!virtual.Q1)
scanPLC(logicJob,benchPLC,true);assert(!virtual.A0&&virtual.Q1)
assert.deepEqual(benchPLC.history.map(e=>e[2]),['Raised','Condition cleared','Acknowledged'])
scans(510);assert.equal(benchPLC.trace.length,500)
assert.equal(plcCSV(benchPLC).split(String.fromCharCode(10)).length,501)
assert.equal(plcWarnings(logicJob).length,0)
assert(plcWarnings({...logicJob,rungs:logicJob.rungs.slice().reverse()}).length>0)
assert.throws(()=>checkPLC({...logicJob,rungs:[...logicJob.rungs,logicJob.rungs[0]]}))
for(const bad of [{preset:12},{branches:[['!BAD']]},{branches:[[]]},{reset:'I0'}]){
 assert.throws(()=>checkPLC({...logicJob,rungs:[{...logicJob.rungs[2],...bad}]}))
}
assert.throws(()=>checkPLC({...logicJob,widgets:[{tag:'I0',label:'',wide:false}]}))
assert(plcST(logicJob).includes('PrevC0'))
assert(!plcST(logicJob).includes('%Q'))
const oldPLC={...logicJob}
delete oldPLC.rungs;delete oldPLC.widgets
assert.deepEqual(validate(oldPLC).rungs,[])
for(const t of library){
 const seed=wizardBase(t.id)
 const fields=Object.fromEntries(wizardFields(seed).map(([k])=>[k,String(seed[k])]))
 const created=wizardProject(seed,fields)
 assert.equal(created.id,t.id)
 assert(reviewProject(created).rows.some(a=>a.tab===0&&a.status==='Checked'))
 assert(projectReport(created).includes('PLANNING REPORT'))
}
const builtins=fs.readdirSync('examples').filter(v=>v.endsWith('.ocnc')).sort().map(v=>JSON.parse(fs.readFileSync('examples/'+v)).project)
assert.equal(builtins.length,20)
for(let i=0;i<builtins.length;i++){
 const preset=wizardBase('sample-'+i,builtins)
 const created=wizardProject(preset,{})
 assert.deepEqual(created,builtins[i])
 assert.equal(reviewProject(created).rows.filter(v=>v.status==='Fix').length,0,created.name)
}
assert.throws(()=>wizardProject(router,{q:0}))
assert.throws(()=>wizardProject(router,{name:'  '}))
assert.throws(()=>wizardProject(batchJob,{material:'Vinyl'}))
assert.equal(wizardProject(carrierExample,{board:'ESP32'}).ioMap.length,0)
assert(reviewProject({...router,travelX:1}).rows.some(v=>v.status==='Fix'))
assert(!projectReport({...router,name:'<script>alert(1)</script>'}).includes('<script>'))
const existing=builtins.map((p,i)=>({key:String(i),p}))
const backup=projectArchive(existing)
assert.deepEqual(archiveProjects(backup),builtins)
assert.throws(()=>archiveProjects('{}'))
assert.throws(()=>archiveProjects(JSON.stringify({...JSON.parse(backup),projects:[router,{id:'UNKNOWN'}]})))
const copies=restoreCopies(existing,archiveProjects(backup))
assert.equal(copies.length,2*existing.length)
assert.equal(new Set(copies.map(e=>e.key)).size,2*existing.length)
assert.equal(new Set(copies.map(e=>e.p.name)).size,2*existing.length)
assert.deepEqual(copies.slice(existing.length),existing)
assert.equal(projectArchive(existing).includes('restored'),false)
const hugeLayout={...router,layout:'Mixed rows',W:1000,H:1000,m:0,w:6,h:9,gap:0,q:5,travelX:0,travelY:0}
const hugePlan=plan(hugeLayout)
assert(hugePlan.n>5000)
assert(contours(hugeLayout,hugePlan).flat(2).every(Number.isFinite))
assert.deepEqual(parseXY(asLines(['X,Y','1,2','3,4'])),[[1,2],[3,4]])
assert.deepEqual(parseXY(asLines(['X;Y','1;2','3;4'])),[[1,2],[3,4]])
assert.deepEqual(parseXY(asLines(['X','1','3'].map((x,i)=>x+String.fromCharCode(9)+['Y','2','4'][i]))),[[1,2],[3,4]])
assert.throws(()=>parseXY(asLines(['x,y','0,1','NaN,3'])))
const inchShape=asLines([9,'$INSUNITS',70,1,0,'SECTION',2,'ENTITIES',0,'LWPOLYLINE',90,3,70,1,10,0,20,0,10,1,20,0,10,1,20,2,0,'ENDSEC'])
assert.deepEqual(parseXY(inchShape),[[0,50.8],[25.4,50.8],[25.4,0],[0,50.8]])
assert.throws(()=>parseXY(asLines(dxfFile)))
assert.deepEqual(parseXY('<svg width="2in" height="1in" viewBox="2 3 20 10"><polygon points="2,3 22,3 22,13"/></svg>'),[[0,0],[50.8,0],[50.8,25.4],[0,0]])
assert.throws(()=>svgFrame({width:'12cm',height:'2cm',viewBox:'0 0 10 10'}))
const exportLines=[{role:'Cut',points:[[0,0],[5,0],[5,5],[0,0]]},{role:'Guide',points:[[1,1],[1,4]]}]
assert.deepEqual(dxfGeometry(cadDXF(exportLines)),[{role:'Cut',closed:true,points:[[0,0],[5,0],[5,5]]},{role:'Guide',closed:false,points:[[1,1],[1,4]]}])
assert.throws(()=>validate({...router,tool:'Unknown tool'}))
const equip=equipmentPreset({...router,make:'Demo',travelX:1200},'Shop router')
const applied=applyEquipment(router,equip)
assert.equal(applied.make,'Demo')
assert.equal(applied.controller,router.controller)
assert.throws(()=>applyEquipment({...router,W:1500},equip))
assert.throws(()=>applyEquipment(defaults('PAP-001'),equip))
assert.throws(()=>applyEquipment(router,equipmentPreset({...router,maxFeed:10},'Low')))
for(const project of builtins.slice(0,8))assert.equal(formatSimulation(project,motion(project)),dryRun(project))
for(const project of builtins){
 const advice=setupAdvice(project,plan(project))
 assert.ok(advice.length&&!/NaN|undefined/.test(advice.join(' ')),project.name)
 const options=stockChoices(project)
 assert.ok(options.every((v,i)=>!i||options[i-1].area<=v.area))
 for(const v of options)assert.equal(v.count,Math.ceil(project.q/plan({...project,W:v.W,H:v.H}).n))
}
assert.equal(stockChoices({...builtins[10],travelX:5}).length,0)
assert.ok(!stockChoices({...builtins[10],grain:'Fixed'}).some(v=>v.W===420&&v.H===297))
assert.equal(inspectLibrary('{').rejected,1)
const damaged=inspectLibrary(JSON.stringify([...existing,null,existing[0],{key:'bad key',p:builtins[0]}]))
assert.equal(damaged.rejected,3)
assert.deepEqual(damaged.entries,existing)
const blank11=cartonBlank(70,110,40,12,20,2)
assert.deepEqual([blank11.width,blank11.height,blank11.lines.length],[232,150,13])
assert.equal(cartonBlank(70,110,40,12).lines.length,5)
assert(closed(blank11.lines[0].points))
assert.throws(()=>cartonBlank(70,110,40,12,20,21))
assert.throws(()=>cartonBlank(70,110,40,41))
assert.throws(()=>plan({...defaults('PRT-003'),model:'Heidelberg Speedmaster SX 52-4',W:530,H:365}),/published/)
assert.equal(archiveProjects(batchArchive(batchJob,packing)).length,3)
assert.throws(()=>nestPlan({...batchJob,travelX:1}),/limits/)
assert.equal(nestPlan({...batchJob,stockSizes:[...batchJob.stockSizes,{w:999,h:999,cost:1,qty:5}]}).excluded,1)
const prof11=firmwareProfile(carrierExample)
assert.deepEqual(firmwareProfile(applyLogic(router,prof11)),prof11)
assert.throws(()=>applyLogic(router,{...prof11,pins:{...prof11.pins,X_DIR:prof11.pins.X_STEP}}))
assert.throws(()=>applyLogic(router,{...prof11,board:'invalid'}))
assert.equal(carrierPCB(carrierExample).split('np_thru_hole').length,5)
assert(connectorTable(carrierExample).includes('J2,1,GP0_X_STEP,J1,1'))
assert(statusReport('<Idle|MPos:1,2,-3.1><Alarm|WPos:4,5,6>').includes('Work XYZ'))
assert.throws(()=>statusReport('<Idle|MPos:1,NaN,2>'))
assert.throws(()=>statusReport('<Run|MPos:1,2,3|WPos:4,5,6>'))
assert.throws(()=>controllerReport(['$130=1','$130=2'].join(String.fromCharCode(10))),/Duplicate/)
const first12={id:'CNC-002',name:'Study',firmware:'Test',controller:'GRBL 1.1 XYZ',pattern:'Rectangle',axes:[{travel:200,limit:800,steps:80,commanded:100,actual:80},{travel:150,limit:900},{travel:25,limit:400}],W:100,H:80,w:40,h:30,m:10,diameter:3,feed:200,plunge:80,clearance:3,thickness:3,cutDepth:1,passDepth:.5}
assert.equal(axisScale(80,100,80),100)
assert.throws(()=>axisScale(80,20,0))
assert.equal(controllerReport(['$130=100','$131=80'].join(String.fromCharCode(10)),2).length,2)
for(const pattern of ['Rectangle','Ellipse','Drill','Pocket']){
 const {p,m,code}=firstProgram({...first12,pattern})
 assert.equal(p.maxFeed,400)
 assert(p.drives.includes('review 100 steps/mm'))
 // The XYZ post adds a clearance block before the simulated CAM moves.
 const parsed12=reviewLinear(p,code).moves
 assert.deepEqual(parsed12[0],{x:0,y:0,z:p.clearance,fast:true,line:4})
 assert.equal(parsed12.length,m.moves.length+1)
}
const router12=firstProgram(first12)
assert.throws(()=>firstProgram({...first12,feed:450}),/maximum/)
assert.throws(()=>firstProgram({...first12,W:240}),/travel/)
assert.throws(()=>firstProgram({...first12,m:0}),/radius/)
assert.throws(()=>firstProgram({...first12,clearance:25}),/Z travel/)
for(const [id,controller] of [['LAS-001','GRBL 1.1'],['SIG-001','HP-GL review']]){
 const {p,code}=firstProgram({...first12,id,controller,axes:first12.axes.slice(0,2)})
 assert.equal(p.axes,2)
 if(id==='LAS-001')assert(reviewLinear(p,code).linear>0)
 else assert(code.startsWith('IN;PA;'))
}
const check12=(...lines)=>reviewLinear(router12.p,['G21 G90 G94','G0 Z3','G0 X10 Y10',...lines,'G0 Z3','M2'].join(String.fromCharCode(10)))
assert.equal(check12('G1 X20 F100').linear,10)
for(const bad of ['G1 X200 F100','G1 Z-3 F50','G1 X30 F401','G1 X20 X30 F20','G91','G2 X5','M3','G1 X5','G0 Z-1','G1 X20 Z0 F100'])assert.throws(()=>check12(bad,'G1 X20 F100'),/Line 4/)
assert.throws(()=>check12('G1 Z-1 F50','G0 X40'),/clearance/)
assert.throws(()=>reviewLinear({...router12.p,keepX:20,keepY:0,keepW:5,keepH:80},router12.code),/zone/)
const grid13={...first12,pattern:'Drill array',columns:3,rows:2,pitchX:20,pitchY:15}
const drill13=firstProgram(grid13)
assert.equal(drill13.m.items.length,6)
assert.equal(drill13.m.moves.filter(m=>m.kind==='plunge').length,12)
assert.equal(reviewLinear(drill13.p,drill13.code).moves.length,drill13.m.moves.length+1)
assert.throws(()=>firstProgram({...grid13,pitchX:2}),/pitch/)
assert.throws(()=>firstProgram({...grid13,columns:100}),/144/)
assert.throws(()=>firstProgram({...grid13,pitchY:100}),/fit/)
const setup13={drive:driveTypes[0],contact:switchTypes[0],rows:[0,1,2].map(i=>({pulses:200,micro:8,ratio:1,lead:8,travel:[200,150,25][i],rate:[800,900,400][i],accel:30,negative:i===2,reverse:i===1}))}
assert.equal(motorPlan(setup13.rows[0],false).scale,200)
assert.throws(()=>motorPlan(setup13.rows[0],true),/Servo/)
assert.throws(()=>motorPlan({...setup13.rows[0],rate:30000},false),/30 kHz/)
assert.throws(()=>cleanSetup({...setup13,rows:[]}))
const configured13=grblProject(drill13.p,setup13)
assert.deepEqual(validate(JSON.parse(JSON.stringify(configured13))).grblSetup,setup13)
assert.deepEqual(checkedDesign(configured13).map,grblMap)
assert.throws(()=>grblProject({...configured13,board:'ESP32',ioMap:[]},setup13))
assert.throws(()=>grblProject({...configured13,feed:2000},setup13))
const u113=boardParts(configured13)[0].pins
for(const [k,v] of Object.entries(grblMap))assert.equal(u113[(+v.slice(1))+(+v.slice(1)<5?1:5)],k)
const worksheet13=setupReport(setup13,['$100=100','$20=1','$22=0'].join(String.fromCharCode(10)))
assert(worksheet13.includes('reported 100 · review difference'))
assert(worksheet13.includes('Conflict')&&worksheet13.includes('negative mask · 4')&&worksheet13.includes('invert mask · 2'))
assert.throws(()=>setupReport(setup13,['$100=1','$100=2'].join(String.fromCharCode(10))))
assert(switchTestHex().endsWith(':00000001FF'+String.fromCharCode(10)))
assert.throws(()=>checkStock({...defaults('PRT-003'),model:'Heidelberg Speedmaster SX 52-4'}),/published/)
const block14={kind:'Rectangle',x:15,y:15,w:30,h:25,feed:150,depth:1}
const ops14=['Rectangle','Line','Circle','Drill'].map(kind=>({...block14,kind,x:40,y:40,w:10}))
const sample14=blockProgram(router12.p,ops14)
assert.equal(sample14.moves.filter(a=>a.z===-1&&!a.fast).length,73)
assert.equal(sample14.code.split('(Block ').length,5)
assert.deepEqual(validate({...router12.p,programBlocks:ops14}).programBlocks,ops14)
assert.throws(()=>blockProgram(router12.p,[{...block14,x:94}]),/Block 1/)
assert.throws(()=>blockProgram(router12.p,[{...block14,depth:2}]),/depth/)
assert.throws(()=>blockProgram(router12.p,[{...block14,feed:9999}]),/feed/)
assert.throws(()=>blockProgram({...router12.p,keepX:20,keepY:0,keepW:2,keepH:80},[block14]),/zone/)
assert.throws(()=>cleanBlocks(router12.p,Array(61).fill(block14)))
const l14=firstProgram({...first12,id:'LAS-001',controller:'GRBL 1.1',axes:first12.axes.slice(0,2)}).p
assert(!blockProgram(l14,[block14]).code.includes(' Z'))
assert.throws(()=>blockProgram(l14,[ops14.at(-1)]))
assert(blockProgram({...router12.p,controller:'LinuxCNC XYZ'},[block14]).code.endsWith('M30'))
assert.equal(measurementReview(80,100,[99,99,99],.01).suggested,80.808)
assert(measurementReview(80,100,[98,99,99],.05).unstable)
assert.equal(measurementReview(80,100,[100,100,100],.05).suggested,null)
assert.throws(()=>measurementReview(80,100,[0,0,0],.01))
const image14=Buffer.from(switchTestHex())
assert.equal(imageReview(unoTarget,image14).size,22)
assert.throws(()=>imageReview(unoTarget,Buffer.from(switchTestHex().replace(':10',':20'))))
assert.throws(()=>imageReview(unoTarget,Buffer.from(switchTestHex().repeat(2))))
assert.throws(()=>imageReview(unoTarget,Buffer.from(':01800000017E'+String.fromCharCode(10)+':00000001FF')),/outside/)
const uf14=Buffer.alloc(512)
for(const [k,v] of [[0,0x0a324655],[4,0x9e5d5157],[8,8192],[12,0x10000000],[16,256],[24,1],[28,0xe48bff56],[508,0x0ab16f30]])uf14.writeUInt32LE(v,k)
assert.equal(imageReview('Pico W',uf14).size,256)
uf14.writeUInt32LE(0,28)
assert.throws(()=>imageReview('RP2040',uf14))
const machine15=machineFile(configured13),next15=newMachine(JSON.parse(JSON.stringify(machine15)))
assert.deepEqual(machineFile(next15),machine15)
assert.deepEqual(next15.paths,[])
assert.equal(next15.intent,'New machine')
assert.equal(next15.rungs.length,4)
assert.equal(next15.grblSetup.rows[1].reverse,true)
assert.throws(()=>newMachine({...machine15,equipment:{}}),/Incomplete/)
assert.throws(()=>newMachine({...machine15,hardware:{...machine15.hardware,pins:{...machine15.hardware.pins,X_STEP:'D5'}}}),/assigned/)
assert.throws(()=>newMachine({...machine15,equipment:{...machine15.equipment,travelZ:0}}),/limits/)
assert.throws(()=>newMachine({...machine15,equipment:{...machine15.equipment,travelX:220}}),/Reconcile/)
assert.throws(()=>newMachine({...machine15,id:'SIG-001'}))
for(const board of Object.keys(platforms)){
 for(const [id,[title,posts15]] of Object.entries(cncFamilies)){
  const p={...defaults(id),board,axes:id==='CNC-002'?3:2,travelX:300,travelY:200,travelZ:id==='CNC-002'?50:0,maxFeed:500,controller:posts15[0],machineModel:'Workshop'}
  if([unoTarget,'Nano Classic · ATmega328P'].includes(board)&&p.controller.startsWith('GRBL'))p.ioMap=signals(p).map(k=>grblMap[k])
  const imported=newMachine(machineFile(p))
  assert.equal(imported.board,board)
  for(const limitType of switchTypes){
   const faults=faultRows({...imported,limitType})
   assert.equal(faults.length,3*p.axes+2)
   assert.equal(faults.filter(a=>!a.blocked).length,p.axes)
   assert(faults.every(a=>a.blocked===a.latched))
   assert.equal(faults[1].blocked,limitType==='Normally closed')
   assert(faults.at(-1).latched)
  }
 }
}
assert(faultLog(['ALARM:8','error:999'].join(String.fromCharCode(10))).includes('pull-off'))
assert.throws(()=>faultLog('ok'))
const arch16={...initialLayout(next15),gantry:[gantryModes[0],gantryModes[2]],head:'Spindle + VFD',rpm:18000,cylinders:2,extra:1,sensors:'Both ends',prices:{part1:100,part10:50}}
const req16=layoutPlan(next15,arch16)
assert.deepEqual([req16.motors,req16.channels,req16.inputs,req16.outputs,req16.total],[4,4,13,3,450])
assert.deepEqual(req16.routing[2].slice(0,4),['Y2','Unassigned','Unassigned','Unassigned'])
assert.equal(req16.routing[0][1],'D2')
assert(req16.issues.some(s=>s.includes('GRBL')))
assert(layoutCSV(next15,req16).includes('Variable frequency drive'))
assert.equal(layoutPlan(next15,{...arch16,gantry:[gantryModes[1],gantryModes[0]]}).channels,3)
assert.throws(()=>layoutPlan(next15,{...arch16,axes:2}))
assert.throws(()=>cleanLayout({...arch16,prices:{part1:-1}}))
assert.throws(()=>cleanLayout({...arch16,rpm:0}))
assert.throws(()=>cleanLayout({...arch16,cylinders:1.5}))
const log16={date:'2026-05-31',due:'2026-07-01',type:'Inspection',by:'Alex',notes:'Private record'}
assert.throws(()=>serviceEntry({...log16,date:'2026-02-30'}))
assert.throws(()=>serviceEntry({...log16,due:'2026-01-01'}))
assert.throws(()=>cleanLog(Array(101).fill(log16)))
assert(csvTable([['=test']]).includes("'=test"))
const study16=validate({...next15,layoutPlan:arch16,serviceLog:[log16],currency:'EUR'})
const file16=machineFile(study16)
assert.equal(file16.version,2)
assert(!JSON.stringify(file16).includes('Private record'))
assert.deepEqual(machineFile(newMachine(file16)),file16)
assert.deepEqual(archiveProjects(projectArchive([{p:study16}]))[0].serviceLog,[log16])
const cycle16=layoutPLC(next15,arch16),state16=newScan()
state16.bits.I7=true
for(let i=1;i<=20;i++){
 scanPLC(cycle16,state16)
 assert.deepEqual(plcCoils.filter(k=>state16.bits[k]),[i<5?'Q0':i<15?'Q1':i<20?'Q2':'Q3'])
}
state16.bits.I6=true
scanPLC(cycle16,state16)
assert(state16.bits.A1&&!plcCoils.some(k=>state16.bits[k]))
assert.throws(()=>layoutPLC(next15,{...arch16,delays:[20000,30000,40000]}))
const filled17=fillRack(study16,{slots:['motion','input','mixed'],nets:{}})
const audit17=auditRack(study16,filled17)
assert.equal(audit17.required.length,14)
assert.deepEqual(audit17.issues,[])
assert(audit17.advice.some(s=>s.includes('GRBL')))
assert.equal(filled17.nets.Y2_STEP_DIR,'S1.1')
assert(!rackNeeds({...study16,layoutPlan:{...arch16,gantry:[gantryModes[0],gantryModes[1]]}}).some(v=>v.id.startsWith('Y2')))
for(const change of [{X_END:filled17.nets.Y1_END},{X_END:'S1.2'},{STALE:'S2.1'},{X_END:'S9.1'}]){
 const broken={...filled17,nets:{...filled17.nets,...change}}
 assert(auditRack(study16,broken).issues.length)
 assert.throws(()=>machineFile({...study16,expansion:broken}))
}
assert.throws(()=>cleanRack({slots:['constructor'],nets:{}}))
assert.throws(()=>machineFile({...study16,expansion:emptyRack()}))
const note17={key:rackKey(study16,filled17),by:'Private operator',states:boardChecks.map(()=>'Reviewed'),note:'Draft'}
const project17=validate({...study16,expansion:filled17,boardReview:note17})
const file17=machineFile(project17)
assert.equal(file17.version,3)
assert(!JSON.stringify(file17).includes('Private operator'))
assert.deepEqual(machineFile(newMachine(file17)),file17)
assert.deepEqual(archiveProjects(projectArchive([{p:project17}]))[0].boardReview,note17)
assert(rackReport(project17,audit17,note17).includes('Private operator'))
assert(rackReport({...project17,firmware:'Changed'},audit17,note17).includes('No current review'))
const x17={from:0,to:100,travel:200,rate:300,ramp:10}
const rows17=[x17,{...x17,travel:150,from:50,to:0},{...x17,travel:25,to:0}]
const move17=jointMove(next15,rows17)
assert.equal(move17.duration,20.5)
assert.deepEqual(move17.at(.5).map(v=>v.position),[50,25,0])
assert.deepEqual(move17.at(1).map(v=>v.position),[100,0,0])
assert(move17.at(0).every(v=>v.velocity===0))
assert.throws(()=>move17.at(-1))
for(const change of [{to:201},{rate:401},{travel:0},{ramp:NaN}])assert.throws(()=>jointMove(next15,[{...x17,...change},...rows17.slice(1)]))
assert.throws(()=>jointMove(next15,rows17.map(v=>({...v,to:v.from}))))
const rot17=jointMove({...next15,axes:5},[...rows17,x17,{...x17,ramp:.1}])
assert.equal(rot17.at(.5)[4].unit,'°')
assert(Math.abs(rot17.duration-2*rot17.rise)<1e-10)
assert.deepEqual(Object.keys(chipProfiles).sort(),Object.keys(platforms).sort())
const base18=validate({...next15,revision:'R3',firmware:'test-1'})
const prep18={...blankPrep(),target:unoTarget,identity:'1e 95 0f',revision:'R3',build:'test-1',high:'4.1',threshold:'3',peak:'5',rating:'5',notes:'Private observation',done:3}
prep18.key=prepKey(base18,prep18)
assert.deepEqual(prepAudit(base18,prep18).issues,[])
assert.equal(prepAudit(base18,prep18).done,3)
for(const patch of [{identity:'1e9801'},{target:'Pico W'},{revision:'R2'},{build:'old'},{high:'3'},{peak:'24'},{rating:'3.3'},{threshold:'NaN'}]){
 const a=prepAudit(base18,{...prep18,...patch})
 assert(a.issues.length)
 assert.equal(a.done,0)
}
assert.throws(()=>cleanPrep({...prep18,done:5}))
assert.equal(prepAudit({...base18,firmware:'other'},prep18).done,0)
const proj18=validate({...base18,preparation:prep18})
assert(!JSON.stringify(machineFile(proj18)).includes('Private observation'))
assert.deepEqual(archiveProjects(projectArchive([{p:proj18}]))[0].preparation,prep18)
assert(prepText(base18,prep18,'').includes('No image attached'))
assert(prepAudit(project17,prep18).issues.some(v=>v.includes('independent')))
const gr19=axisExport(next15)
assert.equal(gr19.grbl['$100'],200)
assert.equal(gr19.grbl['$3'],2)
assert.equal(gr19.grbl['$23'],4)
assert.throws(()=>swapSignals(next15,0,1,true))
const lin19=axisDraft({...next15,controller:'LinuxCNC XYZ'},setup13)
assert.equal(axisExport(lin19).joints[0].maxVelocity,800/60)
assert(!lin19.grblSetup)
const file19=machineFile(lin19)
assert.equal(file19.version,4)
assert.deepEqual(machineFile(newMachine(file19)),file19)
assert.throws(()=>newMachine({...file19,linuxSetup:null}))
assert.throws(()=>axisExport({...lin19,travelX:900}))
const swap19=swapSignals(lin19,0,1,true)
assert.equal(design(swap19).map.X_STEP,'D3')
assert.equal(design(swap19).map.X_DIR,'D6')
assert.equal(design(swap19).map.X_LIMIT,'D9')
assert.equal(design(swapSignals(swap19,0,1,false)).map.X_LIMIT,'D10')
for(const contact of switchTypes){
 const q={...lin19,limitType:contact}
 for(const fault of axisFaults)assert.equal(axisTrace(q,0,fault,contact).mismatch,fault!=='Normal')
 assert(axisTrace(q,1,'Normal',switchTypes.find(v=>v!==contact)).mismatch)
 assert.equal(axisTrace(q,2,'Crossed limit inputs',contact).rows[1].observed,'LIMIT X')
}
assert.notEqual(rackKey(lin19,emptyRack()),rackKey(swap19,emptyRack()))
const m20={target:20,tolerance:.05,readings:[20,20.01,19.99]}
const g20=addSample(project17,'X',m20)
const p20=validate({...project17,guide:{...g20,test:guideKey(project17)}})
assert.equal(calibrationRows(p20)[0].status,'Within tolerance')
assert.equal(calibrationRows(p20)[0].row.scale,200)
assert.equal(guideSteps(p20)[7].state,'Simulated')
assert.equal(guideSteps({...p20,revision:'changed'})[7].state,'Outdated')
assert.equal(calibrationRows({...p20,travelX:400})[0].status,'Outdated')
assert.throws(()=>addSample(p20,'Z',{...m20,target:30}))
assert.throws(()=>addSample(p20,'A',m20))
assert.throws(()=>cleanGuide({...g20,samples:g20.samples.concat(g20.samples)}))
assert.throws(()=>addSample(p20,'X',{...m20,readings:[1,2]}))
const unstable20=addSample(p20,'X',{...m20,readings:[19,20,21]})
assert.equal(unstable20.samples.length,1)
assert.equal(calibrationRows({...p20,guide:unstable20})[0].status,'Repeat readings')
assert(!JSON.stringify(machineFile(p20)).includes('readings'))
assert.deepEqual(archiveProjects(projectArchive([{p:p20}]))[0].guide,p20.guide)
const html20=guideReport({...p20,notes:'<script>bad()</script>'})
assert(!html20.includes('<script>'))
for(const s of ['UNDETECTED','Base wiring','Expansion study','Within tolerance','Private operator','Private record','<svg'])assert(html20.includes(s),s)
const fields21={machineModel:'Press room',make:'Example',revision:'A',firmware:'study',W:600,H:400,w:200,h:100,q:120,m:0,panels:3,pages:128,caliper:.1,glue:1,allowance:2,marks:[100,310],belt:650,speed:9,spacing:50,capacity:600}
for(const id of Object.keys(finishProfiles)){
 const p=finishProject(id,fields21)
 assert.deepEqual(readFinishFile(JSON.parse(JSON.stringify(finishFile(p)))),p)
 assert.deepEqual(archiveProjects(projectArchive([{p}]))[0],p)
 assert.equal(finishChecks(p).length,11)
 assert(finishChecks(p).every(v=>v[3]==='Match'))
 assert(finishChecks({...p,rungs:[]}).some(v=>v[3]==='Mismatch'))
 assert(finishReport(p).includes('Virtual PLC checks'))
 assert(!finishReport({...p,machineModel:'<script>bad()</script>'}).includes('<script>'))
 if(id==='PAP-001')assert.equal(finishPlan(p).units,10)
 if(id==='PAP-026')assert.equal(finishPlan(p).rate,1200)
 if(id==='PAP-019')assert(finishReport(p).includes('100 / 210 / 290'))
}
for(const [id,v] of [['PAP-026',{belt:500}],['PAP-019',{marks:[12,12]}],['PAP-019',{marks:[600]}],['PAP-013',{speed:0}],['BND-013',{pages:23}],['BND-001',{panels:1}],['PAP-001',{w:900}]]){
 assert.throws(()=>finishProject(id,{...fields21,...v}))
}
const stage22=(id,rate,factor=1,setup=0)=>({id,rate,factor,setup})
const feed22=stage22('PAP-013',3600),cut22=stage22('PAP-001',1800,4),bind22=stage22('BND-013',1200,3)
const run22=linePlan({target:3,stages:[feed22,cut22,bind22]})
assert.equal(run22.need,3)
assert.equal(run22.capacity,1200)
assert.equal(run22.duration,12)
assert.equal(run22.rows[1].extra,3)
assert.deepEqual(lineAt(run22,3).map(v=>v.queue),[0,1,1])
assert.deepEqual(lineAt(run22,12).map(v=>v.output),[3,12,3])
assert.throws(()=>lineAt(run22,13))
const delay22=linePlan({target:2,stages:[feed22,{...feed22,setup:1}]})
assert.equal(delay22.duration,62)
assert(delay22.rows.every(r=>r.slowest))
assert.equal(lineAt(delay22,15)[1].queue,2)
assert.equal(lineAt(delay22,15)[1].state,'Setup')
for(const stages of [[],[{...feed22,id:['PAP-013']}],[bind22,cut22],[cut22,cut22],[{...feed22,rate:0}],[{...feed22,setup:-1}],[{...feed22,factor:3}],Array(13).fill(feed22)])assert.throws(()=>linePlan({target:1,stages}))
assert.throws(()=>linePlan({target:100000,stages:[feed22,{...bind22,factor:5000}]}))
const p22=validate({...finishProject('PAP-013',fields21),line:run22.line})
assert.deepEqual(archiveProjects(projectArchive([{p:p22}]))[0].line,p22.line)
assert(finishReport(p22).includes('Production line · applied snapshot'))
assert(!finishFile(p22).values.line)
assert.equal(lineStage('PAP-001',finishProject('PAP-001',fields21)).factor,12)
const slow23=stage22('BND-001',720)
const finite23=linePlan({target:5,stages:[{...feed22,buffer:1},slow23]})
assert.equal(finite23.duration,26)
assert.equal(finite23.rows[0].blocked,11)
assert.equal(lineAt(finite23,4)[0].state,'Blocked')
for(let t=0;t<=26;t+=.25)assert([0,1].includes(lineAt(finite23,t)[1].queue))
assert.throws(()=>linePlan({target:5,stages:[{...cut22,buffer:4},bind22]}),/Buffer/)
assert.equal(linePlan({target:5,stages:[{...cut22,buffer:6},bind22]}).need,4)
const shift23=linePlan({target:2,shift:1,rest:2,paper:5,hourly:60,fixed:3,stages:[stage22('PAP-013',60)]})
assert.equal(shift23.duration,240)
assert.equal(shift23.cost,15)
assert.equal(shift23.shifts,2)
assert.equal(lineAt(shift23,60)[0].state,'Off shift')
assert.equal(lineAt(shift23,60)[0].done,1)
assert.equal(lineAt(shift23,180)[0].state,'Working')
const repair23=linePlan({target:1,shift:1,rest:2,stages:[{...stage22('PAP-013',60),failure:.5,repair:1}]})
assert.equal(repair23.duration,240)
assert.equal(lineAt(repair23,185)[0].state,'Repair')
assert.equal(repair23.work,120)
const scrap23=linePlan({target:10,paper:4,stages:[{...feed22,loss:10}]})
assert.equal(scrap23.need,11)
assert.equal(scrap23.material,44)
assert.equal(lineAt(scrap23,10)[0].output,9)
assert.equal(lineAt(scrap23,11)[0].rejects,1)
for(const loss of [0,1,10,33,50,90]){
 for(let n=1;n<100;n++){
  const g=requiredCycles({loss},n)
  assert.equal(goodCycles({loss},g),n)
  assert.equal(goodCycles({loss},g-1),n-1)
 }
}
for(const v of [{shift:0},{hourly:-1},{currency:'ZZZ'},{rest:NaN},{stages:[{...feed22,loss:91}]}])assert.throws(()=>linePlan({...run22.line,...v}))
assert(finishReport({...p22,line:shift23.line}).includes('Staffed time cost'))
const boundary23=linePlan({target:2,shift:1,rest:2,stages:[{...stage22('PAP-013',120),buffer:1},stage22('BND-001',120,1,1)]})
assert.equal(lineAt(boundary23,60)[1].queue,1)
assert.equal(lineAt(boundary23,120)[0].done,1)
assert.equal(lineAt(boundary23,180)[0].done,2)
assert.equal(lineAt(boundary23,180)[1].queue,1)
const parts24={...componentDefaults(next15),supply:24,width:10}
const review24=componentReview(next15,parts24)
assert.equal(review24.rows[0].frequencyHz,2666.667)
assert.equal(review24.rows[0].lowUs,365)
assert.equal(review24.parameters.settings.$0,10)
assert.equal(review24.parameters.settings.$5,1)
assert.equal(componentReview(lin19,parts24).parameters.joints.length,3)
assert.equal(review24.rows[0].findings.length,0)
assert(componentReview(next15,{...parts24,width:400}).issues.some(s=>s.includes('STEP low')))
assert(componentReview(next15,{...parts24,supply:48}).issues.some(s=>s.includes('Supply outside')))
assert.throws(()=>cleanComponents({...parts24,width:-1}))
const p24=validate({...next15,components:parts24})
const file24=machineFile(p24)
assert.equal(file24.version,5)
assert.deepEqual(machineFile(newMachine(file24)),file24)
assert.deepEqual(machineFile(newMachine(machineFile({...lin19,components:parts24}))).components,parts24)
assert.throws(()=>newMachine({...file24,components:{}}))
assert.notEqual(guideKey(p24),guideKey(next15))
assert(guideReport(p24).includes('A4988'))
const x24=structuredClone(parts24)
Object.assign(x24.rows[0],{part:'DRV8825',sensor:'PNP sensor',peak:24,active:'Low'})
const bad24=componentReview(next15,x24)
assert(bad24.issues.some(s=>s.includes('one limit inversion')))
assert.equal(bad24.parameters.settings.$5,undefined)
assert(bad24.issues.some(s=>s.includes('Return voltage')))
assert(bad24.issues.some(s=>s.includes('driven output')))
assert(componentReview(next15,{...x24,width:1.8}).rows[0].findings.some(s=>s.includes('STEP high')))
const micro24=structuredClone(next15)
micro24.grblSetup.rows[0].micro=32
assert(componentReview(micro24,parts24).issues.some(s=>s.includes('microstep division')))
assert(!componentReview(micro24,x24).issues.some(s=>s.includes('microstep division')))
const c25=defaultCarrier(p24)
Object.assign(c25,{width:150,height:85,logic:.4,logicLimit:1,motor:4,motorLimit:4})
Object.assign(c25.parts[1],{x:36,y:42,across:true,order:[3,1,2,0,4]})
const p25=validate({...p24,carrier:c25})
assert.equal(design(p25).headers[1].nets[0],'D9_X_LIMIT')
assert.equal(carrierBudget(p25,c25)[1].status,'Over budget')
assert.equal(fmt(carrierBudget(p25,c25)[1].watts),115.2)
assert.equal(machineFile(p25).version,6)
assert.deepEqual(machineFile(newMachine(machineFile(p25))),machineFile(p25))
assert.deepEqual(archiveProjects(projectArchive([{p:p25}]))[0].carrier,c25)
assert.notEqual(guideKey(p25),guideKey(p24))
assert(guideReport(p25).includes('Carrier placement'))
assert(carrierPCB(p25).includes('(end 155 90)'))
assert.deepEqual(carrierPad(design(p25).headers[1],1),[43.54,47])
assert(connectorTable(p25).includes('J2,1,D9_X_LIMIT,J1,8,41,47,36,42,10,25.78,LIMIT'))
for(const pos of [{x:10,y:8},{x:4,y:5},{x:148,y:8}]){
 const copy=structuredClone(p25)
 Object.assign(copy.carrier.parts[1],pos)
 assert.throws(()=>carrierPCB(copy))
 assert.throws(()=>machineFile(copy))
}
assert.throws(()=>cleanCarrier({...c25,parts:c25.parts.map(a=>({...a,order:[1,1,2,3,4]}))}))
const p26=structuredClone(p25)
p26.carrier.parts.forEach((a,i)=>{a.enableMA=i?2:5})
p26.carrier.parts[3].pattern=1
assert.equal(machineFile(p26).version,7)
assert.deepEqual(machineFile(newMachine(machineFile(p26))),machineFile(p26))
assert.notEqual(guideKey(p26),guideKey(p25))
assert.equal(enableAudit(p26.carrier).total,6)
assert(enableAudit(p26.carrier).issue)
assert(enableAudit(p25.carrier).issue)
p26.carrier.parts[3].enableMA=1
assert.equal(enableAudit(p26.carrier).issue,'')
const r26=studyRoutes(p26)
assert.equal(r26.paths.length+r26.open.length,15)
assert.equal(r26.status,'Manufacturing blocked')
assert(studyPCB(p26,r26).includes('(segment (start'))
assert(!carrierPCB(p26).includes('(segment (start'))
assert(carrierSchematic(p26).includes('Wire350'))
assert(carrierBOM(design(p26)).includes('Wire350'))
assert(!studySVG(design(p26),r26,'B.Cu').includes(' · F.Cu'))
p26.carrier.parts[3].pattern=3
assert.throws(()=>validate(p26))
assert.deepEqual(Object.keys(boardPaths).sort(),Object.keys(chipProfiles).sort())
const plan27={...blankPlan(),form:'Fresh chip',probe:'AVR ISP',rail:'External regulated supply',source:'Crystal',reset:'External reset network',voltage:'5',reference:'5',clock:'16',expected:'16'}
const setup27=validate({...p24,revision:'R3',firmware:'test-1'})
const line27=String.fromCharCode(10)
const rows27=programmingPlan(setup27,plan27).registers
assert.equal(rows27.length,16)
plan27.settings=rows27.map(v=>v.id+'='+v.planned).join(line27)
assert.deepEqual(programmingPlan(setup27,plan27).issues,[])
for(const delta of [{probe:'AVR serial bootloader'},{reference:'3.3'},{expected:'8'},{clock:'20',expected:'20'},{settings:''},{source:'Internal oscillator'}])
 assert(programmingPlan(setup27,{...plan27,...delta}).issues.length)
assert.throws(()=>cleanPlan({...plan27,form:'unknown'}))
assert.throws(()=>compareRegisters('$3=1'+line27+'$3=0',{}))
assert.equal(compareRegisters('$3=0',{'$3':1})[0].state,'Different')
const prep27={...prep18,plan:plan27}
prep27.key=prepKey(setup27,prep27)
const project27=validate({...setup27,preparation:prep27})
assert.equal(prepAudit(project27,prep27).done,3)
assert.equal(prepAudit(project27,{...prep27,plan:{...plan27,clock:'8'}}).done,0)
assert.notEqual(guideKey(project27),guideKey(setup27))
assert.deepEqual(archiveProjects(projectArchive([{p:project27}]))[0].preparation.plan,plan27)
assert(guideReport(project27).includes('AVR ISP'))
assert(!JSON.stringify(machineFile(project27)).includes('External reset network'))
assert(compareImages(unoTarget,image14,image14).match)
const hex27=(...lines)=>Buffer.from([...lines,':00000001FF'].join(line27))
const a27=':0100000001FE',b27=':0100010002FC'
assert(compareImages(unoTarget,hex27(a27,b27),hex27(b27,a27)).match)
assert.equal(compareImages(unoTarget,hex27(a27),hex27(b27)).extra,1)
assert.equal(compareImages(unoTarget,hex27(a27),hex27(b27)).missing,1)
assert.equal(compareImages(unoTarget,hex27(a27),hex27(':0100000002FD')).different,1)
uf14.writeUInt32LE(0xe48bff56,28)
const other27=Buffer.from(uf14)
other27[42]=255
assert.equal(compareImages('RP2040',uf14,other27).first,10)
const diag28=configDiagnostics(project27,{X_LIMIT:['Low','High'],Y_LIMIT:['High','Low'],Z_LIMIT:['High','High']})
assert.deepEqual(diag28.inputs.map(a=>a.state),['Match','Inverted','No transition'])
assert(configParameters(diag28).includes('$100,X steps/mm,200,200,Match'))
assert(configParameters(configDiagnostics(lin19)).includes('LinuxCNC joint'))
assert.throws(()=>configPinDraft(project27,'X_STEP','D4'))
const swap28=configPinDraft(lin19,'X_STEP',checkedDesign(lin19).map.Y_STEP)
assert.equal(checkedDesign(swap28).map.Y_STEP,checkedDesign(lin19).map.X_STEP)
assert.notEqual(guideKey(swap28),guideKey(lin19))
assert.equal(configPins(p25).find(v=>v.signal==='X_LIMIT').destinations,'J2.1')
assert(configPins(project17).some(v=>v.terminal==='Expansion'))
const backup28=machineFile(project27),changed28=structuredClone(project27)
changed28.grblSetup.rows[0].accel=45
const review28=restoreReview(changed28,backup28)
assert.deepEqual(review28.changes,[{path:'worksheet.rows.0.accel',label:'X · Acceleration · mm/s²',current:45,backup:30}])
assert.deepEqual(review28.blocks,[])
assert(restoreReview(project27,machineFile(base18)).blocks.includes('Missing backup section · components'))
assert(restoreReview(project27,{...backup28,version:1}).blocks.includes('Inconsistent backup section · components'))
assert.deepEqual(machineFile(review28.copy),backup28)
assert.equal(review28.copy.preparation,undefined)
assert.equal(changed28.grblSetup.rows[0].accel,45)
assert(restoreReview({...project27,revision:'R4'},backup28).blocks.includes('Different revision'))
assert(restoreReview({...project27,firmware:''},backup28).blocks.includes('Missing firmware'))
assert.throws(()=>restoreReview(project27,{...backup28,hardware:{}}))
for(const t of library){
 const blocks=labRecipe(t.id),demo=labProgram(t.id,blocks),sim=labRun(demo)
 assert.equal(sim.count,2,t.id)
 assert.equal(sim.reason,'')
 assert.equal(labRun(labProgram(t.id,labFromSequence(defaults(t.id)))).reason,'')
 const audit=labAudit(demo)
 assert(audit.total>=32&&audit.total===audit.stopped)
}
const id29='PKG-007',example29=labRecipe(id29),program29=labProgram(id29,example29),run29=labRun(program29)
assert.equal(run29.trace.filter(v=>v.op==='Fold').length,2)
const glue29=run29.trace.filter(v=>v.op==='Glue')[1]
for(const fault of ['Guard opened','Stop requested','Jam','Opposite level']){
 const stop=labRun(program29,{step:glue29.step,fault})
 assert.equal(stop.count,1)
 assert.equal(stop.elapsed,glue29.start)
 assert.equal(stop.trace.at(-1).output,'')
 assert.equal(stop.trace.at(-1).block,glue29.block)
 assert(stop.reason)
}
const wait29={...labBlock('Wait for sensor'),ms:500,timeout:500}
const simulate29=rows=>labRun(labProgram(id29,rows))
assert.equal(simulate29([wait29]).reason,'')
assert.equal(simulate29([{...wait29,ms:501}]).elapsed,500)
assert(simulate29([{...wait29,ms:501}]).reason)
assert(simulate29([{...wait29,observed:false}]).reason)
const conditional29=['Repeat','If sensor','Repeat','Count','End repeat','End if','End repeat'].map(op=>labBlock(op))
assert.equal(simulate29(conditional29).count,4)
conditional29[1].expected=false
assert.equal(simulate29(conditional29).count,0)
assert.equal(labRun(labProgram(id29,conditional29),{step:2,fault:'Opposite level'}).count,2)
for(const ops of [['Fold','End if'],['Repeat','If sensor','End repeat'],['If sensor'],['Print']])assert.throws(()=>simulate29(ops.map(op=>labBlock(op))))
assert.throws(()=>simulate29([{...labBlock('Repeat'),times:1000},labBlock('Count'),labBlock('End repeat')]))
assert.throws(()=>simulate29([{...wait29,timeout:0}]))
assert.throws(()=>simulate29([{...wait29,sensor:'<html>'}]))
const project29=validate({...defaults(id29),cycleLab:example29})
assert.deepEqual(archiveProjects(projectArchive([{p:project29}]))[0].cycleLab,example29)
assert.deepEqual(compileCycle(project29),compileCycle(defaults(id29)))
assert(reviewProject(project29).rows.some(r=>r.name==='Cycle lab'&&r.status==='Checked'))
for(const t of library){
 const blocks=labRecipe(t.id),diagram=sceneLayout(blocks)
 assert.deepEqual(sceneConflicts(diagram),[],t.id)
 const p=validate({...defaults(t.id),diagram:diagram.parts})
 assert.equal(sceneRun(p).count,2)
 assert.equal(sceneRun(p,{'Stock present':false}).reason,'Stock present timeout')
}
const studio30=validate({...project29,diagram:sceneNodes(example29).parts})
const stop30=sceneRun(studio30,{}, {step:18,fault:'Guard opened'})
assert.equal(sceneFrame(studio30,stop30,17).output,'')
assert.equal(sceneFrame(studio30,run29,17).output,'Glue')
assert.equal(sceneFrame(studio30,run29,run29.trace.length).output,'')
assert.equal(sceneFrame(studio30,run29,run29.trace.length).count,2)
assert.deepEqual(archiveProjects(projectArchive([{p:studio30}]))[0].diagram,studio30.diagram)
assert.throws(()=>validate({...studio30,diagram:[{name:'Cycle controller',x:Infinity,y:0}]}))
assert.throws(()=>validate({...studio30,diagram:[studio30.diagram[0],studio30.diagram[0]]}))
const conflict30=structuredClone(studio30)
Object.assign(conflict30.diagram[1],{x:310,y:conflict30.diagram[0].y})
assert.throws(()=>engineeringFiles(conflict30),/overlaps/)
const files30=engineeringFiles(project27)
assert.deepEqual(validate(JSON.parse(files30['Project.ocnc']).project),project27)
assert(files30['Chip-plan.json']&&files30['Harness.csv']&&files30['Wiring.svg'])
assert(engineeringFiles(p25)['Carrier.kicad_pcb'])
assert(engineeringZip(files30).size>1000)
const rig31=rigSettings()
for(const t of library){
 const p=defaults(t.id),study=rigPlan(p)
 assert.equal(study.contact,null,t.id)
 assert.equal(study.end,sceneRun(p).elapsed)
 assert.equal(rigFrame(study,study.end).pose.stock,430)
}
assert.equal(rigSweep([-100,0,0],[100,0,0],[2,2,2]),.49)
assert.equal(rigSweep([-100,3,0],[100,3,0],[2,2,2]),null)
assert.equal(rigSweep([0,0,0],[0,0,0],[2,2,2]),0)
for(const [config,pair] of [[{thick:25},'Tool / stock'],[{width:380},'Stock / side rails'],[{travel:150},'Tool / fixture'],[{fixture:50},'Stock / fixture'],[{thick:40,gap:50},'Clamp / stock']]){
 const plan31=rigPlan(project27,{...rig31,...config})
 assert.equal(plan31.contact.pair,pair)
 assert.deepEqual(rigFrame(plan31,Math.ceil(plan31.end)).pose,plan31.contact.pose)
 assert.equal(rigReport(plan31).samples.at(-1).ms,plan31.end)
 if(config.thick===25)assert(Math.abs(plan31.contact.pose.z-25)<.00001)
}
const guard31=rigPlan(project27,rig31,{}, {step:6,fault:'Guard opened'})
assert.equal(guard31.run.reason,'Guard opened')
assert.equal(rigFrame(guard31,guard31.end).pose.motor,0)
assert.equal(rigPlan(project27,rig31,{'Stock present':false}).run.reason,'Stock present timeout')
assert.throws(()=>rigSettings({...rig31,travel:500}))
assert.throws(()=>rigSettings({...rig31,gap:NaN}))
const saved31=validate({...project27,rig:{...rig31,travel:110}})
assert.deepEqual(archiveProjects(projectArchive([{p:saved31}]))[0].rig,saved31.rig)
assert.equal(JSON.parse(engineeringFiles(saved31)['Motion-review.json']).settings.travel,110)
const families32=['CNC-002','LAS-001','PAP-001','PRT-003','BND-001','PKG-007','BND-013','PRT-010']
assert.deepEqual(families32.map(stationFamily),Object.keys(stationNames))
const sample32=(id,patch={},fault=null)=>rigPlan(defaults(id),{...rigSettings(),...patch},{},fault)
const press32=sample32('PRT-003',{mount:35,lane:-10})
assert.equal(press32.settings.units,4)
assert.equal(press32.phases.find(a=>a.op==='Print').to.stock,295)
assert.equal(sample32('PRT-002').settings.units,2)
assert.equal(sample32('PRT-001').settings.units,1)
assert.equal(sample32('PAP-001').phases.find(a=>a.to.blade===1).op,'Cut')
assert.equal(sample32('BND-001').phases.find(a=>a.to.fold===1).op,'Fold')
assert.equal(sample32('PKG-007').phases.find(a=>a.to.nozzle===1).to.fold,1)
assert.equal(sample32('BND-013').phases.find(a=>a.to.cover===1).op,'Bind')
const stop32=sample32('BND-013',{}, {step:6,fault:'Guard opened'})
assert.equal(stop32.phases.at(-1).to.cover,0)
assert.equal(sample32('BND-001',{gap:9}).contact.pair,'Stock / feed opening')
for(const id of families32){
 const r=sample32(id,{width:320,lane:-30})
 assert.equal(r.contact.pair,'Stock / side rails')
 assert.equal(rigReport(r).profile,stationNames[stationFamily(id)])
}
const {mount:mx32,lane:ly32,...legacy32}=rigSettings()
assert.deepEqual(rigSettings(legacy32),rigSettings())
assert.throws(()=>rigSettings({...rigSettings(),lane:41}))
assert.throws(()=>rigSettings({...rigSettings(),mount:-46}))
const p32=validate({...defaults('PRT-003'),rig:press32.settings})
assert.deepEqual(archiveProjects(projectArchive([{p:p32}]))[0].rig,p32.rig)
assert.equal(JSON.parse(engineeringFiles(p32)['Motion-review.json']).profile,'Offset press')
// Virtual cell regression coverage
for(const t of library){
 const cell=cellDefault(t.id),project=validate({...defaults(t.id),cell})
 assert.deepEqual(project.cell,cell)
 const run=cellRun(cell)
 assert.equal(run.frames.length,cell.length*9)
 for(const frame of run.frames){
  const outputs=frame.active.filter(k=>plcCoils.includes(k))
  assert.deepEqual(outputs,frame.phase==='Released'?[]:[cell[frame.i].parts[frame.phase==='Work'?1:2].tag])
 }
 cellBoard(project)
}
const c33=cellDefault('CNC-001')
for(let i=0;i<c33.length;i++){
 const stopped=cellRun(c33,i)
 assert(stopped.fault)
 assert(stopped.frames.at(-1).active.includes('A'+i))
 assert(!stopped.frames.at(-1).active.some(k=>plcCoils.includes(k)))
}
assert.throws(()=>cellRun([...c33,c33[0]]),/assigned twice/)
assert.throws(()=>cellRun([{...c33[0],work:101},c33[1]]))
assert.throws(()=>cleanCell([null,null]))
assert.deepEqual(JSON.parse(engineeringFiles({...defaults('CNC-001'),cell:c33})['Station-trace.json']).stages,c33)
const scan33=newScan()
Object.assign(scan33.bits,{I0:true,I1:true,I4:true,I5:true})
scanPLC(cellLogic(c33),scan33)
assert(plcCoils.every(k=>!scan33.bits[k]))
for(const board of Object.keys(platforms))for(let axes=2;axes<=5;axes++)for(const limitType of switchTypes){
 const p={...defaults('CNC-002'),board,axes,limitType}
 p.homing=homeDefaults(p)
 assert.deepEqual(validate(p).homing,p.homing)
 const result=homeReview(p)
 assert.equal(result.issues.length,0)
 for(const runs of result.tests){
  assert.equal(runs[0].trace.at(-1).position,-8)
  assert.equal(runs[0].trace.at(-1).ms,6400)
  assert(runs[0].complete&&runs.slice(1).every(run=>!run.complete))
 }
 assert(!homeFiles(p)['Indicator.hex'])
 if(![unoTarget,'Nano Classic · ATmega328P'].includes(board)){
  assert.throws(()=>limitBuild(p))
  continue
 }
 // Exercise all three AVR input registers and every input combination.
 if(board===unoTarget){
  const limits=['D2','D9','A0','A1','A2'].slice(0,axes)
  p.ioMap=design(p).pool.filter(k=>!limits.includes(k)).slice(0,2*axes+1).concat(limits)
 }
 const pins=design(p).axes.map(a=>design(p).map[a+'_LIMIT'])
 const build=limitBuild(p),bytes=[]
 imageReview(board,new TextEncoder().encode(build.hex),(_,data)=>bytes.push(...data))
 if(process.env.OMEGA_AVR&&board===unoTarget){
  const file=process.env.OMEGA_AVR+'/home'+axes+switchTypes.indexOf(limitType)
  fs.writeFileSync(file+'.S',build.asm)
  fs.writeFileSync(file+'.expected',Buffer.from(bytes))
 }
 const op=at=>bytes[2*at]+256*bytes[2*at+1]
 assert.equal(op(0),0x9a25)
 for(let mask=0;mask<1<<axes;mask++){
  let pc=1,led=null
  for(let step=0;step<30;step++){
   const word=op(pc++)
   if((word&0xf000)===0xc000)pc+=(word<<20)>>20
   else if(word===0x982d||word===0x9a2d)led=word===0x9a2d
   else{
    const address=word>>3&31,bit=word&7
    const pin=({3:'D'+(8+bit),6:'A'+bit,9:'D'+bit})[address]
    assert(pins.includes(pin))
    assert([0x99,0x9b].includes(word>>8))
    if(!!(mask&(1<<pins.indexOf(pin)))===(word>>8===0x9b))pc++
   }
   if(pc===1)break
  }
  assert.equal(pc,1)
  assert.equal(led,limitType==='Normally closed'?mask!==0:mask!==(1<<axes)-1)
 }
}
{
 const p=defaults('CNC-002')
 p.homing=homeDefaults(p)
 p.homing[1].budget=1
 assert.throws(()=>limitBuild(p),/budget/)
 p.homing[1].latch=400
 assert.throws(()=>validate(p),/slower/)
}
{
 const p=defaults('CNC-002'),script=fwExample(p)
 script.targets=Object.keys(platforms)
 script.blocks=[fwBlock(0),fwBlock(1,1),fwBlock(5),fwBlock(0),fwBlock(2,1),fwBlock(0),fwBlock(5),fwBlock(3),fwBlock(5),fwBlock(4),fwBlock(0),fwBlock(5),fwBlock(6),fwBlock(0,2)]
 const t=fwRun(3,script.blocks)
 assert.deepEqual(t.map(r=>r.pulse),[1,0,0,0,0,0,0,0,0,0,0,0,0,4])
 assert.equal(t.at(-1).ms,250)
 assert.equal(t[5].result,'LATCHED')
 assert.equal(t[8].result,'STOP')
 assert.throws(()=>fwRun(2,script.blocks))
 script.history=[{name:'Initial',blocks:script.blocks.slice(0,4),targets:[p.board]}]
 const files=fwFiles(p,script)
 assert.deepEqual(fwRestore(p,JSON.parse(files['Script.json'])),script)
 assert.deepEqual(validate({...p,fwScript:script}).fwScript,script)
 assert.throws(()=>fwClean({...script,history:script.history.concat(script.history)}))
 assert.throws(()=>fwClean({...script,targets:['__proto__']}))
 assert.throws(()=>fwClean({...script,blocks:[{op:6,value:0}]}))
 assert.throws(()=>fwRestore({...p,axes:2},JSON.parse(files['Script.json'])))
 assert.throws(()=>fwFiles({...p,ioMap:signals(p).map(()=>'D2')},script),/assigned/)
 const image=Buffer.from(switchTestHex())
 assert(!fwImage(unoTarget,image,512).overlap)
 assert(fwImage(unoTarget,image,32760).overlap)
 assert.throws(()=>fwImage(unoTarget,image,-1))
 assert.deepEqual(fwBackup({...p,board:'RP2040'},uf14,0)['Original.uf2'],uf14)
 assert.throws(()=>fwImage('Pico W',uf14,1))
 for(let i=1;i<=9;i++){
  const dir='Target-'+i+'/'
  assert.equal(JSON.parse(files[dir+'Profile.json']).board,script.targets[i-1])
  if(process.env.OMEGA_AVR){
   const prefix=process.env.OMEGA_AVR+'/sim'+i
   fs.writeFileSync(prefix+'.cpp',files[dir+'main.cpp'])
   fs.writeFileSync(prefix+'.csv',files[dir+'Expected.csv'])
  }
 }
}
{
 const p=configured13,v=acBlank(p)
 assert.equal(acReview(p,v).status,'Incomplete')
 assert.equal(v.rows[1].planned,'Inverted')
 v.rows.forEach((r,i)=>Object.assign(r,{reported:r.planned,motion:'Correct',actual:r.travel,readback:r.scale,
  target:'10',tol:'0.05',trials:'10.01 9.99 10',losses:'0.01 0.02 0.01',gap:'0.03',returns:'0.01 -0.01 0',home:'0.02',idle:'Low',trip:'High',released:'Low'}))
 Object.assign(v,{asset:'DEMO 36',date:'2026-01-16',inspector:'Training',notes:'<img onerror=bad()>',frame:{width:'30',height:'40',first:'50',second:'50',left:'-0.02',right:'-0.01',square:'0.1',skew:'0.02'},checks:acChecks.map(()=>acStates[1])})
 v.registers=Object.entries(axisExport(p).grbl).map(([k,val])=>k+'='+val).join(String.fromCharCode(10))
 const report=()=>acReview(p,v)
 assert.equal(report().status,'Recorded criteria met')
 assert(!acFiles(report())['Acceptance.html'].includes('<img'))
 const saved=validate({...p,acceptance:v})
 assert.deepEqual(validate(JSON.parse(JSON.stringify(saved))).acceptance,v)
 assert.equal(acReview(validate(JSON.parse(JSON.stringify(saved))),v).stale,false)
 assert(engineeringFiles(saved)['Acceptance.html'].includes('DEMO 36'))
 const study={...mpBlank(saved),unit:'LAB',report:'R1',inspector:'Training',instrument:'G1',date:v.date,due:'2027-01-01',reviewer:'QA',reference:'QA01'}
 study.axes.forEach((a,i)=>Object.assign(a,{scale:Number(v.rows[i].scale),tol:.05,gap:.025,spread:.02,points:[.1,.5,.9].map(k=>Array(7).fill(k*a.travel))}))
 study.reviewKey=mpReview(saved,study).reviewKey
 assert.equal(mpReview(saved,study).status,'Recorded criteria met')
 assert.equal(mpReview({...saved,acceptance:{...v,notes:'Modified'}},study).status,'Review required')
 const x=v.rows[0]
 x.trials='9.8 9.81 9.79'
 assert.equal(report().runs[0].distance.suggested,204.082)
 x.losses='0.04 0.05 0.06'
 assert.equal(report().runs[0].backlash.reviewAllowance,0.05)
 assert.equal(report().runs[0].distance.suggested,null)
 x.losses='0.01 0.21 0.11'
 assert.equal(report().runs[0].backlash.reviewAllowance,undefined)
 x.losses='0 0 0'
 for(const [field,value] of [['trip','Low'],['released','High'],['motion','Reversed'],['readback','100'],['actual','201'],['returns','0 0 0.03'],['trials','9.6 9.9 10']]){
  const old=x[field];x[field]=value
  assert.equal(report().runs[0].distance.suggested,null)
  x[field]=old
 }
 assert.equal(acReview({...p,revision:'other'},v).revision,p.revision)
 assert.equal(acReview({...p,revision:'other'},v).runs[0].distance.suggested,null)
 assert.equal(acReview({...p,axes:2},v).status,'Outdated')
 assert.equal(acReview(p,{...v,registers:v.registers.replace('$100=200','$100=300')}).runs[0].distance.suggested,null)
 assert.equal(acReview(p,{...v,registers:''}).runs[0].distance.suggested,null)
 v.frame.first='90'
 assert(report().results.some(r=>r.detail.includes('Impossible')))
 v.registers+='$3=0'
 assert(report().results.some(r=>r.name==='GRBL settings'&&r.status==='Review'))
 assert.throws(()=>acClean({...v,checks:['Recorded']}))
 for(const t of library){
  const project=defaults(t.id)
  const worksheet=acBlank(project)
  assert.equal(acReview(project,worksheet).status,'Incomplete')
  assert.deepEqual(validate({...project,acceptance:worksheet}).acceptance,worksheet)
 }
}
{
 const base=defaults('CNC-002')
 const event=(kind,data={},date='2024-02-28')=>({date,kind,by:'Technician',note:'Review',...data})
 const name='Drive belt'
 const schedule=event('Schedule',{name,days:2,interval:100,hours:10})
 const meter=event('Meter',{hours:100})
 const active=[schedule,meter]
 const review=(entries,date='2024-02-28')=>mtReport({...base,maintenanceBook:entries},date)
 assert.equal(review(active).schedules[0].date,'2024-03-01')
 assert.equal(review(active).schedules[0].state,'Soon')
 assert.equal(review(active,'2024-03-01').schedules[0].state,'Due')
 const due=active.concat(event('Meter',{hours:110}))
 assert.equal(review(due).schedules[0].state,'Due')
 const reset=due.concat(event('Service',{name,hours:110},'2024-03-01'))
 assert.equal(review(reset,'2024-03-01').schedules[0].at,210)
 assert.equal(review(reset,'2024-03-01').schedules[0].date,'2024-03-03')
 assert.equal(review(reset.concat(event('Retire',{name},'2024-03-02'))).schedules.length,0)
 assert.throws(()=>review(active.concat(event('Meter',{hours:99}))))
 assert.throws(()=>review(active.concat(event('Service',{name,hours:null}))))
 assert.throws(()=>review([event('Meter',{hours:0},'2025-02-29')]))
 assert.throws(()=>review([schedule,schedule]))
 const stock=[event('New part',{name,qty:2,min:1}),event('Replace',{name,qty:1})]
 assert.equal(review(stock).low.length,1)
 assert.throws(()=>review(stock.concat(event('Replace',{name,qty:2}))))
 assert.equal(review(stock.concat(event('Receive',{name,qty:3}))).parts[0].qty,4)
 const fault=event('Fault',{symptom:4,answer:'Unknown',note:'<script>bad</script>'})
 assert(mtAdvice(4,'Unknown').includes('out of service'))
 assert.equal(review([fault]).alerts,1)
 assert.equal(review([fault,event('Resolve',{id:1})]).alerts,0)
 assert.throws(()=>review([fault,event('Resolve',{id:2})]))
 assert(!mtFiles({...base,maintenanceBook:[fault]})['Service.html'].includes('<script>'))
 const inspection=acBlank(base)
 Object.assign(inspection,{asset:'Example',inspector:'Tester',date:'2024-02-28'})
 Object.assign(inspection.rows[0],{scale:'80',travel:'200',target:'100',tol:'0.1',trials:'100 100.1 99.9'})
 const sample=mtCapture({...base,acceptance:inspection})
 assert.equal(sample.samples[0].axis,'X')
 assert.throws(()=>mtCapture({...base,acceptance:inspection,revision:'Changed'}))
 assert.throws(()=>review([sample,sample]))
 const project=validate({...base,maintenanceBook:[...active,...stock,fault,sample]})
 assert.deepEqual(validate(JSON.parse(JSON.stringify(project))),project)
 assert(engineeringFiles(project)['Service.html'].includes('Drive belt'))
 for(const t of library)assert.equal(mtReport(validate({...defaults(t.id),maintenanceBook:stock})).low.length,1)
}
{
 const p=defaults('CNC-002'),program=mlDefaults(p),plan=mlPlan(p,program)
 const pass=mlRun(plan),checks=mlChecks(plan)
 assert.equal(checks.length,29)
 assert(checks.every(r=>r.pass))
 assert(pass.complete)
 assert.deepEqual(pass.frames.at(-1).positions,[0,0,0])
 assert(pass.frames.every(f=>f.outputs.length<=1))
 assert.equal(pass.frames.length,plan.total)
 for(const [fault,reason] of [[1,'Guard open'],[2,'Stop requested'],[3,'Sensor condition false'],[4,'Sensor condition false'],[5,'Multiple requests']]){
  const test=mlRun(plan,fault,2)
  assert.equal(test.reason,reason)
  assert.deepEqual(test.frames.at(-1).outputs,[])
  assert.deepEqual(test.frames.at(-1).positions,test.frames.at(-2).positions)
  assert(test.frames.at(-1).positions[0]>0)
 }
 assert(mlRun(plan,4,0).complete)
 const sensors=mlClean(program)
 sensors.steps[0].contacts=[2,1]
 assert(!mlRun(mlPlan(p,sensors)).complete)
 sensors.steps[0].join='OR'
 sensors.steps[0].inputs=[true,true]
 assert(mlRun(mlPlan(p,sensors)).complete)
 sensors.steps[0].inputs=[false,false]
 assert(mlChecks(mlPlan(p,sensors)).every(c=>c.pass))
 const bad=mlClean(program)
 bad.steps[2].target[0]=101
 assert.throws(()=>mlPlan(p,bad),/positions/)
 bad.steps[2].target[0]=20
 bad.steps[0].out='Q1'
 assert.throws(()=>mlClean(bad),/separate/)
 assert.throws(()=>mlPlan({...p,axes:4},program))
 assert.throws(()=>mlPlan({...p,maxFeed:10},program))
 assert.throws(()=>mlClean({...program,steps:[]}))
 assert.throws(()=>mlPlan(p,{...program,axes:program.axes.map(a=>({...a,rate:.001}))}),/3000/)
 const files=mlFiles(p,program)
 assert.equal(JSON.parse(files['Compatibility.json']).profiles.length,9)
 assert(JSON.parse(files['Checks.json']).every(t=>t.pass))
 assert(files['Wiring.svg'].includes('J1.1'))
 const special=mlDefaults(p)
 special.steps[0].name='<x>&'
 assert(mlLadder(special).includes('&lt;x&gt;&amp;'))
 assert(mlWiring(p,special).includes('&lt;x&gt;&amp;'))
 const saved=validate({...p,motionLab:program,...plan.logic})
 assert.deepEqual(validate(JSON.parse(JSON.stringify(saved))).motionLab,program)
 assert.equal(JSON.parse(engineeringFiles(saved)['Controller-checks.json']).length,29)
 for(const board of Object.keys(platforms))for(let axes=2;axes<=5;axes++){
  const q=validate({...p,board,axes}),seq=mlDefaults(q)
  seq.steps[2].target=seq.axes.map((_,i)=>2*(i+1))
  const model=mlPlan(q,seq),run=mlRun(model)
  const moving=run.frames.filter(f=>f.stage===2&&f.phase!=='Release')
  assert.deepEqual(moving.at(-1).positions,seq.steps[2].target)
  assert(moving.every(f=>f.positions.every((v,i)=>Math.abs(v-f.positions[0]*(i+1))<1e-8)))
  assert(mlChecks(model).every(c=>c.pass))
  assert.equal(mlCompatibility(q,seq).profiles.length,9)
 }
 for(const t of library){
  const project=defaults(t.id),seq=mlDefaults(project)
  assert(mlRun(mlPlan(project,seq)).complete)
 }
}
{
 assert.equal(pcbSeparation([0,0],[2,2],[0,2],[2,0]),0)
 assert.equal(pcbSeparation([0,0],[1,0],[0,2],[1,2]),2)
 assert.throws(()=>pcbRules({gap:0}))
 assert.throws(()=>pcbRules({order:'invalid'}))
 const base=defaults('CNC-002')
 const draft47=mbDraft(base)
 draft47.carrier=mbArrange(draft47)
 const five47=mbDraft({...base,axes:5,board:'Mega 2560',controller:'Unspecified'})
 five47.ioMap=mbAllocate(five47)
 five47.carrier=mbArrange(five47)
 const before47=JSON.stringify(five47)
 const moved47=pcbShift(five47)
 assert.equal(JSON.stringify(five47),before47)
 assert.equal(pcbCompare({...five47,carrier:moved47.carrier}).pick.route.open.length,0)
 const legacy47=structuredClone(draft47.boardStudio)
 delete legacy47.rules
 assert.deepEqual(mbClean(legacy47).rules,pcbRules())
 const auto47=pcbCompare(draft47)
 assert.equal(auto47.pick.route.open.length,0)
 assert.equal(auto47.pick.conflicts.length,0)
 assert.equal(auto47.pick.route.paths.length,15)
 draft47.boardStudio.rules={order:'Long first',gap:1}
 const long47=pcbCompare(draft47)
 assert.equal(long47.pick.order,'Long first')
 assert(long47.pick.conflicts.length>0)
 assert.equal(pcbBranches(long47).length,15)
 for(const board of Object.keys(platforms))for(let axes=2;axes<=5;axes++){
  const p=mbDraft({...base,board,axes})
  if(board==='ESP32'&&axes===5){assert.throws(()=>mbAllocate(p));p.components.rows[4].input='Isolated input'}
  p.ioMap=mbAllocate(p)
  assert.equal(p.ioMap.length,new Set(p.ioMap).size)
  p.carrier=mbArrange(p)
  const project=validate(JSON.parse(JSON.stringify(p)))
  assert.deepEqual(mbInspect(project).errors,[])
  assert.deepEqual(project.boardStudio,p.boardStudio)
  assert.deepEqual(mbClean(p.boardStudio),p.boardStudio)
  const files=mbFiles(project)
  assert(files['Carrier.kicad_sch'].includes('kicad_sch'))
  assert(files['Carrier.kicad_pcb'].includes('kicad_pcb'))
  assert(files['Architecture.svg'].includes('data-symbol'))
  assert.equal(checkedDesign(project).headers.length,axes+1)
 }
 const q=mbDraft(base)
 q.boardStudio.reserved=['D2']
 q.boardStudio.locks=[{signal:'X_DIR',pin:'D3'}]
 assert(mbInspect(q).errors.length)
 q.ioMap=mbAllocate(q)
 assert(!q.ioMap.includes('D2'))
 assert.equal(q.ioMap[1],'D3')
 q.boardStudio.locks.push({signal:'Z_STEP',pin:'D3'})
 assert.throws(()=>mbAllocate(q))
 q.boardStudio.locks=[]
 q.boardStudio.positions[0]={...q.boardStudio.positions[1]}
 assert.throws(()=>mbFiles(q),/Overlapping/)
 q.boardStudio=mbDefaults(q)
 q.boardStudio.high=3
 q.boardStudio.threshold=3.1
 Object.assign(q.carrier,{logic:1,logicLimit:1,motor:2,motorLimit:3})
 q.components.supply=48
 const issues=mbInspect(q).warnings.join(' ')
 assert(issues.includes('output high margin'))
 assert(issues.includes('Over budget'))
 assert(issues.includes('Supply outside'))
 const g=mbDraft(configured13)
 assert.deepEqual(mbAllocate(g),signals(g).map(k=>grblMap[k]))
 g.boardStudio.reserved=['D2']
 assert.throws(()=>mbAllocate(g))
 const esp=mbDraft(base,'ESP32')
 esp.boardStudio.locks=[{signal:'X_LIMIT',pin:'GPIO34'}]
 assert.throws(()=>mbAllocate(esp))
 esp.components.rows[0].input='Isolated input'
 esp.ioMap=mbAllocate(esp)
 assert.equal(design(esp).map.X_LIMIT,'GPIO34')
 assert(!esp.ioMap.slice(0,7).some(k=>mbInputOnly('ESP32',k)))
 const fit=mbDraft({...base,axes:5})
 fit.carrier.width=40;fit.carrier.height=30
 assert.throws(()=>mbArrange(fit))
 fit.carrier.width=140;fit.carrier.height=95
 fit.ports=[4,3,2,1,0]
 fit.carrier.parts[0].pattern=2
 fit.carrier=mbArrange(fit)
 assert.deepEqual(design(fit).issues,[])
 assert.throws(()=>mbClean({...fit.boardStudio,reserved:['not-a-pin']}))
}
{
 for(const t of library){
  const p=defaults(t.id),rows=buildReview(p)
  assert.equal(new Set(rows.map(r=>r.tab)).size,rows.length)
  assert(rows.every(r=>buildTabs.includes(r.tab)&&typeof r.detail==='string'))
 }
 for(const id in finishProfiles){
  const p=finishProject(id,fields21),rows=buildReview(p)
  assert(!rows.some(r=>r.tab===32))
  assert(rows.find(r=>r.tab===18).recorded)
  assert(buildFiles(p)['Finishing/Plan.json'])
 }
 const p=mbDraft(configured13)
 p.ioMap=mbAllocate(p)
 p.carrier=mbArrange(p)
 p.motionLab=mlDefaults(p)
 p.fwScript=fwExample(p)
 p.acceptance=acBlank(p)
 p.cell=cellDefault(p.id)
 assert(buildFaults(p).every(t=>t.pass))
 assert.equal(buildReview(p).find(r=>r.tab===16).state,'Pending')
 assert(buildFiles(p22)['Line/Production.csv'])
 p.buildPlan={step:31,notes:'Shift B <verify>'}
 const files=buildFiles(p)
 assert.deepEqual(JSON.parse(files['Review.json']).omitted,[])
 assert.deepEqual(validate(JSON.parse(files['Machine.ocnc']).project).buildPlan,p.buildPlan)
 for(const file of ['Board/Pinout.csv','Simulation/Script.json','Motion/Trace.csv','Commissioning/Inspection.json','Service/Service.csv','Axes/Settings.json'])assert(files[file],file)
 assert.equal(buildReview({...p,serial:'Changed serial'}).find(r=>r.tab===29).state,'Outdated')
 assert.equal(buildReview({...p,fwScript:{...p.fwScript,targets:['ESP32']}}).find(r=>r.tab===28).state,'Outdated')
 p.boardStudio.reserved=['D2']
 assert.equal(buildReview(p).find(r=>r.tab===32).state,'Review')
 assert(JSON.parse(buildFiles(p)['Review.json']).omitted.some(x=>x.startsWith('Board')))
 for(const v of [null,{step:999,notes:''},{step:3,notes:1},{step:3,notes:'x'.repeat(3001)}])assert.throws(()=>validate({...p,buildPlan:v}))
}
{
 for(const [i,board] of Object.keys(platforms).entries()){
  const p=validate({...defaults('CNC-002'),board,axes:3,controller:'Unspecified'})
  const v=scClean({...scExample(p),repeat:2,stable:i+1})
  v.steps[0].input=7
  v.steps[1].out=7
  v.steps[0].timeout=v.period*v.stable
  const files=scFiles(p,v)
  assert.equal(JSON.parse(files['Diagnostics.json']).length,25)
  assert.equal(scTrace(v,2,1).at(-1).state,4)
  assert.equal(scTrace(v,4,0).at(-1).state,6)
  assert.equal(scTrace(v,6,0).at(-1).state,3)
  assert.equal(scTrace(v).filter(f=>f.q===128).length,40)
  const q=validate({...p,sequenceCore:v})
  assert.deepEqual(q.sequenceCore,v)
  assert.equal(buildReview(q).find(r=>r.tab===34).state,'Simulated')
  assert(buildFiles(q)['Controller/controller.c'])
  if(process.env.OMEGA_CORE){
   const d=process.env.OMEGA_CORE+'/target'+i
   fs.mkdirSync(d,{recursive:true})
   for(const [name,data] of Object.entries(files))fs.writeFileSync(d+'/'+name,data)
  }
 }
 const p=configured13,v=scExample(p)
 assert.throws(()=>scFiles({...p,board:'ESP32'},v),/Board changed/)
 assert.throws(()=>scClean({...v,divider:3}),/exact/)
 assert.throws(()=>scClean({...v,divider:1}),/ticks/)
 assert.throws(()=>scClean({...v,divider:10}),/Timer1/)
 assert.throws(()=>scClean({...v,mhz:24}),/clock/)
 for(const bad of [{watch:10},{stable:0},{repeat:0},{steps:[]},{steps:Array(17).fill(v.steps[0])},{board:'__proto__'}])assert.throws(()=>scClean({...v,...bad}))
 for(const bad of [{input:-1},{out:8},{name:''},{timeout:10},{hold:23}])assert.throws(()=>scClean({...v,steps:[{...v.steps[0],...bad}]}))
 const z=scFromCell({...p,cell:cellDefault(p.id)})
 assert.equal(z.steps.length,2*cellDefault(p.id).length)
 assert(scChecks(scClean(z)).every(t=>t.pass))
}
{
 const cp=require('node:child_process')
 for(const [i,board] of Object.keys(ebTargets).entries()){
  const p={...defaults('CNC-002'),board}
  p.sequenceCore=scExample(p)
  const config=ebDefault(p)
  if(i){config.opt='2';config.inputs=5;config.outputs=9;config.pinsIn.reverse();config.pinsOut.reverse()}
  const r=ebRecipe(p,config)
  assert.throws(()=>ebInspect(r,new Uint8Array(128)))
  assert.throws(()=>ebClean({...config,pinsIn:Array(8).fill(1)}))
  assert.throws(()=>ebClean({...config,opt:'--help'}))
  assert.throws(()=>ebClean({...config,inputs:256}))
  assert.throws(()=>ebRecipe({...p,board:'PIC'},config))
  if(r.target){
   assert.equal(r.timing.scanMs,10)
   assert(r.source.includes('#define OMEGA_TICKS '+r.timing.ticks+'UL'))
   assert(r.timing.ticks===({STM32:720,ESP32:10000,RP2040:10000,'Pico W':10000})[board])
   assert.throws(()=>ebClean({...config,every:0}))
   assert.throws(()=>ebClean({...config,timerDiv:999999}))
   assert.throws(()=>mtTiming({...config,baud:9600},{period:1}),/overrun/)
   assert(ebFiles(p,config)['Telemetry.csv'].includes('Guard'))
  }
  assert.throws(()=>ebRecipe(defaults('CNC-002'),config))
  if(process.env.OMEGA_EMBED){
   const dir=process.env.OMEGA_EMBED+'/avr'+i
   fs.mkdirSync(dir,{recursive:true})
   const run=(tool,...args)=>cp.execFileSync(tool,args,{cwd:dir,encoding:'utf8'})
   const write=(n,data)=>fs.writeFileSync(dir+'/'+n,data)
   write('build.c',r.source)
   if(r.target)write('analysis.ld',mtLinkScript)
   const tool=mtTool(board)
   run(tool+'-gcc',...mtArguments(r))
   if(r.target)run(tool+'-objcopy','-O','binary','-j','.text','build.elf','compare.bin')
   else
   run('avr-objcopy','-O','ihex','-R','.eeprom','build.elf','compare.hex')
   const bytes=fs.readFileSync(dir+'/build.elf'),hex=fs.readFileSync(dir+(r.target?'/compare.bin':'/compare.hex'))
   const report=ebInspect(r,bytes)
   if(r.target){
    const wrong=Buffer.from(bytes)
    wrong[18]=83
    assert.throws(()=>ebInspect(r,wrong),/ELF32/)
    const short=hex.subarray(1)
    assert.throws(()=>ebCompare(r,report,short),/length/)
    const small=ebRecipe(p,{...config,opt:'s'})
    write('size.c',small.source)
    run(tool+'-gcc',...mtArguments(small).map(a=>a.replace('build.','size.')))
    const sizeElf=fs.readFileSync(dir+'/size.elf')
    assert(ebInspect(small,sizeElf).fit)
    assert.throws(()=>ebInspect(r,sizeElf),/identifier/)
   }
   const [text,data,bss]=run(tool+'-size','build.elf').trim().split('\\n').at(-1).trim().split(/\\s+/).map(Number)
   assert.equal(report.flash,text+data);assert.equal(report.ram,data+bss)
   assert.equal(ebCompare(r,report,hex),report.flash)
   assert.throws(()=>ebCompare(r,{...report,image:new Uint8Array(report.flash)},hex))
   assert.throws(()=>ebInspect(r,bytes.subarray(0,200)))
   assert.throws(()=>ebInspect(ebRecipe(p,{...config,inputs:7}),bytes),/identifier/)
   assert.throws(()=>ebInspect(ebRecipe({...p,revision:'revised'},config),bytes))
   assert(!ebInspect({...r,config:{...config,stack:r.ram-1}},bytes).fit)
   assert(!ebInspect({...r,config:{...config,boot:r.flash-1}},bytes).fit)
   const project=validate({...p,embedded:{...config,elf:bytes.toString('base64')}})
   const other=vxRecipe(project,true)
   write('alternate.c',other.source)
   run(tool+'-gcc',...mtArguments(other).map(a=>a.replace('build.','alternate.')))
   const alternate=fs.readFileSync(dir+'/alternate.elf')
   const demo=fdrExample(project,0)
   const evidence={v:demo.v,rail:demo.v.volts,frequency:demo.v.clock,isolated:1,reset:1,heartbeat:1}
   const inputs={...demo.files,primary:bytes,alternate,app:report.image}
   inputs.after=fdrReview(project,demo.v,inputs).expected
   const dual=vxReview(project,evidence,inputs)
   assert.ok(dual.builds.every(b=>b[7]==='Within budget'))
   assert.ok(dual.checks.every(c=>c[4]==='Match'))
   assert.deepEqual(dual.findings,[])
   inputs.after[10]^=1
   const changed=vxReview(project,evidence,inputs)
   assert.equal(changed.checks[1][4],'Mismatch')
   assert.equal(changed.pages[0][3],mcuHex(10))
   assert.equal(vxReview(project,evidence,{...inputs,alternate:bytes}).builds[1][7],'Rejected')
   assert.equal(buildReview(project).find(t=>t.tab===35).state,'Recorded')
   assert(buildFiles(project)['Embedded/Memory.json'])
   write('Training.ocnc',JSON.stringify({version:7,project},null,2))
   for(const [key,value] of Object.entries(ebFiles(project,project.embedded)))write(key,value)
   const frames=scTrace(r.v)
   const calls=frames.map(f=>{
    const raw=(pins,x)=>pins.reduce((a,n,i)=>a|((x>>i&1)<<n),0)
    return 'if(omega_adapter((Sample){'+raw(config.pinsIn,f.inputs^config.inputs)+',1,0,'+f.dt+'})!='+raw(config.pinsOut,f.q^config.outputs)+' || omega_status!='+f.state+') {return 1;}'+(r.target?'if(omega_packet[0]!='+f.state+' || omega_packet[1]!='+f.pc+' || omega_packet[2]!='+f.cycle+' || omega_packet[3]!='+raw(config.pinsIn,f.inputs^config.inputs)+' || omega_packet[4]!='+raw(config.pinsOut,f.q^config.outputs)+' || omega_packet[5]!=1) return 2;':'')
   })
   write('test.c',['#define OMEGA_HOST','#include "build.c"','int main(void){',...calls,'return 0;}'].join('\\n'))
   run('cc','-std=c99','-Wall','-Werror','test.c','-o','test')
   run('./test')
   console.log(board,report.flash,report.ram)
  }
 }
}
{
 for(const board of Object.keys(platforms))for(const axes of [2,3,4,5]){
  const p=validate({...defaults('CNC-002'),axes,board,controller:'Unspecified',limitType:'Normally closed'})
  if(design(p).issues.length)continue
  const v=dtDefault(p),m=dtModel(p,v)
  const suite=dtSuite(m)
  assert(suite.ok,JSON.stringify(suite))
  assert.equal(suite.passed,axes*6+2)
  for(let i=0;i<axes;i++){
   const r=dtRun(m,i)
   assert.equal(r.frames.at(-1).channels[i].actual,0)
   assert(r.frames.some(f=>f.channels[i].delta<0))
   assert.equal(dtRun(m,i,2,1).frames.at(-1).channels[i].delta,0)
   assert.equal(dtRun(m,i,1).frames[0].enabled,false)
  }
 }
 const p={...defaults('CNC-002'),limitType:'Normally closed'}
 const v=dtDefault(p)
 const altered=changes=>dtModel(p,{...v,rows:[{...v.rows[0],...changes},...v.rows.slice(1)]})
 for(const changes of [{step:-1},{step:1},{loss:25},{drive:80},{reverse:true},{limit:-1}])assert(!dtRun(altered(changes)).complete)
 const q={...p,limitType:'Normally open'}
 assert(!dtSuite(dtModel(q,dtDefault(q))).ok)
 assert(dtRun(dtModel(q,dtDefault(q)),0,4).complete)
 for(const bad of [{scale:0},{drive:0},{loss:101},{step:5},{dir:null},{encoder:NaN}])assert.throws(()=>altered(bad))
 assert.throws(()=>dtModel({...p,revision:'new'},v),/changed/)
 p.motionLab=mlDefaults(p)
 const model=dtModel(p,dtDefault(p))
 assert(dtRun(model).complete)
 assert.equal(dtRun(model,0,8).reason,'PLC gate blocked')
 assert.equal(dtRun(model,0,5).reason,'X following error')
 assert.equal(dtRun(model,0,6).frames.at(-1).channels[0].count,0)
 const project=validate({...p,digitalTwin:model.v})
 assert.equal(buildReview(project).find(r=>r.tab===36).state,'Simulated')
 assert(buildFiles(project)['Twin/Trace.csv'])
 assert.equal(buildReview({...project,revision:'new'}).find(r=>r.tab===36).state,'Outdated')
}
{
 for(const board of Object.keys(platforms))for(const axes of [2,3,4,5]){
  const p=validate({...defaults('CNC-002'),axes,board,controller:'Unspecified'})
  if(design(p).issues.length)continue
  const v=cabDefault(p),r=cabReview(p,v)
  assert.equal(r.wires.length,axes*10)
  assert.equal(r.harness.linked,axes*5)
  assert.equal(r.harness.ends.length,axes*20)
  assert.equal(r.harness.leads.filter(l=>l.field).length,axes)
  for(const l of r.harness.leads){
   const sum=l.points.slice(1).reduce((total,[x,y],i)=>total+Math.hypot(x-l.points[i][0],y-l.points[i][1]),0)
   assert.equal(l.length,sum)
   assert.equal(l.estimate,Math.ceil(sum*110/100)+(l.field?25:50))
  }
  assert.equal(r.harness.issues.length,axes>3?2:0)
  assert.equal(r.harness.ducts[2].leads.length,10*axes)
  assert.equal(r.harness.ducts.at(-1).leads.length,9*axes)
  const old={...v}
  delete old.harness
  assert.deepEqual(cabClean(old),v)
  assert.throws(()=>cabClean({...v,harness:{tail:-1}}))
  assert(cabReview(p,{...v,harness:{side:'Left',offset:25}}).issues.some(x=>x.includes('intersects PS1')))
  assert.equal(cabReview(p,{...v,harness:{tail:26}}).harness.total-r.harness.total,19*axes)
  assert.equal(r.terminals.length,axes*5)
  assert.equal(new Set(r.wires.map(row=>row[0])).size,axes*10)
  assert(!r.issues.some(s=>/overlap|border/.test(s)))
  assert.equal(r.load,null)
  v.rows.forEach(row=>row.amps=2)
  assert.equal(cabReview(p,v).required,axes*2*1.2)
  assert.equal(cabReview(p,v).issues.some(s=>s.includes('exceeds PS1')),axes===5)
  const original=JSON.stringify(p)
  v.rows[0].step=-1
  const open=cabReview(p,v)
  assert.equal(open.harness.linked,axes*5-1)
  assert.equal(open.wires.length,r.wires.length-1)
  assert.deepEqual(open.wires[1],r.wires[2])
  assert.equal(dtRun(dtModel(p,cabTwin(p,v))).reason,'X following error')
  assert.equal(JSON.stringify(p),original)
 }
 const p=mbDraft({...defaults('CNC-002'),controller:'Unspecified'})
 p.carrier.parts[1].order=[4,3,2,1,0]
 const v=cabDefault(p)
 assert.equal(cabReview(p,v).terminals[0].from,'A1.J2.5')
 v.rows[0].step=1
 assert(cabReview(p,v).issues.some(s=>s.includes('Duplicate Y')))
 assert.equal(cabReview(p,v).harness.checks.filter(c=>c[6].includes('Duplicate')).length,2)
 v.places[0]={...v.places[1]}
 assert(cabReview(p,v).issues.some(s=>s.includes('overlap')))
 v.rows[0].part='A4988'
 v.volts=48
 assert(cabReview(p,v).issues.some(s=>s.includes('Supply outside')))
 const q=validate({...p,cabinet:v})
 assert.deepEqual(q.cabinet,v)
 assert.equal(buildReview({...q,revision:'new'}).find(r=>r.tab===37).state,'Outdated')
 assert(buildFiles(q)['Cabinet/Signal-plan.svg'])
 assert.throws(()=>cabReview({...q,revision:'new'},v),/changed/)
 for(const x of [{railCount:0},{start:-1},{start:1.1},{gap:null},{volts:80},{places:[]},{rows:[{},{}]}])assert.throws(()=>validate({...p,cabinet:{...v,...x}}))
}
{
 for(const board of Object.keys(platforms)){
  const p=validate({...defaults('CNC-002'),board,controller:'Unspecified'})
  const v=freshDefault(p)
  Object.assign(v,{cl:18,stray:4,load:100,capacity:180})
  if(!v.plan.clock)v.plan.clock=v.plan.expected='8'
  const r=freshReview(p,v),files=freshFiles(p,v)
  assert.equal(r.cap,v.plan.source==='Crystal'?28:null)
  assert.equal(r.required,120)
  assert.equal(r.pins.filter(a=>a.signal).length,signals(p).length)
  assert.deepEqual(validate({...p,fresh:v}).fresh,v)
  assert.throws(()=>freshReview({...p,revision:'changed'},v),/changed/)
  assert.throws(()=>freshClean({...v,tol:-1}))
  assert.equal(r.cad,['DIP-28','DIP-40'].includes(r.pkg))
  if(r.cad){
   assert.equal(r.pins.length,board==='PIC'?40:28)
   assert.equal(r.pins[board==='PIC'?18:3].pin,board==='PIC'?'RD0':'D2')
   assert(files['Motherboard.kicad_sch'].includes('28 pF'))
   assert(!files['Motherboard.kicad_pcb'].includes('(segment '))
   assert(files['Trial.kicad_pcb'].includes('(segment '))
   const m=freshCad(p,r,true)
   assert.equal(m.audit.status,'Manufacturing blocked')
   assert.equal(m.audit.open.length,0)
   assert(m.audit.power.every(row=>row[2]===1))
   assert(m.audit.minGap>=.2)
   assert(m.audit.bypass.every(row=>row[2]<=6))
   const broken={...m.route,paths:m.route.paths.filter(a=>a.net!=='GND')}
   assert(motherAudit(m.pads,m.nets,broken,r).open.includes('GND'))
   const wrong=m.pads.map(a=>a.ref==='J2.1'?{...a,net:'GND'}:a)
   assert.equal(motherAudit(wrong,m.nets,m.route,r).probe[0][4],'Check')
   assert(files['Readiness.txt'].includes('Manufacturing blocked'))
   assert(buildFiles({...p,fresh:v})['Fresh/Package.svg'])
  }else assert(!files['Motherboard.kicad_pcb'])
  if(board==='STM32'){
   assert.equal(r.pins.length,48)
   assert.equal(r.pins[33].probe,'SWDIO')
   assert.equal(r.pins[36].probe,'SWCLK')
   assert(files['Package.svg'].includes('LQFP-48'))
  }
  v.plan.rail='Onboard regulator'
  Object.assign(v,{input:12,drop:1,thermal:0.2,railRead:2,freqRead:1})
  const a=freshReview(p,v)
  assert(!a.cad)
  assert(a.issues.some(x=>x.includes('dissipation')))
  assert(a.readings.every(row=>row[4]==='Outside tolerance'))
 }
}
{
 const options={hardware:true,firmware:true,twin:true,volts:24,width:5,part:'A4988'}
 assert.throws(()=>suiteChoices(0,2))
 assert.throws(()=>suiteDraft(defaults('CNC-002'),{...options,volts:40}),/Supply/)
 assert.throws(()=>suiteDraft(defaults('CNC-002'),{...options,width:.5}),/STEP/)
 for(const [id,[title,formats]] of Object.entries(cncFamilies)){
  const p={...defaults(id),machineModel:title,controller:formats[0],axes:id==='CNC-002'?3:2,travelX:500,travelY:400,travelZ:id==='CNC-002'?50:0,maxFeed:900}
  if(p.controller.startsWith('GRBL'))p.ioMap=signals(p).map(k=>grblMap[k])
  const machine=newMachine(machineFile(p)),before=JSON.stringify(machine)
  const result=suiteDraft(machine,options),q=result.project
  assert.equal(JSON.stringify(machine),before)
  assert(!result.stale.length)
  assert.equal(q.digitalTwin.key,dtKey(q))
  assert.equal(q.cabinet.key,cabKey(q))
  assert.equal(q.fresh.key,freshKey(q))
  assert.equal(suiteDraft(q,options).added.length,0)
  assert.deepEqual(suiteDraft(q,{...options,part:'DRV8825'}).project,q)
  const snapshot=JSON.stringify(q)
  assert(suiteTrial(q).run.complete)
  assert.equal(suiteTrial(q,0,5).run.reason,'X following error')
  assert.equal(JSON.stringify(q),snapshot)
  q.cabinet.rows[0].step=-1
  assert.equal(suiteTrial(q).run.reason,'X following error')
  assert.equal(q.digitalTwin.rows[0].step,0)
  assert.throws(()=>suiteTrial({...q,revision:'changed'}),/outdated/)
  const files=buildFiles(q)
  assert(files['Engineering/Device-BOM.csv'])
  assert(files['Dashboard/Diagnostics.csv'].includes('STEP'))
  assert(files['Dashboard/Virtual-trials.csv'].includes('following error'))
  assert(files['Index.csv'].includes('Machine.ocnc'))
 }
}
{
 const cp=require('node:child_process')
 for(const [i,board] of Object.keys(platforms).entries()){
  const p=validate({...defaults('CNC-002'),board,controller:'Unspecified'})
  const draft=fbExample(p)
  draft.calls.push(0,1)
  const m=fbCompile(p,draft)
  assert.equal(m.steps.length,8)
  assert.equal(m.tests.length,49)
  assert(m.tests.every(t=>t.pass))
  const frames=fbTrace(m)
  assert.equal(frames.filter(t=>t.breakpoint).length,2)
  assert.equal(frames.at(-1).stage,8)
  assert.equal(frames.at(-1).label,'Process / Return')
  assert.equal(frames.at(-1).state,2)
  assert(frames.at(-1).position.every(x=>x===0))
  const fault=fbTrace(m,2,1)
  assert.equal(fault.at(-1).q,0)
  assert.equal(fault.at(-1).state,4)
  assert(fault.at(-1).position[0]<5)
  const project=validate({...p,blockStudio:draft,sequenceCore:m.sequence})
  assert(!fbStale(project))
  assert(fbStale({...project,sequenceCore:scExample(p)}))
  const files=fbFiles(p,draft)
  assert.equal(!!files['Target/build.c'],!!ebTargets[board])
  if(process.env.OMEGA_EMBED){
   const dir=process.env.OMEGA_EMBED+'/blocks'+i
   fs.mkdirSync(dir,{recursive:true})
   const run=(program,args,input)=>cp.execFileSync(program,args,{cwd:dir,input,encoding:'utf8'})
   for(const path of ['controller.c','verify.c'])fs.writeFileSync(dir+'/'+path,files[path])
   run('cc',['-std=c99','-Wall','-Wextra','-Werror','verify.c','-o','verify'])
   run('./verify',[],files['vectors.txt'])
   if(m.recipe){
    fs.writeFileSync(dir+'/build.c',files['Target/build.c'])
    if(m.recipe.target)fs.writeFileSync(dir+'/analysis.ld',files['Target/analysis.ld'])
    run(mtTool(board)+'-gcc',mtArguments(m.recipe))
    project.embedded={...m.recipe.config,elf:fs.readFileSync(dir+'/build.elf').toString('base64')}
    const usage=fbCompile(project,draft).memory
    assert(usage?.fit)
    fs.writeFileSync(dir+'/Usage.json',JSON.stringify(usage,null,2))
    const changed=structuredClone(draft)
    changed.functions[0].blocks[0].out=6
    assert.equal(fbCompile(project,changed).memory,null)
   }
  }
  assert.throws(()=>fbCompile(p,{...draft,calls:[0],timing:{...draft.timing,repeat:2}}),/Return/)
  assert.throws(()=>fbClean({...draft,calls:[-1]}))
  assert.throws(()=>fbCompile(p,{...draft,calls:[0,1,0,1,0,1,0,1,0]}),/16-stage/)
  draft.functions[0].blocks[0].out=7
  assert.equal(fbCompile(p,draft).sequence.steps[4].out,7)
 }
}
{
 const p=next15,v={key:linkKey(p),source:'Example',text:linkSample,baseline:null}
 const log=linkReview(p,v)
 assert.equal(log.frames.length,5)
 assert.equal(log.frames[3].pins,'XH')
 assert.equal(log.settings.find(row=>row[0]==='$100')[6],'Changed')
 const baseline=linkSnapshot(p,log)
 const changed={...v,baseline,text:linkSample.replace('$100=250','$100=200')}
 const saved=validate(JSON.parse(JSON.stringify({...p,controllerLink:changed})))
 const report=linkReview(saved,saved.controllerLink)
 assert.equal(report.stale,false)
 assert.deepEqual(report.settings.find(row=>row[0]==='$100').slice(4),['Changed',200,'Match'])
 assert.equal(linkReview({...p,travelX:9999},v).stale,true)
 const repeated=linkParse(linkSample+String.fromCharCode(10)+'$100=250')
 assert(!repeated.registers.has('$100'))
 assert.throws(()=>linkSnapshot(p,repeated))
 assert.throws(()=>linkBaseline({...baseline,values:{'$0':-5}}))
 assert.throws(()=>linkParse('a'.repeat(32769)))
 assert.throws(()=>linkClean({...v,source:'Serial'}))
 assert.equal(linkParse('<Idle|WPos:-1,2,3><Idle|MPos:0,0,0>').frames.length,2)
 for(const invalid of ['<Run|MPos:0,0,0','<Run|MPos:0,0,0|FS:1,NaN>','<Idle|MPos:0,0,0|WPos:1,2,3>','$101=NaN']){
  assert.equal(linkParse(invalid).malformed,1)
 }
 assert.deepEqual(JSON.parse(linkFiles(p,changed)['Session.json']),linkClean(changed))
}
{
 for(const t of library)assert(assistReport(validate(defaults(t.id))).steps.includes(30))
 const p=structuredClone(configured13)
 const init=JSON.stringify(p)
 const r=assistReport(p)
 assert(r.pins.length>=10)
 assert.equal(JSON.stringify(p),init)
 assert(assistReport(p22).steps.includes(18))
 assert(!assistReport(p22).steps.includes(17))
 const bad={...p,ioMap:design(p).pins.map(()=>design(p).pins[0])}
 assert(assistReport(bad).actions.some(a=>a.title==='Pin conflict'))
 const fault={kind:'Fault',by:'Bench',date:'2026-01-01',symptom:4,answer:'No',note:'<img onerror=bad()>'}
 p.maintenanceBook=[fault]
 p.acceptance=acBlank(p)
 Object.assign(p.acceptance.rows[0],{idle:'High',trip:'High',released:'High'})
 const q=assistReport(p)
 assert.equal(q.actions[0].level,'Hold')
 assert(q.actions.some(a=>a.title==='X limit'&&a.advice.includes('polarity')))
 assert(!assistFiles(p)['Setup.html'].includes('<img'))
 assert(buildFiles(p)['Setup/Actions.csv'])
 assert(assistFiles(p)['Acceptance.html'])
 p.maintenanceBook.push({kind:'Resolve',id:1,date:'2026-01-02',by:'Bench',note:'Independent inspection recorded'})
 assert(!assistReport(p).actions.some(a=>a.level==='Hold'))
 p.controllerLink={key:linkKey(p),source:'Example',text:linkSample,baseline:null}
 assert(assistReport(p).actions.some(a=>a.detail.includes('Hard limit triggered')))
 p.revision+='x'
 assert(assistReport(p).actions.some(a=>a.title==='Outdated inspection'))
 assert.equal(assistReport(p).axes.length,0)
 p.acceptance.checks[1]="Issue"
 assert.equal(assistReport(p).actions[0].level,"Hold")
}
{
 const p=mbDraft(defaults('CNC-002'))
 p.ioMap=mbAllocate(p)
 const v=p.boardStudio.custom=cbDefaults(p)
 const before=JSON.stringify(p)
 const variants=cbLayouts(p)
 assert(variants.length>=3)
 assert.equal(JSON.stringify(p),before)
 for(const t of variants){
  const q={...p,carrier:t.carrier}
  assert.deepEqual(mbInspect(q).errors,[])
  assert(t.length>=variants[0].length)
  assert.equal(cbBranches(design(q)).length,5*q.axes)
 }
 p.ports=[2,0,1]
 p.carrier.parts[1].pattern=2
 p.carrier.parts[2].order=[4,3,2,1,0]
 for(const t of cbLayouts(p)){
  const branches=cbBranches(checkedDesign({...p,carrier:t.carrier}))
  assert.equal(branches[5][3],'GND')
  assert.equal(branches[5][0],'GND')
 }
 assert.equal(cbLoads(v).logic,null)
 v.base=0.3;v.loads.forEach(t=>{t.logic=.1;t.motor=1.25})
 assert.deepEqual(cbLoads(v),{logic:.6,motor:3.75})
 v.lot=10;v.spares=5
 const drive=cbCost(p).rows.find(t=>t.group==='Drive')
 assert.equal(drive.qty,32)
 v.quotes=[{id:drive.id,code:'<script>',price:1.01}]
 assert.equal(cbCost(p).total,32.32)
 assert.equal(cbCost(p).missing,cbCost(p).rows.length-1)
 assert.deepEqual(validate(JSON.parse(JSON.stringify(p))).boardStudio.custom,v)
 assert(!cbSheet(p)['Controller-review.html'].includes('<script>'))
 p.components.rows[0].part='DRV8825'
 assert.equal(cbCost(p).rows.find(t=>t.name==='DRV8825').price,null)
 for(const invalid of [{lot:0},{spares:101},{loads:[]},{quotes:v.quotes.concat(v.quotes)},{base:-1},{quotes:[{...v.quotes[0],price:NaN}]}])assert.throws(()=>cbClean({...v,...invalid},3))
}
{
 for(const board of [unoTarget,'Nano Classic · ATmega328P','PIC']){
  for(let axes=2;axes<=5;axes++){
   const p=mbDraft({...defaults('CNC-002'),axes,board,controller:'Unspecified'})
   p.ioMap=mbAllocate(p)
   const v=ibDefault(p)
   v.input='Optocoupler'
   v.serial='None'
   const r=ibReview(p,v)
   assert.deepEqual(r.errors,[])
   assert.equal(r.parts.find(t=>t.ref==='U1').pads.length,board==='PIC'?40:28)
   assert.equal(r.nets.get('ENABLE').filter(t=>!t.ref.startsWith('J1.')).length,axes+2)
   assert.equal(r.parts.filter(t=>t.value==='Phototransistor DIP4').length,axes)
   assert(!r.nets.get('GND').some(t=>t.name.endsWith('RETURN')))
   assert(r.power.heat>.1)
   const files=ibFiles(p,v)
   for(const name of ['Integrated.kicad_pcb','Integrated.kicad_sch']){
    const s=files[name]
    assert.equal(s.split('(').length,s.split(')').length)
   }
   p.boardStudio.integrated=v
   assert.deepEqual(validate(JSON.parse(JSON.stringify(p))).boardStudio.integrated,v)
   assert.throws(()=>ibClean({...v,placements:[{ref:'BAD!',x:1,y:1}]}))
   v.placements=[{ref:'J1',x:5,y:5}]
   assert(ibReview(p,v).errors.some(x=>x.includes('body gap')))
   assert(!ibFiles(p,v)['Integrated.kicad_pcb'])
  }
 }
 const p=mbDraft(defaults('CNC-002')),v=ibDefault(p)
 v.network='CAN + Ethernet'
 assert(ibReview(p,v).errors.some(x=>x.includes('MOSI')))
 p.ioMap=ibAllocate(p,v)
 assert.deepEqual(ibReview(p,v).errors,[])
 v.regulator='Linear regulator'
 assert.equal(ibPower(p,v).loss,5.7)
 v.input='Optocoupler';v.ctr=1
 assert(ibPower(p,v).issues.some(x=>x.includes('CTR')))
 p.boardStudio.integrated=v
 assert(!mbFiles(p)['Integrated/Integrated.kicad_pcb'])
 v.ctr=50;v.regulator='Buck module'
 assert(mbFiles(p)['Integrated/Integrated.kicad_pcb'])
 assert.throws(()=>ibClean({...v,efficiency:0}))
 assert.throws(()=>ibReview({...p,board:'ESP32'},v))
}
{
 const p=mbDraft(defaults('CNC-002')),v=ibDefault(p)
 const r=ibReview(p,v),pads=fabPads(r),before=JSON.stringify(r.parts)
 const plan=fabPlace(r)
 assert(plan.after<=plan.before)
 assert.equal(JSON.stringify(r.parts),before)
 v.placements=[{ref:'C1',x:r.parts.find(t=>t.ref==='C1').x,y:r.parts.find(t=>t.ref==='C1').y}]
 assert(!fabPlace(ibReview(p,v)).changes.some(t=>t.ref==='C1'))
 for(const layers of [2,4]){
  const c=fabClean({...fabDefaults,layers,planes:true})
  const m=fabCompare(pads,v.width,v.height,c,false)
  assert.equal(m.gaps,0)
  assert(m.route.paths.length)
  const files=fabFiles(r,c,m)
  const pcb=files['Integrated.kicad_pcb']
  assert(pcb.includes('(segment '))
  assert.equal(pcb.includes('In1.Cu'),layers===4)
  assert(pcb.includes('(zone '))
  assert.deepEqual(ibClean({...v,routing:c}).routing,c)
  const broken=copperAudit(pads,fabJobs(pads).map(j=>j.net),{paths:[],vias:[]},c.gap)
  assert(broken.open.includes('GND'))
 }
 assert(fabWidth(fabDefaults,true)>fabWidth(fabDefaults))
 assert(fabWidth({...fabDefaults,amps:2})>fabWidth(fabDefaults))
 for(const x of [{foil:0},{amps:-1},{layers:3},{gap:NaN},{power:.2},{rise:0}])assert.throws(()=>fabClean({...fabDefaults,...x}))
 const crossing={paths:['A','B'].map((net,i)=>({net,width:.3,layer:'F.Cu',xy:i?[[1,0],[1,2]]:[[0,1],[2,1]]})),vias:[]}
 assert(copperAudit([],[],crossing,.2).issues.length)
 crossing.paths[1].layer='B.Cu'
 assert(!copperAudit([],[],crossing,.2).issues.length)
}
{
 const p=mbDraft(defaults('CNC-002')),r=ibReview(p,ibDefault(p)),v=prodBlank(p)
 const plan=prodPlan(r,v)
 assert.equal(plan.panel.count,4)
 assert.equal(plan.panel.panels,3)
 assert.equal(plan.panel.extra,2)
 assert.equal(plan.missing,plan.lines.length+4)
 assert.throws(()=>prodPlan(r,{...v,width:60}))
 const id=plan.lines[0].id
 v.quotes=[{id,supplier:'<img onerror=1>',code:'=2+3',price:.1234,minimum:20,pack:6,days:4}]
 const q=prodPlan(r,v)
 assert.equal(q.lines[0].buy,24)
 assert.equal(q.parts,2.96)
 for(const invalid of [{quotes:v.quotes.concat(v.quotes)},{lot:-1},{currency:'unknown'},{panel:NaN},{history:[{}]}])assert.throws(()=>prodClean({...v,...invalid}))
 const c=fabClean({...fabDefaults,power:.8})
 const m=fabCompare(fabPads(r),r.v.width,r.v.height,c,false)
 const key=prodKey(r,c,m)
 v.batch='Demo'
 const entry={date:'2026-01-01',by:'Test',unit:'ABC',inspect:true,note:'Example',results:prodChecks.map(()=>'Fail')}
 const first=prodAdd(r,v,key,entry)
 const pending=prodAdd(r,first,key,{...entry,results:prodChecks.map(()=>"Pending")})
 assert.equal(prodHistory(prodPlan(r,pending),key).hold,1)
 const latest=prodAdd(r,first,key,{...entry,results:prodChecks.map(()=>'Pass')})
 assert.equal(prodHistory(prodPlan(r,latest),key).pass,1)
 assert.equal(prodHistory(prodPlan(r,latest),key).hold,0)
 assert.equal(prodHistory(prodPlan(r,latest),key).tested,1)
 assert.equal(prodHistory(prodPlan(r,latest),'different').tested,0)
 assert.equal(latest.history.length,2)
 assert.equal(prodHistory(prodPlan(r,{...latest,revision:'B'}),key).tested,0)
 const files=prodFiles(r,c,m,latest)
 assert(!files['Production.html'].includes('<img onerror'))
 assert(files['Procurement.csv'].includes("'=2+3"))
 assert.deepEqual(prodPlots(r,{...c,planes:true},m),{})
 assert.deepEqual(prodPlots(r,c,{...m,gaps:1}),{})
 assert.deepEqual(prodPlots(r,c,{...m,audit:{open:['VMOT']}}),{})
 assert.deepEqual(ibClean({...r.v,production:latest}).production,latest)
}
{
 for(const board of [unoTarget,'Nano Classic · ATmega328P','Mega 2560']){
  const p={...defaults('CNC-002'),board},d={board,unit:'Bench-7',mode:'update',boot:imageTargets[board][2]}
  const signature=chipProfiles[board][2],flash=imageTargets[board][1]
  const backup=new Uint8Array(flash).fill(255),candidate=Uint8Array.of(1,2)
  backup[flash-1]=88
  backup[512]=5
  const readback=backup.slice()
  readback.set(candidate);readback[512]=255
  const images={backup,candidate,readback}
  const review=(changes={},data=images)=>deployReview(p,{...d,...changes},signature,data)
  assert.deepEqual(review().issues,[])
  assert.equal(review().changed,3)
  assert.equal(review().ranges.length,flash/review().page)
  assert.deepEqual(validate({...p,deployment:d}).deployment,d)
  assert.throws(()=>review({boot:1}))
  assert.throws(()=>review({}, {...images,candidate:new Uint8Array(flash)}))
  assert.throws(()=>review({}, {...images,backup:backup.slice(1)}))
  assert.ok(deployReview(p,d,'wrong',images).issues.length)
  readback[flash-1]=9
  assert.equal(review().ranges.at(-1).first,flash-1)
  assert.equal(review().ranges.at(-1).region,'Boot')
  assert.equal(review().differences,1)
  assert.deepEqual(review({mode:'restore'},{backup,readback:backup.slice()}).issues,[])
  assert.ok(review({mode:'blank',boot:0}).issues.length)
  backup.fill(255);readback[flash-1]=255
  assert.deepEqual(review({mode:'blank',boot:0}).issues,[])
  assert.ok(review().issues.length)
  const hex=s=>deployImage(board,new TextEncoder().encode(s))
  assert.equal(hex(blink(1)).length,56)
  assert.throws(()=>hex(':020000000102FB\\n:020004000102F7\\n:00000001FF'),/gaps/)
  assert.throws(()=>hex(':020000000102FB\\n:020000000102FB\\n:00000001FF'),/Overlapping/)
  assert.throws(()=>hex(':020000000102F0\\n:00000001FF'),/checksum/)
 }
}
{
 const probe={id:'16c0:05dc',problem:0,serial:'private'},fault={...probe,problem:28}
 const r=usbReview(unoTarget,[probe,probe],[fault],'avrdude: Device signature = 0x1e950f')
 assert.equal(r.groups[0].change,'+1')
 assert.equal(r.groups[0].route,'ISP')
 assert.equal(r.findings.length,0)
 assert.equal(r.advice.length,1)
 assert(!JSON.stringify(r).includes('private'))
 assert.equal(usbReview('PIC',[fault],[probe],'').groups[0].change,'Status changed')
 assert.equal(usbReview('PIC',[],[probe],'').groups[0].change,'-1')
 assert.equal(usbReview('PIC',[probe],null,'').groups[0].route,'')
 assert.equal(usbReview('ESP32',[{id:'10C4:EA60',problem:0}],null,'').groups[0].route,'UART')
 assert.equal(usbReview('RP2040',[{id:'2E8A:0003',problem:0}],null,'').groups[0].route,'UF2')
 assert.equal(usbDiagnostics(unoTarget,'Device signature = 0x1e950f\\nDevice signature = 0x1E9801').findings.length,2)
 assert.equal(usbDiagnostics('STM32','No ST-LINK detected\\nAccess denied\\nverification failed').findings.length,3)
 assert.throws(()=>usbDevices([{id:'<script>',problem:0}]))
 assert.throws(()=>usbDevices([{...probe,problem:'0'}]))
 assert.throws(()=>usbDiagnostics('ESP32','x'.repeat(32769)))
}
{
 for(const item of library){
  const report=platformReview(defaults(item.id))
  assert.equal(report.phases.length,6)
  assert.equal(report.phases.flatMap(x=>x.tasks).filter(t=>t.name==='Equipment').length,1)
 }
 const p=defaults('CNC-002'),time='2026-01-01T00:00:00.000Z'
 const evidence=k=>({key:platformKey(p,k),detail:'Bench-1',time,issue:false})
 p.engineering={usb:evidence('usb'),flash:evidence('flash')}
 const report=()=>platformReview(p),state=n=>report().phases.flatMap(x=>x.tasks).find(t=>t.tab===n).state
 assert.equal(state(43),'Recorded')
 p.engineering.base={note:'Rev A',keys:report().phases.map(t=>t.key),time}
 assert.deepEqual(validate(p).engineering,p.engineering)
 assert(!report().phases.some(t=>t.changed))
 p.revision='Rev B'
 assert.equal(state(43),'Outdated')
 assert.equal(state(42),'Outdated')
 assert.deepEqual(report().phases[0].changes,['Board revision'])
 p.acceptance=acBlank(p);p.acceptance.checks[1]='Issue'
 assert.equal(report().next.state,'Hold')
 assert.equal(report().next.tab,29)
 assert.throws(()=>platformClean({base:{time,note:'',keys:[]}}))
 assert.throws(()=>platformClean({flash:{...evidence('flash'),issue:'no'}}))
 assert(!platformReview({...defaults('CNC-002'),board:'PLC / OEM'}).phases[2].tasks.length)
 assert(platformFiles(p)['Work list.csv'].includes('Hold'))
}
{
 for(const board of Object.keys(ebTargets)){
  const p={...defaults('CNC-002'),board}
  p.sequenceCore=scExample(p)
  p.sequenceCore.steps=p.sequenceCore.steps.slice(0,2)
  p.embedded={...ebDefault(p),inputs:165,outputs:90,pinsIn:[7,2,4,5,6,1,0,3],pinsOut:[4,5,2,6,1,3,7,0]}
  const recipe=ebRecipe(p,p.embedded)
  for(let fault=0;fault<7;fault++){
   const frames=ioReplay(recipe,ioExample(recipe,fault))
   assert(frames.every(f=>f.expected===f.output))
   assert.equal(frames.at(-1).state,[2,3,4,5,6,7,2][fault])
  }
  const draft={board,key:ioKey(p),pins:ioSuggest(p,recipe),csv:ioExample(recipe),example:true}
  const r=ioReview(p,draft)
  assert.deepEqual(r.issues,[])
  assert(r.channels.every(x=>!design(p).pins.includes(x.pin)))
  assert.deepEqual(validate({...p,ioStudy:draft}).ioStudy,draft)
  const state=q=>platformReview({...q,ioStudy:draft}).phases[2].tasks.find(t=>t.tab===45).state
  assert.equal(state(p),'Simulated')
  assert.equal(state({...p,revision:'updated'}),'Outdated')
  const pins=draft.pins.slice()
  pins[8]=pins[0]
  assert(ioReview(p,{...draft,pins}).issues.length)
  assert.throws(()=>ioSamples(ioHeader+'\\n0,0,1,0,1'))
  assert.throws(()=>ioSamples(ioHeader+'\\n10,0,1,0,256'))
  if(process.env.IO_TEST_DIR){
   const dir=process.env.IO_TEST_DIR+'/'+recipe.key
   fs.mkdirSync(dir,{recursive:true})
   for(let fault=0;fault<=6;fault++){
    const study=ioFiles(p,{...draft,csv:ioExample(recipe,fault)})
    fs.writeFileSync(dir+'/build.c',study['build.c'])
    fs.writeFileSync(dir+'/replay'+fault+'.c',study['replay.c'])
   }
  }
 }
}
{
 for(const board of [unoTarget,'Nano Classic · ATmega328P','Mega 2560']){
  const p={...defaults('CNC-002'),board},mega=board==='Mega 2560'
  const raw={format:mcuFormat,board,unit:'Lab01',time:'2026-01-01T00:00:00.000Z',signature:chipProfiles[board][2],config:[98,217,255,255],
   flash:Buffer.alloc(mega?262144:32768,255).toString('base64'),eeprom:Buffer.alloc(mega?4096:1024,255).toString('base64')}
  const read=(v={})=>mcuDecode(board,raw.unit,{...raw,...v})
  const a=read(),b=read({time:'2026-01-02T00:00:00.000Z'})
  assert.throws(()=>read({unit:'Other'}))
  assert.throws(()=>read({signature:'000000'}))
  assert.throws(()=>read({flash:raw.flash.slice(4)}))
  assert.throws(()=>read({eeprom:''}))
  assert.throws(()=>read({config:[0,1,2,256]}))
  const review=()=>mcuReview(p,a,b)
  assert.deepEqual(review().issues,[])
  assert.equal(review().boot,mega?8192:4096)
  assert(mcuReview(p,a,a).issues.length)
  assert(mcuReview(p,read({config:[98,222,255,255]})).issues.some(x=>x.includes('boot entry')))
  assert(mcuReview(p,read({config:[98,217,255,252]})).issues.some(x=>x.includes('protection')))
  b.eeprom[21]=1
  assert.equal(review().rows[2][4],'0x15')
  b.eeprom[21]=255
  b.flash.set([1,2])
  assert.deepEqual(mcuReview(p,a,b,Uint8Array.of(1,2)).issues,[])
  b.flash[review().start]=4
  assert.equal(review().rows[1][3],1)
  assert.throws(()=>mcuReview(p,a,b,new Uint8Array(a.flash.length)))
  b.record.config[1]=222
  assert.equal(review().rows[3][3],1)
 }
}
{
 assert.equal(diagBootCRC(new TextEncoder().encode('123456789')),0x0376e6e7)
 const bin=new Uint8Array(1024),d=new DataView(bin.buffer)
 d.setUint32(0,0x20005000,true);d.setUint32(4,0x08000101,true)
 assert.equal(diagArm('STM32',bin).capacity,65536)
 d.setUint32(4,0x08000100,true)
 assert.throws(()=>diagArm('STM32',bin),/Thumb/)
 d.setUint32(0,0x20006000,true)
 assert.throws(()=>diagArm('STM32',bin),/stack/)
 assert.throws(()=>diagArm('RP2040',bin),/UF2/)
 for(const board of Object.keys(diagProfiles)){
  const p={...defaults('CNC-002'),board}
  const row=()=>platformReview(p).phases[3].tasks.find(x=>x.tab===47)
  assert.equal(row().state,'Pending')
  p.engineering={flash:{time:'2026-02-01T00:00:00.000Z',issue:false,key:platformKey(p,'flash'),detail:'Image compared'}}
  assert.equal(row().state,'Recorded')
  p.revision='New'
  assert.equal(row().state,'Outdated')
 }
 for(const id of ['1366:0101','0D28:0204','2E8A:0004'])assert.equal(usbReview('STM32',[{id,problem:0}],null,'').groups[0].route,'SWD')
}
{
 for(const t of library){
  const result=setupMachineProject(wizardSeed(t.id))
  const p=validate(result.p)
  assert.deepEqual(p.wizardSpec,result.p.wizardSpec)
  assert.equal(new Set(p.ioMap).size,signals(p).length)
  assert.deepEqual(result.rack.issues,[])
  assert.equal(p.sequenceCore.steps.length,recipe(t.id).length)
  plan(p)
 }
 for(const board of Object.keys(ebTargets)){
  const result=setupMachineProject({...wizardSeed('CNC-002'),board,extra:4,cylinders:2})
  const files=setupMachineFiles(result)
  const p=validate(JSON.parse(files['Machine.ocnc']).project)
  assert.equal(p.board,board)
  assert.equal(Object.keys(p.expansion.nets).length,10)
  assert(files['Firmware/build.c'].includes(result.recipeData.stamp))
  assert(files['Commissioning.csv'].includes('Pending'))
  if(board===unoTarget)assert.equal(axisExport(p).grbl.$100,200)
 }
 for(const board of Object.keys(ebTargets))for(const axes of [2,3,4,5]){
  const config={...wizardSeed('PKG-007'),board,axes,rows:Array.from({length:axes},(_,i)=>wizardAxis(i))}
  if(axes===5&&[unoTarget,'Nano Classic · ATmega328P','ESP32'].includes(board))assert.throws(()=>setupMachineProject(config),/usable pins/)
  else assert.equal(setupMachineProject(config).p.ioMap.length,axes*3+1)
 }
 const v=wizardSeed('PKG-007')
 assert.throws(()=>setupMachineProject({...v,width:0}))
 assert.throws(()=>setupMachineProject({...v,part:'A4988',supply:40}))
 assert.throws(()=>setupMachineProject({...v,cylinders:32,extra:32}))
 v.rows[1].micro=3
 assert.throws(()=>setupMachineProject(v),/microstep/)
 v.rows[1].micro=8;v.rows[1].rate=100000
 assert.throws(()=>setupMachineProject(v),/30 kHz/)
}
{
 for(let i=0;i<4;i++){
  const v=autoDefault(i),logic=autoLogic(v)
  assert(autoSuite({},v).every(t=>t.pass))
  const p=validate({...defaults('PKG-007'),automation:{...v,project:true},...logic})
  assert(autoSuite(p,p.automation).every(t=>t.pass))
  assert.equal(platformReview(p).phases[4].tasks.find(t=>t.tab===48).state,'Simulated')
  const run=autoRun(logic,v)
  assert.equal(run.frames.at(-1).values.C0,v.batch)
  assert(run.frames.every(f=>!f.bits.Q0||!f.bits.Q1&&f.bits.I3))
  for(let n=1;n<autoCases.length;n++){
   const r=autoRun(logic,v,n)
   assert(r.frames.slice(-3).every(f=>f.alarm===autoExpected[n]&&!f.bits.Q0&&!f.bits.Q1))
  }
  const transient=autoRun(logic,v,1)
  assert(transient.frames.at(-1).bits.I1&&transient.frames.at(-1).bits.A0)
  assert(transient.history.some(row=>row[2]==='Condition cleared'))
  const broken=structuredClone(logic)
  broken.rungs.find(r=>r.out==='A2').branches.pop()
  assert(!autoRun(broken,v,8).pass)
  p.rungs.find(r=>r.out==='Q0').branches=[['I0']]
  assert(!autoSuite(p,p.automation)[0].pass)
  assert.equal(platformReview(p).phases[4].tasks.find(t=>t.tab===48).state,'Review')
  assert(!autoSuite({},{...v,limit:1+1})[0].pass)
 }
 const v={...autoDefault(),batch:10,feed:20,exit:20,stroke:10,dwell:20,limit:20,belt:45}
 const run=autoRun(autoLogic(v),v)
 assert(run.pass&&run.frames.length>500)
 assert.equal(autoFiles({},v,0)['Scan trace.csv'].split(String.fromCharCode(10)).length,run.frames.length+1)
 assert.throws(()=>autoClean({...v,batch:0}))
 assert.throws(()=>autoClean({...v,feed:2.5}))
 assert.throws(()=>autoClean({...v,index:6}))
}
{
 const p=defaults('PKG-007'),d=hmiTemplate(p,'demo')
 assert.equal(d.pages[0].slots[2].type,'push')
 assert.deepEqual(hmiIssues(p,d),[])
 for(const source of Object.keys(hmiSources)){
  const h=hmiTemplate(p,source)
  assert.deepEqual(validate({...p,hmi:h}).hmi,h)
 }
 for(const patch of [{tag:'Q0'},{type:'meter'},{label:' '},{type:'constructor'}]){
  const bad=structuredClone(d)
  Object.assign(bad.pages[0].slots[0],patch)
  assert.throws(()=>validate({...p,hmi:bad}))
 }
 assert.throws(()=>hmiClean({...d,pages:Array(5).fill(d.pages[0])}))
 assert.throws(()=>hmiClean({...d,columns:5}))
 const swapped=hmiMove(d,0,0,1)
 assert.equal(swapped.pages[0].slots[1].tag,'I0')
 assert.equal(d.pages[0].slots[1].tag,'I1')
 assert.throws(()=>hmiMove(d,0,0,12))
 assert.ok(hmiIssues({...p,rungs:[]},{...d,source:'project'}).some(s=>s.includes('no writer')))
}
{
 const v=mdbDefaults(),p=defaults('CNC-002'),tcp={...v,mode:'TCP'}
 assert.deepEqual(validate({...p,modbus:v}).modbus,v)
 assert.equal(mdbHex(mdbRequest(v,0,{fc:3,offset:0})),'01 03 00 00 00 01 84 0A')
 assert.equal(mdbHex(mdbRequest(tcp,0x1234,{fc:4,offset:65535})),'12 34 00 00 00 06 01 04 FF FF 00 01')
 assert.equal(mdbDecode(v,1,{fc:3},[1,3,2,0,10,56,67]),10)
 assert.throws(()=>mdbClean({...v,rows:[...v.rows,v.rows[0]]}))
 for(const bad of [{unit:0},{port:65536},{serial:'COM0'},{host:'1.2.3.256'},{format:'8E2'},{rows:[]},{rows:[{fc:6,tag:'I0',offset:0}]}])assert.throws(()=>mdbClean({...v,...bad}))
 const s=newScan()
 s.values.C0=60000
 for(const config of [v,tcp])for(const row of config.rows){
  const good=mdbExchange(config,row,5,s,0)
  assert.equal(good.value,row.tag==='C0'?60000:0)
  for(let f=1;f<=4;f++)assert.equal(mdbExchange(config,row,5,s,f).value,null)
 }
 assert.throws(()=>mdbDecode(tcp,3,{fc:3},[0,2,0,0,0,5,1,3,2,0,1]),/Transaction/)
 assert.throws(()=>mdbDecode(tcp,2,{fc:3},[0,2,0,0,0,5,1,4,2,0,1]),/Function/)
 assert.throws(()=>mdbDecode(tcp,2,{fc:3},[0,2,0,0,0,5,1,3,1,0,1]),/data/)
 assert.ok(platformReview({...p,modbus:v}).phases[3].tasks.some(t=>t.tab===50))
}
{
 const p=defaults('CNC-002'),v=fioDefault(),s=newScan()
 const feeder={...p,...feedDemo()},generated=fioFromLadder(feeder)
 assert.equal(generated.rows.length,8)
 assert.equal(fioReview(feeder,generated).issues.length,0)
 const drive=structuredClone(v)
 drive.rows[4].axis='B'
 assert.ok(fioReview(p,drive).issues.length)
 drive.rows[4].axis='X'
 assert.equal(fioReview(p,drive).issues.length,0)
 assert.deepEqual(validate({...p,fieldIO:v}).fieldIO,v)
 assert.equal(fioReview(p,v).issues.length,0)
 for(const patch of [{channel:8},{tag:'M0'},{module:'__proto__'},{device:'constructor'},{label:''},{ma:-1},{level:101}]){
  const bad=structuredClone(v)
  Object.assign(bad.rows[0],patch)
  assert.throws(()=>fioClean(bad))
 }
 for(const patch of [{channel:1},{module:fioModules.DI[1]},{tag:'I1'},{tag:'Q0'}]){
  const bad=structuredClone(v)
  Object.assign(bad.rows[0],patch)
  assert.ok(fioReview(p,bad).issues.length)
  assert.throws(()=>fioStep(p,bad,s,[],0))
 }
 assert.equal(s.tick,0)
 assert.ok(fioReview(p,{...v,capacity:10,limit:10}).issues.length>=3)
 const input=[100,100,0,49],sample=idx=>fioStep(p,v,s,input,idx)
 for(let i=0;i<4;i++)sample(-1)
 assert.equal(sample(-1)[6].signal,'5.0 V')
 assert.deepEqual(sample(4)[4],{bit:true,signal:'OPEN'})
 assert.equal(sample(1)[4].bit,false)
 input[3]=50
 assert.equal(sample(-1)[3].signal,'12.00 mA')
 assert.ok(s.bits.A0)
 assert.equal(sample(3)[3].signal,'OPEN')
 assert.ok(s.bits.A0)
 fioStep(p,v,s,input,3,true)
 assert.ok(!s.bits.A0)
 assert.ok(platformReview({...p,fieldIO:v}).phases[1].tasks.some(t=>t.tab===51))
 v.rows[0].label='<test>'
 assert.ok(fioFiles(p,v,null,[])['Terminals.svg'].includes('&lt;test&gt;'))
}
{
 const p=defaults('CNC-002'),v=dvtDefault(p)
 assert.deepEqual(validate({...p,driveStudy:v}).driveStudy,v)
 const x=v.rows[0]
 Object.assign(x,{distance:100,rate:600,accel:100,kind:'Stepper',mass:10,force:0,inertia:0,eff:100})
 v.rows.slice(1).forEach(a=>a.distance=0)
 let run=dvtRun(p,v),a=run.axes[0]
 assert.equal(a.scale,320)
 assert.equal(a.hz,3200)
 assert.equal(a.rpm,120)
 assert.equal(a.ceiling,5625)
 assert.ok(dvtCompare(p,v,-1)[2].run.total>run.total)
 assert.ok(Math.abs(a.torque-0.005/(2*Math.PI))<1e-10)
 assert.equal(run.total,10.1)
 assert.equal(a.sample(5.05).command,50)
 assert.equal(a.sample(5.05).feedback,null)
 x.distance=.25
 run=dvtRun(p,v)
 assert.equal(run.total,.1)
 x.distance=0
 assert.equal(dvtRun(p,v).total,0)
 Object.assign(x,{mechanism:'Belt',ratio:2,kind:'Pulse servo',distance:100,lag:0})
 v.rows[1].distance=50
 run=dvtRun(p,v)
 assert.equal(run.axes[0].scale,200)
 assert.equal(run.axes[0].resolution,.005)
 assert.equal(run.axes[0].sample(run.total).feedback,100)
 assert.equal(run.axes[1].sample(run.total).command,50)
 assert.equal(dvtRun(p,v,0).axes[0].peak,100)
 assert.ok(dvtRun(p,v,0).issues.some(s=>s.includes('Following error')))
 assert.ok(platformReview({...p,driveStudy:v}).phases[4].tasks.some(t=>t.tab===52))
 for(const patch of [{micro:1.1},{ratio:0},{eff:101},{counts:NaN},{kind:'fake'},{vertical:1}]){
  const bad=structuredClone(v)
  Object.assign(bad.rows[0],patch)
  assert.throws(()=>dvtClean(bad))
 }
}
{
 const original=defaults('CNC-002'),p=hubSeed(original),r=hubReview(p)
 assert.deepEqual(r.checks,[])
 assert.equal(original.fieldIO,undefined)
 assert.deepEqual(hubSeed(p),p)
 assert.equal(hubReview(original).canScan,false)
 const s=newScan(),inputs=p.fieldIO.rows.map((x,i)=>i<2?100:0)
 let f
 for(let i=0;i<5;i++)f=hubScan(p,s,inputs,-1,false)
 assert.equal(f.bus.find(x=>x.tag==='Q0').value,1)
 assert.equal(f.panel.find(x=>x[2]==='Q0')[3],1)
 f=hubScan(p,s,inputs,4,false)
 assert.equal(f.values[4].signal,'OPEN')
 assert.equal(f.values[4].bit,true)
 const mixed={...p,modbus:{...p.modbus,source:'project'}}
 assert.ok(hubReview(mixed).checks.some(t=>t.detail.includes('Source differs')))
 assert.equal(hubScan(mixed,s,inputs,-1,false).bus.length,0)
 const notes=Array(6).fill(null)
 notes[0]={key:r.phases[0].key,note:'Observed'}
 assert.equal(hubReview({...p,hubNotes:notes}).phases[0].stale,false)
 assert.equal(hubReview({...p,hubNotes:notes,machineModel:'New machine'}).phases[0].stale,true)
 assert.throws(()=>hubClean([{}]))
 const q=hubSeed({...original,...feedDemo()})
 assert.equal(q.fieldIO.source,'project')
 assert.deepEqual(hubReview(q).checks,[])
 const bad=structuredClone(q)
 bad.fieldIO.rows[1].channel=0
 assert.equal(hubReview(bad).canScan,false)
 const files=hubFiles(p,r,[f])
 assert.ok(files['Handoff.html'].includes('Suite/Review.csv'))
 assert.ok(files['Field/Test.csv'].includes('OPEN'))
 assert.equal(JSON.parse(files['Machine.ocnc']).project.id,p.id)
}
{
 const p=defaults('CNC-002'),report=cdxParse(p,cdxDemo),marlin=cdxParse(p,cdxMarlin)
 assert.equal(report.family,'GRBL')
 assert.ok(report.valid)
 assert.equal(report.errors,1)
 assert.equal(marlin.values['M92.Z'],400)
 assert.equal(marlin.family,'Marlin')
 assert.ok(marlin.valid)
 const nl=String.fromCharCode(10)
 assert.equal(cdxParse(p,'[MSG:INFO: FluidNC v3.7.1]'+nl+'$100=245').family,'FluidNC')
 assert.equal(cdxParse(p,'grblHAL 1.1f'+nl+'$100=245').family,'grblHAL')
 for(const t of [cdxDemo+nl+'$100=4',cdxDemo+nl+'$3=bad',cdxMarlin+nl+cdxDemo,cdxMarlin+nl+'M92 X1',cdxMarlin+nl+'M92 Zbad','$100=100'])assert.equal(cdxParse(p,t).valid,false)
 assert.equal(cdxParse(p,'Resend: 13').resends,1)
 const diff=cdxDiff({values:{$1:2,$2:3,$3:4}},{values:{$1:2,$2:1,$4:2}})
 assert.deepEqual(diff.map(row=>row[4]),['Match','Changed','Added','Missing'])
 assert.throws(()=>cdxClean({...cdxDefaults(),port:'x'}))
 assert.throws(()=>cdxClean({...cdxDefaults(),history:[{}]}))
 const hints={COM2:'VID 1A86 · PID 7523'},d={id:'1A86:7523',problem:28}
 assert.ok(cdxPorts(['COM2'],hints,[d])[0][3].includes('Driver missing'))
 assert.ok(cdxPorts(['COM2'],hints,[d,d])[0][3].includes('Multiple'))
}
{
 const p=setupMachineProject(wizardSeed('CNC-002')).p,v=fwpConfig(fwpSeed(p)),a={next:1,current:v,history:[]}
 assert.deepEqual(validate({...p,fwParams:a}).fwParams,a)
 assert.deepEqual(fwpReview(p,v).issues,[])
 assert.equal(fwpValues(v).$100,200)
 assert.equal(fwpValues(v).$23,7)
 assert.equal(fwpValues({...v,family:'Marlin'})['M203.X'],40)
 const marlin={...v,family:'Marlin'}
 assert.equal(cdxParse(p,'Marlin 2.1.2'+String.fromCharCode(10)+fwpGenerate(marlin)['Marlin-motion.txt']).values['M92.Z'],320)
 assert.ok(fwpCompare(marlin,{family:'Marlin',values:{'M203.X':30}}).some(r=>r[3]==='Changed'))
 assert.throws(()=>fwpCompare(marlin,{family:'GRBL',values:{}}))
 assert.ok(fwpGenerate({...v,family:'FluidNC'})['FluidNC-axes.yaml'].includes('steps_per_mm: 320'))
 for(const patch of [{micro:1.1},{motor:'Pulse servo'},{lead:0},{steps:1e12},{rate:NaN}]){
  const bad=structuredClone(v)
  Object.assign(bad.rows[0],patch)
  assert.throws(()=>fwpConfig(bad))
 }
 for(const patch of [{home:false},{seek:9999},{pull:200},{feed:1000}]){
  const bad={...v,...patch}
  assert.ok(fwpReview(p,bad).errors.length)
  assert.ok(!fwpFiles(p,{...a,current:bad})['GRBL-settings.txt'])
 }
 const changed=structuredClone(v)
 changed.rows[1].reverse=true
 changed.rows[0].steps=4000
 assert.equal(fwpValues(changed).$3,2)
 assert.ok(fwpReview(p,changed).errors.some(e=>e.includes('30 kHz')))
 assert.ok(platformReview({...p,fwParams:a}).phases[2].tasks.some(t=>t.tab===55))
 assert.ok(buildFiles({...p,fwParams:a})['Parameters/Parameters.json'])
 assert.throws(()=>fwpClean({...a,history:[{id:1}]}))
}
{
 const p=setupMachineProject(wizardSeed('CNC-002')).p,r=ebRecipe(p,p.embedded)
 const b={version:'v1.0',evidence:['','',''],board:p.board,key:r.key,sequence:p.sequenceCore,config:r.config,note:'Fixture study',time:new Date().toISOString(),memory:null}
 assert.deepEqual(validate({...p,buildHistory:[b]}).buildHistory,[b])
 assert.throws(()=>bldClean([b,b]))
 assert.throws(()=>bldClean([{...b,version:'../test'}]))
 assert.throws(()=>bldClean([{...b,board:'STM32'}]))
 assert.ok(bldIssue(p,b).includes('No measured'))
 const data=Uint8Array.of(1,2,3)
 assert.equal(bldImage(r,data,'BIN',{image:data}).matched,true)
 assert.throws(()=>bldImage(r,data,'BIN',{image:Uint8Array.of(1,2,4)}))
 assert.throws(()=>bldImage(r,new Uint8Array(r.flash+1),'BIN',null))
 assert.throws(()=>bldImage(r,data,'HEX',null))
 assert.equal(bldAnalyze('build.c:40: error: failed')[0][1],'Compiler error')
 assert.equal(bldAnalyze('fatal error: stdint.h: No such file or directory')[0][1],'Missing dependency')
 assert.equal(bldAnalyze('region RAM overflowed by 256 bytes')[0][1],'Memory overflow')
 assert.ok(platformReview({...p,buildHistory:[b]}).phases[2].tasks.some(t=>t.tab===56))
 assert.ok(buildFiles({...p,buildHistory:[b]})['Build history/Versions.json'])
}
{
 for(const item of library){
  const machine=defaults(item.id)
  vtcModel(machine,vtcClean(vtcDefault(machine)))
 }
 const p=defaults('CNC-002'),v=vtcDefault(p),r=vtcRun(p,v)
 assert.deepEqual(validate({...p,twinLab:v}).twinLab,v)
 assert.equal(r.reason,'')
 assert.ok(vtcChecks(p,v).every(t=>t[3]==='Expected'))
 const thin={...v,x:4,y:4,w:.01,d:1,h:1,radius:.01}
 assert.ok(Math.abs(vtcContact([0,4,0],[10,4,0],thin)-.399)<1e-9)
 assert.equal(vtcContact([0,4,2],[10,4,2],thin),null)
 assert.ok(Math.abs(vtcContact([10,4,2],[0,4,0],thin)-.598)<1e-9)
 const hit=vtcRun(p,{...v,x:0,y:0})
 assert.ok(vtcChecks(p,{...v,x:0,y:0}).every(row=>row[3]==="Review"))
 assert.ok(hit.contact);assert.equal(hit.frames.at(-1).enabled,false);assert.deepEqual(hit.frames.at(-1).outputs,[])
 assert.throws(()=>vtcRun(p,{...v,w:0}))
 assert.throws(()=>vtcRun(p,{...v,x:r.travel[0]}))
 assert.throws(()=>vtcRun(p,{...v,axis:p.axes}))
 assert.throws(()=>vtcRun(p,{...v,source:'Program'}))
 assert.ok(buildFiles({...p,twinLab:v})['3D commissioning/Trace.csv'])
 const q=setupMachineProject(wizardSeed('CNC-002')).p
 assert.ok(vtcFirmware(q).length)
 assert.equal(vtcRun(q,{...vtcDefault(q),point:100*33/(vtcRun(q,vtcDefault(q)).frames.length-1),fault:2}).frames.length,34)
}
{
 for(let i=0;i<4;i++){
  const v=fbcDefault(i,autoDefault(i)),r=fbcRun(v)
  assert.equal(r.count,v.batch)
  assert.ok(fbcTests(v).every(t=>t.pass))
  assert.equal(r.frames.filter(f=>f.accepted).length,v.batch)
  assert.equal(r.frames.filter(f=>f.phase==='Work').length,v.batch*v.steps.reduce((n,s)=>n+s.ticks,0))
  for(const f of r.frames){
   if(f.outputs.includes('Conveyor'))assert.ok(f.inputs.Home&&!f.outputs.includes('Clamp'))
   if(f.step)assert.ok(f.inputs.Clamped&&f.inputs.Air&&f.inputs.Guard)
  }
 }
 const interrupted=fbcRun(fbcDefault(),6)
 assert.ok(interrupted.frames.at(-2).outputs.includes('Impression'))
 assert.deepEqual(interrupted.frames.at(-1).outputs,[])
 assert.ok(fbcTests(fbcDefault(4)).every(t=>t.pass))
 const v=fbcDefault(),p=validate({...defaults('CNC-002'),feedback:v})
 assert.deepEqual(p.feedback,v)
 assert.ok(buildFiles(p)['Sensor cycles/Checks.csv'])
 assert.equal(fbcRun({...v,width:5}).result,'Exit before ejection')
 assert.equal(fbcRun({...v,width:5,filter:1}).count,3)
 assert.equal(fbcRun({...v,out:500},2).result,'Registration timeout')
 assert.ok(fbcTests({...v,timeout:2}).every(t=>!t.pass))
 assert.throws(()=>fbcClean({...v,steps:[]}))
 assert.throws(()=>fbcClean({...v,steps:[{op:0,ticks:-1}]}))
 assert.throws(()=>fbcRun(v,-1))
 assert.throws(()=>fbcClean({...v,speed:Infinity}))
 for(let i=1;i<fbcCases.length;i++){
  const r=fbcRun(v,i)
  assert.equal(r.count,0)
  assert.deepEqual(r.frames.at(-1).outputs,[])
 }
}
{
 const v=autoDefault(),logic=autoLogic(v)
 const r=autoRun(logic,v,0,true)
 assert.ok(r.pass&&r.frames.some(f=>f.power.Q1[0].every(Boolean)))
 assert.throws(()=>ipbSource(logic,-1))
 assert.throws(()=>ipbFiles(logic,v,0,99))
 const p=validate({...defaults('CNC-002'),...logic,automation:{...v,project:true},plcTarget:0})
 assert.ok(buildFiles(p)['PLC studio/controller.c'])
 assert.throws(()=>validate({...p,plcTarget:22}))
 for(let i=0;i<4;i++){
  const a=autoDefault(i),program=autoLogic(a),files=ipbFiles(program,a,i)
  assert.ok(files['controller.c'].includes(ipbTargets[i][3]))
  assert.ok(files['Build.txt'].includes('9 / 9'))
  if(process.env.PLC_DIR){
   const dir=process.env.PLC_DIR+'/plc'+i
   fs.mkdirSync(dir,{recursive:true})
   for(const key of ['controller.c','replay.c'])fs.writeFileSync(dir+'/'+key,files[key])
  }
 }
}
{
 const p=defaults('CNC-002'),v=pbrDefault(p,'Example'),b=pbrReview(p,v)
 assert.equal(b.pending,6)
 assert.equal(b.issues.length,0)
 for(const board of Object.keys(platforms)){
  const q={...p,board,ioMap:[]},plan=pbrDefault(q,'Example')
  assert.deepEqual(pbrReview(q,plan).issues,[])
  assert.ok(pbrFiles(q,plan)['pin_plan.h'])
 }
 const q={...p,...feedDemo()}
 assert.equal(pbrReview(q,pbrDefault(q,'Ladder')).issues.length,2)
 const mega={...q,board:'Mega 2560',ioMap:[],fieldIO:fioFromLadder(q)}
 const m=pbrDefault(mega,'Rack')
 assert.equal(pbrReview(mega,m).issues.length,0)
 const z=structuredClone(v)
 z.rows[0].pin=z.rows[1].pin
 assert.equal(pbrReview(p,z).issues.length,2)
 assert.ok(!pbrFiles(p,z)['pin_plan.h'])
 z.rows[0].pin='D2'
 assert.match(pbrReview(p,z).issues[0],/Reserved/)
 const esp={...p,board:'ESP32',ioMap:[]},e=pbrDefault(esp,'Example')
 e.rows.at(-1).pin='GPIO39'
 assert.ok(pbrReview(esp,e).issues.some(s=>s.includes('Input-only')))
 const blocked={...p,boardStudio:{...mbDefaults(p),logic:3.3}}
 assert.ok(!pbrFiles(blocked,pbrDefault(blocked,'Example'))['pin_plan.h'])
 const changed=structuredClone(v)
 changed.rows[0].low=true
 assert.throws(()=>pbrImport(p,changed,pbrCSV(b)))
 assert.throws(()=>pbrReview({...p,revision:'different'},v))
 assert.throws(()=>pbrClean({...v,rows:[]}))
 for(const r of changed.rows){r.idle=r.low?5:0;r.active=r.low?0:5}
 const report=pbrReview(p,changed)
 assert.equal(report.pending,0)
 assert.deepEqual(report.issues,[])
 assert.deepEqual(pbrImport(p,v,pbrCSV(b)),v)
 assert.ok(buildFiles({...p,pinBridge:v})['Controller IO/pin_plan.h'])
 changed.rows[2].active=24
 assert.match(pbrReview(p,changed).issues[0],/overvoltage/)
 assert.ok(!pbrFiles(p,changed)['controller.c'])
 if(process.env.PLC_DIR){
  const files=pbrFiles(p,report.v)
  for(const k of ['pin_plan.h','controller.c','check.c'])fs.writeFileSync(process.env.PLC_DIR+'/'+k,files[k])
 }
}
{
 for(const board of Object.keys(ebTargets)){
  const p={...defaults('CNC-002'),board},e=fdrExample(p,0),r=fdrReview(p,e.v,e.files)
  assert.deepEqual(r.issues,[])
  assert.ok(r.checks.every(row=>row[4]==='Match'))
  for(let i=1;i<=(r.d.avr?4:3);i++){
   const a=fdrExample(p,i),review=fdrReview(p,a.v,a.files)
   assert.equal(review.pages.length,1)
   assert.equal(review.pages[0][2],1)
   assert.ok(review.issues.length)
  }
  assert.throws(()=>fdrReview(p,e.v,{...e.files,before:new Uint8Array(3)}))
  assert.throws(()=>fdrCandidate(p,e.v,new Uint8Array(r.d.capacity+1),'BIN'))
  assert.ok(fdrIssues(p,{...e.v,probe:5}).length)
  assert.ok(fdrReview(p,e.v,{}).issues.length)
 }
 const p=defaults('CNC-002'),{v,files}=fdrExample(p,0)
 assert.ok(fdrCandidate(p,v,new TextEncoder().encode(blink(2)),'HEX').length)
 assert.throws(()=>fdrCandidate(p,v,files.app,'UF2'))
 assert.throws(()=>fdrClean({...v,reserve:23}))
 assert.ok(fdrIssues(p,{...v,probe:1}).length)
 assert.deepEqual(validate({...p,rehearsal:v}).rehearsal,v)
 assert.ok(buildFiles({...p,rehearsal:v})['Rehearsal/Plan.json'])
 assert.equal(fdrReview(p,v,{...files,linked:files.app.slice()}).checks[0][4],'Match')
 assert.equal(fdrReview(p,v,{...files,linked:files.app.slice(2)}).checks[0][4],'Length mismatch')
 const altered=files.app.slice()
 altered[3]^=1
 assert.equal(fdrReview(p,v,{...files,linked:altered}).checks[0][4],'Mismatch')
 const update={...v,mode:'Update',probe:1}
 const before=files.after.slice()
 const pair={before,again:before.slice(),app:files.app,after:before.slice(),restored:before.slice()}
 assert.deepEqual(fdrReview(p,update,pair).issues,[])
 pair.after[32767]^=1
 assert.equal(fdrReview(p,update,pair).pages[0][0],'Preserved boot')
 const s={...p,board:'STM32'},sample=fdrExample(s,0)
 sample.v.reserve=8192
 const result=fdrReview(s,sample.v,sample.files)
 assert.deepEqual(result.expected.slice(0,8192),sample.files.before.slice(0,8192))
 assert.equal(result.expected[8193],1)
}
{
 const p=defaults('CNC-002'),r=lcmReview(p,lcmExample())
 assert.equal(r.frames.length,40)
 assert.equal(r.events.at(-1)[2],'Fault')
 assert.equal(r.frames[0].ms,750)
 const chunks=[[12,'Grbl 1.1h'+String.fromCharCode(13)],[55,String.fromCharCode(10)+'<Idle|MPos:0,0'],[210,',0><Run|WPos:1,2,3|FS:70,0|Pn:X>'],[2250,'']]
 assert.equal(lcmReview(p,chunks.slice(0,2),true).frames.length,0)
 const live=lcmReview(p,chunks,true)
 assert.deepEqual(live.frames.map(f=>f.ms),[210,210])
 assert.equal(live.silent,2040)
 assert.equal(live.frames[1].space,'WPos')
 assert.ok(live.issues.some(s=>s.includes('stale')))
 assert.equal(lcmReview(p,[[0,cdxMarlin+String.fromCharCode(10)+'X:1.00 Y:2.00 Z:-5.0 E:0']]).frames[0].xyz[2],-5)
 assert.equal(lcmReview(p,[[0,'<Idle|MPos:1,2>']]).events[0][2],'Invalid')
 assert.equal(lcmReview(p,[[0,'grblHAL 1.1f']]).report.family,'grblHAL')
 assert.equal(lcmReview(p,[[0,'FluidNC v3.7.1']]).report.family,'FluidNC')
 assert.throws(()=>lcmReview(p,[[2,'a'],[1,'b']]))
 assert.throws(()=>lcmClean([[0,'a'.repeat(32769)]]))
 assert.deepEqual(JSON.parse(lcmFiles(p,chunks,'Test')['Session.json']).chunks,chunks)
}
{
 assert.deepEqual(uwAreas.flatMap(a=>a[2]).sort((a,b)=>a-b),Array.from({length:63},(_,i)=>i))
 for(const t of library){
  const p=defaults(t.id),r=uwReview(p)
  assert.ok(r.next&&r.areas.every(a=>a.tools.length))
  assert.equal(r.areas[1].tools.some(tool=>tool.tab===8),kind(t)==='path')
 }
 const p=setupMachineProject(wizardSeed('CNC-002')).p,w=uwDefault()
 const report=uwReview(p)
 w.marks=report.areas.map(a=>({time:new Date().toISOString(),keys:a.keys,note:'Review'}))
 const q=validate({...p,workspace:w})
 assert.equal(uwReview(q).count,8)
 const r=uwReview({...q,feed:q.feed+1})
 assert.equal(r.count,6)
 assert.deepEqual(r.areas[7].changed,['Design & CAM'])
 const update=uwReview({...q,rungs:feedDemo().rungs})
 assert.deepEqual(update.areas[6].changed,['PLC & automation'])
 assert.equal(update.areas[3].changed.length,0)
 assert.equal(uwReview({...q,workspace:{...w,route:1}}).route.length,3)
 assert.throws(()=>validate({...p,workspace:{...w,route:1,area:2}}))
 assert.throws(()=>uwClean({...w,marks:[null]}))
 const files=buildFiles(q)
 assert.ok(files['Job/Sheet preview.svg'].includes('<path'))
 assert.ok(files['Workspace/Project checks.csv']&&files['Workspace/Reviews.csv'])
 assert.deepEqual(JSON.parse(files['Machine.ocnc']).project.workspace,w)
 assert.ok(uwTrials(q).some(row=>row[0]===34))
}
{
 assert.equal(Object.keys(indSpecs).length,54)
 for(const id of Object.keys(indSpecs)){
  const v=wizardSeed(id),rows=indCompare(v)
  assert.equal(rows.length,7)
  const match=rows.find(r=>r.board===v.board)
  assert.ok(!match.error&&match.free>=0&&match.channels>0,id)
  assert.ok(v.timing.some(t=>t.hold>200))
 }
 const v=wizardSeed('PKG-036'),data={format:'Omega machine preset 1',name:'Carton',spec:v}
 const files=indFiles(data),list=indAdd([],JSON.parse(files['Preset.json']))
 assert.deepEqual(list,[data])
 assert.deepEqual(JSON.parse(files['Machine.ocnc']).project.wizardSpec,v)
 assert.throws(()=>indAdd(list,{...data,name:' carton '}))
 assert.throws(()=>indPreset({...data,format:'invalid'}))
 assert.throws(()=>indPreset({...data,spec:{...v,part:'A4988',supply:40}}))
 assert.ok(indCompare(wizardSeed('CNC-004')).find(r=>r.board===unoTarget).error)
 assert.ok(indCompare({...v,supply:80}).every(r=>r.error))
}
{
 const p=validate({...defaults('CNC-002'),fieldIO:fioDefault()})
 const v=cabDefault(p)
 const old={...v}
 delete old.dc
 assert.deepEqual(cabClean(old),v)
 assert.equal(cabReview(p,v).dc.rails[0].required,null)
 for(const r of v.rows)r.amps=2
 Object.assign(v.dc,{motorM:10,motorArea:1,ways:4})
 const d=cabReview(p,v).dc
 assert.equal(d.branches.length,10)
 assert.equal(new Set(d.branches.map(b=>b.pair)).size,10)
 assert.equal(d.branches[7].pair,'XF2.1')
 assert.ok(Math.abs(d.branches[0].drop-0.7)<1e-8)
 assert.equal(d.branches[0].status,'Within targets')
 assert.equal(d.rails[1].state,'Within budget')
 p.fieldIO.capacity=160
 v.dc.terminal=1
 v.dc.drop=2
 const next=cabReview(p,v)
 assert.ok(next.issues.some(x=>x.includes('PS2')))
 assert.match(next.dc.branches[0].status,/Terminal rating exceeded.*Drop above/)
 assert.ok(cabFiles(p,v)['Branches.csv'].includes('XF2.1'))
 assert.ok(buildFiles(validate({...p,cabinet:v}))['Cabinet/Distribution.svg'])
 p.fieldIO.rows[0].label='<unsafe>'
 assert.ok(!dcDiagram(cabReview(p,v).dc).includes('<unsafe>'))
 for(const x of [{ways:7},{motorM:0},{fieldArea:3},{drop:NaN},{terminal:-1},{style:'invalid'}])assert.throws(()=>cabClean({...v,dc:{...v.dc,...x}}))
 delete p.fieldIO
 assert.equal(cabReview(p,v).dc.rails.length,1)
}
{
 const p=defaults('CNC-002'),v=dvtDefault(p),s=v.bench.spindle
 assert.deepEqual(dvtClean({rows:v.rows}),dvtClean(v))
 s.enabled=true
 v.rows[0].kind='Pulse servo'
 let r=dvtRun(p,v)
 assert.equal(r.bench.spindle.hz,200)
 assert.equal(r.bench.spindle.ref,'5 V')
 assert.equal(r.bench.spindle.up,5)
 assert.equal(r.bench.spindle.down,7.5)
 assert.ok(r.bench.motors[0].response.overshoot>4)
 for(const damping of [.1,.7,1,1.5,2]){
  const response=benchResponse({natural:30,damping})
  assert.ok(response.settle>0&&Math.abs(response.samples.at(-1)[1]-100)<2)
  assert.equal(response.overshoot===0,damping>=1)
 }
 s.reference='4–20 mA'
 assert.equal(dvtRun(p,v).bench.spindle.ref,'12 mA')
 s.measured=12240
 assert.equal(dvtRun(p,v).bench.records.at(-1).at(-1),'Within tolerance')
 s.measured=12241
 assert.equal(dvtRun(p,v).bench.spindle.ref,'Withheld')
 s.measured=null
 s.target=1000
 assert.ok(dvtRun(p,v).issues.some(x=>x.includes('frequency range')))
 s.target=12000
 s.poles=4
 assert.equal(dvtRun(p,v).bench.spindle.ref,'Withheld')
 s.poles=2
 v.bench.axes[0].actual=-80
 v.bench.axes[0].reserve=100
 v.rows[0].torque=r.axes[0].torque
 r=dvtRun(p,v)
 assert.ok(r.issues.some(x=>x.includes('with reserve')))
 assert.ok(r.issues.some(x=>x.includes('Observed travel')))
 assert.ok(buildFiles(validate({...p,driveStudy:v}))['Motion drives/VFD worksheet.csv'])
 for(const x of [{poles:3},{ratedHz:0},{maxHz:50},{measured:NaN},{reference:'unknown'}])assert.throws(()=>benchClean({...v.bench,spindle:{...s,...x}},3))
}
{
 const p=setupMachineProject(wizardSeed('CNC-002')).p
 p.fwParams={current:fwpSeed(p),next:1,history:[]}
 const base={name:'first',key:linkKey(p),board:p.board,time:new Date(1000).toISOString(),family:'GRBL',version:'1.1h',example:false,values:{$100:10,$22:1}}
 const next={...base,name:'second',time:new Date(2000).toISOString(),values:{$100:20,$101:0}}
 const review=devReview(p,base,next)
 assert.deepEqual(review.rows.find(x=>x[0]==='$100').slice(-2),['Changed','Differs'])
 assert.deepEqual(review.rows.find(x=>x[0]==='$22').slice(-2),['Missing','Missing'])
 assert.equal(review.rows.find(x=>x[0]==='$101')[3],0)
 assert.equal(devReview(p,base,{...next,board:'different'}).rows.length,0)
 assert.equal(devReview(p,{...base,serial:{hint:'A'}},{...next,serial:{hint:'B'}}).rows.length,0)
 assert.throws(()=>cdxClean({...cdxDefaults(),history:[{...base,serial:{port:'bad'}}]}))
 assert.equal(devReview(p,base,{...next,family:'Marlin'}).rows.length,0)
 assert.deepEqual(cdxClean({...cdxDefaults(),reads:undefined}).reads,[])
 const nl=String.fromCharCode(10)
 for(const mode of ['TCP','RTU']){
  const map=p.modbus={...mdbDefaults(),mode}
  const text=devSample(map),line=text.split(nl)[0]
  const a={...base,text,map},b={...next,text:line,map}
  const profile=cdxClean({...cdxDefaults(),reads:[b,a]})
  assert.equal(devPairs(map,text).length,7)
  assert.throws(()=>devPairs(map,line+nl+line),/Duplicate/)
  assert.throws(()=>devPairs(map,line.slice(0,-2)+'FF'))
  assert.throws(()=>devPairs({...map,unit:2},line))
  assert.throws(()=>devBank(Array(9).fill(a)))
  assert.throws(()=>devBank([{...a,text:'00 > 02'}]))
  assert.equal(devReview(p,a,b,true).rows.filter(x=>x[5]==='Missing').length,6)
  assert.equal(devReview(p,a,{...b,map:{...map,unit:3}},true).rows.length,0)
  assert.ok(devFiles(p,profile,true,1,0)['Device comparison.csv'].includes('Missing'))
  const q=validate({...p,connectionDesk:profile})
  assert.deepEqual(q.connectionDesk,profile)
  assert.ok(buildFiles(q)['Diagnostics/Modbus-1.csv'])
 }
}
{
 for(const board of Object.keys(chipProfiles)){
  const p=validate({...defaults('CNC-002'),board,controller:'Unspecified'})
  const v=freshDefault(p),x=firstDefault(p,v)
  assert.equal(firstIdentify('1e:95:0f').length,2)
  Object.assign(x,{unit:'Unit-1',identity:chipProfiles[board][2]||chipProfiles[board][0],build:'Study A',isolated:1,heartbeat:1,reset:1,peak:150})
  Object.assign(v,{start:x,load:100,capacity:160})
  const r=freshReview(p,v)
  assert.ok(r.start.candidates.includes(board))
  assert.ok(r.issues.some(s=>s.includes('Measured peak plus reserve')))
  assert.deepEqual(validate({...p,fresh:v}).fresh,v)
  assert.ok(firstFiles(p,r)['First start.csv'])
  assert.throws(()=>firstClean({...x,reset:9}))
  assert.throws(()=>firstClean({...x,unit:'Invalid id'}))
  assert.throws(()=>firstClean({...x,reserve:-1}))
  if(r.start.plan){
   const demo=fdrExample(p,0)
   Object.assign(x,{mode:demo.v.mode,reserve:demo.v.reserve})
   const a=freshReview(p,v)
   const files=firstFiles(p,a,demo.files)
   assert.ok(files['Memory/Checks.csv'].includes('Match'))
   demo.files.after[550]^=1
   assert.ok(firstFiles(p,a,demo.files)['Memory/Checks.csv'].includes('Mismatch'))
  }
 }
}
{
 const cp=require('node:child_process')
 for(const t of library){
  const p=setupMachineProject(wizardSeed(t.id)).p
  const seq=genTemplate(p)
  assert.deepEqual(seq,p.sequenceCore)
  assert.ok(ebRecipe(p,{...p.embedded,studio:true}).source.includes('OMEGA_MACHINE_ID'))
 }
 const extended=Uint8Array.from({length:66000},(_,i)=>i%251)
 assert.deepEqual(deployImage('Mega 2560',new TextEncoder().encode(genHex(extended))),extended)
 for(const [i,board] of Object.keys(ebTargets).entries()){
  const p=setupMachineProject({...wizardSeed('PKG-036'),board}).p
  const c={...p.embedded,studio:true,inputs:5,outputs:9}
  c.pinsIn.reverse();c.pinsOut.reverse()
  const r=ebRecipe(p,c),f=ebFiles(p,c)
  assert.equal(JSON.parse(f['Studio.json']).linked,false)
  assert.ok(!f['build.elf']&&!f['Analysis.hex'])
  assert.ok(f['Replay.c'].includes('omega_adapter'))
  assert.notEqual(r.key,ebRecipe(p,p.embedded).key)
  const pins=p.ioMap.slice()
  ;[pins[0],pins[1]]=[pins[1],pins[0]]
  assert.notEqual(r.key,ebRecipe({...p,ioMap:pins},c).key)
  assert.throws(()=>ebRecipe({...p,ioMap:pins.fill(pins[0])},c))
  const root=process.env.OMEGA_STUDIO||process.env.OMEGA_EMBED
  if(!root)continue
  const dir=root+'/studio'+i
  fs.mkdirSync(dir,{recursive:true})
  const run=(tool,...args)=>cp.execFileSync(tool,args,{cwd:dir,encoding:'utf8'})
  for(const [name,data] of Object.entries(f))fs.writeFileSync(dir+'/'+name,data)
  run('gcc','-std=c99','-Wall','-Werror','Replay.c','-o','replay')
  assert.match(run('./replay'),/PASS 37 scenarios/)
  if(!process.env.OMEGA_EMBED&&r.target)continue
  run(mtTool(board)+'-gcc',...mtArguments(r))
  const bytes=fs.readFileSync(dir+'/build.elf'),report=ebInspect(r,bytes)
  assert.ok(report.fit)
  assert.throws(()=>ebInspect(ebRecipe(p,{...c,inputs:7}),bytes))
  const result=ebFiles(p,{...c,elf:bytes.toString('base64')})
  const data=result[r.target?'Analysis.bin':'Analysis.hex']
  assert.equal(ebCompare(r,report,data),report.image.length)
  for(const [name,value] of Object.entries(result))fs.writeFileSync(dir+'/'+name,value)
 }
}
{
 const cp=require('node:child_process')
 for(const [i,board] of Object.keys(ebTargets).entries()){
  const p=setupMachineProject({...wizardSeed('PKG-036'),board}).p
  const v=p.sequenceCore
  v.steps[0].logic={kind:'Branch',gate:-4,selector:1,alt:2,count:3}
  v.steps[1].logic={...vlDefault(),kind:'Timer',gate:5}
  v.steps[2].logic={...vlDefault(),kind:'Motor'}
  v.repeat=2
  for(const bad of [{gate:1},{selector:3},{count:21},{alt:0},{kind:'Unknown'}]){
   const draft=structuredClone(v)
   Object.assign(draft.steps[0].logic,bad)
   assert.throws(()=>scClean(draft))
  }
  assert.equal(scTrace(v,7).at(-1).state,3)
  assert.equal(scTrace(v,8).at(-1).state,7)
  const frames=scTrace(v,9)
  assert.deepEqual([...new Set(frames.filter(x=>!x.pc&&x.state===1).map(x=>x.iteration))],[0,1,2])
  for(const x of frames.filter(x=>x.state===1)){
   if(!x.pc)assert.equal(x.q,x.cycle?1:4)
   if(x.pc===1)assert.equal(x.q,0)
   if(x.pc===2)assert.equal(x.q,4)
  }
  const c={...p.embedded,studio:true},r=ebRecipe(p,c),f=ebFiles(p,c)
  assert.match(f['Stages.csv'],/Branch/)
  const root=process.env.OMEGA_STUDIO||process.env.OMEGA_EMBED
  if(!root)continue
  const dir=root+'/logic'+i
  fs.mkdirSync(dir,{recursive:true})
  const run=(tool,...args)=>cp.execFileSync(tool,args,{cwd:dir,encoding:'utf8'})
  for(const [name,data] of Object.entries(f))fs.writeFileSync(dir+'/'+name,data)
  run('gcc','-std=c99','-Wall','-Werror','Replay.c','-o','replay')
  assert.match(run('./replay'),/PASS 42 scenarios/)
  if(!process.env.OMEGA_EMBED&&r.target)continue
  run(mtTool(board)+'-gcc',...mtArguments(r))
  const bytes=fs.readFileSync(dir+'/build.elf')
  assert.ok(ebInspect(r,bytes).fit)
  fs.writeFileSync(dir+'/Logic.ocnc',JSON.stringify({version:7,project:validate({...p,embedded:{...c,elf:bytes.toString('base64')}})},null,2))
 }
}
{
 for(const board of Object.keys(ebTargets)){
  const v=lbExample(board),c=lbDefault()
  const r=lbRun(v,c)
  assert.equal(r.reason,'Complete')
  assert.equal(r.peakX,250)
  assert.equal(r.peakZ,20)
  assert.equal(r.completed,1)
  assert.ok(lbChecks(v,c).every(t=>t[4]==='Expected'))
  assert.equal(lbRun(v,{...c,limit:236}).reason,'X travel exceeded')
  assert.equal(lbRun(v,{...c,zLimit:18}).reason,'Z travel exceeded')
  assert.equal(lbRun(v,{...c,speed:450}).reason,'Timeout')
  assert.ok(lbChecks(v,{...c,speed:450}).every(t=>t[4]==="Review"))
  assert.equal(lbRun(v,c,1,12).frames.at(-1).q,0)
  assert.equal(lbRun(v,c,2,999).injected,false)
  assert.equal(lbRun({...v,repeat:3},c).completed,3)
  assert.throws(()=>lbClean({...c,pins:[0,1,1,0,1,2]}))
  assert.throws(()=>lbRun(v,{...c,rate:NaN}))
  v.steps[2].input=0
  assert.match(lbRun(v,c).reason,/Collision/)
 }
}
{
 for(const board of Object.keys(ebTargets)){
  for(const types of Object.values(asmPresets)){
   const parts=types.map(asmPart),r=asmReview(board,parts)
   assert.ok(r.pass)
   assert.equal(r.checks.length,parts.length*4+1)
   assert.equal(r.baseline.completed,parts.length)
   assert.equal(r.baseline.frames.at(-1).output,0)
   assert.equal(asmFiles({board},parts)['Sequence.c'],scSource(r.v))
  }
 }
 const p=setupMachineProject(wizardSeed('PKG-036')).p
 const parts=Object.keys(asmCatalog).slice(0,8).map(asmPart)
 assert.deepEqual(validate({...p,assembly:parts}).assembly,parts)
 assert.equal(asmReview(p.board,parts).checks.length,33)
 assert.throws(()=>asmClean([...parts,parts[0]]))
 assert.throws(()=>asmClean([{...parts[0],type:'constructor'}]))
 assert.throws(()=>asmClean([{...parts[0],speed:0}]))
 assert.throws(()=>asmClean([{...parts[0],input:1},parts[1]]))
 assert.throws(()=>asmClean([{...parts[0],out:1},parts[1]]))
 const tight=[{...parts[0],travel:99,limit:99}]
 assert.equal(asmReview(p.board,tight).baseline.result,'Overtravel')
 assert.ok(!asmFiles(p,tight)['Sequence.c'])
 const custom=[{...parts[0],name:"A < B & C"}]
 assert.ok(asmFiles(p,custom)["Virtual wiring.svg"].includes("A &lt; B &amp; C"))
}
{
 for(const board of Object.keys(ebTargets)){
  const p=setupMachineProject({...wizardSeed('PKG-036'),board}).p
  const parts=Object.keys(asmCatalog).slice(0,8).map(asmPart)
  parts.forEach((s,i)=>s.out=7-i)
  const m=lpModel(p,parts)
  assert.ok(m.pass)
  assert.equal(m.checks.length,41)
  assert.equal(m.hmi.pages.length,2)
  assert.equal(m.table[1],128)
  assert.equal(m.table[128],1)
  assert.equal(m.table.filter(Boolean).length,8)
  assert.equal(lpRun(m,5,2).result,'Lost input')
  assert.equal(lpRun(m,2,3).frames.at(-1).output,0)
  assert.equal(lpRun(m).completed,8)
  const files=lpFiles(m)
  assert.ok(files['Automation/Logic.st'].includes('SimM3'))
  assert.equal(JSON.parse(files['Machine.ocnc']).project.hmi.pages.length,2)
  assert.equal(files['Firmware/build.c'],m.recipe.source)
  const bad=lpModel(p,[{...parts[0],limit:90}])
  assert.equal(bad.pass,false)
  assert.throws(()=>lpFiles(bad))
 }
}
{
 for(const board of Object.keys(ebTargets)){
  const p=setupMachineProject({...wizardSeed('PKG-036'),board}).p
  const v=bdDefault(p)
  assert.ok(!bdAudit(p,v).write)
  assert.deepEqual(validate({...p,benchDesk:v}).benchDesk,v)
  assert.throws(()=>bdClean({...v,checks:[true]}))
 }
 const board=unoTarget,p={board,id:'TEST'}
 const v={fixture:true,plan:{...fdrDefault(p),unit:'A1',identity:'1E950F',mode:'Fresh',volts:'5',clock:'1',reserve:0},checks:bdSignals.map(()=>true),notes:''}
 const capture=n=>({record:{board,unit:'A1',signature:'1E950F',time:new Date(n).toISOString(),config:[98,217,255,255]},flash:new Uint8Array(32768).fill(255),eeprom:new Uint8Array(1024).fill(255)})
 const inventory={ports:[],hints:{},devices:[{id:'16C0:05DC',problem:0}]}
 const session={inventory,a:capture(1),b:capture(2),liveA:true,liveB:true}
 assert.equal(bdAudit(p,v,session).write,true)
 for(const change of [{liveA:false},{b:capture(1)},{inventory:null},{inventory:{...inventory,devices:inventory.devices.concat(inventory.devices)}},{log:'Device signature = 0xFFFFFF'}])assert.ok(!bdAudit(p,v,{...session,...change}).write)
 for(const bank of ['flash','eeprom']){
  const b=capture(2);b[bank][0]=0
  assert.ok(!bdAudit(p,v,{...session,b}).write)
 }
 assert.ok(fs.readFileSync('Bench.cs','utf8').replaceAll(String.fromCharCode(13),'').includes(blink(3).trim()))
 const candidate=deployImage(board,new TextEncoder().encode(blink(3))),post=capture(3)
 post.flash.set(candidate)
 assert.deepEqual(bdAudit(p,v,{...session,post,candidate}).issues,[])
 post.flash[100]^=1
 assert.ok(bdAudit(p,v,{...session,post,candidate}).issues.length)
 assert.ok(!Object.keys(bdFiles(p,v,session)).some(k=>k.endsWith('.bin')))
}
{
 for(const board of ['STM32','RP2040','Pico W','ESP32']){
  const p={board,id:'Test'},example=fdrExample(p,0)
  const v={...bdDefault(p),plan:example.v}
  const session={external:example.files}
  assert.ok(bdAudit(p,v,session).reports[0][1].checks.every(row=>row[4]==='Match'))
  assert.ok(bdFiles(p,v,session)['Memory/Checks.csv'])
  example.files.restored[0]^=1
  assert.ok(bdAudit(p,v,session).issues.some(s=>s.includes('Recovery')))
 }
}
{
 const p=setupMachineProject(wizardSeed('PKG-036')).p,c=p.embedded
 p.assembly=asmPresets['Carton finishing'].map(asmPart)
 p.sequenceCore.steps[0].logic={...vlDefault(),kind:'Motor',count:2}
 const original=JSON.stringify(p)
 const items=mvBoards.map(board=>{
  const s=mvDefaults(p,c,board)
  const m=mvMake(p,c,board,0,s)
  assert.equal(m.recipe.v.steps[0].logic.count,2)
  assert.equal(mvMake(p,c,board,1,s).project.board,board)
  assert.equal(mvMake(p,c,board,2,s).recipe.v.steps.length,3)
  assert.throws(()=>mvMake(p,c,board,0,{...s,probe:99}))
  assert.throws(()=>mvMake(p,c,board,0,{...s,stack:999999}))
  return m
 })
 assert.equal(JSON.stringify(p),original)
 const root=process.env.OMEGA_STUDIO||process.env.OMEGA_EMBED
 if(root)for(const [i,m] of items.entries()){
  const r=m.recipe,dir=root+'/variant'+i
  fs.mkdirSync(dir,{recursive:true})
  const run=(tool,...args)=>require('node:child_process').execFileSync(tool,args,{cwd:dir,encoding:'utf8'})
  const files=ebFiles(m.project,r.config)
  for(const [name,data] of Object.entries(files))fs.writeFileSync(dir+'/'+name,data)
  run('gcc','-std=c99','-Wall','-Werror','Replay.c','-o','replay')
  assert.match(run('./replay'),/PASS/)
  if(!process.env.OMEGA_EMBED&&r.target)continue
  run(m.tool,...mtArguments(r))
  const linked=mvAttach(m,fs.readFileSync(dir+'/build.elf'))
  assert.ok(linked.report.fit)
  const map=mvBundle([linked],'test')
  const checkpoint=JSON.parse(Object.entries(map).find(([k])=>k.endsWith('Checkpoint.json'))[1])
  assert.equal(mvRestore(m.project,checkpoint).config.elf,linked.project.embedded.elf)
  checkpoint.build.memory.flash++
  assert.throws(()=>mvRestore(m.project,checkpoint))
 }
 const bundle=mvBundle(items,'pilot-1')
 assert.equal(Object.keys(bundle).filter(k=>k.endsWith('Project.ocnc')).length,7)
 assert.throws(()=>mvBundle(items,'invalid name'))
 for(const path of Object.keys(bundle).filter(k=>k.endsWith('Checkpoint.json'))){
  const snapshot=JSON.parse(bundle[path.replace('Checkpoint.json','Project.ocnc')]).project
  const data=JSON.parse(bundle[path])
  assert.equal(mvRestore(snapshot,data).key,data.build.key)
  assert.throws(()=>mvRestore({...snapshot,revision:'changed revision'},data))
  assert.throws(()=>mvRestore(snapshot,{...data,elf:'AAAA'}))
 }
 assert.throws(()=>mvMake(p,c,unoTarget,0,{...mvDefaults(p,c,unoTarget),mode:'Fresh',probe:1}))
 assert.throws(()=>mvMake(p,c,'STM32',0,{...mvDefaults(p,c,'STM32'),boot:8192}))
}
{
 const p=setupMachineProject(wizardSeed('PKG-036')).p
 const old=JSON.stringify(p)
 for(const [i,board] of mvBoards.entries()){
  const q=bxDraft(p,board),r=bxReview(q)
  assert.deepEqual(r.errors,[])
  assert.equal(r.contacts.length,5*q.axes)
  assert.equal(r.contacts.filter(c=>c.signal==='ENABLE').length,q.axes)
  assert.equal(r.recipe.v.board,board)
  assert.ok(!q.embedded.elf)
  const files=bxFiles(q)
  for(const name of ['Study','Carrier']){
   const pcb=files['Board/'+name+'.kicad_pcb']
   assert.equal(pcb.split('(path "/').length-1,q.axes+1)
   assert.equal(pcb.split('(attr board_only').length-1,4)
   assert.ok(files['Board/'+name+'.kicad_sch'].includes('(project "'+name+'"'))
  }
  if(process.env.OMEGA_EMBED||process.env.OMEGA_BX){
   const dir=(process.env.OMEGA_EMBED||process.env.OMEGA_BX)+'/linked'+i
   fs.mkdirSync(dir,{recursive:true})
   for(const [k,value] of Object.entries(files)){
    const path=dir+'/'+k
    fs.mkdirSync(require('node:path').dirname(path),{recursive:true})
    fs.writeFileSync(path,value)
   }
   const run=(...args)=>require('node:child_process').execFileSync(args[0],args.slice(1),{cwd:dir+'/Firmware',encoding:'utf8'})
   run('gcc','-std=c99','-Wall','-Werror','Verify.c','-o','verify')
   assert.match(run('./verify'),/PASS/)
  }
  q.carrier.logic=2;q.carrier.logicLimit=2
  assert.ok(bxReview(q).errors.some(x=>x.includes('current budget')))
  q.carrier.logicLimit=3
  q.components.rows[0].input='Isolated input';q.components.rows[0].peak=10
  assert.throws(()=>bxFiles(q))
 }
 assert.equal(old,JSON.stringify(p))
 const q=bxDraft(p,p.board)
 q.carrier.parts[1].order=[4,3,2,1,0]
 assert.equal(bxReview(q).contacts[0].role,'GND')
 const [a,b]=q.ioMap
 assert.equal(bxSwap(q,'X_STEP',b)[1],a)
 q.boardStudio.locks=[{signal:'X_STEP',pin:a}]
 assert.throws(()=>bxSwap(q,'X_STEP',b))
 assert.equal(mbAllocate(q)[0],a)
}
{
 const base=setupMachineProject(wizardSeed('PKG-036')).p
 for(const board of mvBoards){
  const p=bxDraft(base,board),v=flDefaults()
  for(const a of p.components.rows){a.input='Isolated input';a.peak=design(p).volts}
  const r=flReview(p,v)
  assert.deepEqual(r.issues,[])
  assert.equal(r.contacts.length,p.axes)
  assert.equal(r.parts.length,p.axes*4+1)
  assert(Math.abs(r.iMax-25400/4465)<1e-9)
  assert(Math.abs(r.tau-10.5)<1e-9)
  assert(Math.abs(r.top*(1-Math.exp(-(r.crossing-v.delay)/r.tau))-r.threshold)<1e-8)
  for(const name of Object.keys(flPresets))assert(flReview(p,flDefaults(name)).crossing>0)
  assert.equal(flReview(p,{...v,leak:900}).crossing,null)
  for(const patch of [{window:1},{power:.01},{fuse:600},{capacity:1},{dc:12},{breaking:1},{ctr:1},{sat:4},{led:1},{fault:.01}]){
   assert(flReview(p,{...v,...patch}).issues.length,JSON.stringify(patch))
  }
  for(const patch of [{vil:80},{low:2},{series:NaN},{pull:0},{delay:'2'}])assert.throws(()=>flClean({...v,...patch}))
  assert(flSpice(r).includes('.meas tran t_rc'))
  p.boardStudio.fieldLoop=v
  assert.deepEqual(validate(JSON.parse(JSON.stringify(p))).boardStudio.fieldLoop,v)
  assert.equal(JSON.parse(flFiles(p,v)['Model.json']).contacts[0].pin,design(p).map.X_LIMIT)
  assert(!flPlot(flReview(p,{...v,leak:900})).includes('NaN'))
 }
}
{
 const base=setupMachineProject(wizardSeed('PKG-036')).p
 for(const board of mvBoards){
  const q=bxDraft(base,board),{v,files}=fdrExample(q,0)
  const linked=fdrReview(q,v,{...files,linked:files.app})
  assert.equal(linked.checks[0][1],files.app.length)
  assert.deepEqual(cdPlan(q).board,board)
  const d=fdrProfile(board)
  if(!d.avr){
   const probe=['ESP32','STM32'].includes(board)?7:3
   const r=cdReview(q,{...v,probe},files)
   assert.equal(r.issues.length,1,r.issues.join(', '))
   assert(r.issues[0].includes('Compile'))
   files.restored[12]^=1
   assert(cdReview(q,v,files).issues.some(x=>x.includes('Recovery')))
   assert.throws(()=>fdrClean({...v,expectedFuses:'FFFFFFFF'}))
   continue
  }
  const captures={app:files.app,loader:files.loader}
  for(const [i,k] of cdCaptures.entries()){
   captures[k]={record:{board,unit:v.unit,time:'2025-01-01T00:00:0'+i+'.000Z',signature:d.part,config:[255,board==='Mega 2560'?217:223,255,255]},flash:files[k],eeprom:new Uint8Array(1024).fill(255)}
  }
  const review=()=>cdReview(q,v,captures)
  assert(review().issues.some(x=>x.includes('Compile')))
  assert(cdReview(q,{...v,expectedFuses:'00000000'},captures).issues.some(x=>x.includes('entered configuration')))
  assert.throws(()=>cdReview(q,{...v,unit:'OTHER'},captures))
  captures.after.record.config[2]=254
  assert(review().issues.some(x=>x.includes('Fuses and lock changed')))
  captures.restored.record.time=captures.before.record.time
  assert(review().issues.some(x=>x.includes('times must increase')))
 }
}
{
 const p=setupMachineProject(wizardSeed('PKG-036')).p
 const now=Date.now(),utc=new Date(now).toISOString(),unit='BENCH-96',line=hwHeader+'\\n'+utc+','+unit+',5,16'
 const samples=hwSamples(line,unit)
 assert.equal(hwMerge(samples,samples).length,1)
 assert.throws(()=>hwMerge(samples,[{...samples[0],volts:4}]))
 assert.throws(()=>hwMerge(samples,[{...samples[0],t:now-1}]))
 assert.equal(hwMerge(samples,[{...samples[0],t:now+1}]).length,2)
 const dev={id:'16C0:05DC',problem:0}
 const s={probe:0,unit,scanned:now,devices:[dev],checks:bdSignals.map(()=>true),caps:[],events:[],samples,watching:true,voltsMin:4.9,voltsMax:5.1,clockMin:15.9,clockMax:16.1}
 const check=patch=>hwReview(p,{...s,...patch},now)
 assert(check({}).canRead)
 for(const delta of [{scanned:now-11000},{devices:[dev,dev]},{devices:[]},{devices:[{...dev,problem:28}]},{voltsMax:4.9},{clockMin:17},{logError:true},{plan:{board:p.board,unit:'OTHER',probe:0}},{checks:[false]},{samples:[{...samples[0],t:now-16000}]},{samples:[{...samples[0],t:now+1000}]}])assert(!check(delta).canRead)
 for(const raw of [line.replace(unit,'OTHER'),line.replace('5,16','-1,16'),line.replace('5,16','5,NaN'),line+'\\n'+line.split('\\n')[1],hwHeader])assert.throws(()=>hwSamples(raw,unit))
 assert(hwCompatible('STM32',7,'1366:0101'))
 assert(hwCompatible('ESP32',7,'0403:6010'))
 assert(!hwCompatible('Mega 2560',1,'2341:0043'))
 assert(!hwCompatible('RP2040',7,'1366:0101'))
 assert.equal(hwFiles(p,s)['Readings.csv'],line)
}
{
 const base=setupMachineProject(wizardSeed('PKG-036')).p
 const p=bxDraft(base,base.board)
 const {v,files}=fdrExample(p,0)
 const d=fdrLayout(v),r={files,d,expected:files.after}
 const length=files.app.length+files.loader.length,pages=d.capacity/d.page
 assert.equal(rcBoot({...r,v},files.loader).problem,'')
 assert.equal(rcBoot({...r,v:{...v,mode:'Update'},files:{before:files.after}},files.loader).problem,'')
 assert(rcBoot({...r,v},new Uint8Array(v.reserve)).problem)
 assert(rcBoot({...r,v},new Uint8Array(20)).problem)
 assert.equal(rcInterrupt(r,0,0).interrupted.first,'0x00')
 assert.equal(rcInterrupt(r,files.app.length,0).address,mcuHex(d.boot))
 assert.equal(rcInterrupt(r,length,0).interrupted.bytes,0)
 assert.equal(rcInterrupt(r,length,1).remaining.first,mcuHex(d.page))
 assert.equal(rcInterrupt(r,length,pages).remaining.bytes,0)
 assert.throws(()=>rcInterrupt(r,length+1,0))
 assert.throws(()=>rcInterrupt(r,0,-1))
 files.again[99]^=1
 assert.equal(rcInterrupt(r,length,pages).remaining.first,mcuHex(99))
 files.again[99]^=1
 const records={app:files.app,loader:files.loader}
 for(const [i,k] of cdCaptures.entries())records[k]={record:{board:p.board,unit:v.unit,time:'2025-01-01T00:00:0'+i+'.000Z',signature:d.part,config:[255,217,255,255]},flash:files[k],eeprom:new Uint8Array(4096).fill(255)}
 assert.deepEqual(rcStudy(p,v,records).backup,[])
 records.again.eeprom[0]=0
 assert(rcStudy(p,v,records).backup.length)
 records.again.eeprom[0]=255
 records.again.record.config[3]=records.before.record.config[3]=254
 assert(rcStudy(p,v,records).backup.length)
 assert.throws(()=>rcReplace(p,v,p.board,v.unit))
 const original=JSON.stringify(p)
 for(const board of mvBoards){
  const {q,pins}=rcReplace(p,v,board,'NEW-97')
  assert.equal(q.rehearsal.unit,'NEW-97')
  assert.equal(q.board,board)
  assert.equal(pins.length,signals(p).length)
  assert.deepEqual(q.sequenceCore.steps,p.sequenceCore.steps)
  assert(!q.embedded.elf&&!q.benchDesk&&!q.buildHistory)
 }
 assert.equal(JSON.stringify(p),original)
}
{
 for(const id of ['CNC-002','CNC-004','PKG-036','LAS-001','SIG-001']){
  const p=setupMachineProject(wizardSeed(id)).p,v=fmSeed(p),r=fmRun(p,v)
  assert.equal(r.cases.length,6*p.axes)
  assert.equal(r.cases.filter(a=>a[2]==='Completed').length,p.axes)
  assert.equal(r.axes[0].scale,200)
  assert.equal(r.axes[0].frames.at(-1).position,12)
  assert.deepEqual(validate({...p,firstMotion:v}).firstMotion,fmClean(v))
  assert.throws(()=>fmRun({...p,revision:'changed'},v))
 }
 const p=setupMachineProject(wizardSeed('CNC-002')).p,v=fmSeed(p),a=v.drive.rows[0],o=v.observations[0]
 assert.deepEqual(fmRun(p,v).issues,[])
 Object.assign(o,{forward:9.9,back:9.9,direction:'As expected',idle:'Low',hit:'High',released:'Low'})
 assert.equal(fmRun(p,v).axes[0].proposal,2000/9.9)
 o.back=10.1
 assert.equal(fmRun(p,v).axes[0].proposal,null)
 o.hit='Low'
 assert(fmRun(p,v).issues.some(x=>x.includes('Limit sequence')))
 v.home[0].negative=false
 a.kind='Pulse servo';a.mechanism='Belt';a.pulses=8000
 const servo=fmRun(p,v).axes[0]
 assert.equal(servo.scale,80)
 assert.equal(servo.frames.at(-1).position,o.travel-12)
 assert.equal(servo.dirLevel,'Low')
 o.reverse=true
 assert.equal(fmRun(p,v).axes[0].dirLevel,'High')
 v.home[0].budget=5
 assert(!fmRun(p,v).axes[0].normal.complete)
 Object.assign(v,{head:'Laser module',tool:'Q1',aux:'Air assist',channel:'Q1',limit:100,target:101})
 const run=fmRun(p,v)
 assert(run.issues.some(x=>x.includes('share')))
 assert(run.issues.some(x=>x.includes('laser request')))
 assert(fmFiles(p,v)['Outputs.csv'].includes('Off'))
 assert.throws(()=>fmClean({...v,tool:'Q9'}))
}
{
 const p=setupMachineProject(wizardSeed('PKG-036')).p
 for(let i=0;i<cyTemplates.length;i++){
  const v=cySeed(p,i),r=cyRun(p,v)
  assert.deepEqual(r.issues,[])
  assert.equal(r.frames.at(-1).state,2)
  assert.deepEqual(r.frames.at(-1).position,r.limits.map(n=>n/2))
  assert.equal(r.frames.filter(f=>f.state===1&&f.pc===0).at(-1).position[0],r.limits[0]/2+3)
  for(const [fault,state] of [[2,4],[3,5],[4,6],[5,7],[7,3],[8,7],[9,2]]){
   const test=cyRun(p,v,fault,3)
   assert.equal(test.frames.at(-1).state,state)
   assert.equal(test.frames.at(-1).q,0)
   if(fault===9)assert(test.frames.some(f=>f.q===32))
  }
  const q=cyProject({...p,embedded:{...p.embedded,elf:'stale'}},r)
  assert(!q.embedded.elf)
  assert.deepEqual(q.sequenceCore,r.v.program)
  assert.deepEqual(validate(q).cycleStudio,r.v)
  assert(cyFiles(p,r)['Replay/controller.c'])
 }
 const v=cySeed(p,3)
 cyMove(v,0,2)
 assert.deepEqual(v.actions[2].delta,[3,1,0])
 assert.equal(v.program.steps[2].logic.kind,'Motor')
 cyMove(v,2,0)
 v.program.repeat=2
 v.program.steps[0].logic.count=2
 const result=cyRun(p,v)
 assert.equal(result.frames.at(-1).position[0],p.travelX/2+6)
 v.actions[1].stroke=999
 const short=cyRun(p,v)
 assert(short.issues.some(x=>x.includes('Cylinder stroke')))
 assert.throws(()=>cyProject(p,short))
 assert(!cyFiles(p,short)['Study.ocnc'])
 v.actions[0].delta[0]=p.travelX
 assert(cyRun(p,v).issues.some(x=>x.includes('outside known travel')))
 v.program.steps[0].logic.gate=1
 assert.throws(()=>cyClean(v))
}
{
 let p=setupMachineProject(wizardSeed('PKG-036')).p
 p=cyProject(p,cyRun(p,cySeed(p,3)))
 p.boardStudio.fieldLoop=flDefaults()
 p.motionLab=mlDefaults(p)
 p.twinLab=vtcDefault(p)
 p.firstMotion=fmSeed(p)
 p=validate(p)
 const checks=uxAudit(p), files=buildFiles(p)
 for(const key of ['Workspace/Integration.csv','Automation/Replay/controller.c','First motion/Calibration.csv','Wiring/X.svg','Electrical/Release.cir'])assert.ok(files[key],key)
 const q=validate({...p,sequenceCore:{...p.sequenceCore,repeat:2}})
 assert.equal(uxAudit(q).find(x=>x.name==='Automation cycle').status,'Outdated')
 assert.notEqual(uwHashes(p)[4],uwHashes(q)[4])
 assert.ok(!buildFiles(q)['Automation/Replay/controller.c'])
 assert.equal(vtcRun(p,{...p.twinLab,fault:2}).reason,"Stop request")
 const m=uxSwap(p,'X_STEP','D35')
 assert.equal(design(m).map.X_STEP,'D35')
 assert.notEqual(design(p).map.X_STEP,'D35')
 assert.ok(uxCompare(p,m).some(x=>x[1]==='ioMap · X_STEP'&&x[2].endsWith('→ D35')))
 assert.equal(uxAudit(m).find(x=>x.name==="First motion").status,"Outdated")
 assert.ok(!buildFiles(m)["First motion/Calibration.csv"])
 p.boardStudio.locks.push({signal:"X_STEP",pin:design(p).map.X_STEP})
 assert.throws(()=>uxSwap(p,"X_STEP","D35"),/locks/)
 assert.throws(()=>uwClean({...uwDefault(),mode:'invalid'}))
}
{
 for(const board of Object.keys(ebTargets)){
  const v={...wizardSeed('CNC-002'),board},p=setupMachineProject(v).p,c=cwSeed(p)
  const r=cwCreate(v,c,cyFrom(p)),files=cwFiles(r)
  assert.equal(r.p.preparation.build,r.recipeData.key)
  assert.equal(r.p.fresh.start.peak,null)
  assert.equal(r.p.fresh.start.isolated,0)
  assert.equal(r.p.firstMotion.key,fmKey(r.p))
  assert.deepEqual(r.p.sequenceCore,r.p.cycleStudio.program)
  assert.deepEqual(r.p.rehearsal,r.chip.start.plan)
  assert.equal(ebRecipe(validate(JSON.parse(files['Machine.ocnc']).project),r.p.embedded).key,r.recipeData.key)
  for(const file of ['Fresh/Startup review.csv','Automation/Replay/controller.c','First motion/Calibration.csv','Wiring/X.svg','Workspace/Integration.csv'])assert.ok(files[file],file)
  assert.throws(()=>cwCheck(p,{...c,identity:'wrong'}),/signature/)
  for(const key of ['reference','clock','expected','voltage'])assert.throws(()=>cwCheck(p,{...c,plan:{...c.plan,[key]:'0'}}))
 }
 const v=wizardSeed('PKG-036'),p=setupMachineProject(v).p,c=cwSeed(p)
 assert.throws(()=>cwCheck(p,{...c,plan:{...c.plan,probe:probeChoices[1]}}))
 for(let i=0;i<cyTemplates.length;i++){
  const cycle=cySeed(p,i)
  const r=cwCreate(v,c,cycle)
  assert.ok(r.run.checks.every(x=>x.pass))
  cycle.actions[0].delta[0]=100000
  assert.throws(()=>cwCreate(v,c,cycle),/feed|travel/)
 }
}
{
 for(const board of Object.keys(ebTargets)){
  const p={...defaults('CNC-002'),board}
  p.sequenceCore=scExample(p);p.embedded=ebDefault(p)
  const e=vxSeed(p),demo=fdrExample(p,0)
  e.v=demo.v
  const report=vxReview(p,e,demo.files,'build.c:4: error: bad value')
  assert.equal(report.pair,true)
  assert.equal(report.builds[0][7],'Missing')
  assert.equal(report.checks[1][4],'Pending')
  assert.equal(report.diagnostics.length,1)
  assert.notEqual(vxRecipe(p).key,vxRecipe(p,true).key)
  const bad=vxReview(p,{...e,rail:'42'},fdrExample(p,1).files)
  assert.equal(bad.pair,false)
  assert.equal(bad.readings[0][4],'Review')
  assert.equal(bad.pages[0][3],mcuHex(27))
  assert.ok(bad.findings.length)
  assert.ok(!vxReview(p,e,{...demo.files,before:new Uint8Array(2)}).pair)
  const output=vxFiles(bad)
  assert.ok(output['Differences.csv'].includes(mcuHex(27)))
  assert.ok(!output['Review.json'].includes('build.c:4: error'))
  assert.ok(Object.values(output).every(s=>typeof s==='string'&&s.length<10000))
 }
}
{
 for(let axes=2;axes<=5;axes++){
  const v=wizardSeed('PKG-036')
  const p=setupMachineProject({...v,axes,rows:Array.from({length:axes},(_,i)=>wizardAxis(i))}).p
  const f=p.boardStudio.filterBoard=lbFilterDefaults(axes)
  f.rows[0].slot=axes-1;f.rows[axes-1].slot=0
  const r=lbFilterReview(validate(p)),layout=lbFilterLayout(r)
  assert.equal(layout.headers.length,5*axes+1)
  assert.equal(layout.nets.length,axes*2+2)
  assert.equal(layout.headers[1].ref,'R'+(axes*2-1))
  assert.ok(layout.tracks.every(t=>layout.nets.includes(t.net)))
  assert.ok(Math.abs(r.load-axes*(5000/(5170*.95)+.005))<1e-9)
  assert.ok(r.rows.every(a=>a.rise>a.fall&&a.rise<1000))
  assert.ok(lbFilterFiles(p)['Limits.kicad_pcb'])
  f.rows[0].leakage=1000
  assert.equal(lbFilterReview(p).rows[0].rise,null)
  f.rows[0].series=10000
  assert.equal(lbFilterReview(p).rows[0].fall,null)
  p.components.rows[0].sensor='PNP sensor'
  assert.ok(!lbFilterFiles(p)['Limits.kicad_pcb'])
  f.rows[0].slot=0
  assert.throws(()=>validate(p),/slot/)
 }
}
{
 for(const board of [unoTarget,'Nano Classic · ATmega328P','PIC']){
  const p=mbDraft({...defaults('CNC-002'),board,controller:'Unspecified'})
  p.ioMap=mbAllocate(p)
  const v=ibDefault(p)
  v.relays=rbDefaults()
  const pin=rbAvailable(p,v)[0]
  v.relays.rows.push({pin,amps:70,pickup:3.75})
  const r=ibReview(p,v)
  assert.deepEqual(r.errors,[])
  assert.ok(r.power.required>v.load*(1+v.reserve/100))
  assert.equal(r.nets.get('RELAY_1').length,2)
  assert.equal(r.nets.get('COIL_1').length,3)
  assert.ok(fabRail('COIL_1'))
  assert.equal(r.parts.find(t=>t.ref==='DF1').nets[0],'VCC')
  assert.ok(ibFiles(p,v)['Relay outputs.csv'].includes(pin))
  assert.ok(!ibAllocate(p,v).includes(pin))
  const saved=structuredClone(p)
  saved.boardStudio.integrated=v
  assert.ok(!mbAllocate(saved).includes(pin))
  assert.throws(()=>bxSwap(saved,'X_STEP',pin),/relay output/)
  assert.ok(!rbAvailable({...p,ioStudy:{board,pins:[pin]}},ibDefault(p)).includes(pin))
  assert.ok(ibFiles(p,v)['Relay 1.svg'].includes('JK1'))
  assert.deepEqual(ibClean(v),v)
  v.relays.rows[0].pin=p.ioMap[0]
  assert.ok(ibReview(p,v).errors.some(t=>t.includes('conflicts')))
  v.relays.rows[0].pin=pin
  v.relays.rows[0].amps=900
  assert.ok(ibReview(p,v).errors.some(t=>t.includes('Drain')))
  assert.ok(!ibFiles(p,v)['Integrated.kicad_pcb'])
  v.relays.rows[0].amps=NaN
  assert.throws(()=>ibClean(v))
 }
 const route={vias:[],paths:[{net:'X_FIELD',layer:'F.Cu',xy:[[0,1],[3,1]]},{net:'VCC',layer:'B.Cu',xy:[[1,0],[1,3]]}]}
 assert.equal(copperAudit([],[],route,.2,1).fieldRows.length,1)
 assert.equal(copperAudit([],[],route,.2).issues.length,0)
 assert.throws(()=>fabClean({...fabDefaults,fieldGap:.1}))
 const c=fabClean({...fabDefaults,fieldGap:1})
 const pads=[{ref:'A.1',net:'X_LED',x:4,y:4},{ref:'B.1',net:'X_LED',x:8,y:4},{ref:'C.1',net:'VCC',x:4,y:6.5}]
 const t=fabCompare(pads,20,20,c,false)
 assert.ok(t.gaps&&t.audit.fieldRows.length)
}
{
 for(const board of Object.keys(ebTargets)){
  const p=pc11Build({...wizardSeed('PAP-019'),board},{...pc11Default,repeat:2,vacuum:'Feed + press'},'PRESS-01'),r=pc11Run(p)
  assert.equal(r.ok,true,r.summary)
  assert.equal(r.runs[0].completed,2)
  assert.equal(r.runs[6].peakZ,0)
  assert.equal(r.runs[6].frames.at(-1).request,2)
  for(const [i,q] of r.table.entries()){
   const req=(i>>3)&7
   const allow=i&128
   assert.equal(q,!allow?0:req===1&&(i&1)?9:req===2&&(i&66)===66?10:req===4&&(i&4)?4:0)
  }
  const text=pc11Trace(r.runs[0])
  assert.match(pc11Compare(r.runs[0],text.slice(0,-1)+'9'),/output/)
  const a={who:'Test engineer',ref:'Lab-01',key:r.key,date:new Date().toISOString()}
  p.proCell.captures.push({...a,id:0,text})
  p.proCell.records.push({...a,id:3,pass:true})
  const restored=validate(JSON.parse(JSON.stringify(p)))
  assert.equal(pc11Review(restored,pc11Run(restored))[5][1],'Match')
  assert.equal(pc11Review(restored,r).at(-1)[1],'Separate reviewer required')
  assert.equal(pc11Files(restored)['Submitted-0.csv'],text)
  restored.rungs[1].branches[0].splice(2,1)
  assert.equal(pc11Run(restored).ok,false)
  assert.equal(pc11Review(restored,pc11Run(restored))[5][1],'Stale')
  assert.throws(()=>pc11Clean({...p.proCell,captures:[{...a,id:0,text:'invalid'}]}))
 }
 assert.throws(()=>pc11Spec({...pc11Default,exit:420}))
}
{
 const ids=Object.keys(pfFamilies)
 assert.equal(ids.length,6)
 for(const id of ids){
  const c=pfDefaults(id),d=pfDesign(c)
  for(const board of Object.keys(ebTargets)){
   const p=pc11Build({...wizardSeed(id),board},c,'LAB-111')
   const r=pc11Run(p)
   assert.equal(r.ok,true,id+' '+board+' '+r.summary)
   assert.equal(p.id,id)
   assert.equal(p.axes,d.f.axes)
   if(d.f.head!=='No head')assert.equal(p.firstMotion.tool,'Q2')
   for(const frame of r.runs[0].frames)assert.equal(!!(frame.outputs&16),frame.state<2&&d.f.parallel.includes(frame.stage))
   assert.deepEqual(r.runs.map(a=>a.reason),pfExpected)
   assert.ok(r.runs[6].frames.at(-1).request)
   assert.ok(r.runs.every(a=>!a.frames.at(-1).outputs))
   assert.equal(r.runs[0].frames.length,d.stages.reduce((n,s)=>n+s.hold/10+2,0))
   for(const [i,q] of r.table.entries()){
    const request=i&15,index=[1,2,4,8].indexOf(request)
    const aux=!!(i&64),allowed=(i&176)===176
    assert.equal(q,allowed&&(request===0||index>=0&&d.f.parallel.includes(index)===aux)?request+(aux?16:0):0)
   }
   const restored=validate(JSON.parse(JSON.stringify(p)))
   assert.equal(pc11Run(restored).key,r.key)
   restored.W++
   const changed=pc11Run(restored)
   assert.ok(!changed.ok&&changed.key!==r.key)
  }
 }
 assert.throws(()=>pfDesign({...pfDefaults('PAP-001'),w:501}))
 assert.throws(()=>pfDesign({...pfDefaults('BND-001'),shorten:45,panels:12}))
 assert.throws(()=>pfDesign({...pfDefaults('BND-013'),pages:115}))
 assert.throws(()=>pfDesign({...pfDefaults('CNC-002'),passDepth:4}))
 assert.throws(()=>pfDesign({...pfDefaults('LAS-001'),kerf:-1}))
 assert.throws(()=>pfDesign({...pfDefaults('PKG-001'),tab:41}))
 assert.equal(pfDesign(pfDefaults('PKG-001')).stages[1].paths.length,12)
 assert.equal(pfDesign(pfDefaults('BND-013')).layout.spine,6.9)
 const m=pc11Build(wizardSeed('BND-001'),{...pfDefaults('BND-001'),repeat:3},'FOLDER')
 assert.equal(pc11Run(m).runs[0].frames.at(-1).cycle,3)
}
{
 for(const board of Object.keys(ebTargets)){
  const p=ucBuild({...ucDefaults(),board},'Custom line','A','T01'),r=ucRun(p)
  assert.ok(r.ok,r.summary)
  assert.deepEqual(r.runs.map(a=>a.reason),ucExpected)
  assert.ok(r.runs.every(a=>!a.frames.at(-1).outputs))
  assert.equal(p.embedded.inputs,2)
  assert.deepEqual(r.runs[0].frames.at(-1).pos,[10,10])
  assert.equal(Math.max(...r.runs[0].frames.map(f=>f.pos[0])),50)
  assert.equal(p.sequenceCore.steps[2].logic.kind,'Timer')
  const restored=validate(JSON.parse(JSON.stringify(p)))
  assert.equal(pc11Run(restored).key,r.key)
  assert.ok(pc11Files(p)['StationReplay.c'])
  for(const [i,q] of r.table.entries()){
   const req=i&63
   assert.equal(q,i>=192&&[1,2,4].includes(req)?req:0)
  }
  p.embedded.inputs=0
  assert.ok(!pc11Run(p).ok)
  assert.ok(!pc11Files(p)['StationReplay.c'])
 }
 const change=fn=>{const s=ucDefaults();fn(s);return s}
 assert.throws(()=>ucCheck(change(s=>{s.repeat=2;s.axes[0].travel=75;s.steps.pop()})),/Cycle 2/)
 assert.throws(()=>ucCheck(change(s=>s.steps[0].amount=-11)),/travel/)
 assert.throws(()=>ucCheck(change(s=>s.steps[1].amount=40)),/extend/)
 assert.throws(()=>ucCheck(change(s=>s.devices=[])),/removed/)
 assert.throws(()=>ucCheck(change(s=>s.inputs.pop())),/Trigger/)
 assert.throws(()=>ucCheck(change(s=>s.steps[0].gate=1)),/trigger/)
 assert.throws(()=>ucCheck(change(s=>s.inputs[0].name='<img>')))
 assert.throws(()=>ucCheck(change(s=>s.axes[0].micro=3)))
 const five=change(s=>{
  for(const i of [2,3,4])s.axes.push({...wizardAxis(i),start:0})
  s.steps[0].target='B';s.steps[2].target='B';s.steps[1].gate=-1
 })
 const p=ucBuild(five,'Five axes','A','UNIT5')
 assert.ok(ucRun(p).ok)
 assert.equal(p.sequenceCore.steps[1].out,5)
}
{
 const p=ucBuild(ucDefaults(),'Visual press','A','T01'),c=p.proCell.spec,v=vpSeed(c)
 const [x,stamp,back]=v.blocks,delay={kind:'timer',ms:100},parallel={kind:'parallel',a:[x],b:[stamp]}
 const condition={kind:'if',sensor:1,on:true,a:[parallel,back],b:[delay]}
 const loop={kind:'loop',count:2,a:[condition]}
 const run=(blocks,initial=3,changes=[])=>vpReplay(c,{...v,blocks,initial,changes})
 const simple=run(v.blocks),both=run([loop])
 assert.equal(simple.status,'Complete')
 assert.equal(simple.frames.at(-1).scan-1,ucRun(p).runs[0].frames.length)
 assert.equal(both.status,'Complete')
 assert.equal(both.events.filter(e=>e[2]==='Join').length,2)
 assert.ok(both.frames.some(f=>f.outputs===5))
 assert.deepEqual(both.frames.at(-1).pos,[10,10])
 assert.equal(run([loop],1).frames.length,21)
 assert.equal(run([loop],1,[{scan:11,inputs:3}]).events.filter(e=>e[2]==='Then').length,1)
 assert.equal(run([condition],3,[{scan:5,inputs:1}]).status,'Input lost at 1A.1B.1')
 assert.equal(run([condition],3,[{scan:5,inputs:1}]).frames.at(-1).outputs,0)
 assert.equal(run([back]).status,'X travel exceeded at 1')
 const wait={kind:'wait',sensor:1,on:true,ms:100}
 assert.match(run([wait],0).status,/timeout/)
 assert.equal(run([wait,delay],0,[{scan:7,inputs:2}]).frames.length,17)
 assert.throws(()=>run([{...parallel,b:[back]}]),/shares/)
 assert.throws(()=>run([{...loop,count:0}]))
 assert.throws(()=>run([{...delay,ms:11}]))
 assert.throws(()=>run([x],3,[{scan:1,inputs:0},{scan:1,inputs:2}]))
 assert.throws(()=>run([{kind:'unknown'}]))
 assert.throws(()=>run([{...loop,count:20,a:[{...loop,count:20,a:[{...loop,count:20}]}]}]))
 assert.equal(run([{...loop,a:[{...delay,ms:30000}]}]).status,'Scan limit')
 const stop=vpMachine(c,v);stop.tick();stop.tick();assert.equal(stop.tick(true).outputs,0)
 assert.equal(stop.status,'Stopped')
 const project=validate({...p,visualProgram:{...v,blocks:[loop]}})
 assert.equal(vpReplay(c,validate(JSON.parse(JSON.stringify(project))).visualProgram).status,'Complete')
 assert.ok(vpFiles(project)['Trace.csv'].includes('Complete'))
 assert.equal(ucRun(p).key,ucRun(project).key)
}
{
 const exec=require('node:child_process').execFileSync
 for(const board of Object.keys(ebTargets)){
  const p=ucBuild({...ucDefaults(),board},'Compiler','R1','T01'),v=vpSeed(p.proCell.spec)
  const [x,stamp,back]=v.blocks
  const fork={kind:'parallel',a:[x],b:[stamp]},timer={kind:'timer',ms:30}
  const cond={kind:'if',sensor:1,on:true,a:[fork,back],b:[timer,{kind:'wait',ms:100,sensor:0,on:true}]}
  p.visualProgram={...v,blocks:[{kind:'loop',count:2,a:[cond]},timer]}
  assert.throws(()=>vcRecipe(p,{...v,blocks:[{...cond,b:[back]}]}),/travel/)
  assert.throws(()=>vcRecipe(p,{...v,blocks:[{...fork,b:[back]}]}),/shares/)
  if(board==='STM32'){p.embedded.pinsIn.reverse();p.embedded.pinsOut.reverse()}
  const r=vcRecipe(p),files=vcFiles(p,r)
  assert.equal(r.travel[0][2],50)
  assert.ok(r.source.length<=24000&&!r.source.includes(String.fromCharCode(92)))
  assert.ok(files['Replay.c'].includes('visual_scan'))
  assert.notEqual(r.key,vcRecipe(p,v).key)
  assert.throws(()=>ebInspect(r,new Uint8Array(100)))
  if(!process.env.OMEGA_EMBED)continue
  const dir=process.env.OMEGA_EMBED+'/visual-'+r.mcu
  fs.mkdirSync(dir,{recursive:true})
  for(const [name,data] of Object.entries(files))fs.writeFileSync(dir+'/'+name,data)
  const run=(tool,args=[])=>exec(tool,args,{cwd:dir,encoding:'utf8'})
  run('cc',['-std=c99','-Wall','-Werror','Replay.c','-o','replay'])
  const parity=run('./replay').trim()
  assert.ok(parity.startsWith('PASS '+(3+seqAudit(p.proCell.spec,p.visualProgram).tests.length)+' cases,'),parity)
  run(mtTool(board)+'-gcc',mtArguments(r))
  const bytes=fs.readFileSync(dir+'/build.elf'),report=ebInspect(r,bytes)
  assert.ok(report.fit)
  assert.throws(()=>ebInspect(vcRecipe(p,v),bytes),/identifier/)
  const tight={...r,config:{...r.config,stack:r.ram-1}}
  assert.ok(!ebInspect(tight,bytes).fit)
  assert.ok(!vcFiles(p,tight,bytes)['build.elf'])
  assert.ok(vcFiles(p,r,bytes)['build.elf'])
  console.log('Visual C',board,report.flash,report.ram,parity)
  if(board!=='Mega 2560')continue
  for(const blocks of [v.blocks,[fork],[{...fork,a:[timer],b:[fork]}],[{...cond,a:[]}],[{kind:'loop',count:3,a:[stamp]}],[{kind:'timer',ms:30000},{kind:'timer',ms:30000}]]){
   const other=vcRecipe(p,{...v,blocks,changes:[{scan:52,inputs:0},{scan:53,inputs:3}]})
   fs.writeFileSync(dir+'/build.c',other.source)
   fs.writeFileSync(dir+'/Replay.c',vcVectors(p.proCell.spec,other).source)
   run('cc',['-std=c99','-Wall','-Werror','Replay.c','-o','replay'])
   assert.match(run('./replay'),/PASS/)
  }
 }
}
{
 for(const board of Object.keys(ebTargets)){
  const p=ucBuild({...ucDefaults(),board},'Test','R1','U01')
  p.embedded.pinsIn.reverse();p.embedded.pinsOut.reverse()
  const v={...hbStart(p),identity:fdrProfile(board).part,operator:'Test',reference:'LAB01',instrument:'G1',date:'2020-04-04',due:'2021-01-01',firmware:'Vendor01',origin:'File',axes:Array.from({length:2},()=>[10,.1,10,10,10,10,10,10])}
  const lines=[hbContract(p,v)]
  function sample(stim,req,g=1,s=0){
   const reverse=n=>parseInt(n.toString(2).padStart(8,'0').split('').reverse().join(''),2)
   lines.push([lines.length,lines.length*10,stim,reverse(stim^2),req,reverse(g&&!s?req:0),g,s].join(','))
  }
  sample(0,0);sample(1,0);sample(2,0)
  for(const q of [1,2,4]){sample(0,q);sample(0,q,0);sample(0,q,1,1)}
  sample(0,0)
  v.trace=lines.join(String.fromCharCode(10))
  p.hardwareBench=v
  const saved=validate(JSON.parse(JSON.stringify(p))),r=hbReview(saved,saved.hardwareBench)
  assert.deepEqual(r.issues,[])
  assert.equal(r.io.channels.length,11)
  assert.ok(hbFiles(p)['Samples.csv'])
  assert.throws(()=>hbTrace(p,{...v,unit:'U02'}))
  assert.throws(()=>hbTrace(p,{...v,firmware:'other'}))
  assert.throws(()=>hbTrace(p,{...v,trace:v.trace.replace('1,10,','2,10,')}))
  assert.ok(hbReview(p,{...v,due:'2019-01-01'}).issues.length)
  assert.ok(hbReview(p,{...v,firmware:r.builds[0]}).issues.length)
  const bad=lines.slice();bad[5]=bad[5].split(',').map((a,i)=>i===5?'128':a).join(',')
  assert.match(hbTrace(p,{...v,trace:bad.join(String.fromCharCode(10))}).issues[0],/Output XOR/)
  assert.ok(hbTrace(p,{...v,trace:lines.slice(0,4).concat(lines.at(-1).replace('13,130','4,130')).join(String.fromCharCode(10))}).issues.length)
  v.axes[0][5]=10.2
  assert.match(hbReview(p,v).issues[0],/tolerance/)
  p.revision='R2'
  assert.ok(hbReview(p,v).stale)
 }
}
{
 const p=ucBuild(ucDefaults(),'Test','R1','U01'),v={...mpBlank(p),asset:'Press',unit:'U01',report:'LAB01',inspector:'Rao',date:'2020-04-04',due:'2021-01-01',instrument:'G1'}
 for(const a of v.axes)Object.assign(a,{scale:200,tol:.05,gap:.025,spread:.02,points:[10,50,90].map(x=>[x,...Array(6).fill(x)])})
 assert.equal(mpReview(p,v).axes[0].status,'Within limits')
 assert.equal(mpReview(p,v).status,'Incomplete')
 assert.deepEqual(mpImport(mpBlank(p),mpCSV(v)).axes,v.axes)
 for(const broken of [mpCSV(v).replace(v.key,'00000000'),mpCSV(v).replace('0.05','0.01'),mpCSV(v).replace('0.05','1e20'),mpCSV(v).split(String.fromCharCode(10)).slice(0,3).join(String.fromCharCode(10))])assert.throws(()=>mpImport(v,broken))
 const a=v.axes[0],result=()=>mpReview(p,v).axes[0]
 const measure=(gain,offset=0)=>a.points=[100,500,900].map(x=>[x,...Array(6).fill(x*gain+offset)])
 a.points=[10,50,90].map(x=>[x,...Array(6).fill(x*.99)])
 assert.equal(result().suggested,null)
 measure(.99)
 assert.ok(Math.abs(result().suggested-200/.99)<1e-8)
 p.acceptance=acBlank(p)
 p.acceptance.rows[0].readback='210'
 assert.equal(result().suggested,null)
 delete p.acceptance
 for(const j of [4,5,6])a.points[1][j]+=.1
 assert.ok(result().reversal>.099)
 assert.equal(result().suggested,null)
 measure(.99);a.points[1][1]+=.03
 assert.ok(result().repeat>.029)
 assert.equal(result().suggested,null)
 measure(.99,.1);assert.equal(result().suggested,null)
 measure(1);a.points[2][0]=50;assert.equal(result().status,'Review')
 measure(1);v.reviewer='Rao';v.reference='QA01'
 assert.equal(mpReview(p,v).independent,false)
 v.reviewer='Singh';v.reviewKey=mpReview(p,v).reviewKey
 assert.equal(mpReview(p,v).checks.at(-1).status,'Recorded')
 a.points[0][1]+=0.001
 assert.equal(mpReview(p,v).checks.at(-1).status,'Review')
 p.multiPoint=v
 assert.deepEqual(validate(JSON.parse(JSON.stringify(p))).multiPoint,v)
 assert.equal(mpState({...p,revision:'R2'})[0],'Outdated')
 v.asset='<script>'
 const files=mpFiles(p)
 assert.ok(!files['Acceptance.html'].includes('<script>'))
 assert.equal(JSON.parse(files['Inspection.json']).axes.length,2)
 const d=ucDefaults()
 for(const i of [2,3,4])d.axes.push({...wizardAxis(i),start:0})
 const p5=ucBuild(d,'Large','R1','U05')
 assert.equal(mpReview(p5,mpBlank(p5)).axes.length,5)
}
{
 const p=ucBuild(ucDefaults(),'Test','R1','U01')
 const study=(day,error)=>{
  const v={...mpBlank(p),asset:'<Press>',unit:'U01',report:'LAB0'+day,inspector:'Rao',date:'2020-04-0'+day,due:'2021-01-01',instrument:'G1'}
  for(const a of v.axes)Object.assign(a,{scale:200,tol:.04,gap:.025,spread:.02,points:[10,50,90].map(x=>[x,...Array(6).fill(x+error)])})
  return v
 }
 for(const i of [2,1,3]){
  p.multiPoint=study(i,i*.01)
  p.healthHistory=mhCapture(p)
  assert.throws(()=>mhCapture(p))
 }
 const report=()=>mhReport(p,'2020-04-05')
 assert.equal(report().trends.length,6)
 assert.equal(report().trends[0].state,'Recheck')
 assert.equal(report().trends[0].due,'2020-04-04')
 assert.equal(report().trends[0].rows.length,3)
 assert.ok(mhFiles(p)['Health.html'].includes('<polyline'))
 assert.equal(mhTrend([{date:'2020-04-01',value:.01},{date:'2020-04-01',value:.02},{date:'2020-04-03',value:.03}],.04,'2020-04-05').due,'')
 p.multiPoint.instrument='G2'
 assert.equal(report().trends[0].rows.length,1)
 p.multiPoint.instrument='G1'
 p.multiPoint.axes[0].points[0][0]=11
 assert.equal(report().trends[0].due,'')
 p.multiPoint=study(3,.03)
 const base={by:'Rao',ref:'run 4',part:'X',date:'2020-04-05',key:mpKey(p)}
 const sensor={...base,kind:3,idle:'Low',active:'High',released:'High',expected:'High'}
 Object.assign(p,mhAddTest(p,sensor))
 Object.assign(p,mhAddTest(p,{...sensor,released:'Low'}))
 assert.equal(report().book.faults.length,1)
 assert.equal(report().tests[1].fault,false)
 assert.throws(()=>mhAddTest(p,{...sensor,date:'2099-04-05'}))
 assert.throws(()=>mhAddTest(p,{...sensor,active:''}))
 assert.throws(()=>mhAddTest(p,{...base,kind:1,reading:-1,limit:3}))
 assert.equal(mhInspect({...base,kind:0,reading:70,limit:70}).fault,false)
 assert.equal(mhInspect({...base,kind:1,reading:4,limit:3}).fault,true)
 assert.equal(mhInspect({...base,kind:2,code:'A05'}).fault,true)
 assert.deepEqual(validate(JSON.parse(JSON.stringify(p))).healthHistory,p.healthHistory)
 assert.equal(mhReport({...p,revision:'R2'}).trends.length,0)
 assert.ok(!mhFiles(p)['Health.html'].includes('<Press>'))
 assert.equal(mhState(p)[0],'Review')
}
{
 const p=defaults('CNC-002'),chunks=lcmExample(),r=lcmReview(p,chunks),v=tmInspect(r)
 assert.match(v.evidence,/GRBL 1.1h/)
 assert.equal(v.settings[1][1],'X steps/mm')
 assert.equal(v.inputs.length,9)
 assert.equal(v.inputs.at(-1)[3],'Reported')
 const first=tmInspect(lcmReview(p,tmPrefix(chunks,1),true))
 assert.equal(first.settings.length,1)
 assert.equal(first.inputs.length,0)
 assert.ok(!first.guide.some(row=>row[0]==='Alarm or error'))
 assert.ok(v.guide.some(row=>row[0]==='Alarm or error'))
 const pin=linkFrame('Idle|MPos:1,2,3|WCO:-2,1,3|Pn:PD|Ov:80,100,90')
 assert.ok(tmPoint(pin).includes('Work XYZ · 3 / 1 / 0'))
 assert.equal(tmPins(pin).filter(t=>t[1]==='Reported').length,2)
 assert.equal(tmPins({space:'XYZ'}).length,0)
 const inspect=text=>tmInspect(lcmReview(p,[[0,text]]))
 assert.match(inspect('<Idle|WPos:1,2,3>').evidence,/unverified/)
 assert.equal(inspect('').guide[0][0],'No bytes')
 const lines=(...s)=>s.join(String.fromCharCode(10))
 assert.equal(inspect(lines('Grbl 1.1h','$13=0','$13=1')).settings.length,0)
 assert.equal(inspect(lines('Grbl 1.1h','Marlin 2.1.0','$13=0')).settings.length,0)
 assert.match(tmFiles(r)['Parameters.csv'],/X steps/)
 assert.match(tmFiles(r)['Input history.csv'],/Reported/)
}
{
 const p=setupMachineProject(wizardSeed('CNC-002')).p
 const values={...Object.fromEntries(Object.keys(linkNames).map(k=>['$'+k,0])),...fwpValues(fwpSeed(p,'GRBL')),$110:500,$111:500,$112:500}
 const profile=(name,x,factory=false)=>({unit:'LAB1',ref:'E1',factory,snap:{name,key:linkKey(p),board:p.board,time:'2025-01-01T00:00:00Z',family:'GRBL',version:'1.1h',example:false,values:{...values,...x}}})
 const a=profile('Target',{}),b=profile('Backup',{$100:255,$20:0}),f=profile('Manufacturer',{$100:300},true)
 const v={...cvBlank(),profiles:[a,b,f],target:0,source:1,factory:2,metric:true}
 v.key=cvReview(p,v).key;v.selected=['$100']
 const r=cvReview(p,v)
 assert.deepEqual(r.issues,[])
 assert.equal(r.after.$100,255)
 assert.equal(r.after.$20,1)
 assert.equal(r.rows.find(x=>x.id==='$100').factory,'Different')
 const files=cvFiles(p,v)
 assert.ok(files['Rollback worksheet.csv'].includes('255'))
 assert.deepEqual(cvImport(files['Target-before.json']),a)
 assert.throws(()=>cvImport(files['Target-before.json'].replace('LAB1','LAB9')))
 assert.throws(()=>cvAppend(v,a))
 assert.throws(()=>cvAppend(v,{...a,factory:true,ref:'Other'}))
 const m={...b,snap:{...b.snap,family:'Marlin',version:'2.1.2',values:{'M203.X':10,'M92.X':240,'M201.X':100}}}
 const migration={...v,profiles:[a,m,f],mode:1,selected:[]}
 migration.key=cvReview(p,migration).key;migration.selected=['$110']
 assert.equal(cvReview(p,migration).after.$110,600)
 assert.equal(cvReview(p,migration).rows.find(x=>x.id==='$110').original,10)
 assert.ok(!cvFiles(p,{...migration,metric:false})['Rollback worksheet.csv'])
 assert.throws(()=>cvClean({...v,source:2}))
 assert.equal(cvReview(p,{...v,selected:['$20']}).after,null)
 assert.equal(cvReview({...p,revision:'New'},v).after,null)
 assert.equal(cvReview(p,{...v,profiles:[a,{...b,unit:'different'},f],selected:[]}).after,null)
 assert.equal(cvReview(p,{...v,mode:2,selected:[]}).rows.find(x=>x.id==='$100').candidate,200)
 assert.deepEqual(cvMap('GRBL','Marlin',{$110:1200,$21:1}),{out:{'M203.X':{id:'$110',n:20}},unmapped:['$21']})
 assert.equal(cvMap('Marlin','GRBL',{'M203.Z':5}).out.$112.n,300)
 assert.ok(cvConflicts('GRBL',{$20:1,$22:0},p).length)
 assert.ok(cvConflicts('GRBL',{$100:2000,$110:2000},p).length)
 assert.deepEqual(validate({...p,configVault:v}).configVault,v)
}
{
 const p=setupMachineProject(wizardSeed('CNC-002')).p
 const j=journeyBlank()
 p.workspace={...uwDefault(),journey:j}
 const report=()=>journeyReview(p)
 assert.equal(report().stages.length,7)
 assert.equal(report().stages[0].state,'Pending')
 j.unit='A-001'
 assert.equal(fdrDefault(p).unit,'A-001')
 assert.equal(fdrDefault(p).mode,'Fresh')
 assert.equal(mpBlank(p).unit,'A-001')
 const before=report()
 j.records[0]={key:before.stages[0].key,ref:'<script>',by:'Ana',time:new Date().toISOString()}
 assert.equal(report().stages[0].state,'Reviewed')
 const files=journeyFiles(p)
 assert.ok(!files['Machine review.html'].includes('<script>'))
 const saved=files['Machine review.json']
 assert.deepEqual(validate(p).workspace.journey,j)
 assert.ok(journeyDiff(report(),saved).every(r=>r[3]==='Unchanged'))
 assert.throws(()=>journeyDiff(report(),saved.replace('Ana','Eve')))
 p.revision='New revision'
 assert.equal(report().stages[0].changed,true)
 assert.equal(journeyDiff(report(),saved)[0][3],'Evidence changed')
 p.rehearsal={...fdrDefault(p),unit:'OTHER'}
 assert.equal(report().stages[0].state,'Hold')
 assert.equal(report().stages[6].state,'Hold')
 assert.ok(report().stages[6].tasks.some(t=>t.tool==='upstream'))
 j.path=1
 assert.ok(report().stages[2].tasks.some(t=>t.name==='Parameter capture'))
 assert.ok(!report().stages[2].tasks.some(t=>t.name==='Fresh chip'))
 j.unit='OTHER'
 assert.throws(()=>journeyDiff(report(),saved))
 assert.throws(()=>journeyClean({...j,stage:7}))
 assert.throws(()=>journeyClean({...j,records:[]}))
}
{
 const seed=wizardSeed('PRT-003'),fit={...fitBlank(),phase:1.2,capacity:1.6,sensor:'PNP sensor',input:'Isolated input',peak:5,threshold:2.1,reserve:3}
 const v={...seed,fit,sensors:'Both ends'}
 const rows=indCompare(v)
 assert.equal(rows.length,7)
 assert.ok(rows.every(r=>fitModels[r.board]))
 assert.ok(rows.filter(r=>r.logic===3.3).every(r=>r.error.includes('logic rail')))
 assert.ok(fitPick(rows).logic===5)
 const result=setupMachineProject(v),r=fitReview(v)
 assert.equal(r.inputs,24)
 assert.equal(r.outputs,4)
 assert.equal(r.expansionIn,result.rack.required.filter(n=>n.type==='IN').length)
 assert.equal(r.slots,result.p.expansion.slots.length)
 assert.equal(result.p.components.rows[0].sensor,'PNP sensor')
 assert.deepEqual(validate(result.p).wizardSpec.fit,fit)
 assert.deepEqual(indPreset({format:'Omega machine preset 1',name:'Press',spec:v}).spec.fit,fit)
 assert.equal(JSON.parse(fitFiles(result)['Compatibility.json']).maker,'Arduino')
 for(const change of [{phase:2},{peak:24},{threshold:5},{reserve:32},{input:'Board pull-up'},{reserve:-1},{capacity:0}]){
  assert.throws(()=>setupMachineProject({...v,fit:{...fit,...change}}))
 }
 assert.match(fitFirmware({...wizardSeed('CNC-002'),board:'ESP32'}),/FluidNC/)
 assert.match(fitFirmware(wizardSeed('CNC-002')),/GRBL/)
 assert.ok(!fitPick(indCompare({...v,fit:{...fit,peak:24}})))
}
{
 for(const [i] of seqExamples.entries()){
  const {name,c}=seqExample(i),p=ucBuild(c,name,'A','LAB-01'),v=vpSeed(p.proCell.spec)
  const r=seqAudit(c,v)
  assert.equal(r.status,'Simulated')
  assert.equal(r.passed,7)
  assert.ok(r.tests.every(t=>t.demand===0))
  for(const t of r.tests.slice(1)){
   const sim=seqTrial(c,v,t)
   assert.ok(sim.frames.at(-2).outputs)
   assert.equal(sim.tick().outputs,0)
   assert.equal(sim.frames.length,t.scan)
  }
  const group=seqBundle(c,v.blocks,'Station')
  assert.deepEqual(seqRead(c,JSON.stringify(group)),group)
  assert.throws(()=>seqRead({...c,inputs:c.inputs.slice().reverse()},JSON.stringify(group)))
  assert.throws(()=>seqRead(c,JSON.stringify({...group,blocks:[{kind:'op',index:88}]})))
  assert.equal(seqAudit(c,{...v,blocks:[seqPatterns(c)[1][1]]}).status,'Review')
  assert.equal(seqAudit(c,{...v,blocks:[seqPatterns(c)[2][1]]}).status,'Simulated')
  assert.ok(seqFiles(c,v)['Fault tests.csv'].includes('Guard open'))
  assert.equal(seqAudit(c,{...v,initial:0}).status,'Review')
  assert.throws(()=>seqAudit(c,{...v,blocks:[v.blocks[2]]}),/travel/)
  assert.throws(()=>seqAudit(c,{...v,blocks:[{kind:'parallel',a:v.blocks,b:v.blocks}]}),/shares/)
 }
}
console.log('OK')
`)
