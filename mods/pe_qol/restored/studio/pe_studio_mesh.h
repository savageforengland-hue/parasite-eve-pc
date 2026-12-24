#ifndef PE_STUDIO_MESH_H
#define PE_STUDIO_MESH_H
#include "pe1/field_collision.h"
#define PE_STUDIO_MESH_TRIANGLES 1024
#define PE_STUDIO_MESH_VERTICES 1024
#define PE_STUDIO_MESH_EDGES 2048
typedef struct PeStudioMeshPoint { int x,z; } PeStudioMeshPoint;
typedef struct PeStudioMeshFace { PeStudioMeshPoint point[3]; } PeStudioMeshFace;
typedef struct PeStudioMeshRegion { s16 height; u16 count, indices[PE_STUDIO_MESH_TRIANGLES]; } PeStudioMeshRegion;
typedef struct PeStudioMesh {
    CollisionDatabase db;
    CollisionRegionEntry regions[1];
    PeStudioMeshRegion floor;
    CollisionVertexXZ vertices[PE_STUDIO_MESH_VERTICES];
    CollisionTriangleXZ triangles[PE_STUDIO_MESH_TRIANGLES];
    RampEdge edges[PE_STUDIO_MESH_EDGES];
    unsigned nvertices, ntriangles, nedges;
} PeStudioMesh;
/* Compiles a triangle list into PE1's flat native floor representation.
 * out is only changed on success. All coordinates and heights are integer world units. */
int pe_studio_mesh_build(PeStudioMesh *out, const PeStudioMeshFace *faces, unsigned count, int height);
#endif
