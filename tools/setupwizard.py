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
 click('Machine setup wizard')
 p.select_option('#swGroup','PKG')
 p.select_option('#swid','PKG-007')
 p.fill('#swasset','Folder gluer · Bench 3')
 p.fill('#swrevision','Rev C')
 p.click('#swNext')
 p.select_option('#swaxes','5')
 p.click('#swNext')
 assert 'usable pins' in p.inner_text('#swError')
 p.select_option('#swaxes','2')
 p.select_option('#swboard','Mega 2560')
 p.fill('#swsupply','100')
 p.click('#swNext')
 assert 'range' in p.inner_text('#swError')
 p.fill('#swsupply','24')
 p.fill('#swextra','2')
 p.fill('#swcylinders','1')
 p.click('#swNext')
 p.get_by_label('X Microsteps',exact=True).fill('3')
 assert 'microstep' in p.inner_text('#swError')
 p.get_by_label('X Microsteps',exact=True).fill('16')
 p.get_by_label('Y Travel mm',exact=True).fill('550')
 p.click('#swCopy')
 assert p.get_by_label('Y Travel mm',exact=True).input_value()=='550'
 p.click('#swNext')
 p.get_by_label('Glue hold',exact=True).fill('155')
 p.click('#swNext')
 assert 'multiples' in p.inner_text('#swError')
 p.get_by_label('Glue hold',exact=True).fill('350')
 assert '37 / 37' in p.inner_text('#swTest')
 p.click('#swNext')
 assert 'CYL1_VALVE' in p.inner_text('#swPage')
 if os.environ.get('SETUP_SCREEN'):p.locator('dialog').screenshot(path=os.environ['SETUP_SCREEN'])
 with p.expect_download() as archive:p.click('#swZip')
 if os.environ.get('SETUP_ZIP'):archive.value.save_as(os.environ['SETUP_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  project=json.loads(z.read('Machine.ocnc'))['project']
  assert project['travelY']==550
  assert project['sequenceCore']['steps'][3]['hold']==350 and b'350' in z.read('Sequence.csv')
  assert len(project['expansion']['nets'])==5
  assert json.loads(z.read('Controller.json'))['axes'][1]['scale']==400
  assert 'Firmware/build.c' in z.namelist()
 p.click('#swNext')
 p.locator('#pfHome').wait_for()
 assert p.evaluate("job.id==='PKG-007' && job.board==='Mega 2560' && dirty")
 click('Save project')
 click('New setup from wizard')
 assert p.input_value('#swasset')==project['machineModel']
 p.locator('dialog').get_by_text('Close',exact=True).click()
 assert not errors,errors
 print('Machine setup wizard passed')
