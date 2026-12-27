const ClipperLib=require('clipper-lib')
const fs=require('node:fs'), assert=require('node:assert/strict')
const src=['catalog','artwork','cam','process','plc','nest','engine','art','hardware','controller','traces','studio','camview','cad','app'].map(f=>fs.readFileSync(__dirname+'/web/'+f+'.js','utf8')).join('\n').split("$('#open').innerHTML")[0]
const document={querySelector:()=>({})}
eval(src+`
assert.equal(library.length,200)
assert.equal(new Set(library.map(t=>t.id)).size,200)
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
assert.throws(()=>dxfGeometry(asLines([9,'$INSUNITS',70,1,...dxfFile])))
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
console.log('OK')
`)
