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
 click('Live monitor')
 assert p.is_disabled('#lmStart')
 p.click('#lmDemo')
 assert 'Alarm' in p.inner_text('#lmPoint')
 p.locator('#lmSeek').evaluate("(e)=>{e.value=14;e.dispatchEvent(new Event('input'))}")
 assert 'Inspecting' in p.inner_text('#lmPoint')
 if os.environ.get('LM_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#lmHome').screenshot(path=os.environ['LM_SCREEN'])
 with p.expect_download() as archive:p.click('#lmExport')
 if os.environ.get('LM_ZIP'):archive.value.save_as(os.environ['LM_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'Hard limit' in z.read('Events.csv')
  data=z.read('Session.json')
 p.evaluate("""()=>{
  window.chrome??={}
  const b=new EventTarget()
  window.sent=[]
  window.emitBatch=d=>b.dispatchEvent(new MessageEvent('message',{data:{...window.req,...d}}))
  b.postMessage=s=>{
   sent.push(s)
   const [verb,port,baud,seconds,token]=s.split(':')
   if(verb==='usb-list')setTimeout(()=>emitBatch({request:s,devices:[{id:'1A86:7523',problem:0}]}),25)
   else if(verb==='listen')setTimeout(()=>emitBatch({serialPorts:['COM7'],token,hints:{COM7:'VID 1A86 · PID 7523'}}),5)
   else if(verb==='watch')window.req={token,port,baud:+baud,seconds:+seconds}
   else if(verb!=='watch-stop')throw Error('Unexpected request')
  }
  window.chrome.webview=b
  editor()
 }""")
 p.click('#lmScan')
 p.get_by_text('1 port detected.',exact=False).first.wait_for()
 p.select_option('#lmPort','COM7')
 assert 'CH340' in p.inner_text('#lmAdapter')
 p.click('#lmStart')
 def send(**args):p.evaluate('d=>emitBatch(d)',args)
 send(token='other-session',offset=0,chunk='ALARM:9',elapsed=50)
 a='Grbl 1.1h\r\n<Idle|MPos:1,2'
 send(offset=0,chunk=a,elapsed=100)
 assert 'Waiting for complete' in p.inner_text('#lmState')
 b=',3|FS:0,0>\r\n'
 send(offset=len(a),chunk=b,elapsed=400)
 assert 'Idle' in p.inner_text('#lmPoint')
 send(offset=len(a+b),chunk='ok\n',elapsed=2500)
 assert 'Stale' in p.inner_text('#lmPoint')
 send(offset=len(a+b)+3,chunk='',elapsed=4700)
 assert 'stale' in p.inner_text('#lmIssues')
 p.click('#lmStop')
 assert p.evaluate('sent.at(-1)==="watch-stop:"+req.token')
 send(complete=True,total=len(a+b)+3,reason='Stopped')
 assert 'Stopped' in p.inner_text('#lmState')
 p.click('#lmStart')
 send(offset=8,chunk='unexpected',elapsed=10)
 assert 'invalid receive batch' in p.inner_text('#lmState')
 with p.expect_file_chooser() as picker:p.click('#lmImport')
 picker.value.set_files(dict(name='Session.json',mimeType='application/json',buffer=data))
 p.get_by_text('Imported · Simulated controller',exact=True).wait_for()
 p.click('#lmLatest')
 assert 'Alarm' in p.inner_text('#lmPoint')
 p.click('#lmStart')
 click('Controller diagnostics')
 assert p.evaluate('sent.at(-1)==="watch-stop:"+req.token')
 assert not errors,errors
 print('Live monitor passed')
