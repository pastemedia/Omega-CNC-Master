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
 p.evaluate("()=>{const q=setupMachineProject(wizardSeed('PKG-036')).p;edit(q.id,'',q)}")
 click('Build manager')
 p.click('#bldBoard')
 assert p.is_enabled('#bxZip')
 p.click('#lfToggle')
 assert p.locator('#lfArt svg').is_visible()
 assert 'D29' in p.inner_text('#lfResult')
 p.fill('#lfseries','1')
 assert p.is_disabled('#lfZip') and p.is_disabled('#bxApply')
 p.fill('#lfseries','470')
 p.fill('#lfcap','1000')
 assert 'delay exceeds' in p.inner_text('#lfResult')
 p.fill('#lfcap','47')
 p.select_option('#lfSlot',index=2)
 assert 'SLOT 3' in p.text_content('#lfArt [data-channel="0"]')
 p.locator('#lfArt [data-channel="0"]').drag_to(p.locator('#lfArt [data-channel="1"]'))
 assert p.input_value('#lfSlot')=='1'
 p.fill('#lflogic','0.5')
 p.fill('#lflogicLimit','0.6')
 assert 'exceeds capacity' in p.inner_text('#lfResult')
 p.fill('#lflogicLimit','1')
 assert 'No conflicts' in p.inner_text('#lfResult')
 if os.environ.get('LF_SCREEN'):p.locator('#lfPanel').screenshot(path=os.environ['LF_SCREEN'])
 with p.expect_download() as archive:p.click('#lfZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert z.testzip() is None
  assert 'Limits.kicad_pcb' in z.namelist()
  assert json.loads(z.read('Study.json'))['v']['rows'][0]['cap']==47
 if os.environ.get('LF_ZIP'):archive.value.save_as(os.environ['LF_ZIP'])
 p.click('#lfToggle')
 p.select_option('#bxSensor','PNP sensor')
 p.click('#lfToggle')
 assert 'withheld' in p.inner_text('#lfZip')
 with p.expect_download() as hold:p.click('#lfZip')
 with zipfile.ZipFile(hold.value.path()) as z:
  assert 'Hold.txt' in z.namelist() and 'Limits.kicad_pcb' not in z.namelist()
 p.click('#lfToggle')
 p.select_option('#bxSensor','Dry contact')
 with p.expect_download() as bundle:p.click('#bxZip')
 with zipfile.ZipFile(bundle.value.path()) as z:
  assert 'Board/Limit board/Limits.kicad_sch' in z.namelist()
 p.click('#bxApply')
 assert p.evaluate('job.boardStudio.filterBoard.rows[0].slot')==1
 assert not errors,errors
 print('Limit board integration passed')
