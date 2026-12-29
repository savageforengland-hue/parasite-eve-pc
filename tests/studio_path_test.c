#include "pe_studio_path.h"
#include <assert.h>
static PeStudioMesh m;
int main(void){
    PeStudioMeshFace f[]={
        {{{0,0},{100,0},{0,100}}},{{{100,0},{100,100},{0,100}}},
        {{{100,0},{200,0},{100,100}}},{{{200,0},{200,100},{100,100}}},
        {{{0,100},{100,100},{0,200}}},{{{100,100},{100,200},{0,200}}},
        {{{200,100},{300,100},{200,200}}}
    };
    assert(pe_studio_mesh_build(&m,f,7,0));
    StudioPath p;
    PeStudioPoint start={180,70};
    assert(studio_path(&p,&m,start,(PeStudioPoint){70,180})&&p.count>1);
    assert(studio_path(&p,&m,start,(PeStudioPoint){20,70})&&p.count==1);
    assert(!studio_path(&p,&m,start,(PeStudioPoint){220,120}));
    assert(!studio_path(&p,&m,start,(PeStudioPoint){150,150}));
    static PeStudioMesh projected;
    assert(studio_disc_mesh(&projected,&m.db,0));
    assert(studio_path(&p,&projected,start,(PeStudioPoint){70,180})&&p.count>1);
    m.triangles[1].kind=0x80;
    assert(studio_disc_mesh(&projected,&m.db,0));
    assert(!studio_path(&p,&projected,start,(PeStudioPoint){70,180}));
    CollisionVertexXYZ v[32];
    CollisionTriangleXYZ t[7]={0};
    for(unsigned i=0;i<m.nvertices;i++)
        v[i]=(CollisionVertexXYZ){m.vertices[i].x,10*i,m.vertices[i].z};
    for(int i=0;i<7;i++)t[i].layout.links=m.triangles[i].layout.links;
    m.db.triangles.xyz=t;m.db.vertices.xyz=v;
    assert(studio_disc_mesh(&projected,&m.db,1));
    assert(studio_path(&p,&projected,start,(PeStudioPoint){70,180})&&p.count>1);
    assert(!studio_path(&p,&projected,start,(PeStudioPoint){220,120}));
    t[0].layout.links.vertices[0]=65535;
    assert(!studio_disc_mesh(&projected,&m.db,1));
}
