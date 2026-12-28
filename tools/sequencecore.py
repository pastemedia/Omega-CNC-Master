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
 click('Sequence firmware')
 assert '25 / 25' in p.locator('#scReport').inner_text(),p.locator('#scError').inner_text()
 p.get_by_label('Divisor',exact=True).fill('3')
 assert p.locator('#scApply').is_disabled()
 p.get_by_label('Divisor',exact=True).fill('64')
 click('+ Stage')
 p.get_by_label('Stage name',exact=True).fill('Register <sensor>')
 click('Move up')
 assert '31 / 31' in p.locator('#scReport').inner_text()
 click('Remove')
 p.locator('#scFault').select_option(label='Guard open')
 click('Run to end')
 assert 'Guard' in p.locator('#scFrame').inner_text() and 'Off' in p.locator('#scFrame').inner_text()
 p.locator('#scFault').select_option(label='Normal')
 click('Next transition')
 assert 'Active' in p.locator('#scFrame').inner_text()
 click('Apply sequence')
 click('Save project')
 if os.environ.get('SEQ_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1550})
  p.wait_for_timeout(4000)
  p.locator('#scCursor').fill('14')
  p.locator('.scGrid').screenshot(path=os.environ['SEQ_SCREEN'])
 with p.expect_download() as z:click('C project ZIP')
 with zipfile.ZipFile(z.value.path()) as files:
  assert not files.testzip()
  assert len(json.loads(files.read('Diagnostics.json')))==25
  assert b'omega_scan' in files.read('controller.c')
  seq=files.read('Sequence.json')
 click('+ Stage')
 p.on('dialog',lambda d:d.accept())
 with p.expect_file_chooser() as chooser:click('Import sequence')
 chooser.value.set_files({'name':'Sequence.json','mimeType':'application/json','buffer':seq})
 p.locator('#scReport').get_by_text('25 / 25 virtual checks passed').wait_for()
 p.reload()
 assert p.evaluate('saved[0].p.sequenceCore.steps.length')==4
 assert not errors,errors
 print('Sequence firmware regression passed')
