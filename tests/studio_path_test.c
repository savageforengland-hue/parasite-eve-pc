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
}
