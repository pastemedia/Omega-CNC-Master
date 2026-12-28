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
 click('Guided machine build')
 p.locator('#mb_machineModel').fill('Workshop router')
 for key,n in [('travelX',600),('travelY',400),('travelZ',60),('maxFeed',1200)]:
  p.locator('#mb_'+key).fill(str(n))
 click('Review wiring')
 p.locator('#wireApply').click()
 click('Connected setup')
 click('Continue')
 p.locator('#suV').fill('40')
 assert p.locator('#suNext').is_disabled()
 p.locator('#suPart').select_option('DRV8825')
 click('Preview changes')
 assert 'Board study' in p.inner_text('#suSummary')
 assert p.evaluate('!job.boardStudio')
 click('Create studies')
 assert p.evaluate('job.boardStudio && job.components.rows[0].part==="DRV8825" && job.cabinet && job.fresh && !!job.digitalTwin')
 original=p.evaluate('JSON.stringify(job)')
 click('Test an axis')
 p.locator('#suFault').select_option('Motor jam')
 assert 'following error' in p.inner_text('#suResult')
 p.locator('#suFault').select_option('Normal')
 assert p.locator('#suPlot svg').count()==1
 click('Close')
 assert p.evaluate('JSON.stringify(job)')==original
 p.locator('#suAlerts').click()
 assert p.locator('#suIssues button').count()>0
 p.locator('#suFilters button').nth(2).click()
 p.locator('#suSearch').fill('chip')
 assert p.locator('[data-build="38"]').is_visible()
 assert not p.locator('[data-build="32"]').is_visible()
 p.locator('#suSearch').fill('')
 p.locator('#suFilters button').first.click()
 p.locator('#ubNotes').fill('Verify motor ratings with electrician')
 if os.environ.get('SU_SCREEN'):
  p.set_viewport_size({'width':1440,'height':1150})
  p.evaluate('scrollTo(0,0)')
  p.screenshot(path=os.environ['SU_SCREEN'])
 p.set_viewport_size({'width':850,'height':780})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 with p.expect_download() as a:p.locator('#ubZip').click()
 with zipfile.ZipFile(a.value.path()) as z:
  assert not z.testzip()
  assert not json.loads(z.read('Review.json'))['omitted']
  assert 'Engineering/Station.svg' in z.namelist()
  assert 'Board/Study.kicad_pcb' in z.namelist()
  assert len(z.read('Dashboard/Virtual-trials.csv').splitlines())==16
  assert b'Dashboard/Drives.csv' in z.read('Index.csv')
  import re,csv,io,urllib.parse
  index=z.read('Handoff.html').decode()
  assert 'Parameters.csv' in index and 'Verify motor ratings with electrician' in index
  for href in re.findall('href="([^"]+)"',index):
   assert href.startswith('#') or urllib.parse.unquote(href) in z.namelist(),href
  sizes=list(csv.reader(io.StringIO(z.read('Index.csv').decode('utf-8-sig'))))[1:]
  assert len(sizes)==len(z.namelist())-1
  assert all(len(z.read(path))==int(n) for path,n in sizes)
  if os.environ.get('SU_ZIP'):
   import shutil
   shutil.copy(a.value.path(),os.environ['SU_ZIP'])
 click('Save project')
 p.reload()
 assert p.evaluate('saved[0].p.cabinet.rows[0].part==="DRV8825"')
 assert not errors,errors
 print('Development dashboard, wizard, trials and archive passed')
