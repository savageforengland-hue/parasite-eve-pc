#include "pe_studio_route.h"
#include <errno.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

int pe_studio_route_parse(PeStudioRoute *out, int x, int z, const char *text) {
    PeStudioRoute r = {0};
    if (!out || !text) return 0;
    r.x=x; r.z=z; r.points[0].x=x; r.points[0].z=z; r.count=1;
    while (*text) {
        char *end; long a,b;
        if (r.count > PE_STUDIO_ROUTE_MAX) return 0;
        errno=0; a=strtol(text,&end,10);
        if (errno || end==text || *end!=',' || a < -32768 || a > 32767) return 0;
        text=end+1; errno=0; b=strtol(text,&end,10);
        if (errno || end==text || (*end && *end!=';') || b < -32768 || b > 32767) return 0;
        r.points[r.count++]=(PeStudioPoint){(int)a,(int)b};
        text=end;
        if (*text==';' && !*++text) return 0;
    }
    r.target=r.count>1 ? 1 : 0; *out=r; return 1;
}
int pe_studio_route_step(PeStudioRoute *r, double speed, double *x, double *z, int *yaw) {
    if (!r || !x || !z || !yaw || r->count<2 || r->count>PE_STUDIO_ROUTE_MAX+1 || speed<=0) return 0;
    for (int i=0;i<r->count;i++) {
        double dx=r->points[r->target].x-r->x, dz=r->points[r->target].z-r->z;
        double len=hypot(dx,dz);
        if (len<0.00001) { r->target=(r->target+1)%r->count; continue; }
        double t=len<=speed ? 1.0 : speed/len;
        *x=r->x+dx*t; *z=r->z+dz*t;
        *yaw=(int)lround(atan2(dx,dz)*4096.0/(2.0*3.14159265358979323846)) & 4095;
        return 1;
    }
    return 0;
}
