"""Test Subway-Patrol with Disc 1, Disc 2, extracted content, studio_story.py output and a new capture directory."""
from pathlib import Path
import sys
from pedebug import game,flows
disc1,disc2,content,source,work=[Path(v).resolve() for v in sys.argv[1:]]
ctl=source/'play'/'ctl'
answer=next(line.split() for line in (ctl/'out').read_text().splitlines() if line.startswith('ok save-block '))
files={'bu00/'+answer[2]:(ctl/'block.bin').read_bytes()}
if len(answer)>3:
    files['bu00/.pe-ext/'+answer[3].split('=',1)[1]]=(ctl/'companion.pex').read_bytes()
env=dict(PE_STUDIO_FIELDS=str(content/'fields'),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
         PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(content/'Studio-NPCs.tsv'))
assert not work.exists()
with game.Session(Path('build/studio/addons/parasite-eve-pc').resolve(),work,disc1=str(disc1),disc2=str(disc2),
                  mods_ini=(source/'play/config/pe_mods.ini').read_text(),extra_files=files,env=env) as s:
    flows.load_save(s,1)
    s.command('place 14483456 -34799616')
    for i in range(6):
        s.advance(14)
        s.shot('walk')
    s.command('place 26869760 -24903680')
    s.press('cross',after=50)
    s.shot('talk')
    s.press('cross',after=50)
    log=(work/'pe_mods.log').read_text()
    for line in log.splitlines():
        if 'Studio' in line:print(line)
    assert 'Studio custom NPC 1:' in log and '60 frames' in log
    assert 'Walker dialogue opened' in log
    assert 'Walker route started' in log
    s.command('place 35848192 7143424')
    s.press('cross',after=120)
    print(s.command('room'))
    assert 'map=3 ' in s.command('room')
