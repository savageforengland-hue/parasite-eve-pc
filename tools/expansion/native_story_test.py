"""Export the Station-Live fixture and an audio probe through the desktop renderer."""
from pathlib import Path
import sys,io,base64,wave,json,zipfile
from playwright.sync_api import sync_playwright
disc,project,folder=map(Path,sys.argv[1:4])
folder.mkdir(exist_ok=True)
p=json.loads(project.read_text())
r=p['rooms'][1]
npc,door=r['objects']
npc.update(choiceEnabled=False,events=[],route=[])
door.update(locked=True,events=[dict(op='Require',value='Pass')])
enemy=dict(kind='Enemy',name='Guard',enemyId=p['enemies'][0]['id'],id='guard',events=[],**npc['battleSpawn'])
def step(op,value='',**kw):return dict(op=op,value=value,**kw)
p["rooms"][0]["angles"]={"1":r["bg"]}
p["rooms"][0]["objects"].append(dict(kind="Event",id="disc-intro",name="Arrival",enter=True,x=420,y=300,
    events=[step("Inventory","9"),step("Cut","1"),step("Wait",1),step("Cut","0")]))
steps=[step('Wait',5),step('Fade',50),step('Focus',npc['id']),step('Fade',0),
       step('MoveNPC',npc['id'],x=620,y=380),step('Walk',npc['id']),
       step('Focus'),step('Sound','fx'),step('Decision','Help the passenger?',yes='Help',no='Leave',key='help'),
       step('Say','Thank you.',when='help/yes'),step('Battle','guard',when='help/yes'),
       step('Give','Pass',when='help/yes'),step('Unlock',door['id'],when='help/yes')]
r['objects'] += [enemy,dict(kind='Event',id='opening',name='Opening',enter=True,x=r['x'],y=r['y'],events=steps)]
buf=io.BytesIO()
with wave.open(buf,'wb') as w:
 w.setparams((1,2,44100,0,'NONE',''));w.writeframes(b'\x00\x20'+bytes(88198))
r.update(music='music',ambience='air')
p['sounds']=[dict(id=k,name=k,type='Sounds',loop=k!='fx',volume=60,rate=100,**{'from':0},to=0,src='data:audio/wav;base64,'+base64.b64encode(buf.getvalue()).decode()) for k in ('music','air','fx')]
(folder/'test.json').write_text(json.dumps(p))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page()
 page.on('pageerror',lambda e:print(e))
 page.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 page.goto('http://localhost/editor')
 def click(title):page.get_by_role('button',name=title,exact=True).first.click()
 for button,path in [('Choose disc image',disc),('Open',folder/'test.json')]:
  with page.expect_file_chooser() as f:click(button)
  f.value.set_files(path)
  if button=='Choose disc image':page.locator('article canvas').wait_for(timeout=60000)
 click('Studio room 451 - Subway')
 click('Game content')
 print(page.locator('article').inner_text()[-450:],flush=True)
 with page.expect_download() as d:click('Save game content ZIP')
 with zipfile.ZipFile(d.value.path()) as z:
  assert 'fields/M002-C128.png' in z.namelist()
  assert 'audio/A003.wav'  in z.namelist()
  z.extractall(folder)
 print((folder/'Studio-Story.tsv').read_text())
