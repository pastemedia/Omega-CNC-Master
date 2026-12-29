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
 p.evaluate("edit('CNC-002')")
 import hashlib
 click('Deployment rehearsal')
 def status():return p.inner_text('#frStatus')
 def attach(key,data):
  with p.expect_file_chooser() as picker:p.click('#frPick'+key)
  picker.value.set_files(dict(name=key+'.bin',mimeType='application/octet-stream',buffer=data))
  p.locator('#frName'+key).get_by_text(key+'.bin',exact=False).wait_for()
 p.click('#frDemo')
 assert 'match' in status() and p.is_disabled('#frBackup') and p.is_disabled('#frSave'),status()
 p.select_option('#frCase','4')
 p.click('#frDemo')
 assert '0x7FFF' in p.inner_text('#frDiff')
 if os.environ.get('FR_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#frHome').screenshot(path=os.environ['FR_SCREEN'])
 with p.expect_download() as archive:p.click('#frReport')
 if os.environ.get('FR_ZIP'):archive.value.save_as(os.environ['FR_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'0x7FFF' in z.read('Differences.csv')
  assert json.loads(z.read('Plan.json'))['example']
 p.click('#frReset')
 p.fill('#frunit','BENCH01')
 p.fill('#fridentity','1E950F')
 p.fill('#frvolts','5')
 p.fill('#frclock','16')
 p.select_option('#frmode','Fresh')
 p.select_option('#frreserve','0')
 original=b'\xff'*32768
 app=b'\x00\x01'*32
 attach('before',original)
 attach('again',app+original[len(app):])
 assert p.is_disabled('#frBackup')
 p.click('#frDropagain')
 attach('again',original)
 assert not p.is_disabled('#frBackup'),status()
 with p.expect_download() as backup:p.click('#frBackup')
 with zipfile.ZipFile(backup.value.path()) as z:
  assert z.read('Original.bin')==original
  assert z.read('SHA256SUMS.txt').decode().startswith(hashlib.sha256(original).hexdigest())
 attach('app',app)
 attach('after',app+original[len(app):])
 attach('restored',original)
 assert 'regions match' in status(),status()
 p.click('#frSave')
 assert p.evaluate('job.rehearsal.unit')=='BENCH01'
 assert 'before' not in p.evaluate('job.rehearsal')
 click('Save project')
 assert not errors,errors
 print('Deployment rehearsal passed')
