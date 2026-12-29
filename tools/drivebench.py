import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('OMEGA_CHROME','/usr/bin/chromium'))
 p=b.new_page(has_touch=True,viewport={'width':1400,'height':920})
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
 p.evaluate("edit('CNC-002')")
 click('Motion drives')
 p.select_option('#dvtKind','Pulse servo')
 p.fill('[data-dvt="rate"]','600')
 p.click('#dvtBench')
 p.check('#dvtEnabled')
 def set_value(k,v):p.fill('#dvtB_'+k,str(v))
 assert p.input_value('#dvtB_tolerance')=='0.05' and p.input_value('#dvtB_rpmTolerance')=='2'
 set_value('tolerance',0.03)
 set_value('rpmTolerance',1)
 assert p.input_value('#dvtB_tolerance')=='0.03'
 set_value('natural',40)
 set_value('reserve',20)
 set_value('actual',80.01)
 assert 'Within tolerance' in p.inner_text('#dvtReadings')
 assert '5 V' in p.inner_text('#dvtOutput')
 set_value('poles',3)
 assert p.is_disabled('#dvtApply') and p.is_disabled('#dvtZip')
 set_value('poles',2)
 set_value('measured',13000)
 assert 'Withheld' in p.inner_text('#dvtOutput')
 p.select_option('#dvtReference','4–20 mA')
 assert p.input_value('#dvtB_measured')==''
 assert '12 mA' in p.inner_text('#dvtOutput')
 set_value('measured',11990)
 p.mouse.move(0,0)
 if os.environ.get('BENCH_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1700})
  p.locator('#dvtHome').screenshot(path=os.environ['BENCH_SCREEN'])
 with p.expect_download() as d:p.click('#dvtZip')
 if os.environ.get('BENCH_ZIP'):d.value.save_as(os.environ['BENCH_ZIP'])
 with zipfile.ZipFile(d.value.path()) as z:
  assert not z.testzip()
  assert len(z.read('Servo response.csv').splitlines())==242
  assert b'12 mA' in z.read('VFD worksheet.csv')
  assert b'11990' in z.read('Observations.csv')
 p.click('#dvtApply')
 click('Save project')
 p.click('#dvtBench')
 assert p.input_value('#dvtB_measured')=='11990'
 p.click('#dvtMotion')
 p.fill('[data-dvt="distance"]','70')
 p.click('#dvtBench')
 assert p.input_value('#dvtB_actual')==''
 p.reload()
 assert p.evaluate('saved[0].p.driveStudy.bench.spindle.measured')==11990
 assert p.evaluate('saved[0].p.driveStudy.bench.axes[0].tolerance')==0.03
 assert p.evaluate('saved[0].p.driveStudy.bench.spindle.rpmTolerance')==1
 assert not errors,errors
 print('Motor and VFD passed')
