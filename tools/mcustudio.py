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
 import base64,hashlib
 p.evaluate("edit('CNC-002')")
 click('MCU bring-up')
 assert p.is_disabled('#muReadA')
 p.evaluate("""()=>{
 const events=new EventTarget()
 events.postMessage=request=>window.pendingScan=request
 window.chrome.webview=events
 editor()
 }""")
 p.click('#muProbe')
 p.evaluate("window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{request:pendingScan,devices:[{id:'16C0:05DC',problem:0}]}}))")
 assert 'USBasp ID detected' in p.inner_text('#muProbeInfo')
 p.fill('#muUnit','Lab-08')
 flash=b'\xff'*32768
 ee=b'\xff'*1024
 enc=lambda x:base64.b64encode(x).decode()
 def read(slot,data=flash,memory=ee):
  p.click('#muRead'+slot)
  assert p.evaluate("pendingScan.startsWith('mcu:328p:')")
  p.evaluate("snapshot=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{request:pendingScan,snapshot}}))",dict(signature='1E950F',config=[98,217,255,255],flash=enc(data),eeprom=enc(memory)))
  p.wait_for_selector('#muSave'+slot+':enabled')
 read('A')
 with p.expect_download() as backup:p.click('#muSaveA')
 raw=json.loads(backup.value.path().read_text())
 digest=raw.pop('sha256')
 assert hashlib.sha256(json.dumps(raw,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()==digest
 raw['sha256']=digest
 read('B',memory=b'\x00'+ee[1:])
 assert 'EEPROM differs' in p.inner_text('#muStatus')
 assert '0xFF → 0x00' in p.inner_text('#muResults')
 if os.environ.get('MCU_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#muHome').screenshot(path=os.environ['MCU_SCREEN'])
 with p.expect_download() as archive:p.click('#muZip')
 if os.environ.get('MCU_ZIP'):archive.value.save_as(os.environ['MCU_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert z.read('A-flash.bin')==flash and z.read('B-eeprom.bin')[0]==0
 p.select_option('#muMode','update')
 assert p.is_disabled('#muReadB')
 p.set_input_files('#muFile',dict(name='app.hex',mimeType='text/plain',buffer=b':020000000102FB\n:00000001FF\n'))
 read('B',b'\x01\x02'+flash[2:])
 assert 'All compared regions match' in p.inner_text('#muStatus')
 with p.expect_download() as update:p.click('#muZip')
 with zipfile.ZipFile(update.value.path()) as z:
  assert z.read('Application.hex')==b':020000000102FB\n:00000001FF\n'
 p.click('#muRecord')
 assert p.evaluate("job.engineering.mcu.issue===false && !JSON.stringify(job).includes('////////////////////')")
 def load(data):
  with p.expect_file_chooser() as chooser:p.click('#muOpenA')
  chooser.value.set_files(dict(name='A.json',mimeType='application/json',buffer=json.dumps(data).encode()))
 load({**raw,'config':[1,2,3,4]})
 p.get_by_text('Backup checksum differs',exact=False).wait_for()
 assert p.is_disabled('#muZip')
 load(raw)
 p.wait_for_selector('#muSaveA:enabled')
 p.fill('#muUnit','Lab-09')
 assert p.is_disabled('#muSaveA')
 load(raw)
 p.get_by_text('Backup format, board or unit ID differs.',exact=True).wait_for()
 click('Engineering workspace')
 p.click('[data-phase="3"]')
 assert 'Lab-08' in p.inner_text('#pfList')
 assert not errors,errors
 print('MCU backup and verification passed')
