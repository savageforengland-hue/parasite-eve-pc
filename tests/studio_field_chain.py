"""Disc 1 test using an exported Independent-451 field and a second camera/floor.
Run from the repo root with a disc, exported content and disposable work folder.
"""
import os
import shutil
import sys
from pathlib import Path
from enemy_import_fights import Game, CROSS

disc, source, work = (Path(a).resolve() for a in sys.argv[1:])
content = work / 'chain'
shutil.copytree(source, content)
fields = content / 'fields'
shutil.copyfile(fields/'M451-C000.png', fields/'M452-C000.png')
with (content/'Studio-Rooms.tsv').open('a') as f:
    f.write('452\t2\t410\t2200\t-250\t100\t2\tv1\n'
            '-700\t-500\t700\t-500\t700\t600\tf\n'
            '-700\t-500\t700\t600\t-700\t600\tf\n')
(content/'Studio-Doors.tsv').write_text(
    '2\t-1\t1068\t0\t-5252\t300\t451\n'
    '451\t-1\t800\t0\t0\t300\t452\n'
    '452\t-1\t300\t0\t100\t300\t3\n')
os.environ.update(PE_STUDIO_FIELDS=str(fields),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
                  PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(content/'Studio-NPCs.tsv'))
game=Game(Path('build/studio/addons/parasite-eve-pc').resolve(),str(disc),work/'play')
def interact(target):
    for _ in range(10):
        game.press(CROSS,100)
        state=game.room()
        if state['map']==str(target) and state['free']=='1':
            print(state,flush=True)
            return
    raise AssertionError(state)
try:
    game.ask('place 69992448 -344195072')
    interact(451)
    assert game.aya()==(0,0)
    game.adv(40,32)
    print('Walk to exit',game.aya(),flush=True)
    interact(452)
    assert game.aya()==(-250*65536,100*65536)
    game.raw(f'capture {work / "second"}')
    game.adv(28,32)
    print('Walk to disc exit',game.aya(),flush=True)
    interact(3)
finally:
    game.quit()
