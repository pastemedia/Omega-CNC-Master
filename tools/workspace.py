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
 def stage(name):p.locator('#uwStages button').filter(has_text=name).first.click()
 def open_tool(name):p.locator('#uwTools button').filter(has=p.get_by_text(name,exact=True)).first.click()
 def note(s):
  p.fill('#uwNote',s)
  p.click('#uwMark')
 note('Confirm frame dimensions against drawing C before hardware review.')
 stage('Design & CAM')
 note('Check tool clearance on the first sheet.')
 print(p.inner_text('#uwProgress'))
 assert '2 / 8' in p.inner_text('#uwProgress')
 if os.environ.get('UW_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#toast').wait_for(state='hidden')
  p.locator('#uwHome').screenshot(path=os.environ['UW_SCREEN'])
 p.click('#uwRun')
 assert 'Sequence firmware' in p.inner_text('#uwTrials')
 p.click('#uwTrials button')
 open_tool('CAM')
 assert p.evaluate('tab')==8
 click('← Workspace')
 p.fill('#uwSearch','ladder')
 open_tool('PLC studio')
 p.locator('#ipHome').wait_for()
 click('← Workspace')
 p.select_option('#uwRoute','1')
 assert p.locator('#uwStages button').count()==3
 stage('Design & CAM')
 open_tool('Job planner')
 p.fill('#f_feed','')
 click('← Workspace')
 assert p.evaluate('tab')==0
 p.fill('#f_feed','301')
 click('← Workspace')
 assert 'Recheck' in p.inner_text('#uwDetail')
 p.select_option('#uwRoute','0')
 with p.expect_download() as archive:p.click('#uwZip')
 if os.environ.get('UW_ZIP'):archive.value.save_as(os.environ['UW_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'Changed' in z.read('Workspace/Reviews.csv')
  assert b'Sequence firmware' in z.read('Workspace/Project checks.csv')
  assert b'Workspace' in z.read('Index.csv')
  assert json.loads(z.read('Job/CAM review.json'))['feed']==301
  assert b'<path' in z.read('Job/Sheet preview.svg')
  assert json.loads(z.read('Machine.ocnc'))['project']['workspace']['area']==1
 click('Save project')
 p.evaluate('edit(job.id,activeKey)')
 assert 'Recheck' in p.inner_text('#uwDetail')
 p.click('#uwClassic')
 click('Unified workspace')
 p.locator('#uwHome').wait_for()
 assert not errors,errors
 print('Unified workflow passed')
