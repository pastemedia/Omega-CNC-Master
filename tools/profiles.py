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
 p.on('dialog',lambda d:d.accept())
 click('Machine profiles')
 assert p.locator('#indMachine option').count()==226
 assert p.locator('#indTable button').count()==7
 if os.environ.get('IND_SCREEN'):p.locator('dialog').screenshot(path=os.environ['IND_SCREEN'])
 p.fill('#indSearch','gatefold')
 assert p.locator('#indMachine option').count()==2
 p.select_option('#indMachine','BND-031')
 p.fill('#indSearch','')
 p.select_option('#indMachine','PKG-036')
 p.select_option('#indDriver','A4988')
 p.fill('#indSupply','40')
 assert p.is_disabled('#indStart') and '35' in p.inner_text('#indStatus')
 p.select_option('#indDriver','DRV8825')
 p.click('[data-board="RP2040"]')
 p.fill('#indName','Folding carton')
 p.click('#indSave')
 p.click('#indSave')
 assert 'already saved' in p.inner_text('#indStatus')
 p.reload()
 click('Machine profiles')
 p.select_option('#indSaved','Folding carton')
 assert p.input_value('#indSupply')=='40'
 assert p.locator('#indTable [aria-pressed=true]').inner_text()=='RP2040'
 with p.expect_download() as download:p.click('#indExport')
 p.click('#indDelete')
 assert p.locator('#indSaved option').count()==1
 with p.expect_file_chooser() as picker:p.click('#indImport')
 picker.value.set_files(download.value.path())
 p.wait_for_function("document.querySelector('#indSaved').value==='Folding carton'")
 with p.expect_download() as archive:p.click('#indZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert json.loads(z.read('Preset.json'))['spec']==json.loads(z.read('Machine.ocnc'))['project']['wizardSpec']
  assert 'RP2040' in z.read('Controller comparison.csv').decode()
 p.select_option('#indMachine','PKG-036')
 if os.environ.get('IND_ZIP'):
  with p.expect_download() as sample:p.click('#indZip')
  sample.value.save_as(os.environ['IND_ZIP'])
 p.click('#indStart')
 for i in range(5):p.click('#swNext')
 p.locator('#uwHome').wait_for()
 p.click('#uwHome button:has-text("Machine profiles")')
 assert p.input_value('#indMachine')=='PKG-036'
 assert not errors,errors
 print('Machine profiles OK')
