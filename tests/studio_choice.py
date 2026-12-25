"""Test Subway-Choice with Disc 1, Disc 2, extracted content, studio_story.py output and a new capture directory."""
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
    s.shot('question')
    s.press('down',after=10)
    s.press('cross',after=50)
    s.shot('declined')
    s.press('cross',after=20)
    s.command('place 26869760 -24903680')
    s.press('cross',after=30)
    s.press('cross',after=55)
    s.shot('accepted')
    s.press('cross',after=40)
    s.shot('directions')
    s.press('cross',after=20)
    log=(work/'pe_mods.log').read_text()
    print(log[log.rfind('Studio independent'):])
    assert 'loaded without a room archive' in (work/'stderr.txt').read_text()
    assert log.index('Studio choice no') < log.index('Studio choice yes')
    for step in ['Come back','/turn 2048','/wait 15','Here is','Use the far']:
        assert 'Studio scene step '+step in log
    s.command('place 35848192 7143424')
    s.press('cross',after=120)
    print(s.command('room'))
    assert 'map=3 ' in s.command('room')
