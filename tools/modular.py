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
 p.click('#bldModules')
 assert '13 / 13' in p.inner_text('#amStatus')
 cards=p.locator('#amList button')
 p.locator('#amLibrary [data-type="print"]').drag_to(cards.nth(1))
 assert cards.count()==4
 assert p.input_value('#amname')=='Print carriage'
 cards.nth(1).drag_to(cards.nth(2))
 assert 'Print carriage' in cards.nth(2).inner_text()
 p.click('#amUp')
 p.select_option('#aminput','0')
 assert p.is_disabled('#amStage') and p.is_disabled('#amZip')
 p.click('#amMap')
 p.fill('#amlimit','90')
 assert p.is_disabled('#amStage') and 'Overtravel' in p.inner_text('#amStatus')
 p.fill('#amlimit','140')
 p.select_option('#amFault','3')
 p.click('#amEnd')
 assert 'Short stroke' in p.inner_text('#amLive')
 p.select_option('#amFault','0')
 p.locator('#amSeek').fill('35')
 assert 'Print carriage' in p.inner_text('#amLive')
 p.locator('#amHome summary').click()
 if os.environ.get('MODULE_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1100})
  p.locator('dialog').screenshot(path=os.environ['MODULE_SCREEN'])
 with p.expect_download() as download:p.click('#amZip')
 with zipfile.ZipFile(download.value.path()) as z:
  assert not z.testzip()
  assert len(z.read('Checks.csv').splitlines())==18
  assert b'Servo drive' in z.read('Virtual wiring.svg')
  assert b'Print carriage' in z.read('Signals.csv')
  assert b'OMEGA_COUNT 4u' in z.read('Sequence.c')
  assert b'Photoeye' in z.read('Components.csv')
  import subprocess,tempfile
  with tempfile.TemporaryDirectory() as directory:
   for name in ['Sequence.c','Verify.c','Vectors.txt']:z.extract(name,directory)
   subprocess.run(['gcc','-std=c99','-Wall','-Werror','Verify.c','-o','verify'],cwd=directory,check=True)
   subprocess.run(['./verify'],cwd=directory,input=z.read('Vectors.txt'),check=True)
 if os.environ.get('MODULE_ZIP'):download.value.save_as(os.environ['MODULE_ZIP'])
 p.click('#amSave')
 p.click('#amStage')
 p.click('#bldApply')
 click('Save project')
 p.reload()
 assert p.evaluate("saved[0].p.assembly[1].type==='print' && saved[0].p.sequenceCore.steps[1].hold===400")
 assert not errors,errors
 print('Modular builder passed')
