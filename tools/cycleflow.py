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
 p.click('#bldCycle')
 assert p.is_enabled('#cyApply')
 p.select_option('#cyTemplate','3')
 p.click('#cyLoad')
 cards=p.locator('#cyCards button')
 assert cards.count()==5
 cards.nth(0).drag_to(cards.nth(2))
 assert 'Position blank' in cards.nth(2).inner_text()
 p.click('#cyUp')
 p.click('#cyUp')
 assert p.input_value('#cyAxis0')=='3'
 p.locator('#cyPalette button').last.drag_to(cards.nth(1))
 assert cards.count()==6 and 'Hydraulic' in cards.nth(1).inner_text()
 p.fill('#cyStroke','500')
 assert p.is_disabled('#cyApply')
 p.click('#cyDelete')
 assert cards.count()==5
 p.fill('#cyCount','2')
 p.fill('#cyRepeat','2')
 p.select_option('#cyGate','2')
 assert p.is_disabled('#cyApply')
 p.select_option('#cyGate','8')
 p.select_option('#cyFault',label='Stop request')
 assert 'Stop' in p.inner_text('#cyMonitor') and 'Requests · Off' in p.inner_text('#cyMonitor')
 cards.nth(3).click()
 p.select_option('#cyFault',label='Alternate branch')
 assert 'Requests · Q5' in p.inner_text('#cyMonitor')
 p.locator('#cyTimeline button[data-state="1"]').first.click()
 assert 'Position blank' in p.inner_text('#cyMonitor')
 p.click('#cyEnd')
 assert 'Batch complete' in p.inner_text('#cyMonitor')
 cards.first.click()
 p.fill('#cyAxis0','10000')
 assert p.is_disabled('#cyApply')
 p.fill('#cyAxis0','3')
 assert p.is_enabled('#cyApply')
 p.fill('#cyTime','25')
 if os.environ.get('CYCLE_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1300})
  p.locator('dialog').screenshot(path=os.environ['CYCLE_SCREEN'])
 with p.expect_download() as dl:p.click('#cyZip')
 with zipfile.ZipFile(dl.value.path()) as z:
  assert not z.testzip()
  assert b'omega_scan' in z.read('Replay/controller.c')
  assert b'Pneumatic' in z.read('Stages.csv')
  assert json.loads(z.read('Study.ocnc'))['project']['cycleStudio']['program']['repeat']==2
 if os.environ.get('CYCLE_ZIP'):dl.value.save_as(os.environ['CYCLE_ZIP'])
 p.click('#cyApply')
 click('Save project')
 p.reload()
 assert p.evaluate("saved[0].p.sequenceCore.steps[1].logic.count===2 && saved[0].p.cycleStudio.actions[0].delta[0]===3")
 p.evaluate("()=>edit(saved[0].p.id,'',saved[0].p)")
 click('Commissioning suite')
 p.click('#hubCycle')
 assert p.input_value('#cyRepeat')=='2'
 assert not errors,errors
 print('Automation studio drag, diagnostics, export and persistence passed')
