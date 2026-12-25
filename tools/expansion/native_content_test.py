from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,zipfile
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945});p.set_default_timeout(30000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.add_init_script("window.studioDesktop={onSave(){},installGameContent:async files=>{window.installed=Object.keys(files).sort();return {backup:'old'}},launchGame:async()=>{window.launched=true;return {started:true}}}")
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 def fill(label,value):
  q=p.get_by_label(label,exact=True).last;q.fill(value);q.press('Tab')
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 p.locator('.maplist button').filter(has_text='M002').first.click();click('Use in selected room');click('＋ NPC')
 fill('Name','Torres');fill('Dialogue','Torres: This is a test.');p.get_by_label('Native game model').select_option('torres');click('Pick native floor position')
 cv=p.locator('#field');box=cv.bounding_box();cv.click(position={'x':790/960*box['width'],'y':310/540*box['height']});p.get_by_label('Native world X').wait_for()
 click('Room settings')
 with p.expect_file_chooser() as f:click('Import background')
 f.value.set_files(sys.argv[2]);p.get_by_text('Native target M002',exact=False).wait_for()
 click('Enemies');click('＋ New enemy');fill('Native pack name','Tester');fill('Maximum HP','123');fill('Attack power','40')
 click('Game content')
 p.get_by_text('Backgrounds · 1',exact=True).wait_for();p.get_by_text('NPCs · 1',exact=True).wait_for();p.get_by_text('Enemy rules · 1',exact=True).wait_for()
 p.screenshot(path='/workspace/Studio-Game-Content.png')
 with p.expect_download() as d:click('Save game content ZIP')
 with zipfile.ZipFile(d.value.path()) as z:
  assert set(z.namelist())=={'fields/M002-C000.png','Studio-NPCs.tsv','Studio-Battles.tsv','READ-ME.txt'}
  assert z.read('fields/M002-C000.png')[:8]==b'\x89PNG\r\n\x1a\n'
  assert b'Torres: This is a test.' in z.read('Studio-NPCs.tsv')
  assert b'Tester\t123\t1\t0:40:100' in z.read('Studio-Battles.tsv')
 click('Install into bundled game');p.wait_for_function('Array.isArray(window.installed)')
 click('Start bundled game');p.wait_for_function('window.launched === true')
 assert p.evaluate('window.installed')==['READ-ME.txt','Studio-Battles.tsv','Studio-NPCs.tsv','fields/M002-C000.png']
 assert not errors,errors
 print('Guided native content ZIP and install handoff passed')
