"""Open the same browser profile with the previous release and current build and check saved data."""
import os,sys
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 browser=w.chromium.launch(executable_path=os.environ.get('OMEGA_CHROME','/usr/bin/chromium'))
 ctx=browser.new_context(viewport={'width':1400,'height':920})
 p=ctx.new_page()
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.set_default_timeout(15000)
 def page(path):
  p.unroute_all()
  p.route('http://localhost/**',lambda route: route.fulfill(path=path,content_type='text/html'))
  p.goto('http://localhost/',timeout=90000)
 def click(text):p.get_by_text(text,exact=True).first.click()
 page(sys.argv[1])
 p.evaluate("edit('CNC-002'); update('name','RC1 job'); save(); update('name','Revised');save();browse()")
 click('Backups')
 with p.expect_download() as archive:p.locator('#backupJobs').click()
 click('Close')
 p.evaluate("edit('PAP-001');update('name','Unsaved paper draft');dirty=false")
 page('Omega.html')
 click('Restore')
 assert p.evaluate("job.name==='Unsaved paper draft' && dirty")
 click('Save project');click('Library')
 p.evaluate("browse('jobs')")
 click('Revised');click('History')
 assert p.locator('#versions button').count()==2
 click('Close')
 click('Equipment record')
 p.locator('#f_make').fill('Example works')
 p.locator('#f_travelX').fill('1200')
 p.locator('#f_travelY').fill('900')
 click('Equipment presets')
 p.locator('#equipLabel').fill('Shop router')
 click('Save settings');click('Close')
 p.locator('#f_travelX').fill('1500')
 click('Equipment presets')
 p.once('dialog',lambda d:d.accept())
 click('Apply settings')
 assert p.evaluate("job.travelX===1200 && job.name==='Revised'")
 assert p.locator('#saveState').inner_text()=='Unsaved changes'
 click('Save project')
 click('Library')
 click('Backups')
 with p.expect_file_chooser() as restore:click('Choose backup')
 restore.value.set_files(archive.value.path())
 click('Restore copies')
 assert p.evaluate("saved.length===3 && saved[0].p.name.includes('restored')")
 p.locator('#help').click()
 p.locator('#manualSearch').fill('DXF')
 assert p.locator('#lessons details').count()>0
 with p.expect_download() as helpfile:click('Download manual')
 assert 'Readiness' in helpfile.value.path().read_text()
 if os.environ.get('MANUAL_FILE'):helpfile.value.save_as(os.environ['MANUAL_FILE'])
 click('Close')
 p.evaluate("edit('CNC-002')")
 click('CAD')
 source=b'<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="50mm" viewBox="10 20 200 100"><rect x="10" y="20" width="200" height="100"/><circle cx="100" cy="55" r="20"/><ellipse cx="50" cy="50" rx="10" ry="20"/><g data-layer="Score"><line x1="12" y1="20" x2="80" y2="48"/></g><polygon points="20,40 32,53 44,40"/></svg>'
 with p.expect_file_chooser() as svg:click('Import SVG')
 p.once('dialog',lambda d:d.accept())
 svg.value.set_files({'name':'labels.svg','mimeType':'image/svg+xml','buffer':source})
 p.locator('#objects button').nth(4).wait_for()
 assert p.locator('#cw').input_value()=='100'
 assert p.locator('#ch').input_value()=='50'
 assert p.evaluate("job.roles[3]==='Score'")
 with p.expect_download() as dxf:click('Export DXF')
 click('Undo')
 with p.expect_file_chooser() as inp:click('Import DXF')
 p.once('dialog',lambda d:d.accept())
 inp.value.set_files(dxf.value.path())
 p.locator('#objects button').nth(4).wait_for()
 assert p.evaluate("job.roles[3]==='Score'")
 assert p.locator('#cw').input_value()=='100'
 if os.environ.get('CAD_FILE'):
  p.evaluate("document.querySelector('#toast').style.display='none';scrollTo(0,0)")
  click('Fit selection');p.wait_for_timeout(250);p.screenshot(path=os.environ['CAD_FILE'],full_page=True)
 assert not errors,errors
 print('Browser profile migration, equipment, manual and CAD exchange passed')
