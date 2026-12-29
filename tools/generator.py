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
 root=Path(os.environ['OMEGA_EMBED'])/'studio2'
 p.on('dialog',lambda d:d.accept())
 p.evaluate("""()=>{
  const q=setupMachineProject(wizardSeed('PKG-036')).p
  q.embedded.inputs=5;q.embedded.outputs=9
  q.embedded.pinsIn.reverse();q.embedded.pinsOut.reverse()
  edit(q.id,'',q)
 }""")
 click('Build manager')
 p.click('#bldStudio')
 p.click('#genPreset')
 assert '37 scenarios' in p.inner_text('#genStats'),p.inner_text('#genStatus')
 pins=p.locator('#genPins select')
 pins.first.select_option(pins.nth(1).input_value())
 assert p.is_disabled('#genGo')
 p.click('#genUndo')
 hold=p.get_by_label('Stage 1 hold',exact=True)
 hold.fill('213')
 assert p.is_disabled('#genGo')
 hold.fill('200')
 assert p.is_enabled('#genGo')
 p.click('#genAdd')
 p.get_by_label('Remove stage 7',exact=True).click()
 if os.environ.get('GEN_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1160})
  p.locator('dialog').screenshot(path=os.environ['GEN_SCREEN'])
 p.click('#genGo')
 p.set_input_files('#bldElf',root/'build.elf')
 p.get_by_text('Within modeled',exact=False).first.wait_for()
 lines=(root/'build.c').read_text().splitlines()
 line=lines.index('static const Stage stages[] = {')+2
 p.fill('#bldLog',f'build.c:{line}:5: error: example')
 assert 'Stage 1' in p.inner_text('#bldErrors')
 p.fill('#bldLog','')
 p.fill('#bldName','carton-1')
 p.click('#bldKeep')
 with p.expect_download() as download:p.click('#bldZip')
 with zipfile.ZipFile(download.value.path()) as z:
  assert not z.testzip()
  for name in ['Replay.c','build.c','Analysis.hex','Board pins.csv']:
   assert z.read(name)==(root/name).read_bytes(),name
  assert json.loads(z.read('Studio.json'))['fit']
  assert len(json.loads(z.read('Versions.json'))['history'][0]['pins'])==10
 if os.environ.get('GEN_ZIP'):download.value.save_as(os.environ['GEN_ZIP'])
 p.click('#bldStudio')
 hold.fill('210')
 p.click('#genGo')
 assert 'Compile or load' in p.inner_text('#bldMemory')
 p.set_input_files('#bldElf',root/'build.elf')
 p.get_by_text('Rejected',exact=False).first.wait_for()
 p.click('#bldLoad')
 p.click('#bldApply')
 click('Save project')
 p.reload()
 assert p.evaluate("saved[0].p.embedded.studio && saved[0].p.sequenceCore.steps[0].hold===200")
 assert not errors,errors
 print('Firmware studio passed')
