"""Exercise drawing, validation, persistence, and movement in a real-disc room."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945});p.set_default_timeout(30000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 click('Use in selected room')
 with p.expect_file_chooser() as f:click('Import background')
 f.value.set_files(sys.argv[2]);p.wait_for_timeout(500)
 cv=p.locator('#field'); box=cv.bounding_box()
 def pt(x,y):cv.click(position={'x':x/960*box['width'],'y':y/540*box['height']})
 click('Draw walk area')
 for x,y in [(400,200),(800,500),(800,200),(400,500)]:pt(x,y)
 click('Finish area')
 assert 'non-crossing' in p.locator('#note').inner_text()
 click('Cancel area')
 click('Draw walk area')
 for x,y in [(500,190),(740,190),(820,510),(210,510)]:pt(x,y)
 click('Finish area')
 assert p.get_by_text('Clear walk area',exact=True).is_visible()
 p.wait_for_timeout(4000)
 p.screenshot(path='/workspace/Studio-0.6-Walk-Area.png')
 with p.expect_download() as d:click('Save')
 d.value.save_as('/workspace/Subway-Field-Project.json')
 project=json.loads(Path('/workspace/Subway-Field-Project.json').read_text())
 assert len(project['rooms'][0]['walkArea'])==4
 assert len(project['rooms'][0]['walkTriangles'])==128
 with p.expect_file_chooser() as f:click('Open')
 f.value.set_files('/workspace/Subway-Field-Project.json')
 assert p.get_by_role('button',name='Clear walk area').is_visible()
 click('▶ Test room');p.wait_for_timeout(500)
 p.screenshot(path='/workspace/Studio-0.6-Subway-Playtest.png')
 p.keyboard.down('ArrowLeft');p.wait_for_timeout(3500);p.keyboard.up('ArrowLeft')
 with p.expect_download() as d:click('Save progress')
 progress=json.loads(d.value.path().read_text())
 assert 330<=progress['x']<=400, progress['x']
 assert not errors,errors
 print('Background import, drawn area, project save and movement boundary passed',progress['x'])
