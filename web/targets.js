// Memory windows for analysis only. ESP32 budgets are intentionally limited.
const mtLinkScript=/*OMEGA_LD*/''
const mtPico={cpu:'cortex-m0plus',ram:264*1024,flash:2097152,rom:0x10000000,sram:0x20000000,timer:'Alarm',clock:1000000,div:1}
const mtChips={
 STM32:{cpu:'cortex-m3',ram:20480,flash:65536,rom:0x08000000,sram:0x20000000,timer:'TIM2',clock:72000000,div:1000},
 RP2040:mtPico,'Pico W':mtPico,
 ESP32:{cpu:'esp32',ram:131072,flash:1048576,rom:0x400d0000,sram:0x3ffb0000,timer:'TIMG0',clock:80000000,div:80}
}
function mtTool(board){
 const t=mtChips[board]
 return !t?'avr':board==='ESP32'?'xtensa-esp32-elf':'arm-none-eabi'
}
function mtSettings(board,v={}){
 const div=v.timerDiv===undefined?mtChips[board].div:v.timerDiv
 const baud=v.baud===undefined?115200:v.baud
 const every=v.every===undefined?1:v.every
 const min=board==='ESP32'?2:1,max=mtChips[board]===mtPico?1:65536
 if(!Number.isInteger(div)||div<min||div>max)throw Error('Timer divisor must be '+min+'–'+max)
 if(![9600,19200,38400,57600,115200,230400].includes(baud)||!Number.isInteger(every)||every<1||every>100)throw Error('Select a baud rate and 1–100 scans per status frame.')
 return {timerDiv:div,baud,every}
}
function mtTiming(config,v){
 const {board,baud,every,timerDiv}=config,t=mtChips[board]
 const ticks=t.clock*v.period/(timerDiv*1000)
 if(!Number.isInteger(ticks)||ticks<1||board==='STM32'&&ticks>65536)throw Error('Timer requires '+fmt(ticks)+' counts. Choose an exact divisor that fits the counter.')
 const frameMs=60000/baud,interval=every*v.period
 if(frameMs>interval)throw Error('Serial overrun · 6 bytes require '+fmt(frameMs)+' ms per '+interval+' ms. Increase baud or scans per frame.')
 return {timer:t.timer,clock:t.clock,divisor:timerDiv,ticks,scanMs:v.period,
  registers:board==='STM32'?'PSC '+(timerDiv-1)+' · ARR '+(ticks-1):'Interval '+ticks+' ticks',
  baud,every,frameMs,interval,utilization:100*frameMs/interval}
}
function mtArguments(r){
 const t=mtChips[r.config.board]
 const flags=t?[...(t.cpu==='esp32'?['-mtext-section-literals']:['-mcpu='+t.cpu,'-mthumb']),
  '-ffreestanding','-nostdlib','-Wl,-n,--build-id=none','-Wl,--defsym=OMEGA_CODE='+t.rom,'-Wl,--defsym=OMEGA_RAM='+t.sram,'-T','analysis.ld']:['-mmcu='+r.mcu]
 return ['-std=c99','-Wall','-Werror','-O'+r.config.opt,...flags,'build.c','-o','build.elf']
}
function mtProgram(code,config,v){
 const t=mtTiming(config,v)
 return code.replace(/#define OMEGA_TICKS [0-9]+UL/,'#define OMEGA_TICKS '+t.ticks+'UL').replace('#include <avr/pgmspace.h>','').replace('static Omega machine;',`static Omega machine;
/* A virtual 8N1 transmitter. Poll omega_frames for a new sample. */
volatile uint8_t omega_packet[6];
volatile uint32_t omega_frames;
static uint8_t omega_phase;
const uint32_t omega_timer_ticks = OMEGA_TICKS;
const uint32_t omega_baud = ${t.baud}u;`).replace('    return result;',`    if (++omega_phase == ${t.every}u) {
        omega_phase = 0;
        omega_packet[0] = machine.state;
        omega_packet[1] = machine.pc;
        omega_packet[2] = machine.cycle;
        omega_packet[3] = sample.input;
        omega_packet[4] = result;
        omega_packet[5] = sample.guard | (sample.stop << 1);
        ++omega_frames;
    }
    return result;`)
}
function mtPackets(r){
 const v=r.config,raw=(pins,x)=>pins.reduce((a,n,i)=>a|((x>>i&1)<<n),0)
 const rows=[['Scenario','Scan','Time ms','State','Stage index','Completed cycles','Input bank','Output bank','Guard + 2 × stop']]
 for(const fault of [0,1,2,3,4,5,6]){
  scTrace(r.v,fault).forEach((f,i)=>{
   if((i+1)%v.every===0)rows.push([scFaults[fault],i+1,f.time,f.state,f.pc,f.cycle,raw(v.pinsIn,f.inputs^v.inputs),raw(v.pinsOut,f.q^v.outputs),f.guard+2*f.stop])
  })
 }
 return csvTable(rows)
}
function mtInspect(r,bytes){
 const t=mtChips[r.config.board],xt=t.cpu==='esp32'
 const bad=detail=>{throw Error('ELF · '+detail)}
 if(!(bytes instanceof Uint8Array)||bytes.length<52||bytes.length>65536)bad('Use a linked test ELF up to 64 KiB.')
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true)
 if(u32(0)!==0x464c457f||bytes[4]!==1||bytes[5]!==1||bytes[6]!==1||u16(16)!==2||u16(18)!==(xt?94:40)||u32(20)!==1)bad('Expected '+t.cpu+' ELF32.')
 const start=u32(28)
 if(u16(42)!==32||u16(44)!==2||start<52||start+64>bytes.length)bad('Expected program and storage headers.')
 let image,ram=0
 for(const k of [start,start+32]){
  const base=u32(k+8),offset=u32(k+4),size=u32(k+16),mem=u32(k+20)
  if(u32(k)!==1||base!==u32(k+12)||!mem)bad('Invalid load segment.')
  if(base===t.rom&&size===mem&&size<=t.flash&&offset>=start+64&&offset+size<=bytes.length&&u32(k+24)===5)image=bytes.slice(offset,offset+size)
  else if(base===t.sram&&!size&&mem<=t.ram&&u32(k+24)===6)ram=mem
  else bad('Wrong memory window or permissions for '+r.config.board)
 }
 const entry=u32(24)
 if(!image||!ram||entry<t.rom||entry>=t.rom+image.length||!xt&&!(entry&1))bad('Invalid program entry or missing memory.')
 if(!new TextDecoder('latin1').decode(image).includes(r.stamp))bad('Build identifier differs. Recompile the current sequence and profile.')
 const flash=image.length,spare=t.flash-r.config.boot-flash,free=t.ram-r.config.stack-ram
 return {key:r.key,mcu:r.mcu,flash,ram,initialized:0,spare,free,crc:ebCRC(image),fit:spare>=0&&free>=0,image}
}
