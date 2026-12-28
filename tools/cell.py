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
 click('Machine builder')
 assert p.locator('#ceMap g').count()==9
 box=p.locator('#ceMap g').first.bounding_box()
 x,y=box['x']+20,box['y']+18
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+25,y+7);p.mouse.up()
 p.locator('#ceStep').click()
 assert 'Work' in p.inner_text('#ceStatus')
 p.locator('#ceFault').select_option('1')
 p.locator('#cePlay').click()
 p.locator('#ceStatus').filter(has_text='Stopped').wait_for()
 p.locator('#ceApply').click()
 assert p.evaluate('job.cell[0].parts[0].x>110')
 p.locator('#ceAdd').click()
 assert p.locator('#ceMap g').count()==12
 p.locator('#ceRemove').click()
 p.on('dialog',lambda d:d.accept())
 p.locator('#cePLC').click()
 assert p.evaluate('job.rungs.length===12 && job.widgets.length===15')
 click('Machine builder')
 assert p.locator('#ceMap g').count()==9
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors
