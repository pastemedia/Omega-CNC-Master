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
 import json,zipfile
 p.evaluate("edit('PKG-007')")
 click('Automation studio')
 assert p.input_value('#auPreset')=='1'
 assert '9 / 9' in p.inner_text('#auStatus')
 p.fill('#aulimit','2')
 assert 'Review required' in p.inner_text('#auStatus')
 p.fill('#aulimit','8')
 p.fill('#aubatch','0')
 assert p.is_disabled('#auCopy') and p.is_disabled('#auZip')
 p.fill('#aubatch','4')
 p.click('#auPlay')
 p.get_by_text('Pause',exact=True).first.click()
 p.locator('#auTests button').nth(8).click()
 assert p.input_value('#auCase')=='8'
 assert 'A2' in p.inner_text('#auStatus')
 p.select_option('#auCase','4')
 assert 'A2' in p.inner_text('#auStatus') and 'Stroke fault' in p.inner_text('#auBits')
 p.select_option('#auCase','0')
 if os.environ.get('AUTO_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#auHome').screenshot(path=os.environ['AUTO_SCREEN'])
 with p.expect_download() as archive:p.click('#auZip')
 if os.environ.get('AUTO_ZIP'):archive.value.save_as(os.environ['AUTO_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert len(json.loads(z.read('Station.json'))['rungs'])==13
  assert z.read('Fault tests.csv').count(b'true')==9
  assert b'SimQ1' in z.read('Virtual.st')
 p.click('#auCopy')
 assert p.input_value('#auSource')=='project'
 click('Save project')
 p.click('#auEdit')
 assert p.locator('#plcLogic .plcNet').count()==13
 p.evaluate("job.rungs.find(r=>r.out==='Q0').branches=[['I0']]")
 click('Automation studio')
 assert 'Review required' in p.inner_text('#auStatus')
 click('Engineering workspace')
 p.click('[data-phase="4"]')
 assert 'Automation studio' in p.inner_text('#pfList')
 assert not errors,errors
 print('Automation studio passed')
