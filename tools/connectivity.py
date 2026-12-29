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
 click('Programmer hub')
 assert p.is_disabled('#usScan')
 p.click('#usExample')
 assert 'Driver missing' in p.inner_text('#usTable')
 assert 'Invalid signature' in p.inner_text('#usAdvice')
 p.evaluate("""()=>{
 const events=new EventTarget()
 events.postMessage=request=>window.pendingScan=request
 window.chrome.webview=events
 editor()
 }""")
 def reply(devices):
  p.evaluate("devices=>window.chrome.webview.dispatchEvent(new MessageEvent('message',{data:{request:pendingScan,devices}}))",devices)
 p.click('#usScan')
 reply([])
 p.click('#usBase')
 p.click('#usScan')
 probe=dict(id='16C0:05DC',problem=0,serial='secret-instance')
 reply([probe,dict(id='10C4:EA60',problem=28)])
 assert '+1' in p.inner_text('#usTable')
 p.fill('#usLog','avrdude: Device signature = 0x1E9801\navrdude: verification error')
 assert 'differs' in p.inner_text('#usAdvice')
 if os.environ.get('USB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#usbHub').screenshot(path=os.environ['USB_SCREEN'])
 with p.expect_download() as archive:p.click('#usExport')
 data=archive.value.path().read_text()
 assert 'secret-instance' not in data and 'avrdude:' not in data
 assert len(json.loads(data)['findings'])==2
 with p.expect_file_chooser() as chooser:p.click('#usLoad')
 chooser.value.set_files(dict(name='snapshot.json',mimeType='application/json',buffer=data.encode()))
 p.get_by_text('Imported inventory only',exact=False).wait_for()
 assert not p.input_value('#usLog') and p.is_disabled('#usBase')
 other=json.loads(data)
 other['current']=[probe]
 with p.expect_file_chooser() as chooser:p.click('#usCompare')
 chooser.value.set_files(dict(name='next.json',mimeType='application/json',buffer=json.dumps(other).encode()))
 p.get_by_text('Absent',exact=True).wait_for()
 assert '-1' in p.inner_text('#usTable')
 p.click('#usScan')
 reply(None)
 assert 'unavailable' in p.inner_text('#usState') and not p.inner_text('#usTable')
 assert p.is_disabled('#usExport')
 assert not errors,errors
 print('USB review passed')
