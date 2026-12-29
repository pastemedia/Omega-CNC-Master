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
 import json,zipfile,base64
 p.evaluate("edit('CNC-002')")
 click('Build manager')
 p.click('#bldWatch')
 assert p.is_disabled('#hwRead') and p.is_disabled('#hwScan')
 p.locator('dialog').get_by_text('Close',exact=True).click()
 p.evaluate("""()=>{
 const events=new EventTarget()
 window.requests=[]
 window.devices=[{id:'16C0:05DC',problem:0}]
 window.live='5.01,16'
 window.showOpenFilePicker=async()=>[{getFile:async()=>new File(['utc,unit,volts,clock_MHz'+String.fromCharCode(10)+new Date().toISOString()+',DEMO-96,'+window.live],'simulated.csv')}]
 events.postMessage=request=>{
  requests.push(request)
  if(request.startsWith('usb-list:'))setTimeout(()=>events.dispatchEvent(new MessageEvent('message',{data:{request,devices}})),5)
 }
 window.chrome.webview=events
 }""")
 p.click('#bldWatch')
 p.locator('#hwDevices').filter(has_text='USBasp').wait_for()
 p.fill('#hwUnit','DEMO-96')
 for k,v in dict(voltsMin=4.9,voltsMax=5.1,clockMin=15.9,clockMax=16.1).items():p.fill('#hw'+k,str(v))
 for i in range(4):p.check('#hwCheck'+str(i))
 p.click('#hwWatch')
 p.locator('#hwStats').filter(has_text='5.01').wait_for()
 p.evaluate("window.live='5.3,16'")
 p.locator('#hwIssues').filter(has_text='outside').wait_for()
 assert p.is_disabled('#hwRead')
 p.evaluate("window.live='5.01,16'")
 p.locator('#hwStats tr:nth-child(2) td:nth-child(3)').filter(has_text='5.01').wait_for()
 assert p.is_disabled('#hwRead')
 p.click('#hwWatch')
 p.wait_for_selector('#hwRead:enabled')
 enc=lambda data:base64.b64encode(data).decode()
 def read(changed=False):
  p.click('#hwRead')
  req=p.evaluate('requests.at(-1)')
  assert req.startswith('mcu:328p:')
  snapshot=dict(signature='1E950F',config=[255,217,255,255],flash=enc(b'\xff'*32768),eeprom=enc((b'X' if changed else b'\xff')+b'\xff'*1023))
  p.evaluate("data=>chrome.webview.dispatchEvent(new MessageEvent('message',{data}))",dict(request=req,snapshot=snapshot))
  p.wait_for_selector('#hwRead:enabled')
 read()
 read(True)
 p.locator('#hwIssues').filter(has_text='EEPROM differs').wait_for()
 read()
 read()
 p.locator('#hwStatus').filter(has_text='Checks matched').wait_for()
 p.select_option('#hwBank','eeprom')
 p.fill('#hwOffset','1023')
 assert '0x3FF' in p.inner_text('#hwHex')
 p.fill('#hwOffset','0')
 if os.environ.get('WATCH_SCREEN'):
  p.set_viewport_size({'width':1450,'height':1450})
  p.locator('dialog').screenshot(path=os.environ['WATCH_SCREEN'])
 with p.expect_download() as dl:p.click('#hwZip')
 with zipfile.ZipFile(dl.value.path()) as z:
  assert not z.testzip()
  assert b'1E950F' in z.read('Captures.csv')
  assert b'5.01' in z.read('Readings.csv')
  assert b'USBasp' in z.read('Inventory.csv')
  assert all(b'/'*100 not in z.read(n) for n in z.namelist())
 p.evaluate("devices=[]")
 p.click('#hwScan')
 p.locator('#hwDevices').filter(has_text='No recognized').wait_for()
 assert p.is_disabled('#hwRead') and p.is_disabled('#hwSave')
 assert not p.is_checked('#hwCheck0') and not p.inner_text('#hwHex')
 p.locator('dialog').get_by_text('Close',exact=True).click()
 n=p.evaluate('requests.length')
 p.wait_for_timeout(3300)
 assert p.evaluate("requests.length===%d && requests.every(x=>/^(usb-list:|mcu:328p:)/.test(x))"%n)
 assert not errors,errors
 print('Hardware monitor passed with simulated devices')
