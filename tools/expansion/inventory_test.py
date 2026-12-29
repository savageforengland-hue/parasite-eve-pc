"""Headless editor test. Pass Disc 1 and the desired screenshot path."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,zipfile
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945}); p.set_default_timeout(60000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 p.locator('nav summary').filter(has_text='Story').click()
 click('Events');click('＋ Room entry');click('＋ Give inventory item')
 search=p.get_by_label("Filter inventory items")
 search.fill("medicine 4")
 control=p.locator("article select").last
 assert control.evaluate("s=>[...s.options].filter(o=>o.value&&!o.hidden).some(o=>o.value==='9')")
 control.select_option('9')
 assert "MEDICINE 4" in control.evaluate("s=>s.selectedOptions[0].text")
 assert p.get_by_role('button',name='＋ Start battle',exact=True).count()==0
 p.screenshot(path=sys.argv[2])
 click("Game content")
 assert p.get_by_role('button',name='Save game content ZIP').is_enabled()
 with p.expect_download() as download:click('Save game content ZIP')
 with zipfile.ZipFile(download.value.path()) as z:
  assert b'Inventory\t9' in z.read('Studio-Story.tsv')
  assert 'Studio-Rooms.tsv' in z.namelist()
 assert not errors, errors
 print("Inventory search, selection and disc-only package passed")
