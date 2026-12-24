"""Edit and export a native room exit using the user's Disc 1 floor."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1500,'height':945}); page.set_default_timeout(45000)
 errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 page.goto('http://localhost/editor')
 def click(name): page.get_by_role('button',name=name,exact=True).first.click()
 with page.expect_file_chooser() as f: click('Choose disc image')
 f.value.set_files(sys.argv[1]); page.locator('article canvas').wait_for()
 page.locator('.maplist button').filter(has_text='M002').first.click(); click('Use in selected room'); click('＋ Door')
 page.get_by_label('Enable native exit',exact=True).check()
 dest=page.get_by_label('Destination map number',exact=True);dest.fill('3');dest.press('Tab')
 click('Pick native exit position');cv=page.locator('#field');box=cv.bounding_box()
 cv.click(position={'x':790/960*box['width'],'y':310/540*box['height']})
 page.get_by_label('Native world X',exact=True).wait_for()
 with page.expect_download() as d: click('Export native exits')
 fields=d.value.path().read_text().splitlines()[1].split('\t')
 assert len(fields)==7 and fields[:2]==['2','-1'] and fields[-1]=='3', fields
 click('Game content');assert page.get_by_text('Native exits · 1',exact=True).count()==1
 assert not errors,errors
 print('Native exit selection and export passed', fields)
 b.close()
