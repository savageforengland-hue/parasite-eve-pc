"""Verify a reusable enemy, script and two independent encounters against Disc 1."""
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
 def fill(label,value):
  q=p.get_by_label(label,exact=True).last;q.fill(value);q.press('Tab')
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 click('Models')
 with p.expect_file_chooser() as f:click('＋ Import file')
 f.value.set_files(sys.argv[2]);p.get_by_text('animated',exact=True).first.wait_for()
 click('Enemies');click('＋ New enemy')
 fill('Enemy name','Sentinel');p.get_by_label('Enemy model').select_option(label='animated')
 p.get_by_label('Enemy animation').wait_for();assert 'Walk' in p.get_by_label('Enemy animation').inner_text()
 fill('Maximum HP','3');fill('Attack power','7');fill('Action name','Claw')
 click('＋ Add battle action');p.locator('select').filter(has=p.locator('option[value=Message]')).last.select_option('Message');fill('Message','A warning cry.')
 p.locator('[aria-label="Enemy model viewer"] canvas').wait_for()
 p.wait_for_timeout(1300);p.evaluate('window.scrollTo(0,0)');p.screenshot(path='/workspace/Studio-Enemy-Editor.png')
 click('Disc scenes');click('Use in selected room');click('＋ Enemy')
 p.get_by_label('Enemy definition').select_option(label='Sentinel');fill('Y','330')
 click('Copy room')
 with p.expect_download() as d:click('Save')
 d.value.save_as('/tmp/enemy08.json')
 project=json.loads(Path('/tmp/enemy08.json').read_text());enemy=project['enemies'][0]
 markers=[o for room in project['rooms'] for o in room['objects'] if o['kind']=='Enemy']
 assert len(markers)==2 and markers[0]['id']!=markers[1]['id'] and all(o['enemyId']==enemy['id'] for o in markers)
 assert enemy['hp']==3 and enemy['script'][0]['value']==7 and enemy['script'][1]['op']=='Message'
 with p.expect_file_chooser() as f:click('Open')
 f.value.set_files('/tmp/enemy08.json');click('Enemy 1');p.get_by_label('Enemy definition').wait_for()
 click('▶ Test room');p.get_by_role('button',name='E  ·  Enemy 1',exact=True).wait_for();p.keyboard.press('e')
 p.get_by_text('Sentinel · HP 3',exact=True).wait_for();click('Attack')
 p.get_by_text('Claw · 7 damage',exact=True).wait_for();click('Continue')
 assert 'HP 93' in p.locator('#play').inner_text();click('Attack')
 p.get_by_text('A warning cry.',exact=True).wait_for();click('Continue');click('Attack')
 p.get_by_text('Won',exact=True).wait_for();click('Continue')
 with p.expect_download() as d:click('Save progress')
 progress=json.loads(d.value.path().read_text());assert len(progress['done'])==1 and markers[0]['id'] not in progress['done']
 assert not errors,errors
 print('Reusable enemy, model, two encounters, scripted attack and message passed')
