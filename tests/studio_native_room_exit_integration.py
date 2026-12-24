"""Real-disc integration test for the Studio background, NPC route and exit.

Run with: PYTHONPATH=tests python tests/studio_native_room_exit_integration.py DISC IMAGE OUTPUT_DIR
Uses the user's local disc; no game assets are copied into the project.
"""
from pathlib import Path
import os, sys
from PIL import Image
from enemy_import_fights import Game, CROSS
root=Path(sys.argv[3]).resolve()
root.mkdir(parents=True,exist_ok=True)
fields=root/'fields';fields.mkdir(exist_ok=True)
background=Image.open(sys.argv[2]).convert('RGB').resize((320,224))
canvas=Image.new('RGB',(320,240));canvas.paste(background,(0,8));canvas.save(fields/'M002-C000.png')
npcs=root/'Studio-NPCs.tsv';npcs.write_text('2\t-1\t52\t3\t1\t-127\t0\t-5377\t0\t260\tTorres\tStudio test conversation.\t-27,-5377\n')
doors=root/'Studio-Doors.tsv';doors.write_text('2\t-1\t1068\t0\t-5252\t300\t3\n')
os.environ.update(PE_STUDIO_FIELDS=str(fields),PE_STUDIO_NPCS=str(npcs),PE_STUDIO_DOORS=str(doors))
g=Game(Path('build/studio/addons/parasite-eve-pc').resolve(),sys.argv[1],root/'play')
try:
 assert g.room()['map']=='2',g.room()
 g.adv(100)
 log=(g.config/'pe_mods.log').read_text(errors='replace')
 assert 'Studio field M002 camera 0 loaded' in log,log[-3000:]
 assert 'Studio NPC Torres route started at' in log,log[-3000:]
 print('Custom background and native NPC route loaded',flush=True)
 print('Placing Aya at the chosen native exit floor',g.ask('place 69992448 -344195072'),flush=True)
 print('Aya at',g.aya(),flush=True)
 for _ in range(20):
  g.press(CROSS,100)
  room=g.room()
  if room['map']=='3' and room['free']=='1': break
 else: raise AssertionError('Exit did not complete: '+str(g.room()))
 log=(g.config/'pe_mods.log').read_text(errors='replace')
 assert 'restored/studio-door: transfer' in log,log[-3000:]
 print('Native exit reached M003 in free movement',room,flush=True)
finally:g.quit()
