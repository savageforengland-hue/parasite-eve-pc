#include "pe_studio_route.h"
#include <assert.h>
#include <string.h>
#include <stdio.h>
int main(void) {
    PeStudioRoute r, old; double x,z; int yaw;
    assert(pe_studio_route_parse(&r,0,0,"10,0;10,10"));
    assert(r.count==3 && r.target==1);
    assert(pe_studio_route_step(&r,3,&x,&z,&yaw) && x==3 && z==0 && yaw==1024);
    r.x=x; r.z=z;
    assert(pe_studio_route_step(&r,20,&x,&z,&yaw) && x==10 && z==0);
    r.x=x; r.z=z;
    assert(pe_studio_route_step(&r,3,&x,&z,&yaw) && x==10 && z==3 && yaw==0);
    old=r;
    assert(!pe_studio_route_parse(&r,0,0,"1,2;"));
    assert(!memcmp(&r,&old,sizeof r));
    assert(!pe_studio_route_parse(&r,0,0,"32768,1"));
    assert(!pe_studio_route_parse(&r,0,0,"1,2;bogus"));
    assert(pe_studio_route_parse(&r,0,0,"1,1;2,2;3,3;4,4;5,5;6,6;7,7;8,8;9,9;10,10;11,11;12,12;13,13;14,14;15,15;16,16"));
    assert(r.count==17);
    old=r;
    assert(!pe_studio_route_parse(&r,0,0,"1,1;2,2;3,3;4,4;5,5;6,6;7,7;8,8;9,9;10,10;11,11;12,12;13,13;14,14;15,15;16,16;17,17"));
    assert(!memcmp(&r,&old,sizeof r));
    assert(pe_studio_route_parse(&r,-1,2,""));
    assert(!pe_studio_route_step(&r,3,&x,&z,&yaw));
    puts("Native route parsing, looping and movement passed");
}
