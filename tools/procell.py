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
 click('Professional builder')
 p.fill('#cwunit','PRESS-12')
 p.fill('#cwexit','410')
 expect(p.locator('#pcCreate')).to_be_disabled()
 p.fill('#cwexit','70')
 p.click('#pcCreate')
 print(p.locator('dialog').inner_text()[:250])
 expect(p.locator('#pcStages')).to_contain_text('Press sheet')
 if os.getenv('PC_SCREEN'):p.locator('dialog').screenshot(path=os.environ['PC_SCREEN'])
 p.select_option('#pcCase','6')
 expect(p.locator('#pcStatus')).to_contain_text('Interlock')
 p.click('#pcEvidence summary')
 p.fill('#cwwho','Tester one')
 p.fill('#cwref','Fixture-1')
 trace=p.evaluate('pc11Trace(pc11Run(job).runs[0])')
 for last,status in [('7','expected'),('0','Match')]:
  p.set_input_files('#pcFile',{'name':'isolated.csv','mimeType':'text/csv','buffer':(trace[:-1]+last).encode()})
  p.click('#pcSave')
  expect(p.locator('#pcMsg')).to_contain_text(status)
 p.select_option('#cwrecord','6')
 p.select_option('#pcResult','Pass')
 p.click('#pcSave')
 expect(p.locator('#pcMsg')).to_contain_text('Separate reviewer')
 with p.expect_download() as archive:p.click('#pcExport')
 if os.getenv('PC_ZIP'):archive.value.save_as(os.environ['PC_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  import subprocess,tempfile,pathlib
  with tempfile.TemporaryDirectory() as folder:
   source=z.extract('Station/StationReplay.c',folder)
   exe=str(pathlib.Path(folder)/'replay')
   subprocess.run(['cc','-std=c99','-Wall','-Werror',source,'-o',exe],check=True)
   subprocess.run([exe],check=True)
  assert z.read('Station/Submitted-0.csv').decode().strip()==trace
  data=json.loads(z.read('Machine.ocnc'))['project']
  assert p.evaluate('data=>{let q=validate(data);return pc11Review(q,pc11Run(q))[5][1]}',data)=='Match'
 click('Station review')
 expect(p.locator('#pcRows')).to_contain_text('Match')
 assert not errors
 print('Station builder, fixture comparison and handoff passed')
 for machine,field,action in [('PAP-001','stack','Knife down'),('BND-001','panels','Fold panels'),('BND-013','pages','Nip cover'),('CNC-002','rpm','Route profile'),('LAS-001','kerf','Trace outline'),('PKG-001','tab','Cut blank')]:
  click('Revise as new')
  p.select_option('#cwfamily',machine)
  target=p.locator('#cw'+field)
  saved=target.input_value()
  target.fill('-1')
  expect(p.locator('#pcCreate')).to_be_disabled()
  target.fill(saved)
  p.fill('#cwunit','FIXTURE-111')
  p.click('#pcCreate')
  expect(p.locator('#pcStages')).to_contain_text(action)
  expect(p.locator('dialog')).to_contain_text('7/7 scenarios')
  assert p.evaluate('job.proCell.records.length+job.proCell.captures.length')==0
  p.select_option('#pcCase','6')
  expect(p.locator('#pcStatus')).to_contain_text('Interlock')
  if os.getenv('PF_SCREEN'):p.locator('dialog').screenshot(path=os.environ['PF_SCREEN']+machine+'.png')
  with p.expect_download(timeout=60000) as archive:p.click('#pcExport')
  with zipfile.ZipFile(archive.value.path()) as z:
   data=json.loads(z.read('Machine.ocnc'))['project']
   assert data['id']==machine
   assert action in z.read('Station/Cycle.csv').decode()
   assert z.read('Station/Geometry.csv') and z.read('Station/Study.svg')
   assert p.evaluate('data=>pc11Run(validate(data)).ok',data)
   with tempfile.TemporaryDirectory() as folder:
    source=z.extract('Station/StationReplay.c',folder)
    exe=str(pathlib.Path(folder)/'replay')
    subprocess.run(['cc','-std=c99','-Wall','-Werror',source,'-o',exe],check=True)
    subprocess.run([exe],check=True)
  click('Station review')
  print(machine,'design, scenarios, replay and handoff passed')
 assert not errors
