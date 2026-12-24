#include "pe_studio_doors.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
int main(void) {
    PeStudioDoor d={0}, before;
    assert(pe_studio_door_parse("2\t-1\t-127\t0\t-5377\t260\t3\n",&d));
    assert(d.room==2 && d.target==3 && d.x==-127 && d.z==-5377);
    assert(pe_studio_door_near(&d,2,0,-127,-5377));
    assert(!pe_studio_door_near(&d,3,0,-127,-5377));
    assert(!pe_studio_door_near(&d,2,0,20000,20000));
    d.view=1; assert(!pe_studio_door_near(&d,2,0,-127,-5377));
    before=d;
    assert(!pe_studio_door_parse("2\t-1\t0\t0\t0\t200\t2\n",&d));
    assert(!memcmp(&before,&d,sizeof d));
    assert(!pe_studio_door_parse("2\t-1\t0\t0\t0\t200\t1000\n",&d));
    assert(!pe_studio_door_parse("2\t-1\t0\t0\t0\t200\t3\tbad\n",&d));
    unsigned char table[32]="0123456789ABCDEFGHIJKLMNOPQRSTUV";
    assert(pe_studio_door_token(3,table)==(0xA8000048u | (3u<<7)));
    assert(pe_studio_door_token(451,table)==(0xA8000048u | (4u<<17) | (5u<<12) | (1u<<7)));
    assert(!pe_studio_door_token(1000,table));
    puts("Native exit parsing, targeting and range checks passed");
}
