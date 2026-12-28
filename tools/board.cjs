const fs=require('fs')
eval(['catalog','cam','process','plc','nest','engine','hardware','controller','traces'].map(n=>fs.readFileSync('web/'+n+'.js','utf8')).join('\n')+`
for (let axes of [2,3]) fs.writeFileSync(process.argv[2]+'/avr'+axes+'.kicad_pcb',pcb({...defaults('CNC-002'),axes}))
`)
eval(['catalog','cam','process','plc','nest','engine','controller','carrier','routing'].map(n=>fs.readFileSync('web/'+n+'.js','utf8')).join('\n')+`
for(let axes=2;axes<=5;axes++){
 const p={...defaults('CNC-002'),axes,ports:Array.from({length:axes},(_,i)=>axes-1-i)}
 p.carrier=defaultCarrier(p)
 Object.assign(p.carrier,{width:150,height:85})
 Object.assign(p.carrier.parts[1],{x:36,y:42,across:true,order:[3,1,2,0,4]})
 p.carrier.parts[0].across=true
 p.carrier.parts[1].pattern=1
 p.carrier.parts[2].pattern=2
 const base=process.argv[2]+'/carrier'+axes
 fs.writeFileSync(base+'.kicad_sch',carrierSchematic(p))
 fs.writeFileSync(base+'.kicad_pcb',carrierPCB(p))
 fs.writeFileSync(base+'.csv',connectorTable(p))
 const study=studyRoutes(p)
 console.log(axes,study.paths.length,study.open.length)
 fs.writeFileSync(base+'-study.kicad_pcb',studyPCB(p,study))
 fs.writeFileSync(base+'-study.json',JSON.stringify(study))
 fs.writeFileSync(base+'.ino',virtualSketch(p))
}
`)
