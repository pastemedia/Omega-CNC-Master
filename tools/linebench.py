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
 from pathlib import Path
 import json,zipfile
 p.on('dialog',lambda d:d.accept())
 p.evaluate("()=>{const q=setupMachineProject(wizardSeed('PKG-036')).p;edit(q.id,'',q)}")
 click('Build manager')
 p.click('#bldLine')
 assert 'Complete' in p.inner_text('#lbResult')
 assert p.locator("#lbView").bounding_box()["width"]>580
 p.click('#lbPlay')
 p.locator("#lbLive").filter(has_text="Complete").wait_for()
 p.click('#lbStart')
 p.click('#lbStep')
 p.select_option('#lbFault','1')
 assert p.input_value('#lbAt')=='2'
 assert 'Guard' in p.inner_text('#lbResult')
 p.select_option('#lbFault','0')
 p.fill('#lblimit','230')
 assert 'X travel exceeded' in p.inner_text('#lbResult')
 p.fill('#lblimit','280')
 p.select_option('#lbPin2','1')
 assert p.is_disabled('#lbZip')
 p.select_option('#lbPin2','2')
 p.locator('#lbSeek').fill('30')
 if os.environ.get('LINE_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1120})
  p.locator('dialog').screenshot(path=os.environ['LINE_SCREEN'])
 with p.expect_download() as download:p.click('#lbZip')
 with zipfile.ZipFile(download.value.path()) as z:
  assert not z.testzip()
  assert json.loads(z.read('Study.json'))['model']['limit']==280
  assert z.read('Checks.csv').count(b'Expected')==10
  assert b'Complete' in z.read('Report.txt')
  assert len(z.read('Trace.csv').splitlines())>60
 if os.environ.get('LINE_ZIP'):download.value.save_as(os.environ['LINE_ZIP'])
 p.click('#lbSave')
 p.click('#lbUse')
 p.click('#bldLine')
 p.select_option('#lbSource','draft')
 assert 'Complete' in p.inner_text('#lbResult')
 p.locator('dialog').get_by_text('Close',exact=True).click()
 p.click('#bldApply')
 click('Save project')
 p.reload()
 assert p.evaluate("saved[0].p.lineBench.limit===280 && saved[0].p.sequenceCore.steps[0].name==='Feed sheet'")
 assert not errors,errors
 print('Sheet line commissioning passed')
