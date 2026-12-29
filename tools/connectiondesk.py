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
 p.evaluate("edit('CNC-002','',setupMachineProject(wizardSeed('CNC-002')).p)")
 click('Controller diagnostics')
 assert p.is_disabled('#cdxScan')
 p.click('#cdxExample')
 p.fill('#cdxName','Before service')
 p.click('#cdxAdd')
 sample=p.input_value('#cdxText')
 p.fill('#cdxText',sample.replace('$100=250','$100=275'))
 p.check('#cdxChanges')
 assert 'Changed' in p.inner_text('#cdxRows')
 p.fill('#cdxText',sample+'\n$100=2')
 assert p.is_disabled('#cdxAdd')
 p.click('#cdxMarlin')
 assert 'families differ' in p.inner_text('#cdxIssues')
 p.evaluate("""()=>{
  window.chrome??={}
  const b=new EventTarget()
  window.changed=false
  b.postMessage=s=>{
   const [verb,port,baud,seconds,token]=s.split(':')
   if(!['usb-list','listen'].includes(verb))throw Error('unexpected command')
   const data=verb==='usb-list'?{request:s,devices:[{id:'1A86:7523',problem:0}]}:
    port?{serialText:cdxDemo.replace('$100=250','$100=275'),port,baud:+baud,seconds:+seconds,token}:
    {serialPorts:['COM7'],token,hints:{COM7:window.changed?'VID 0403 · PID 6001':'VID 1A86 · PID 7523'}}
   setTimeout(()=>b.dispatchEvent(new MessageEvent('message',{data})),verb==='usb-list'?50:5)
  }
  window.chrome.webview=b
  editor()
 }""")
 p.click('#cdxScan')
 p.get_by_text('CH340 serial bridge',exact=True).wait_for()
 p.select_option('#cdxPort','COM7')
 p.click('#cdxSave')
 p.click('#cdxListen')
 p.wait_for_selector('#cdxAdd:enabled')
 assert 'Changed' in p.inner_text('#cdxRows')
 p.fill('#cdxName','Serial metadata check')
 p.click('#cdxAdd')
 assert p.evaluate("job.connectionDesk.history[0].serial")==dict(port='COM7',baud=115200,hint='VID 1A86 · PID 7523')
 p.click('#cdxDelete')
 p.check('#cdxChanges')
 # Keep the exported example explicitly marked as training after testing bridge reception.
 p.click('#cdxExample')
 p.fill('#cdxText',sample.replace('$100=250','$100=275'))
 assert 'Training data' in p.inner_text('#cdxSource')
 if os.environ.get('DESK_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#cdxHome').screenshot(path=os.environ['DESK_SCREEN'])
 p.fill('#cdxName','Comparison')
 p.click('#cdxAdd')
 p.select_option('#cdxBase','1')
 with p.expect_download() as archive:p.click('#cdxZip')
 if os.environ.get('DESK_ZIP'):archive.value.save_as(os.environ['DESK_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  data=z.read('Diagnostics.json')
  assert len(json.loads(data)['profile']['history'])==2
  assert json.loads(z.read('Analysis.json'))['example']
  assert b'Changed' in z.read('Comparison.csv')
  assert b'CH340' in z.read('Adapters.csv')
 click('Save project')
 assert p.evaluate("job.connectionDesk.port")=='COM7'
 p.evaluate("window.changed=true")
 p.click('#cdxScan')
 p.wait_for_selector('#cdxScan:enabled')
 assert p.is_disabled('#cdxListen') and 'adapter changed' in p.inner_text('#cdxState')
 p.click('#cdxDelete')
 with p.expect_file_chooser() as picker:p.click('#cdxImport')
 picker.value.set_files(dict(name='Diagnostics.json',mimeType='application/json',buffer=data))
 p.locator('#cdxBase option').nth(1).wait_for(state='attached')
 p.click('#cdxLoad')
 p.select_option('#cdxBase','1')
 assert 'Changed' in p.inner_text('#cdxRows')
 assert not errors,errors
 print('Controller diagnostics passed')
