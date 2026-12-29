#ifndef PE_STUDIO_PATH_H
#define PE_STUDIO_PATH_H
#include "pe_studio_mesh.h"
#include "pe_studio_route.h"
#include <stdint.h>
#include <math.h>
#include <stdlib.h>
/* Preserve the original directed portals. Project slopes onto XZ for routing
 * without welding coincident vertices or opening a blocked edge. */
static int studio_disc_mesh(PeStudioMesh *m,const CollisionDatabase *db,int slope){
    m->ntriangles=0;
    if(!db||!db->vertices.pointer||!db->triangles.pointer||
       !db->triangleCount||db->triangleCount>PE_STUDIO_MESH_TRIANGLES)return 0;
    for(unsigned i=0;i<db->triangleCount;i++){
        CollisionTriangleXZ *out=&m->triangles[i];
        if(slope){
            out->kind=db->triangles.xyz[i].kind;
            out->layout.links=db->triangles.xyz[i].layout.links;
        }else *out=db->triangles.xz[i];
        if(out->kind&0x80)continue;
        for(int k=0;k<3;k++){
            unsigned v=out->layout.links.vertices[k];
            if(v>=PE_STUDIO_MESH_VERTICES)return 0;
            if(slope){
                CollisionVertexXYZ pt=db->vertices.xyz[v];
                m->vertices[v]=(CollisionVertexXZ){pt.x,pt.z};
            }else m->vertices[v]=db->vertices.xz[v];
        }
    }
    m->ntriangles=db->triangleCount;
    return 1;
}
/* The queue follows only shared edges. A corner contact is not a portal. */
typedef struct {
    PeStudioPoint point[PE_STUDIO_MESH_TRIANGLES];
    int count,next;
} StudioPath;
static PeStudioPoint mesh_corner(const PeStudioMesh *m,int f,int k){
    CollisionVertexXZ v=m->vertices[m->triangles[f].layout.links.vertices[k]];
    return (PeStudioPoint){(s16)v.x,(s16)v.z};
}
static int64_t mesh_side(PeStudioPoint a,PeStudioPoint b,PeStudioPoint p){
    return (int64_t)(b.x-a.x)*(p.z-a.z)-(int64_t)(b.z-a.z)*(p.x-a.x);
}
/* Clip a segment against the three half planes of a face. */
static int mesh_clip(const PeStudioMesh *m,int face,PeStudioPoint a,PeStudioPoint b,double *lo,double *hi){
    PeStudioPoint v[3];
    for(int k=0;k<3;k++)v[k]=mesh_corner(m,face,k);
    if(!mesh_side(v[0],v[1],v[2]))return 0;
    int sign=mesh_side(v[0],v[1],v[2])>0?1:-1;
    *lo=0;*hi=1;
    for(int k=0;k<3;k++){
        int64_t x=sign*mesh_side(v[k],v[(k+1)%3],a),y=sign*mesh_side(v[k],v[(k+1)%3],b);
        if(x<0&&y<0)return 0;
        if(x<0)*lo=fmax(*lo,(double)x/(x-y));
        if(y<0)*hi=fmin(*hi,(double)x/(x-y));
    }
    return *lo<=*hi;
}
static int studio_path(StudioPath *path,const PeStudioMesh *m,PeStudioPoint a,PeStudioPoint b){
    int queue[PE_STUDIO_MESH_TRIANGLES],prev[PE_STUDIO_MESH_TRIANGLES],portal[PE_STUDIO_MESH_TRIANGLES];
    int head=0,tail=0,last=-1;
    path->count=path->next=0;
    if(!m||!m->ntriangles||m->ntriangles>PE_STUDIO_MESH_TRIANGLES)return 0;
    for(unsigned i=0;i<m->ntriangles;i++){
        double lo,hi;
        prev[i]=-2;
        if(m->triangles[i].kind&0x80){prev[i]=-3;continue;}
        if(mesh_clip(m,i,a,a,&lo,&hi)){prev[i]=-1;queue[tail++]=(int)i;}
    }
    while(head<tail){
        int f=queue[head++];
        double lo,hi;
        if(mesh_clip(m,f,b,b,&lo,&hi)){last=f;break;}
        for(int k=0;k<3;k++){
            unsigned next=m->triangles[f].layout.links.neighbours[k];
            if(next>=m->ntriangles||prev[next]!=-2)continue;
            prev[next]=f;portal[next]=k;queue[tail++]=next;
        }
    }
    if(last<0)return 0;
    int n=0;
    for(int f=last;f>=0;f=prev[f])queue[n++]=f;
    double reach=0;
    for(int i=n-1;i>=0;i--){
        double lo,hi;
        if(!mesh_clip(m,queue[i],a,b,&lo,&hi)||lo>reach+1e-9)break;
        reach=fmax(reach,hi);
    }
    if(reach<1)for(int i=n-2;i>=0;i--){
        int k=portal[queue[i]],f=queue[i+1];
        PeStudioPoint x=mesh_corner(m,f,k),y=mesh_corner(m,f,(k+2)%3);
        path->point[path->count++]=(PeStudioPoint){(x.x+y.x)/2,(x.z+y.z)/2};
    }
    path->point[path->count++]=b;
    return 1;
}
#endif
