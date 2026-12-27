const fs=require('fs')
eval(['catalog','cam','process','plc','nest','engine','hardware','controller','traces'].map(n=>fs.readFileSync('web/'+n+'.js','utf8')).join('\n')+`
for (let axes of [2,3]) fs.writeFileSync(process.argv[2]+'/avr'+axes+'.kicad_pcb',pcb({...defaults('CNC-002'),axes}))
`)
eval(['catalog','cam','process','plc','nest','engine','controller'].map(n=>fs.readFileSync('web/'+n+'.js','utf8')).join('\n')+`
for(let axes=2;axes<=5;axes++){
 const p={...defaults('CNC-002'),axes,ports:Array.from({length:axes},(_,i)=>axes-1-i)}
 const base=process.argv[2]+'/carrier'+axes
 fs.writeFileSync(base+'.kicad_sch',carrierSchematic(p))
 fs.writeFileSync(base+'.kicad_pcb',carrierPCB(p))
 fs.writeFileSync(base+'.ino',virtualSketch(p))
}
`)
