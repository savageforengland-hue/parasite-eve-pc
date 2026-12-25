"""Reload the card block produced by studio_story.py in a fresh instance."""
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
    print(s.command('room'),s.command('actors'),flush=True)
    assert '@26869760,-24903680,' in s.command('actors')
    assert 'map=451 ' in s.command('room')
    s.advance(60)
    s.shot('restored')
    s.command(f'place {410*65536} {-380*65536}')
    s.advance(20)
    before=s.command('actors').split('@')[1].split(',f')[0]
    s.command('mod-action Quick save/Save')
    s.advance(80)
    for i in range(2):
        s.command(f'place {547*65536} {109*65536}')
        s.press('cross',after=140)
        print(s.command('room'),flush=True)
        assert 'map=3 ' in s.command('room')
        if not i:
            s.command('mod-action Quick save/Load')
            s.advance(150)
            print(s.command('room'),flush=True)
            assert 'map=451 ' in s.command('room')
            after=s.command('actors').split('@')[1].split(',f')[0]
            print('Position',before,after,flush=True)
            assert before==after

# A revised room may no longer contain the saved location.
floor=work/'revised.tsv'
floor.write_text('451\t2\t320\t2400\t0\t0\t2\tv1\n'
                 '-300\t-300\t300\t-300\t300\t300\tf\n'
                 '-300\t-300\t300\t300\t-300\t300\tf\n')
env['PE_STUDIO_ROOMS']=str(floor)
with game.Session(Path('build/studio/addons/parasite-eve-pc').resolve(),work/'revised',disc1=str(disc1),disc2=str(disc2),
                  mods_ini=(source/'play/config/pe_mods.ini').read_text(),extra_files=files,env=env) as s:
    flows.load_save(s,1)
    assert 'map=451 ' in s.command('room')
    assert '@0,0,' in s.command('actors')
    print('Revised floor fallback passed')
