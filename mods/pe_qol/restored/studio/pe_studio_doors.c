#include "pe_studio_doors.h"
#include <errno.h>
#include <limits.h>
#include <stdlib.h>
int pe_studio_door_parse(const char *line, PeStudioDoor *out) {
    PeStudioDoor d; int *fields[]={&d.room,&d.view,&d.x,&d.y,&d.z,&d.radius,&d.target};
    if (!line || !out) return 0;
    for (int i=0;i<7;i++) {
        char *end; errno=0; long n=strtol(line,&end,10);
        if(errno || end==line || n<INT_MIN || n>INT_MAX || (i<6 && *end!='\t')) return 0;
        *fields[i]=(int)n;
        if(i<6) line=end+1; else {
            if (*end=='\r') end++;
            if (*end=='\n') end++;
            if (*end) return 0;
        }
    }
    if (d.room<1 || d.room>450 || d.target<1 || d.target>450 || d.target==d.room ||
        d.view < -1 || d.view>127 || d.radius<1 || d.radius>2000 ||
        d.x < -32768 || d.x > 32767 || d.y < -32768 || d.y > 32767 ||
        d.z < -32768 || d.z > 32767) return 0;
    *out=d; return 1;
}
uint32_t pe_studio_door_token(int map, const unsigned char *base32) {
    uint32_t id=0xA8000048u;
    if (map<1 || map>450 || !base32) return 0;
    int digit[]={map/100,map/10%10,map%10};
    for(int i=0;i<3;i++) {
        int k; for(k=0;k<32 && base32[k]!='0'+digit[i];k++) {}
        if(k==32) return 0;
        id|=(uint32_t)k<<((3-i)*5+2);
    }
    return id;
}
int pe_studio_door_near(const PeStudioDoor *d,int room,int view,int x,int z) {
    if (!d || d->room!=room || (d->view>=0 && d->view!=view)) return 0;
    int64_t dx=(int64_t)x-d->x, dz=(int64_t)z-d->z;
    return dx*dx+dz*dz <= (int64_t)d->radius*d->radius;
}
