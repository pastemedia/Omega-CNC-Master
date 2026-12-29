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
 import subprocess,tempfile,pathlib
 p.evaluate("edit('CNC-002')")
 click('Controller integration')
 p.click('#ioStarter')
 assert '0 mismatches' in p.inner_text('#ioStatus')
 p.select_option('[data-channel="8"]',p.input_value('[data-channel="0"]'))
 assert 'shared' in p.inner_text('#ioStatus')
 p.click('#ioSuggest')
 p.select_option('#ioScenario','2')
 p.click('#ioGenerate')
 assert 'Guard' in p.inner_text('#ioStatus')
 p.select_option('#ioScenario','0')
 p.click('#ioGenerate')
 normal=p.input_value('#ioCsv')
 p.fill('#ioCsv','invalid')
 assert p.is_disabled('#ioApply') and p.is_disabled('#ioZip')
 def check_package(expected):
  with p.expect_download() as archive:p.click('#ioZip')
  if expected and os.environ.get('IO_ZIP'):archive.value.save_as(os.environ['IO_ZIP'])
  with zipfile.ZipFile(archive.value.path()) as z,tempfile.TemporaryDirectory() as tmp:
   for name in ['build.c','replay.c']:z.extract(name,tmp)
   subprocess.run(['gcc','-std=c99','-Wall','-Werror','replay.c','-o','replay'],cwd=tmp,check=True)
   assert subprocess.run(['./replay'],cwd=tmp).returncode==expected
 p.fill('#ioCsv',normal)
 check_package(0)
 rows=normal.splitlines()
 rows[3]=rows[3][:-1]+'0'
 with p.expect_file_chooser() as file:p.click('#ioImport')
 file.value.set_files(dict(name='capture.csv',mimeType='text/csv',buffer='\n'.join(rows).encode()))
 p.get_by_text('First at scan 3',exact=False).wait_for()
 assert 'Q0 (bit 0, A2) expected 1 observed 0' in p.inner_text('#ioStatus')
 assert p.locator('.ioDiff').count()==1
 check_package(1)
 if os.environ.get('IO_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#ioHome').screenshot(path=os.environ['IO_SCREEN'])
 p.click('#ioApply')
 click('Save project')
 assert 'First at scan 3' in p.inner_text('#ioStatus')
 click('Engineering workspace')
 p.click('[data-phase="2"]')
 assert 'First at scan 3' in p.inner_text('#pfList')
 p.evaluate("job.revision='B';editor()")
 assert 'Outdated' in p.inner_text('#pfNav')
 p.click('[data-phase="2"]')
 p.click('[data-tool="45"]')
 click('Replay previous samples')
 assert 'First at scan 3' in p.inner_text('#ioStatus')
 assert not errors,errors
 print('Controller integration passed')
