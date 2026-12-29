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
 root=Path(os.environ['OMEGA_EMBED'])/'logic2'
 p.on('dialog',lambda d:d.accept())
 p.evaluate("()=>{const q=setupMachineProject(wizardSeed('PKG-036')).p;edit(q.id,'',q)}")
 click('Build manager')
 p.click('#bldStudio')
 p.fill('#genrepeat','2')
 p.click('#genLogic')
 cards=p.locator('#vlCards button')
 name=p.input_value('#vlName')
 cards.nth(0).drag_to(cards.nth(1))
 assert p.is_enabled('#vlUp')
 p.click('#vlUp')
 assert p.input_value('#vlName')==name
 p.select_option('#vlKind','Branch')
 p.select_option('#vlGate','-4')
 p.select_option('#vlSelector','1')
 p.select_option('#vlAlt','2')
 p.fill('#vlCount','21')
 assert p.is_disabled('#vlAccept')
 p.fill('#vlCount','3')
 cards.nth(1).click()
 p.select_option('#vlKind','Timer')
 p.select_option('#vlGate','5')
 cards.nth(2).click()
 p.select_option('#vlKind','Motor')
 cards.first.click()
 p.select_option('#vlFault','8')
 p.click('#vlBreak')
 p.click('#vlNext')
 assert 'Lost input' in p.inner_text('#vlLive')
 p.select_option('#vlFault','9')
 p.click('#vlBreak')
 assert 'Q2' in p.inner_text('#vlResult')
 assert p.locator('#vlWave text').all_text_contents()==['I0','I3','I1','Q0','Q2','Guard','Stop']
 assert p.locator('#vlWave path').nth(4).get_attribute('d').startswith('M60 97h') and 'V86h' in p.locator('#vlWave path').nth(4).get_attribute('d')
 if os.environ.get('LOGIC_SCREEN'):
  p.set_viewport_size({'width':1400,'height':1080})
 if os.environ.get('LOGIC_SCREEN'):p.locator('dialog').screenshot(path=os.environ['LOGIC_SCREEN'])
 with p.expect_download() as trace:p.click('#vlCsv')
 assert 'Alternate branch' in trace.value.path().read_text()
 p.click('#vlAccept')
 p.click('#genGo')
 p.set_input_files('#bldElf',root/'build.elf')
 p.get_by_text('Within modeled',exact=False).first.wait_for()
 with p.expect_download() as download:p.click('#bldZip')
 with zipfile.ZipFile(download.value.path()) as z:
  assert not z.testzip()
  for name in ['Replay.c','build.c','Stages.csv']:
   assert z.read(name)==(root/name).read_bytes(),name
  assert z.read('Analysis.hex')
 if os.environ.get('LOGIC_ZIP'):download.value.save_as(os.environ['LOGIC_ZIP'])
 p.click('#bldApply')
 click('Save project')
 p.reload()
 assert p.evaluate('saved[0].p.sequenceCore.steps[0].logic.count')==3
 assert not errors,errors
 print('Visual logic passed')
