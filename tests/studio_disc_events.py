from pathlib import Path
import os,sys
from enemy_import_fights import Game,CROSS,wait_battle,wait_home
disc,content,root=[Path(a).resolve() for a in sys.argv[1:4]]
root.mkdir()
from shutil import copytree,copyfile
content=copytree(content,root/'content')
copyfile(content/'fields/M451-C000.png',content/'fields/M002-C128.png')
story=content/'Studio-Story.tsv'
with story.open('a') as f:
 for row in ['door 1 0 0 -','cut 1 0 0 -','Wait 12 0 0 -','cut 0 0 0 -','focus 65 -60 0 -','Wait 15 0 0 -','Fade 50 0 0 -','Fade 0 0 0 -','walk 0 1080 -5252 -','battle 1150 -5252 10 Platform Guard','Inventory 8 0 0 -','stop 0 0 0 -']:
    f.write('2\t0\t0\t'+'\t'.join(row.split(' ',4))+'\n')
os.environ.update(PE_STUDIO_FIELDS=str(content/'fields'),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
                  PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(content/'Studio-NPCs.tsv'),PE_STUDIO_ENEMIES=str(content/'Studio-Battles.tsv'))
g=Game(Path(os.environ.get('PE_STUDIO_TEST_EXE','build/studio/addons/parasite-eve-pc')).resolve(),str(disc),root/'play')
try:
 g.adv(90)
 print("Bag",g.ask("bag"),flush=True)
 assert "Studio inventory grant 9" in (g.config/"pe_mods.log").read_text()
 g.ask('place 69992448 -344195072')
 g.press(CROSS,120)
 battle=wait_battle(g)
 assert battle and g.room()['map']=='2'
 for i in range(170):
    state=g.battle()
    if not state['active'] or not any(e['hp']>0 for e in state['enemies']):break
    if state['player']['atb']>=9000:
        g.press(CROSS,20)
        g.press(CROSS,90)
    else:g.adv(25)
 else:raise AssertionError(state)
 wait_home(g)
 g.adv(90)
 log=(g.config/"pe_mods.log").read_text()
 assert 'Studio field M002 camera 128 loaded' in log
 assert 'Studio walk M002 via' in log
 assert 'Studio inventory grant 8'  in log and g.room()['map']=='2'
 print('Disc sequence passed')
finally:g.quit()
