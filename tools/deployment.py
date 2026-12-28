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
 import hashlib
 click('Firmware deployment')
 p.fill('#dpUnit','Lab-07')
 p.fill('#dpSig','1E950F')
 p.select_option('#dpMode','blank')
 p.click('#dpDemo')
 flash=b'\xff'*32768
 def load(field,data):
  p.set_input_files('#dp'+field,dict(name='test.bin',mimeType='application/octet-stream',buffer=data))
 load('Backup',flash)
 load('Readback',flash)
 p.wait_for_selector('#dpResults h3')
 assert '0x0' in p.inner_text('#dpStatus')
 p.click('#dpSave')
 assert p.evaluate('job.deployment.unit')=='Lab-07'
 if os.environ.get('DEP_SCREEN'):
  p.locator('#toast').wait_for(state='hidden')
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#dpStudio').screenshot(path=os.environ['DEP_SCREEN'])
 with p.expect_download() as archive:p.click('#dpZip')
 if os.environ.get('DEP_ZIP'): archive.value.save_as(os.environ['DEP_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  r=json.loads(z.read('review.json'))
  assert r['differences']>0 and z.read('backup.bin')==flash
  for k,h in r['sha256'].items():assert hashlib.sha256(z.read(k)).hexdigest()==h
  app=z.read('candidate.bin')
 load('Readback',app+flash[len(app):])
 p.get_by_text('Full flash matches',exact=True).wait_for()
 load('Readback',b'bad')
 p.get_by_text('Readback · Expected',exact=False).wait_for()
 assert p.is_disabled('#dpZip')
 p.select_option('#dpMode','restore')
 assert p.is_hidden('#dpCandidate')
 load('Readback',flash)
 p.get_by_text('Full flash matches',exact=True).wait_for()
 p.fill('#dpUnit','Lab-08')
 assert p.is_disabled('#dpZip') and not p.input_value('#dpSig')
 assert not p.input_value('#dpBackup') and not p.input_value('#dpReadback')
 assert not errors
 print('Deployment OK')
