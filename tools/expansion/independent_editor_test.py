"""Create a Studio field without selecting a template. Supply Disc 1 and a PNG."""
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
 click('Field')
 click('＋ Independent room')
 assert p.get_by_label('Independent room',exact=True).is_checked()
 with p.expect_file_chooser() as f:click('Import background')
 f.value.set_files(sys.argv[2])
 p.get_by_text('Independent field · 0 triangles').wait_for()
 click('Draw walk area')
 cv=p.locator('#field')
 for x,y in [(105,150),(865,150),(925,500),(45,500)]:
  box=cv.bounding_box()
  cv.click(position={'x':x/960*box['width'],'y':y/540*box['height']})
 click('Finish area')
 p.get_by_text('Independent field · 128 triangles').wait_for()
 click('Copy room')
 assert p.get_by_label('Studio room number (451–999)',exact=True).input_value()=='452'
 click('Game content')
 with p.expect_download() as d:click('Save game content ZIP')
 with zipfile.ZipFile(d.value.path()) as z:
  rows=z.read('Studio-Rooms.tsv').splitlines()
  assert len(rows)==259
  for number,index in [(451,1),(452,130)]:
   assert rows[index]==f'{number}\t2\t320\t2400\t0\t0\t128\tv1'.encode(),rows[index]
   assert f'fields/M{number}-C000.png' in z.namelist()
 assert not errors,errors
 print('Two independent rooms exported with distinct IDs and 128 triangles each.')
 b.close()
