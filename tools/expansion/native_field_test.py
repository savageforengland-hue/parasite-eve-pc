"""Export a native M010 replacement from the editor and verify its structure."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,zipfile
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945});p.set_default_timeout(30000)
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 p.locator('.maplist button').filter(has_text='M010').first.click()
 click('Use in selected room')
 with p.expect_file_chooser() as f:click('Import background')
 f.value.set_files(sys.argv[2])
 with p.expect_download() as d:click('Export native backgrounds')
 d.value.save_as('/tmp/studio-native-fields.zip')
 with zipfile.ZipFile('/tmp/studio-native-fields.zip') as z:
  assert z.testzip() is None
  data=z.read('M010-C000.png')
  assert data[:8]==b'\x89PNG\r\n\x1a\n'
  assert int.from_bytes(data[16:20],'big')==320 and int.from_bytes(data[20:24],'big')==240
 print('Editor exported native map and camera image')
