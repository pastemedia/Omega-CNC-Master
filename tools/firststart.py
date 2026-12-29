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
 click('Fresh chip')
 assert 'DIP-28' in p.inner_text('#fcTitle'),p.inner_text('#fcAlert')
 from playwright.sync_api import expect
 p.set_viewport_size({'width':1500,'height':1240})
 p.click('#fcStart')
 p.fill('#fsunit','Bench-01')
 p.fill('#fsidentity','1E 95 0F')
 assert 'Nano Classic' in p.inner_text('#fsIdentity')
 p.fill('#fsbuild','Training example')
 p.select_option('#fsreserve','512')
 p.fill('#fspeak','90')
 for k in ['reset','heartbeat','isolated']:p.select_option('#fs'+k,'1')
 original=bytes([255])*32768
 app=bytes(range(64))
 loader=bytes([90])*512
 after=app+original[len(app):-512]+loader
 def attach(k,data):
  p.set_input_files('#fsFile'+k,dict(name=k+'.bin',mimeType='application/octet-stream',buffer=data))
  expect(p.locator('#fsStatus')).not_to_contain_text('Reading local')
 for k,data in [('before',original),('again',original),('loader',loader),('app',app),('after',after),('restored',original)]:attach(k,data)
 expect(p.locator('#fsChecks')).not_to_contain_text('Pending')
 assert p.inner_text('#fsChecks').count('Match')==4
 attach('after',after[:-1]+b'X')
 expect(p.locator('#fsChecks')).to_contain_text('Mismatch')
 assert '0x7FFF' in p.inner_text('#fsStatus')
 if os.environ.get('FIRST_SCREEN'):p.locator('dialog').screenshot(path=os.environ['FIRST_SCREEN'])
 with p.expect_download() as archive:p.click('#fsExport')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert not z.testzip()
  assert b'Mismatch' in z.read('Memory/Checks.csv')
  assert json.loads(z.read('First start.json'))['observations']['unit']=='Bench-01'
  assert b'Mismatch' in z.read('Startup review.csv')
  assert '0x7FFF' in json.loads(z.read('First start.json'))['message']
  assert not any(s.endswith('.bin') for s in z.namelist())
 if os.environ.get('FIRST_ZIP'):archive.value.save_as(os.environ['FIRST_ZIP'])
 p.click('#fsApply')
 click('Save project')
 p.click('#fcStart')
 assert p.input_value('#fsunit')=='Bench-01'
 assert 'Pending' in p.inner_text('#fsChecks')
 attach('before',original)
 p.fill('#fsunit','Bench-02')
 assert p.input_value('#fspeak')=='' and p.input_value('#fsFilebefore')==''
 p.keyboard.press('Escape')
 p.reload()
 assert p.evaluate("saved[0].p.fresh.start.unit")=='Bench-01'
 assert not errors,errors
 print('First start passed')
