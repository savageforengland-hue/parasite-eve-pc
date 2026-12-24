"""Headless Disc 1 Studio independent field smoke test."""
from pathlib import Path
import os,sys
from PIL import Image
from enemy_import_fights import Game,CROSS
root=Path(sys.argv[3]).resolve(); root.mkdir(parents=True,exist_ok=True)
# Optional exported project folder, with the same start, NPC and door coordinates.
if len(sys.argv)>4:
 content=Path(sys.argv[4]).resolve()
 fields=content/'fields'
 rooms=content/'Studio-Rooms.tsv'
 npcs=content/'Studio-NPCs.tsv'
 doors=content/'Studio-Doors.tsv'
else:
 fields=root/'fields';fields.mkdir(exist_ok=True)
 image=Image.open(sys.argv[2]).convert('RGB').resize((320,224));canvas=Image.new('RGB',(320,240));canvas.paste(image,(0,8));canvas.save(fields/'M451-C000.png')
 rooms=root/'Studio-Rooms.tsv';rooms.write_text('451\t2\t320\t2400\t0\t0\t2\tv1\n-1400\t-700\t1400\t-700\t1400\t1100\tf\n-1400\t-700\t1400\t1100\t-1400\t1100\tf\n')
 npcs=root/'Studio-NPCs.tsv';npcs.write_text('451\t-1\t52\t3\t1\t-127\t0\t0\t0\t260\tTorres\tWelcome to the Studio room.\t-27,0\n')
 doors=root/'Studio-Doors.tsv';doors.write_text('2\t-1\t1068\t0\t-5252\t300\t451\n451\t-1\t800\t0\t0\t300\t3\n')
os.environ.update(PE_STUDIO_FIELDS=str(fields),PE_STUDIO_ROOMS=str(rooms),PE_STUDIO_DOORS=str(doors),PE_STUDIO_NPCS=str(npcs))
g=Game(Path('build/studio/addons/parasite-eve-pc').resolve(),sys.argv[1],root/'play')
def enter(target):
 g.ask('place 69992448 -344195072' if target==451 else 'place 52428800 0')
 for _ in range(30):
  g.press(CROSS,100); current=g.room()
  if current['map']==str(target) and current['free']=='1': return current
 raise AssertionError('Could not enter M%03d: %s'%(target,g.room()))
try:
 assert g.room()['map']=='2'
 print('Entered Studio room',enter(451),flush=True)
 assert g.aya()==(0,0)
 assert len(g.ask('actors').split())==1
 g.raw(f'capture {root / "room"}')
 g.press(CROSS,50)
 g.raw(f'capture {root / "talk"}')
 for i in range(3): g.press(CROSS,30)
 g.adv(180,32)
 print('Boundary',g.ask('actors'),flush=True)
 g.raw(f'capture {root / "edge"}')
 g.adv(120,32)
 print('Held against boundary',g.ask('actors'),flush=True)
 # Holding Right for 300 ticks would travel over 5,000 units without clipping.
 x,z=g.aya()
 assert 500*65536 < x < 1400*65536 and abs(z)<1100*65536,(x,z)
 g.adv(50)
 log=(g.config/'pe_mods.log').read_text(errors='replace')
 assert 'Studio NPC Torres dialogue opened' in log,log[-3000:]
 assert 'Studio independent M451:' in log
 assert Image.open(root/'room.ppm').convert('L').getextrema()[1]>40, 'black field'
 assert 'Studio field M451 camera 0 loaded' in log,log[-3000:]
 assert 'Studio NPC Torres route started at' in log,log[-3000:]
 print('Studio background loaded on separate room',flush=True)
 print('Exited Studio room',enter(3),flush=True)
finally:g.quit()
