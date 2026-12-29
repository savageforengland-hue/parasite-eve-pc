"""Pass Disc 1, Station-Live project and screenshot path."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945}); p.set_default_timeout(60000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 p.on("dialog",lambda d:d.accept())
 with p.expect_file_chooser() as f:click('Open')
 f.value.set_files(sys.argv[2])
 p.set_default_timeout(14000)
 click('Studio room 451 - Subway')
 def menu(name):return p.locator('nav summary').filter(has_text=name)
 import wave,tempfile,json
 temp=tempfile.TemporaryDirectory()
 root=Path(temp.name)
 menu('Assets').click();click('Sounds')
 p.evaluate("""()=>{
  window.probes=[];
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
   if(probes.length<2)probes.push([0,1].map(i=>this.buffer.getChannelData(i).some(v=>v!==0)));
   return start.apply(this,args);
  };
 }""")
 click("Left")
 p.wait_for_function("probes.length===1")
 click("Right")
 p.wait_for_function("probes.length===2")
 assert p.evaluate("probes")==[[True,False],[False,True]]
 print("Speaker channel isolation passed",flush=True)
 with wave.open(str(root/'probe.wav'),'wb') as w:
  w.setparams((1,2,44100,0,'NONE',''))
  w.writeframes(b'\x00\x20'*44100)
 with p.expect_file_chooser() as f:click('＋ Import file')
 f.value.set_files(root/'probe.wav')
 cv=p.locator('article canvas');cv.wait_for()
 box=cv.bounding_box()
 p.mouse.move(box['x']+box['width']*.25,box['y']+50);p.mouse.down()
 p.mouse.move(box['x']+box['width']*.75,box['y']+50);p.mouse.up()
 p.get_by_label('Fade in (seconds)').fill('0.1');p.keyboard.press('Tab')
 click('Use as ambience')
 with p.expect_download() as d:click('Save WAV')
 p.evaluate("""()=>{
  window.probes=[];
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
   if(probes.length<2)probes.push([0,1].map(i=>this.buffer.getChannelData(i).some(v=>v!==0)));
   return start.apply(this,args);
  };
 }""")
 click("Left")
 p.wait_for_function("probes.length===1")
 click("Right")
 p.wait_for_function("probes.length===2")
 assert p.evaluate("probes")==[[True,False],[False,True]]
 print("Speaker channel isolation passed",flush=True)
 with wave.open(str(d.value.path())) as w:
  assert abs(w.getnframes()-22050)<200
  assert w.readframes(1)==bytes(4)
  w.setpos(6000);assert w.readframes(1)!=bytes(4)
 print('audio OK')
 menu('Story').click();click('Events');click('＋ Room entry');click('＋ Dialogue choice')
 p.get_by_label('Question',exact=True).fill('Help the passenger?');p.keyboard.press('Tab')
 click('＋ Move NPC');p.locator('article label').filter(has_text='NPC').locator('select').last.select_option(label='Walker')
 p.get_by_label('Run if').last.select_option(index=1)
 p.screenshot(path=sys.argv[3])
 click('＋ Cutscene')
 with p.expect_download() as d:click('Save')
 data=json.loads(d.value.path().read_text())
 room=data['rooms'][1];npc,door,entry=room['objects']
 npc["route"]=[]  # Keep the actor at the destination while the save is checked.
 decision,move,*scene=entry['events']
 move["x"]+=20
 scene[1]['value']='Arrival'
 door.update(events=[],locked=True,x=room['x'],y=room['y'])
 enemy=dict(door,x=666,y=336,kind='Enemy',id='foe',name='Guard',hp=1,events=[],nativeDoor=False)
 room['objects'].append(enemy)
 yes=decision['key']+'/yes'
 entry['events']+=[dict(op='Battle',value='foe',when=yes),dict(op='Give',value='Pass',when=yes),dict(op='Unlock',value=door['id'],when=yes)]
 (root/'test.json').write_text(json.dumps(data))
 with p.expect_file_chooser() as f:click('Open')
 f.value.set_files(root/'test.json')
 p.wait_for_timeout(400)
 assert not p.locator("#note").text_content()
 for answer in ['No','Retreat','Attack']:
  click('Studio room 451 - Subway')
  click('▶ Test room')
  click('No' if answer=='No' else 'Yes')
  click('Continue')
  if answer!='No':click(answer)
  if answer=='Attack':
   click('Continue')
   assert 'Pass' in p.locator('#play').inner_text()
  if answer=='Attack':
   with p.expect_download() as progress:click('Save progress')
   progress.value.save_as(root/'save.json')
   state=json.loads((root/'save.json').read_text())
   assert yes in state['decisions'].values() and door['id'] in state['unlocked']
   print(state["bag"],state["npcPositions"][npc["id"]],move["x"])
   assert 'Pass' in state['bag'] and state['npcPositions'][npc['id']]['x']==move['x']
   with p.expect_file_chooser() as picker:click('Load progress')
   picker.value.set_files(root/'save.json')
   p.wait_for_timeout(350)
  p.locator("#play button").filter(has_text="Exit to M003").click()
  if answer!='Attack':click('Back')
  else:p.get_by_text('M003 destination',exact=True).wait_for()
  click('Stop test')
  print(answer,'OK')
 assert not errors,errors
