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
 p.evaluate("edit('CNC-002','',setupMachineProject(wizardSeed('CNC-002')).p)")
 click('PLC studio')
 def result():return p.inner_text('#ipStatus')
 assert 'Complete' in result(),result()
 p.select_option('#ipPreset','1')
 p.click('#ipLoad')
 p.select_option('#ipTarget','2')
 before=p.evaluate('JSON.stringify(job.rungs)')
 p.click('#ipMode')
 assert p.locator('#ipLogic .blocks').count()>0
 p.click('#ipMode')
 p.fill('[data-preset="3"]','150')
 assert p.is_disabled('#ipZip') and p.is_disabled('#ipApply')
 p.fill('[data-preset="3"]','500')
 p.click('[data-ip="0,0,0"]')
 assert 'Review' in result(),result()
 assert p.evaluate('JSON.stringify(job.rungs)')==before
 p.click('[data-ip="0,0,0"]')
 p.click('#ipPlay')
 p.wait_for_timeout(340)
 p.click('#ipPlay')
 assert int(p.input_value('#ipSeek'))>0
 p.click('#ipReset')
 p.click('#ipForward')
 assert 'High' in p.inner_text('#ipValue')
 p.click('#ipForward')
 assert 'Low' in p.inner_text('#ipValue')
 p.click('#ipBack')
 assert 'High' in p.inner_text('#ipValue')
 p.click('#ipTest')
 assert '9 / 9' in p.inner_text('#ipResults')
 p.locator('#ipSeek').evaluate("(e)=>{e.value=12;e.dispatchEvent(new Event('input'))}")
 if os.environ.get('IP_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#ipHome').screenshot(path=os.environ['IP_SCREEN'])
 p.select_option('#ipFault','2')
 p.click('#ipTrip')
 assert 'A0' in p.inner_text('#ipBits') and 'Q1' not in p.inner_text('#ipBits')
 with p.expect_download() as archive:p.click('#ipZip')
 if os.environ.get('IP_ZIP'):archive.value.save_as(os.environ['IP_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'STM32F103' in z.read('controller.c')
  assert b'omega_scan' in z.read('replay.c')
  data=z.read('Station.json')
 p.click('#ipRestore')
 with p.expect_file_chooser() as picker:p.click('#ipImport')
 picker.value.set_files(dict(name='Station.json',mimeType='application/json',buffer=data))
 p.get_by_text('Carton folding · Expected outcome',exact=False).first.wait_for()
 p.click('#ipEdit')
 p.locator('#plcLogic').wait_for()
 assert p.evaluate('job.plcTarget')==2
 assert p.evaluate('job.rungs')==json.loads(data)['rungs']
 click('PLC studio')
 assert 'Complete' in result(),result()
 click('Save project')
 assert not errors,errors
 print('PLC studio passed')
