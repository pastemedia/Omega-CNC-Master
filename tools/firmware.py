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
 import zipfile,json
 click('Firmware studio')
 p.locator('#fwRun').click()
 assert 'PULSE' in p.inner_text('#fwState')
 assert 'LATCHED' in p.inner_text('#fwTrace')
 p.locator('#fwName').fill('Baseline')
 p.locator('#fwKeep').click()
 p.locator('#fwAdd').click()
 assert p.locator('.fwLine').count()==8
 p.on('dialog',lambda d:d.accept())
 p.locator('#fwRestore').click()
 assert p.locator('.fwLine').count()==7
 p.locator('#fwTargets input').nth(1).check()
 with p.expect_download() as z:p.locator('#fwZip').click()
 with zipfile.ZipFile(z.value.path()) as f:
  assert not f.testzip()
  assert len([k for k in f.namelist() if k.endswith('main.cpp')])==2
  data=f.read('Script.json')
 p.locator('#fwFile').set_input_files({'name':'Script.json','mimeType':'application/json','buffer':data})
 p.locator('#fwApply').click()
 assert p.evaluate('job.fwScript.history.length===1 && job.fwScript.targets.length===2')
 hx=b':020000000102FB\r\n:00000001FF\r\n'
 for field in p.locator('#fwImages input[type=file]').all():
  field.set_input_files({'name':'copy.hex','mimeType':'text/plain','buffer':hx})
 p.locator('#fwImages').filter(has_text='Identical payload').wait_for()
 with p.expect_download() as backup:p.locator('#fwImages button').click()
 with zipfile.ZipFile(backup.value.path()) as f:
  assert f.read('Original.hex')==hx
 assert not errors
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
