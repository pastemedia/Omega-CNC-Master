const ClipperLib=require('clipper-lib')
const fs=require('node:fs'), assert=require('node:assert/strict')
const src=['catalog','artwork','process','engine','art','hardware','traces','studio','cad','app'].map(f=>fs.readFileSync(__dirname+'/web/'+f+'.js','utf8')).join('\n').split("$('#open').innerHTML")[0]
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
assert.throws(()=>motion({...composite,diameter:2,side:'Outside'}),/Grouped/)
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
console.log('OK')
`)
