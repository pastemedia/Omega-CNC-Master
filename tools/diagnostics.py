import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('OMEGA_CHROME','/usr/bin/chromium'))
 p=b.new_page(viewport={'width':1400,'height':920})
 errors=[]
 def error(e):
  errors.append(str(e));print('ERR',e)
 p.on('pageerror',error)
 p.on('console',lambda x:print(x.text[:160]) if x.type=='error' else None)
 p.set_default_timeout(20000)
 p.route('http://localhost/**',lambda r:r.fulfill(path='Omega.html',content_type='text/html'))
 p.goto('http://localhost/',timeout=90000)
 print(p.locator('body').inner_text()[:100])
 def click(label):
  button=p.get_by_text(label,exact=True).first
  button.evaluate("b=>b.scrollIntoView({block:'center'})")
  button.click()
 p.locator('.card').nth(1).click()
 import json,zipfile
 import hashlib,struct
 p.evaluate("edit('CNC-002');job.board='STM32';editor()")
 click('Firmware diagnostics')
 p.evaluate("""()=>{
 const events=new EventTarget()
 events.postMessage=request=>events.dispatchEvent(new MessageEvent('message',{data:{request,devices:[{id:'1366:0101',problem:28}]}}))
 window.chrome.webview=events
 editor()
 }""")
 p.click('#dgProbe')
 assert 'J-Link' in p.inner_text('#dgProbes') and 'Driver missing' in p.inner_text('#dgProbes')
 p.evaluate('window.chrome.webview=undefined;editor()')
 def load(field,content,name='data.bin'):
  p.set_input_files('#dg'+field,dict(name=name,mimeType='application/octet-stream',buffer=bytes(content)))
 def status(text):
  p.locator('#dgStatus').filter(has_text=text).wait_for()
 def digest(data):return hashlib.sha256(data).digest()
 stm=bytearray(2048)
 struct.pack_into('<II',stm,0,0x20005000,0x08000101)
 load('Image',stm)
 status('Structure checked')
 load('Dump',stm)
 status('full raw flash')
 assert p.is_disabled('#dgSave')
 full=stm+bytearray([255])*(65536-len(stm))
 full[1025]=15
 load('Dump',full)
 status('0x8000401')
 assert p.locator('.dgBad').count()==2
 p.fill('#dgAddress','0x9000000')
 p.click('#dgGo')
 assert 'Choose an address' in p.inner_text('#dgBytes')
 p.fill('#dgAddress','0x8000401')
 p.click('#dgGo')
 assert p.locator('.dgBad').all_inner_texts()==['00','0F']
 if os.environ.get('DIAG_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#dgHome').screenshot(path=os.environ['DIAG_SCREEN'])
 with p.expect_download() as export:p.click('#dgZip')
 if os.environ.get('DIAG_ZIP'):export.value.save_as(os.environ['DIAG_ZIP'])
 with zipfile.ZipFile(export.value.path()) as z:
  r=json.loads(z.read('Diagnostics.json'))
  assert r['sourceSHA256']==digest(stm).hex() and r['dumpSHA256']==digest(full).hex()
  assert r['differences']==1 and r['regions'][0]['observed']==15
  assert b'0x8000401' in z.read('Differences.csv')
 p.click('#dgSave')
 assert p.evaluate('job.engineering.flash.issue')
 stm[4]=0
 load('Image',stm)
 status('Thumb')
 assert p.is_disabled('#dgSave') and p.is_disabled('#dgZip')
 p.select_option('#dgBoard','ESP32')
 assert not p.input_value('#dgDump')
 p.fill('#dgOffset','0x10000')
 esp=bytearray(48)
 esp[:4]=bytes([233,1,2,32])
 esp[23]=1
 struct.pack_into('<I',esp,4,0x40080000)
 struct.pack_into('<II',esp,24,0x40080000,8)
 esp[32:40]=bytes(range(8))
 esp[-1]=239
 app=esp+digest(esp)
 load('Image',app)
 status('Structure checked')
 dump=bytearray(4194304)
 dump[65536:65536+len(app)]=app
 load('Dump',dump)
 status('Image range matches')
 assert p.is_disabled('#dgSave')
 p.fill('#dgOffset','1')
 status('4 KiB')
 p.fill('#dgOffset','65536')
 status('Structure checked')
 assert p.input_value('#dgAddress')=='0x10000'
 app[-1]^=1
 load('Image',app)
 status('digest differs')
 app[34]^=1
 load('Image',app)
 status('checksum mismatch')
 app[12]=9
 load('Image',app)
 status('Chip ID differs')
 def uf2(n,data):
  b=bytearray(512)
  struct.pack_into('<8I',b,0,0x0a324655,0x9e5d5157,0x2000,0x10000000+256*n,256,n,2,0xe48bff56)
  b[32:288]=data
  struct.pack_into('<I',b,508,0x0ab16f30)
  return b
 boot=bytearray(range(256))
 crc=0xffffffff
 for x in boot[:252]:
  crc^=x<<24
  for _ in range(8):crc=((crc<<1)^(0x04c11db7 if crc>>31 else 0))&0xffffffff
 struct.pack_into('<I',boot,252,crc)
 vectors=bytearray(256)
 struct.pack_into('<II',vectors,0,0x20042000,0x10000181)
 for board in ['RP2040','Pico W']:
  p.select_option('#dgBoard',board)
  load('Image',uf2(1,vectors)+uf2(0,boot),'test.uf2')
  status('Structure checked')
  load('Dump',boot+vectors+bytearray(2097152-512))
  status('Image range matches')
 boot[40]^=1
 load('Image',uf2(0,boot)+uf2(1,vectors),'bad.uf2')
 status('Boot2 CRC mismatch')
 assert not errors,errors
 print('Firmware diagnostics passed')
