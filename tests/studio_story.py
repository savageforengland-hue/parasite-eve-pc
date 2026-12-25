"""Disc 1, extracted Subway-Pass content and fresh test directory."""
from pathlib import Path
import os,sys,struct
from enemy_import_fights import Game,CROSS
disc,content,root=[Path(a).resolve() for a in sys.argv[1:]]
os.environ.update(PE_STUDIO_FIELDS=str(content/'fields'),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
                  PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(content/'Studio-NPCs.tsv'))
g=Game(Path('build/studio/addons/parasite-eve-pc').resolve(),str(disc),root/'play')
def interact(x,z):
    g.ask(f'place {x*65536} {z*65536}')
    g.press(CROSS,100)
    print(g.room(),flush=True)
try:
    interact(1068,-5252)
    interact(547,109)
    assert g.room()['map']=='451'
    g.raw(f'capture {root / "locked"}')
    g.press(CROSS,50)
    interact(410,-380)
    g.raw(f'capture {root / "pass"}')
    g.press(CROSS,50)
    print(g.ask('save-block 1'),flush=True)
    block=(g.ctl/'block.bin').read_bytes()
    assert struct.pack('<II',0x8e5a340d,1) in block[0x1c90:]
    interact(547,109)
    assert g.room()['map']=='3'
    log=(g.config/'pe_mods.log').read_text()
    for value in ['Studio requirement missing','Studio story flags 00000001','Studio story flags 00000000']:
        assert value in log,value
finally:
    g.quit()
