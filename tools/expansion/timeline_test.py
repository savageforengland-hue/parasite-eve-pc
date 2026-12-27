"""Test timeline with Disc 1, Subway-Squad.json and a screenshot output path."""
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
 p.on("dialog",lambda d:d.accept())
 with p.expect_file_chooser() as f:click('Open')
 f.value.set_files(sys.argv[2])
 p.get_by_role('button',name='Studio room 451 - Subway').first.click(timeout=6000)
 click('Enemies')
 click('Edit skeletal timeline')
 p.get_by_label('Frame',exact=True).fill('15')
 p.wait_for_timeout(500)
 p.screenshot(path=sys.argv[3])
 click('Play')
 p.wait_for_timeout(550)
 click('Pause')
 p.get_by_label('Frame',exact=True).fill('10')
 p.get_by_label('X',exact=True).fill('27')
 p.get_by_label('X',exact=True).press('Tab')
 assert '8 keys' in p.locator('dialog[open]').inner_text()
 click('Save timeline')
 p.get_by_text('8 keys',exact=False).wait_for()
 assert not errors,errors
 print('Timeline scrub, playback, key edits and save passed')
