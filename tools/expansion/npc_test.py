from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945});p.set_default_timeout(30000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(s):p.get_by_role('button',name=s,exact=True).first.click()
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 click('Models')
 with p.expect_file_chooser() as f:click('＋ Import file')
 f.value.set_files(sys.argv[2]);p.get_by_text('animated',exact=True).first.wait_for()
 click('Disc scenes');click('Use in selected room')
 click('＋ NPC')
 p.get_by_label('Name',exact=True).last.fill('Station attendant');p.get_by_label('Name',exact=True).last.press('Tab')
 p.get_by_label('NPC model').select_option(label='animated')
 p.get_by_label('Dialogue',exact=True).fill('The station is closed.');p.get_by_label('Dialogue',exact=True).press('Tab')
 p.get_by_label('NPC animation').wait_for()
 assert 'Walk' in p.get_by_label('NPC animation').inner_text()
 click('Draw walking route');cv=p.locator('#field');box=cv.bounding_box()
 def pt(x,y): cv.click(position={'x':x/960*box['width'],'y':y/540*box['height']})
 pt(650,270);pt(650,370);click('Finish route')
 p.wait_for_timeout(2200);p.screenshot(path='/workspace/Studio-NPC-Editor.png')
 with p.expect_download() as d:click('Save')
 d.value.save_as('/tmp/npc-project.json')
 project=json.loads(Path('/tmp/npc-project.json').read_text());npc=project['rooms'][0]['objects'][0]
 assert npc['name']=='Station attendant' and npc['dialogue']=='The station is closed.' and len(npc['route'])==2 and npc['model']
 with p.expect_file_chooser() as f:click('Open')
 f.value.set_files('/tmp/npc-project.json');p.get_by_label('NPC model').wait_for()
 click('▶ Test room');p.wait_for_timeout(2000);p.screenshot(path='/workspace/Studio-NPC-Playtest.png')
 with p.expect_download() as d:click('Save progress')
 v=json.loads(d.value.path().read_text());spot=v['npcPositions'][npc['id']]
 assert spot['x'] > npc['x']+20,spot
 click('Stop test');p.get_by_label('Walking speed (pixels per second)').fill('1');p.get_by_label('Walking speed (pixels per second)').press('Tab')
 p.get_by_label('X',exact=True).last.fill('480');p.get_by_label('X',exact=True).last.press('Tab')
 p.get_by_label('Y',exact=True).last.fill('330');p.get_by_label('Y',exact=True).last.press('Tab')
 click('▶ Test room');p.wait_for_timeout(1000)
 p.get_by_role('button',name='E  ·  Station attendant',exact=True).wait_for();p.keyboard.press('e')
 p.get_by_text('The station is closed.',exact=True).wait_for();click('Continue')
 assert not errors,errors
 print('NPC model, animation, route, saved progress and dialogue passed')
