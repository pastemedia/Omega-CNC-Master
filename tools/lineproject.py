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
 from pathlib import Path
 import json,zipfile
 p.on('dialog',lambda d:d.accept())
 p.evaluate("()=>{const q=setupMachineProject(wizardSeed('PKG-036')).p;edit(q.id,'',q)}")
 click('Build manager')
 p.click('#bldWorkspace')
 assert '16 / 16' in p.inner_text('#lpReview')
 switches=p.locator('#lpSwitches button')
 switches.nth(0).click()
 assert 'Q0' in p.inner_text('#lpPermit')
 switches.nth(1).click()
 assert 'Multiple' in p.inner_text('#lpPermit')
 switches.nth(0).click()
 p.select_option('#lpFault','5')
 p.click('#lpEnd')
 assert 'Lost input' in p.inner_text('#lpLive')
 p.click('#lpEdit')
 p.fill('#amlimit','95')
 p.click('#amWorkspace')
 assert p.is_disabled('#lpApply') and p.is_disabled('#lpExport')
 p.click('#lpEdit')
 p.fill('#amlimit','115')
 p.locator('#amLibrary [data-type="print"]').drag_to(p.locator('#amList button').nth(1))
 p.click('#amMap')
 p.click('#amWorkspace')
 assert '21 / 21' in p.inner_text('#lpReview')
 p.locator('#lpSeek').fill('45')
 switches.nth(1).click()
 if os.environ.get('PROJECT_SCREEN'):
  p.set_viewport_size({'width':1450,'height':1100})
  p.locator('dialog').screenshot(path=os.environ['PROJECT_SCREEN'])
 with p.expect_download() as download:p.click('#lpExport')
 with zipfile.ZipFile(download.value.path()) as z:
  assert not z.testzip()
  project=json.loads(z.read('Machine.ocnc'))['project']
  assert project['assembly'][1]['type']=='print'
  assert len(z.read('Automation/Permissions.csv').splitlines())==257
  assert len(z.read('Commissioning/Checks.csv').splitlines())==22
  assert b'SimQ1' in z.read('Automation/Logic.st')
  assert b'Servo drive' in z.read('Assembly/Virtual wiring.svg')
  assert b'OMEGA_COUNT 4u' in z.read('Firmware/build.c')
  assert b'Print carriage' in z.read('Report.html')
  import subprocess,tempfile
  with tempfile.TemporaryDirectory() as root:
   for name in ['Assembly/Sequence.c','Commissioning/Compare.c']:z.extract(name,root)
   directory=Path(root)/'Commissioning'
   subprocess.run(['gcc','-std=c99','-Wall','-Werror','Compare.c','-o','compare'],cwd=directory,check=True)
   vectors=z.read('Commissioning/Inputs.txt')
   result=subprocess.run(['./compare'],cwd=directory,input=vectors,capture_output=True,check=True)
   assert b'PASS 21 scenarios' in result.stdout
   assert subprocess.run(['./compare'],cwd=directory,input=vectors.splitlines()[0]).returncode!=0
 if os.environ.get('PROJECT_ZIP'):download.value.save_as(os.environ['PROJECT_ZIP'])
 p.click('#lpApply')
 click('Save project')
 p.reload()
 saved=p.evaluate('saved[0].p')
 for key in ['assembly','rungs','widgets','hmi','embedded','sequenceCore']:
  assert saved[key]==project[key],key
 assert not errors,errors
 print('Machine workspace passed')
