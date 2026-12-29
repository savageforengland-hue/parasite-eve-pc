"""Reload the accepted or declined save from studio_visual_story.py with PYTHONPATH=harness."""
from pathlib import Path
import os,sys
from pedebug import game,flows
disc1,disc2,content,source,work=[Path(v).resolve() for v in sys.argv[1:]]
if (source/"content").is_dir():content=source/"content"
ctl=source/'play'/'ctl'
answer=next(line.split() for line in (ctl/'out').read_text().splitlines() if line.startswith('ok save-block '))
files={'bu00/'+answer[2]:(ctl/'block.bin').read_bytes()}
if len(answer)>3:
    files['bu00/.pe-ext/'+answer[3].split('=',1)[1]]=(ctl/'companion.pex').read_bytes()
env=dict(PE_STUDIO_FIELDS=str(content/'fields'),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
         PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(content/'Studio-NPCs.tsv'))
assert not work.exists()
env["PE_STUDIO_ENEMIES"]=str(content/"Studio-Battles.tsv")
exe=Path(os.environ.get("PE_STUDIO_TEST_EXE","build/studio/addons/parasite-eve-pc")).resolve()
with game.Session(exe,work,disc1=str(disc1),disc2=str(disc2),
                  mods_ini=(source/'play/config/pe_mods.ini').read_text(),extra_files=files,env=env) as s:
    flows.load_save(s,1)
    bag=s.command("bag")
    print("Restored bag",bag,flush=True)
    assert "9" in bag.split()[-1].split(",")
    assert 'map=451 ' in s.command('room')
    s.advance(90)
    s.command('place 35848192 7143424')
    s.press('cross',after=160)
    expected='451' if os.getenv("EXPECT_LOCKED") else '3'
    assert 'map='+expected+' ' in s.command('room')
    log=(work/"pe_mods.log").read_text()
    assert "Studio restored actor Walker at 306,-424" in log
    if "Cast16" in (content/"Studio-NPCs.tsv").read_text():
        for i in range(2,17):
            assert f"Studio restored actor Cast{i} at {410-i},{-278-i}" in log,i
        print("All 16 actors restored")
    assert not any("Studio event " in line and line.endswith(" Wait") for line in log.splitlines())
    print("Restored, exit led to",expected)
