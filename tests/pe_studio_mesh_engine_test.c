#include "pe_studio_mesh.h"
#include "pe1/floor_clip.h"
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(void) {
    PeStudioMesh *m=calloc(1,sizeof *m);assert(m);
    PeStudioMeshFace faces[]={{{{0,0},{1000,0},{0,1000}}},{{{1000,0},{1000,1000},{0,1000}}}};
    assert(pe_studio_mesh_build(m,faces,2,0));
    g_CollisionDb=&m->db;g_CollisionPlaneTable=NULL;g_SceneDataTable2=m->edges;
    assert(Geo_PointInTri(&m->triangles[0],100,100));
    assert(!Geo_PointInTri(&m->triangles[0],900,900));
    assert(Geo_PointInTri(&m->triangles[1],900,900));
    g_CollisionRadius=10;
    memset(g_FloorEdgeVisitedBitmap,0,m->db.visitedWordCount*sizeof *g_FloorEdgeVisitedBitmap);
    assert(Geo_ClipToFloorBoundary(250,250,&m->triangles[0]));
    memset(g_FloorEdgeVisitedBitmap,0,m->db.visitedWordCount*sizeof *g_FloorEdgeVisitedBitmap);
    assert(!Geo_ClipToFloorBoundary(2,300,&m->triangles[0]));
    memset(g_FloorEdgeVisitedBitmap,0,m->db.visitedWordCount*sizeof *g_FloorEdgeVisitedBitmap);
    assert(Geo_ClipToFloorBoundary(500,500,&m->triangles[0]));
    free(m); puts("Compiled Studio mesh works with native triangle and edge tests");
}
