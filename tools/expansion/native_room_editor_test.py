"""Export one separately numbered, template-backed room from a user's local disc."""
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
 p.locator('.maplist button').filter(has_text='M002').first.click();click('Use in selected room')
 p.get_by_label('Use a separate room number',exact=True).check()
 assert p.get_by_label('Studio room number (451–999)',exact=True).input_value()=='451'
 with p.expect_file_chooser() as f:click('Import background')
 f.value.set_files(sys.argv[2]);p.get_by_text('Native target M451',exact=False).wait_for()
 click('＋ Door');p.get_by_label('Enable native exit',exact=True).check()
 dest=p.get_by_label('Destination map number',exact=True);dest.fill('3');dest.press('Tab')
 click('Pick native exit position');cv=p.locator('#field');box=cv.bounding_box()
 cv.click(position={'x':790/960*box['width'],'y':310/540*box['height']})
 p.get_by_label('Native world X',exact=True).wait_for()
 click('Game content')
 p.get_by_text('Separate room numbers · 1',exact=True).wait_for()
 with p.expect_download() as d:click('Save game content ZIP')
 with zipfile.ZipFile(d.value.path()) as z:
  assert 'fields/M451-C000.png' in z.namelist(),z.namelist()
  assert z.read('Studio-Rooms.tsv').splitlines()[1]==b'451\t2'
  assert z.read('Studio-Doors.tsv').splitlines()[1].startswith(b'451\t-1\t')
 assert not errors,errors
 print('Studio room authoring and virtual map export passed')
 b.close()
