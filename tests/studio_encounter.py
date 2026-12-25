"""Disc 1, extracted Subway-Battle export, fresh test directory, optional test pack."""
from pathlib import Path
import os, sys, shutil
from enemy_import_fights import Game, CROSS, wait_battle, win_when_ready, wait_home

disc, content, root = [Path(a).resolve() for a in sys.argv[1:4]]
root.mkdir()
shutil.copytree(content/"actors",root/"actors")
pack = Path(sys.argv[4]).resolve() if len(sys.argv)>4 else None
npc = root/'Studio-NPCs.tsv'
rows = (content/npc.name).read_text()
if pack:
    rows = rows.replace('/fight 1\t','/fight 1 Tester\t')
    rules = root/'Studio-Battles.tsv'
    rules.write_text('Tester\t123\t5\t@12:70:210:1:9:25:1500'+5*'\t0:40:100'+'\n')
    os.environ['PE_STUDIO_ENEMIES'] = str(rules)
npc.write_text(rows)
os.environ.update(PE_STUDIO_FIELDS=str(content/'fields'),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
                  PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(npc))

def setup(config):
    if pack:
        shutil.copytree(pack,config/'pe_enemies'/'good')

g=Game(Path('build/studio/addons/parasite-eve-pc').resolve(),str(disc),root/'play',setup=setup)
try:
    g.ask('place 69992448 -344195072')
    g.press(CROSS,120)
    assert g.room()['map']=='451'
    g.ask('place 26869760 -24903680')
    g.press(CROSS,40)
    g.press(CROSS,70)
    g.press(CROSS,80)
    state=wait_battle(g)
    assert state and g.room()['map']=='30'
    if pack:
        for _ in range(60):
            if any(e['type']==238 and e['max_hp']==123 for e in g.battle()['enemies']): break
            g.adv(10)
        else: raise AssertionError(g.battle())
    assert 'Studio story flags 00000001' not in (g.config/'pe_mods.log').read_text()
    win_when_ready(g)
    wait_home(g)
    assert g.room()['map']=='451'
    assert 'Studio story flags 00000001' in (g.config/'pe_mods.log').read_text()
    g.ask('place 35848192 7143424')
    g.press(CROSS,120)
    assert g.room()['map']=='3'
    print('Native fight, victory flag, return and exit passed')
finally:
    g.quit()
