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
 click('Controller I/O')
 def status():return p.inner_text('#pbStatus')
 def field(k):return p.locator('[data-pb="0-'+k+'"]')
 assert '6 reading pairs pending' in status(),(status(),p.inner_text('#pbError'))
 with p.expect_download() as csv:p.click('#pbTemplate')
 readings=csv.value.path().read_text()
 field('pin').select_option('D2')
 assert 'Reserved' in p.inner_text('#pbResult0')
 p.click('#pbLoad')
 field('adapter').select_option('3')
 assert 'Source withheld' in status()
 with p.expect_download() as archive:p.click('#pbZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert 'pin_plan.h' not in z.namelist()
 p.click('#pbLoad')
 content='\n'.join([readings.splitlines()[0]]+[x[:-1]+'0,5' for x in readings.splitlines()[1:]])
 with p.expect_file_chooser() as picker:p.click('#pbRead')
 picker.value.set_files(dict(name='Readings.csv',mimeType='text/csv',buffer=content.encode()))
 p.get_by_text('0 reading pairs pending',exact=False).first.wait_for()
 field('low').select_option('1')
 assert field('idle').input_value()=='' and '1 reading pairs pending' in status()
 field('idle').fill('5')
 field('active').fill('24')
 assert 'overvoltage' in p.inner_text('#pbResult0')
 field('active').fill('0')
 assert 'No mapping conflicts' in status()
 if os.environ.get('PB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#pbHome').screenshot(path=os.environ['PB_SCREEN'])
 with p.expect_download() as archive:p.click('#pbZip')
 if os.environ.get('PB_ZIP'):archive.value.save_as(os.environ['PB_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'omega_inputs' in z.read('pin_plan.h')
  assert b'omega_scan' in z.read('controller.c')
  data=z.read('Schedule.json')
 p.click('#pbClear')
 assert '6 reading pairs pending' in status()
 with p.expect_file_chooser() as picker:p.click('#pbImport')
 picker.value.set_files(dict(name='Schedule.json',mimeType='application/json',buffer=data))
 p.get_by_text('0 reading pairs pending',exact=False).first.wait_for()
 p.click('#pbApply')
 assert p.evaluate('job.pinBridge')==json.loads(data)['plan']
 click('Save project')
 assert not errors,errors
 print('Controller I/O checks passed')
