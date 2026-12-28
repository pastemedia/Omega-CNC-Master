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
 p.locator('.card').nth(1).click()
 import json,zipfile
 click('Firmware blocks')
 assert '25 virtual' in p.inner_text('#fbReport'),p.inner_text('#fbError')
 click('Next breakpoint')
 assert 'Breakpoint' in p.inner_text('#fbScreen')
 click('Run to end')
 assert 'Cycle complete' in p.inner_text('#fbScreen')
 p.locator('#fbFault').select_option(label='Guard open')
 click('Run to end')
 assert p.inner_text('#fbState')=='Guard'
 p.locator('#fbFault').select_option(label='Normal')
 click('+ Routine')
 p.locator('#fbName').fill('Release')
 click('+ Call')
 click('+ Call')
 assert '6 / 16' in p.inner_text('#fbReport')
 p.get_by_label('Hold · ms',exact=True).fill('55')
 assert p.locator('#fbSave').is_disabled()
 p.get_by_label('Hold · ms',exact=True).fill('300')
 p.get_by_label('Logical output',exact=True).select_option(label='Q5')
 assert '37 virtual' in p.inner_text('#fbReport')
 p.locator('#fbRoutines button').first.click()
 p.locator('#fbList .fbRow').nth(1).locator('button').first.click()
 p.get_by_label('X target · mm',exact=True).fill('999999')
 assert p.locator('#fbZip').is_disabled()
 p.get_by_label('X target · mm',exact=True).fill('5')
 click('Next breakpoint')
 if os.environ.get('BLOCK_SCREEN'):
  p.set_viewport_size({'width':1480,'height':1450})
  p.evaluate('scrollTo(0,0)')
  p.locator('#fbGrid').screenshot(path=os.environ['BLOCK_SCREEN'])
 with p.expect_download() as a:click('Block project ZIP')
 with zipfile.ZipFile(a.value.path()) as z:
  assert not z.testzip()
  assert 'Target/build.c' in z.namelist()
  assert json.loads(z.read('Blocks.json'))['calls']==[0,1,2,2]
  assert len(z.read('Expansion.csv').splitlines())==7
 click('Apply blocks')
 assert p.evaluate('job.sequenceCore.steps.slice(4).every(s=>s.out===5 && s.hold===300)')
 click('Save project')
 p.reload()
 assert p.evaluate('saved[0].p.blockStudio.functions.length===3')
 assert not errors,errors
 print('Blocks, repeated calls, breakpoints, fault tracing and project export passed')
