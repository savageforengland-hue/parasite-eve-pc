"""Maintainer tool. Generate script-to-page references, never the game text."""
import json, sys, zlib
from pathlib import Path
root = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'localization'))
import extract_text as ex

def build(path):
    g=ex.Game(path)
    valid=ex.opcodes(root)
    result={}
    for n in range(1,451):
        room=g.room(n)
        if not room:continue
        slot=ex.bank_slots(room.data).get(1)
        if slot is None:continue
        data=room.data[slot:]
        pages,used=ex.gt.pages(data)
        crc='%08x'%zlib.crc32(data[:used])
        code,clean=ex.walk(ex.task_block(room.data),valid)
        written=ex.constant_writes(code)
        direct,possible,unresolved=[],[],0
        for _,at,page,box,mode,reg in ex.box_calls(code):
            if page in pages:
                direct.append(page)
            elif page is None:
                candidates=sorted(set(written.get(reg,())) & pages.keys())
                possible.extend(candidates)
                unresolved+=int(not candidates)
            else:unresolved+=1
        result[n]=[crc,list(dict.fromkeys(direct)),sorted(set(possible)-set(direct)),unresolved,clean]
    return result

if __name__=='__main__':
    first,second=map(build,sys.argv[1:3])
    print(len(first),len(second),sum(first.get(k)!=v for k,v in second.items()))
    data=dict(rooms=first,changes={k:v for k,v in second.items() if first.get(k)!=v},chars=ex.gt.CHARS,widths=ex.gt.BOX_ADVANCE)
    Path('dialogue-index.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
