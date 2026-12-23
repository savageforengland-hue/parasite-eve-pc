"""Generated, non-retail ISO with a test tile. Never included in desktop packages."""
from pathlib import Path
import struct, sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'lighting-editor'))
from create_test_assets import create

def make_disc(tmp):
    tmp = Path(tmp)
    create(tmp)
    file = tmp/'disc.iso'
    iso=bytearray(file.read_bytes())
    program=25*2048
    struct.pack_into('<I',iso,20*2048+10,4096)
    struct.pack_into('<I',iso,program+0x800+0x83378+19*8+4,(1<<20)+(1<<8))
    room=24*2048
    geom=room+256
    struct.pack_into('<I',iso,room+76,256)
    struct.pack_into('<H',iso,geom+6,1)
    struct.pack_into('<I',iso,geom+20,112)
    layer=geom+112
    iso[layer]=2
    struct.pack_into('<HII',iso,layer+38,1,56,60)
    struct.pack_into('<III',iso,layer+56,0,1,0)
    tex=bytearray(2048)
    struct.pack_into('<I',tex,4,8)
    struct.pack_into('<I',tex,48,(1<<22)|64)
    struct.pack_into('<II',tex,68,(2<<24)|128,8)
    tex[128:144]=bytes([1]*16)
    struct.pack_into('<H',tex,146,31)
    iso[room:room]=tex
    iso[20*2048+iso[20*2048]+2]=26
    file.write_bytes(iso)
    return file

def mount(page,disc):
    with page.expect_file_chooser() as chooser:
        page.get_by_role('button',name="Choose disc image").click()
    chooser.value.set_files(disc)
    page.get_by_role("button",name="Camera 1 · 320 × 224").wait_for()
    assert page.locator('canvas').evaluate("c=>c.getContext('2d').getImageData(96,1,1,1).data[0]")==255

def test_project(page,tmp):
    import json
    def item(kind,name,x,y):
        return dict(id=name.replace(" ","_"),kind=kind,name=name,x=x,y=y,w=120,h=60,target='',model='',hp=30,damage=5,reward='',events=[])
    with page.expect_download() as project:
        page.get_by_role('button',name='Save',exact=True).click()
    data=json.loads(project.value.path().read_bytes())
    a=data["rooms"][0]
    assert a["source"]["map"]==20 and not a["bg"]
    a.update(x=120,y=280)
    b=dict(a,id='second',name='Second')
    key=item('Item','Brass key',300,354)
    door=item('Door','Control door',790,166)
    door.update(target=b['id'],events=[dict(op='Require',value='Brass key'),dict(op='Say',value='Open')])
    a['objects']=[key,door]
    enemy=item('Enemy','Sentinel',500,330)
    enemy['reward']='Fuse'
    event=item('Event','Transmitter',820,188)
    event['events']=[dict(op='Require',value='Fuse'),dict(op='End',value='Signal restored')]
    b['objects']=[enemy,event]
    data['rooms'].append(b)
    data['items']=[dict(type=t,name=t,id=t,power=v) for t,v in [('Weapon',12),('Ability',24)]]
    path=Path(tmp)/'campaign.json'
    path.write_text(json.dumps(data))
    with page.expect_file_chooser() as chooser:
        page.get_by_role('button',name='Open',exact=True).click()
    chooser.value.set_files(path)
    page.get_by_role('button',name='Brass key',exact=True).click()
