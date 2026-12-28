from pathlib import Path
import os,sys
from enemy_import_fights import Game,CROSS,wait_battle,wait_home
disc,content,root=[Path(a).resolve() for a in sys.argv[1:4]]
root.mkdir()
os.environ.update(PE_STUDIO_FIELDS=str(content/'fields'),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
                  PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(content/'Studio-NPCs.tsv'),PE_STUDIO_ENEMIES=str(content/'Studio-Battles.tsv'))
g=Game(Path(os.environ.get('PE_STUDIO_TEST_EXE','build/studio/addons/parasite-eve-pc')).resolve(),str(disc),root/'play')
try:
 g.ask('place 69992448 -344195072')
 g.press(CROSS,120)
 assert g.room()['map']=='451'
 if os.getenv("PE_TEST_STATION_FLAT"):
    assert g.ask("floor-legs").split()==["0","0"]
    assert int(g.ask("floor-position").split()[1])==0
 if os.getenv("PE_TEST_STATION_SLOPE"):
    def floor_position():
        x,y,z=[int(n)/65536 for n in g.ask('floor-position').split()]
        print('Player XYZ',x,y,z,flush=True)
        assert abs(y+.065*x)<1.2,(x,y,z)
        return x,y
    start=floor_position()
    g.adv(15,32)
    moved=floor_position()
    current,seen=map(int,g.ask('floor-legs').split())
    print('Knee masks',current,seen,flush=True)
    assert seen==3
    assert abs(moved[1]-start[1])>1
    g.adv(5)
 g.ask('place 26869760 -24903680')
 if os.getenv("PE_TEST_STATION_SLOPE"):floor_position()
 g.press(CROSS,50)
 g.press(CROSS,80)
 g.press(CROSS,90)
 battle=wait_battle(g)
 assert battle and g.room()['map']=='451'
 if len(sys.argv)>4:
    assert len(battle['enemies'])==int(sys.argv[4]) and all(e['on_floor'] for e in battle['enemies'])
    g.adv(60)
    g.raw('capture ../squad')
 assert 'Studio story flags 00000001' not in (g.config/'pe_mods.log').read_text()
 for i in range(170):
    state=g.battle()
    if not state['active'] or not any(e['hp']>0 for e in state['enemies']):break
    if state['player']['atb']>=9000:
        g.press(CROSS,20)
        g.press(CROSS,90)
    else:g.adv(25)
 else:raise AssertionError(state)
 wait_home(g)
 assert 'Studio story flags 00000001' in (g.config/'pe_mods.log').read_text()
 assert g.room()['map']=='451'
 g.ask('place 35848192 7143424')
 g.press(CROSS,120)
 assert g.room()['map']=='3'
 print('Fresh arena passed')
finally:g.quit()
