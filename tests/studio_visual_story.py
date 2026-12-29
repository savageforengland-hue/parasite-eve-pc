from pathlib import Path
import os,sys,struct
from enemy_import_fights import Game,CROSS,wait_battle,wait_home
disc,content,root=[Path(a).resolve() for a in sys.argv[1:4]]
root.mkdir()
if "--large-cast" in sys.argv:
 from shutil import copytree
 content=copytree(content,root/"content")
 actors=content/"Studio-NPCs.tsv"
 walker=next(line for line in actors.read_text().splitlines() if "Walker" in line)
 with actors.open("a") as f:
    for number in range(2,17):
        f.write(walker.replace("Walker",f"Cast{number}")+"\n")
 story=content/"Studio-Story.tsv"
 question="451\t0\t0\task\t"
 assert question in story.read_text()
 moves="".join(f"451\t0\t0\twalk\t{i}\t{410-i}\t{-278-i}\t-\n" for i in range(2,17))
 story.write_text(story.read_text().replace(question,moves+question,1))
os.environ.update(PE_STUDIO_FIELDS=str(content/'fields'),PE_STUDIO_ROOMS=str(content/'Studio-Rooms.tsv'),
                  PE_STUDIO_DOORS=str(content/'Studio-Doors.tsv'),PE_STUDIO_NPCS=str(content/'Studio-NPCs.tsv'),PE_STUDIO_ENEMIES=str(content/'Studio-Battles.tsv'))
g=Game(Path(os.environ.get('PE_STUDIO_TEST_EXE','build/studio/addons/parasite-eve-pc')).resolve(),str(disc),root/'play')
def check_save(packed):
 g.ask("save-block 1")
 data=(g.ctl/"block.bin").read_bytes()
 schema=int((content/"Studio-Story.tsv").read_text().splitlines()[0].split()[1])
 assert struct.pack("<IB",schema,packed) in data[0x1c90:], "Missing decision or incorrect lock state"
try:
 g.adv(90)
 print("Bag",g.ask("bag"),flush=True)
 assert "Studio inventory grant 9" in (g.config/"pe_mods.log").read_text()
 g.ask('place 69992448 -344195072')
 g.press(CROSS,120)
 g.adv(560)
 assert g.room()["map"]=="451"
 g.raw("capture ../choice")
 log=(g.config/"pe_mods.log").read_text()
 for clip in ["A001 channel 0","A002 channel 1","A003 channel 3"]:
    assert "Studio audio "+clip in log,clip
 if "--decline" in sys.argv:
    g.press(64,12)
    g.press(CROSS,90)
    check_save(0x91)
    g.ask("place 35848192 7143424")
    g.press(CROSS,120)
    assert g.room()["map"]=="451"
    assert "Studio arena start" not in (g.config/"pe_mods.log").read_text()
    print("Declined, answer saved and exit locked")
    sys.exit(0)
 g.press(CROSS,65)
 g.press(CROSS,90)
 print('After choice',g.room(),flush=True)
 battle=wait_battle(g)
 assert battle and g.room()['map']=='451'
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
 check_save(0x55)
 g.ask('place 35848192 7143424')
 g.press(CROSS,120)
 assert g.room()['map']=='3',g.room()
 print('Native story passed')
finally:g.quit()
