#include "pe_studio_actor.h"
#include "pe_file_io.h"
#include "pe_mod_host.h"
#include "pe1/geom_state.h"
#include "pe1/gte.h"
#include "pe1/psyq_gpu.h"
#include "pe1/render_camera.h"
#include "pe1/render_matrix_slot.h"
#include "pe1/render_prim.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

/* SNM1: counts and duration in 30 Hz ticks, indexed RGB faces, then sampled
 * signed XYZ vertices in field units. All multibyte values are little-endian. */
typedef struct { int x,y,depth; double wx,wy,wz; } Projected;
/* Field Y points down. Light from above and slightly to the left. */
static double shade(Projected a, Projected b, Projected c) {
    double x=b.wx-a.wx,y=b.wy-a.wy,z=b.wz-a.wz;
    double u=c.wx-a.wx,v=c.wy-a.wy,w=c.wz-a.wz;
    double nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u;
    double length=sqrt(nx*nx+ny*ny+nz*nz);
    if (length<1e-8) return 0.5;
    /* Y reflection reverses glTF winding. */
    double light=(0.35*nx+0.85*ny+0.38*nz)/length;
    return 0.42+0.45*fmax(0.0,light);
}
struct StudioActor {
    unsigned vertices, faces, frames, duration, tick;
    unsigned char *data;
    Projected *screen;
    RenderColorTrianglePacket *packets;
};
static unsigned read16(const unsigned char *p) { return p[0]+256u*p[1]; }
void studio_actor_free(StudioActor *a) {
    if (!a) return;
    free(a->screen); free(a->data); free(a->packets); free(a);
}
StudioActor *studio_actor_load(const char *manifest,int id) {
    if (!manifest || id<1 || id>128) return NULL;
    char path[4096];
    size_t prefix=0;
    for (size_t i=0;manifest[i];i++)
        if (manifest[i]=='/' || manifest[i]=='\\') prefix=i+1;
    if (prefix>sizeof path-32) return NULL;
    memcpy(path,manifest,prefix);
    snprintf(path+prefix,sizeof path-prefix,"actors/N%03d.snm",id);
    FILE *f=pe_file_open(path,"rb");
    if (!f) return NULL;
    unsigned char h[12];
    StudioActor *a=calloc(1,sizeof *a);
    if (!a || fread(h,1,12,f)!=12 || memcmp(h,"SNM1",4)) goto bad;
    a->vertices=read16(h+4); a->faces=read16(h+6);
    a->frames=read16(h+8); a->duration=read16(h+10);
    if (!a->vertices || a->vertices>20000 || !a->faces || a->faces>20000 ||
        !a->frames || a->frames>600 || !a->duration || a->duration>1800) goto bad;
    size_t bytes=10*a->faces+6*a->vertices*a->frames;
    if (bytes>8388608-12) goto bad;
    a->data=malloc(bytes);
    a->screen=calloc(a->vertices,sizeof *a->screen);
    a->packets=calloc(2*a->faces,sizeof *a->packets);
    if (!a->data || !a->screen || !a->packets ||
        fread(a->data,1,bytes,f)!=bytes || fgetc(f)!=EOF || ferror(f)) goto bad;
    for (unsigned i=0;i<a->faces;i++)
        for (unsigned j=0;j<3;j++)
            if (read16(a->data+10*i+2*j)>=a->vertices) goto bad;
    for (size_t i=10*a->faces;i<bytes;i+=2)
        if (abs((int16_t)read16(a->data+i))>4096) goto bad;
    fclose(f);
    pe_mod_log("pe_qol","Studio custom NPC %d: %u vertices, %u faces, %u frames",id,a->vertices,a->faces,a->frames);
    return a;
bad:
    fclose(f); studio_actor_free(a); return NULL;
}
void studio_actor_draw(StudioActor *a, void *ordering, int slot, int x,int y,int z,int yaw) {
    RenderNativeTag *ot=ordering;
    const GteMatrix *view=g_ViewMatrixSlot.value;
    if (!a || !ot || !view || (unsigned)slot>1) return;
    double theta=yaw*(6.283185307179586/4096), c=cos(theta), s=sin(theta);
    unsigned phase=a->tick*a->frames, frame=phase/a->duration;
    double t=(phase%a->duration)/(double)a->duration;
    a->tick=(a->tick+1)%a->duration;
    const unsigned char *base=a->data+10*a->faces;
    const unsigned char *first=base+6*a->vertices*frame;
    const unsigned char *next=base+6*a->vertices*((frame+1)%a->frames);
    SetRotMatrix(view); SetTransMatrix(view); Render_SetGteScreenOffset();
    for (unsigned i=0;i<a->vertices;i++,first+=6,next+=6) {
        double v[3];
        for (int k=0;k<3;k++)
            v[k]=(1-t)*(int16_t)read16(first+2*k)+t*(int16_t)read16(next+2*k);
        int wx=x+lround(c*v[0]+s*v[2]),wy=y+lround(v[1]),wz=z+lround(c*v[2]-s*v[0]);
        Projected *p=&a->screen[i];
        p->wx=c*v[0]+s*v[2]; p->wy=v[1]; p->wz=c*v[2]-s*v[0];
        p->depth=0;
        if (abs(wx)>32767 || abs(wy)>32767 || abs(wz)>32767) continue;
        GteShortVector point={(s16)wx,(s16)wy,(s16)wz,0};
        int xy=0,perspective=0,flags=0;
        int d=RotTransPers(&point,&xy,&perspective,&flags);
        if (flags<0 || d<=0 || d>=4095) continue;
        p->x=(s16)xy; p->y=(s16)((u32)xy>>16); p->depth=d;
    }
    Render_ResetGteScreenOffset();
    for (unsigned i=0;i<a->faces;i++) {
        const unsigned char *f=a->data+10*i;
        Projected b=a->screen[read16(f)],m=a->screen[read16(f+2)],e=a->screen[read16(f+4)];
        if (!b.depth || !m.depth || !e.depth) continue;
        int depth=(b.depth+m.depth+e.depth)/3;
        RenderColorTrianglePacket *p=&a->packets[slot*a->faces+i];
        double k=shade(b,m,e);
        *p=(RenderColorTrianglePacket){.tag.length=4,.color.bytes={(u8)(k*f[6]),(u8)(k*f[7]),(u8)(k*f[8]),0x20},
            .x0=b.x,.y0=b.y,.x1=m.x,.y1=m.y,.x2=e.x,.y2=e.y};
        AddPrim(ot+depth,p);
    }
}
