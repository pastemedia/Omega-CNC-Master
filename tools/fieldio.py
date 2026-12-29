import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('OMEGA_CHROME','/usr/bin/chromium'))
 p=b.new_page(has_touch=True,viewport={'width':1400,'height':920})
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
 click('Machine I/O')
 def select(i):p.locator('#fioCanvas button').nth(i).click()
 def signal(i):return p.locator('[data-fio-input="%s"]'%i)
 assert p.is_enabled('#fioApply'),p.inner_text('#fioSummary')
 select(1)
 p.select_option('#fioChannel','0')
 assert 'already assigned' in p.inner_text('#fioSummary') and p.is_disabled('#fioStep')
 p.select_option('#fioChannel','1')
 p.select_option('#fioModule',index=1)
 assert 'Use DI' in p.inner_text('#fioSummary')
 p.click('#fioMatch')
 p.fill('#fioCapacity','100')
 assert 'exceeds' in p.inner_text('#fioSummary')
 p.fill('#fioCapacity','1000')
 p.click('#fioAdd')
 p.fill('#fioLabel','Photo eye')
 assert 'Photo eye' in p.inner_text('#fioCanvas')
 p.click('#fioRemove')
 select(4)
 p.select_option('#fioAxis','X')
 signal(0).check()
 signal(1).check()
 p.click('#fioFive')
 assert '5.0 V' in p.inner_text('#fioCanvas')
 p.select_option('#fioFault','4')
 p.click('#fioStep')
 assert 'OPEN' in p.inner_text('#fioCanvas')
 if os.environ.get('FIO_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#fioHome').screenshot(path=os.environ['FIO_SCREEN'])
 signal(3).press('End')
 p.click('#fioStep')
 assert 'inhibited' in p.inner_text('#fioState') and p.is_disabled('#fioAck')
 signal(3).press('Home')
 p.click('#fioStep')
 p.click('#fioAck')
 assert 'No latched alarms' in p.inner_text('#fioState')
 with p.expect_download() as archive:p.click('#fioZip')
 if os.environ.get('FIO_ZIP'):archive.value.save_as(os.environ['FIO_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  import xml.etree.ElementTree as ET
  ET.fromstring(z.read('Terminals.svg'))
  data=z.read('Field-map.json')
  assert b'OPEN' in z.read('Test.csv') and len(z.read('Test.csv').splitlines())==10
  assert b'X3.1' in z.read('Channels.csv')
 p.click('#fioApply')
 click('Save project')
 assert p.evaluate('job.fieldIO.rows.length')==7
 p.click('#fioAdd')
 with p.expect_file_chooser() as picker:p.click('#fioImport')
 picker.value.set_files(dict(name='Field-map.json',mimeType='application/json',buffer=data))
 p.locator('#fioCanvas button').nth(7).wait_for(state='detached')
 assert p.locator('#fioCanvas button').count()==7
 assert p.evaluate('job.fieldIO.rows[4].axis')=='X'
 p.evaluate('Object.assign(job,feedDemo())')
 p.click('#fioGenerate')
 assert p.input_value('#fioSource')=='project' and p.locator('#fioCanvas button').count()==8
 assert not errors,errors
 print('Machine I/O passed')
