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
 click('Start engineering')
 p.fill('#swasset','Orion 1325 · Router 03')
 p.fill('#swrevision','Rev C')
 for i in range(5):p.click('#swNext')
 p.locator('#uwHome').wait_for()
 p.locator('#jrStages').wait_for()
 assert p.locator('#jrStages button').count()==7
 p.fill('#jrUnit','LAB-012')
 p.click('#jrApply')
 p.click('#jrDetails summary')
 p.fill('#jrBy','Rao')
 p.fill('#jrRef','Machine drawing C')
 p.click('#jrSave')
 assert 'Checkpoint recorded' in p.inner_text('#jrResult')
 if os.getenv('JR_SCREEN'):p.locator('#jrHome').screenshot(path=os.environ['JR_SCREEN'])
 p.click('[data-stage="2"]')
 assert 'Fresh chip' in p.inner_text('#jrTasks')
 p.select_option('#jrPath','Existing controller')
 assert 'Evidence changed' in p.inner_text('#jrOverview')
 p.click('[data-stage="2"]')
 p.locator('#jrTasks button').filter(has_text='Controller profiles').first.click()
 p.locator('#cvHome').wait_for()
 p.locator('dialog').get_by_text('Close',exact=True).click()
 p.locator('#jrTasks button').filter(has_text='Parameter capture').first.click()
 p.locator('#cdxHome').wait_for()
 click('← Workspace')
 assert p.input_value('#jrPath')=='Existing controller'
 p.select_option('#jrMode','Professional')
 assert p.input_value('#uxMode')=='Advanced'
 assert 'Multi-point calibration' in p.inner_text('#jrTasks')
 with p.expect_download(timeout=90000) as archive:p.click('#jrZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  report=z.read('Machine dashboard/Machine review.json')
  import csv,io
  checks=list(csv.reader(io.StringIO(z.read('Checksums.csv').decode('utf-8-sig'))))[1:]
  assert len(checks)==len(z.namelist())-2
  assert all(z.getinfo(path).CRC==int(crc,16) for path,crc in checks)
  assert json.loads(report)['review']['unit']=='LAB-012'
  assert b'Machine drawing C' in z.read('Machine dashboard/Checkpoints.csv')
  assert json.loads(z.read('Machine.ocnc'))['project']['workspace']['journey']['stage']==2
 p.select_option('#jrPath','Fresh controller')
 with p.expect_file_chooser() as picker:p.click('#jrCompare')
 picker.value.set_files(dict(name='Machine review.json',mimeType='application/json',buffer=report))
 p.locator('#jrResult').filter(has_text='Evidence changed').wait_for()
 assert not errors,errors
 print('Machine dashboard, both paths, stage records and comparison passed')
