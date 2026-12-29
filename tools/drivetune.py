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
 click('Motion drives')
 def field(k):return p.locator('[data-dvt="'+k+'"]')
 assert '320' in p.inner_text('#dvtMetrics')
 p.select_option('#dvtKind','Pulse servo')
 assert not field('micro').is_visible()
 p.select_option('#dvtMechanism','Belt')
 field('ratio').fill('2')
 field('lag').fill('150')
 field('distance').fill('80')
 assert '200' in p.inner_text('#dvtMetrics')
 assert '75%' in p.inner_text('#dvtTrials')
 assert 'Following error' in p.inner_text('#dvtStatus')
 if os.environ.get('DRIVE_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#dvtHome').screenshot(path=os.environ['DRIVE_SCREEN'])
 p.select_option('#dvtFault','0')
 p.press('#dvtSeek','End')
 assert 'frozen' in p.inner_text('#dvtStatus') and '80' in p.inner_text('#dvtPositions')
 p.click('#dvtPlay')
 p.get_by_text('Pause',exact=True).first.wait_for()
 p.click('#dvtPlay')
 p.select_option('#dvtFault','-1')
 field('eff').fill('0')
 assert p.is_disabled('#dvtApply')
 field('eff').fill('90')
 field('torque').fill('0.001')
 assert 'torque exceeds' in p.inner_text('#dvtStatus')
 field('torque').fill('1')
 field('lag').fill('2')
 click('Axis Y')
 field('micro').fill('16')
 with p.expect_download() as archive:p.click('#dvtZip')
 if os.environ.get('DRIVE_ZIP'):archive.value.save_as(os.environ['DRIVE_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  data=z.read('Drives.json')
  assert len(z.read('Move.csv').splitlines())==604
  assert b'200' in z.read('Sizing.csv')
  assert len(z.read('Comparison.csv').splitlines())==10
 p.click('#dvtApply')
 click('Save project')
 assert p.input_value('#dvtKind')=='Pulse servo'
 assert p.evaluate('job.driveStudy.rows[1].micro')==16
 p.click('#dvtReload')
 with p.expect_file_chooser() as picker:p.click('#dvtImport')
 picker.value.set_files(dict(name='Drives.json',mimeType='application/json',buffer=data))
 field('pitch').wait_for(state='visible')
 assert p.input_value('#dvtMechanism')=='Belt'
 assert not errors,errors
 print('Motion drives passed')
