"""Test Subway-Duel with Disc 1, Disc 2, extracted content, studio_story.py output and a new capture directory."""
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
env['PE_STUDIO_ENEMIES']=str(content/'Studio-Battles.tsv')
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
    s.press('cross',after=80)
    s.shot('challenge')
    s.press('cross',after=90)
    for i in range(55):
        state=s.ask_json('battle-state')
        if state['active'] and state['player']['atb']>0: break
        s.advance(40)
    else: raise AssertionError(state)
    assert "map=451 " in s.command("room")
    assert state["enemies"][0]["on_floor"]
    print(state, flush=True)
    s.shot('battle')
    for tick in range(12):
        s.advance(6)
        s.shot("swing")
    s.shot('attack')
    fired=False
    for i in range(170):
        b=s.ask_json('battle-state')
        if not b['active'] or not any(e['hp']>0 for e in b['enemies']):break
        if b['player']['atb']>=9000:
            s.press('cross',after=20)
            s.press('cross',after=90)
            if not fired:s.shot('shot')
            fired=True
        else:s.advance(25)
    else:raise AssertionError(b)
    assert fired
    for i in range(80):
        s.press("cross",after=100)
        if not s.ask_json('battle-state')['active'] and 'free=1' in s.command('room'): break
    else: raise AssertionError('never came home')
    s.advance(100)
    s.shot('home')
    print((work/'pe_mods.log').read_text()[-750:])
    s.command('place 35848192 7143424')
    s.press('cross',after=120)
    print(s.command('room'))
    assert 'map=3 ' in s.command('room')
