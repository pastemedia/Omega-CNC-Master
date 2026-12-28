const fs=require('node:fs'),assert=require('node:assert/strict')
const hex=eval(fs.readFileSync('web/hardware.js','utf8')+'\nswitchTestHex()')
const bytes=[]
for(const row of hex.trim().split('\n')){
 const a=Array.from(Buffer.from(row.slice(1),'hex'))
 assert.equal(a.reduce((x,y)=>x+y,0)%256,0)
 if(a[3]===0){assert.equal(a[2],bytes.length);bytes.push(...a.slice(4,-1))}
}
assert.deepEqual(Buffer.from(bytes),fs.readFileSync(process.argv[2]))
console.log('Switch test HEX matches assembled AVR source')
