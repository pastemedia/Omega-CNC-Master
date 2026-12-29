import os
from playwright.sync_api import sync_playwright, expect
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
 p.evaluate("""()=>{
  let q=setupMachineProject(wizardSeed('PKG-036')).p
  q=cyProject(q,cyRun(q,cySeed(q,3)))
  q.boardStudio.fieldLoop=flDefaults()
  q.motionLab=mlDefaults(q)
  q.twinLab=vtcDefault(q)
  q.firstMotion=fmSeed(q)
  edit(q.id,'',q)
  uwOpen()
 }""")
 assert p.locator('#uxGuide').is_visible()
 p.select_option('#uxMode','Advanced')
 assert p.locator('#uxList button').count()==8
 p.click('#uxTab3')
 click('Save project version')
 assert p.evaluate('job.workspace.mode')=='Advanced'
 p.click('#uxTab2')
 print(p.locator('#uxPanel').inner_text())
 p.select_option('#uxFault','2')
 assert 'Stop request' in p.inner_text('#uxScenario')
 p.locator('#uxSeek').press('Home')
 assert '1 /' in p.inner_text('#uxReadings')
 with p.expect_download() as archive:
  p.click('#uwZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert z.testzip() is None
  assert all(x in z.namelist() for x in ['Automation/Replay/controller.c','Wiring/X.svg','Workspace/Integration.csv','First motion/Calibration.csv'])
 if os.environ.get('DESK_ZIP'):archive.value.save_as(os.environ['DESK_ZIP'])
 p.click('#uxTab1')
 print(p.inner_text('#uxPanel')[:150])
 p.click('[data-wire="X_STEP"]')
 p.select_option('#uxPin','D35')
 assert 'D35' in p.inner_text('#uxDelta')
 if os.environ.get('DESK_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1200})
  p.locator('#uxDesk').screenshot(path=os.environ['DESK_SCREEN'])
 p.click('#uxApply')
 assert p.evaluate('design(job).map.X_STEP')=='D35'
 assert 'Outdated' in p.inner_text('#uxList')
 p.click('#uxTab3')
 assert 'ioMap' in p.inner_text('#uxChanges')
 click('Compare or restore')
 p.click('#versions summary')
 expect(p.locator("#versions pre")).to_contain_text("D22 → D35")
 assert not errors,errors
 print('Platform workspace passed')
