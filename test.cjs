const fs=require('node:fs'), assert=require('node:assert/strict')
const src=['catalog','engine','art','hardware','app'].map(f=>fs.readFileSync(__dirname+'/web/'+f+'.js','utf8')).join('\n').split("$('#open').innerHTML")[0]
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
const nc=dryRun({...defaults('CNC-002'),controller:'GRBL 1.1'})
assert(!/M[34]/.test(nc));assert(nc.includes('G1'))
for(let i=1;i<=60;i++)for(const row of blink(i).trim().split('\\n')){
 const b=Buffer.from(row.slice(1),'hex')
 assert.equal(b[0]+5,b.length)
 assert.equal(b.reduce((a,v)=>a+v,0)%256,0)
}
assert.equal(boardParts(p)[0].pins.length,28)
assert.throws(()=>pcb({...p,axes:5}))
console.log('OK')
`)
