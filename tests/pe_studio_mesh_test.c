#include "pe_studio_mesh.h"
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(void) {
    PeStudioMesh *m=calloc(1,sizeof *m);assert(m);
    PeStudioMeshFace faces[]={{{{0,0},{1000,0},{0,1000}}},{{{1000,0},{1000,1000},{0,1000}}}};
    assert(pe_studio_mesh_build(m,faces,2,-12));
    assert(m->db.regionCount==1 && m->db.triangleCount==2 && m->nvertices==4 && m->nedges==5);
    assert(m->floor.height==-12 && m->floor.count==2 && m->regions[0].flat==(CollisionFlatRegion *)&m->floor);
    assert(m->db.vertices.xz==m->vertices && m->db.triangles.xz==m->triangles);
    int linked=0,boundary=0;
    for(int i=0;i<2;i++) for(int j=0;j<3;j++) {
        unsigned n=m->triangles[i].layout.links.neighbours[j];
        assert(m->triangles[i].layout.links.edgeIds[j]<m->nedges);
        if(n==0xFFFF) boundary++; else {assert(n==(unsigned)(1-i));linked++;}
    }
    assert(linked==2 && boundary==4);
    PeStudioMesh *old=malloc(sizeof *old);assert(old);memcpy(old,m,sizeof *m);
    PeStudioMeshFace bad={{{0,0},{1,1},{2,2}}};
    assert(!pe_studio_mesh_build(m,&bad,1,0) && !memcmp(old,m,sizeof *m));
    PeStudioMeshFace duplicate[]={faces[0],faces[0]};
    assert(!pe_studio_mesh_build(m,duplicate,2,0) && !memcmp(old,m,sizeof *m));
    PeStudioMeshFace reverse[]={faces[0],{{{0,1000},{1000,0},{0,0}}}};
    assert(!pe_studio_mesh_build(m,reverse,2,0) && !memcmp(old,m,sizeof *m));
    PeStudioMeshFace nonmanifold[]={faces[0],faces[1],faces[0]};
    assert(!pe_studio_mesh_build(m,nonmanifold,3,0) && !memcmp(old,m,sizeof *m));
    PeStudioMeshFace overlap[]={faces[0],{{{100,100},{800,100},{100,800}}}};
    assert(!pe_studio_mesh_build(m,overlap,2,0) && !memcmp(old,m,sizeof *m));
    PeStudioMeshFace tjunction[]={faces[0],{{{500,0},{800,-100},{200,-100}}}};
    assert(!pe_studio_mesh_build(m,tjunction,2,0) && !memcmp(old,m,sizeof *m));
    assert(!pe_studio_mesh_build(m,faces,0,0));
    assert(!pe_studio_mesh_build(m,faces,2,32768));
    const unsigned side=16, total=2*side*side;
    PeStudioMeshFace *grid=calloc(total,sizeof *grid);assert(grid);
    for(unsigned z=0;z<side;z++) for(unsigned x=0;x<side;x++) {
        unsigned i=2*(z*side+x); int px=(int)x*100, pz=(int)z*100;
        grid[i]=(PeStudioMeshFace){{{px,pz},{px+100,pz},{px,pz+100}}};
        grid[i+1]=(PeStudioMeshFace){{{px+100,pz},{px+100,pz+100},{px,pz+100}}};
    }
    assert(pe_studio_mesh_build(m,grid,total,0));
    assert(m->ntriangles==512 && m->nvertices==289 && m->nedges==800);
    free(grid); free(old);free(m);puts("Native floor compiler topology and failure safety passed");
}
