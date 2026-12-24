"""Export a disc NPC using an original map's projected native walk triangles."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945});p.set_default_timeout(30000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 p.locator('.maplist button').filter(has_text='M002').first.click();click('Use in selected room');click('＋ NPC')
 p.get_by_label('Dialogue',exact=True).fill('Torres: Welcome to the station.');p.get_by_label('Dialogue',exact=True).press('Tab')
 p.get_by_label('Native disc model').select_option('torres');click('Pick native floor position')
 cv=p.locator('#field');box=cv.bounding_box();cv.click(position={'x':790/960*box['width'],'y':310/540*box['height']})
 p.get_by_label('Native world X').wait_for()
 click('Pick native route points')
 cv.click(position={'x':800/960*box['width'],'y':310/540*box['height']})
 p.get_by_text('1 native route points.',exact=False).wait_for()
 click('Finish native route')
 with p.expect_download() as d:click('Export native NPCs')
 text=d.value.path().read_text();fields=text.splitlines()[1].split('\t')
 assert len(fields)==13 and fields[:5]==['2','-1','52','3','1'] and fields[-2]=='Torres: Welcome to the station.' and ',' in fields[-1]
 assert not errors,errors
 print('Native disc NPC position and TSV export passed',fields[:10])
