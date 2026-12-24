#include "pe_studio_mesh.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef struct EdgeIndex { u16 a,b,face,slot; int direction; } EdgeIndex;
static int vertex(PeStudioMesh *m, int x, int z) {
    if (x < -16000 || x > 16000 || z < -16000 || z > 16000) return -1;
    for (unsigned i=0;i<m->nvertices;i++) if ((s16)m->vertices[i].x==x && (s16)m->vertices[i].z==z) return (int)i;
    if (m->nvertices>=PE_STUDIO_MESH_VERTICES) return -1;
    m->vertices[m->nvertices]=(CollisionVertexXZ){(u16)x,(u16)z};
    return (int)m->nvertices++;
}
static int edge(PeStudioMesh *m, EdgeIndex *list, int a, int b, unsigned face, unsigned slot) {
    int direction=a<b ? 1 : -1;
    if (a>b) { int t=a;a=b;b=t; }
    for (unsigned i=0;i<m->nedges;i++) if (list[i].a==a && list[i].b==b) {
        if (list[i].direction==direction || m->triangles[list[i].face].layout.links.neighbours[list[i].slot]!=0xFFFF) return -1;
        m->triangles[list[i].face].layout.links.neighbours[list[i].slot]=(u16)face;
        m->triangles[face].layout.links.neighbours[slot]=list[i].face;
        return (int)i;
    }
    if (m->nedges>=PE_STUDIO_MESH_EDGES) return -1;
    int dx=(s16)m->vertices[b].x-(s16)m->vertices[a].x;
    int dz=(s16)m->vertices[b].z-(s16)m->vertices[a].z;
    double length=hypot((double)dx,(double)dz);
    if (length<1.0 || length>=32767.0) return -1;
    unsigned i=m->nedges++;
    list[i]=(EdgeIndex){(u16)a,(u16)b,(u16)face,(u16)slot,direction};
    m->edges[i].length.fixed=(s32)lround(length*65536.0);
    m->edges[i].directionX=(s32)lround(dx*65536.0/length);
    m->edges[i].directionZ=(s32)lround(dz*65536.0/length);
    return (int)i;
}
static long long cross(PeStudioMeshPoint a, PeStudioMeshPoint b, PeStudioMeshPoint c) {
    return (long long)(b.x-a.x)*(c.z-a.z)-(long long)(b.z-a.z)*(c.x-a.x);
}
static int equal(PeStudioMeshPoint a, PeStudioMeshPoint b) { return a.x==b.x && a.z==b.z; }
static int between(PeStudioMeshPoint a, PeStudioMeshPoint b, PeStudioMeshPoint p) {
    return cross(a,b,p)==0 && p.x >= (a.x<b.x?a.x:b.x) && p.x <= (a.x>b.x?a.x:b.x) &&
        p.z >= (a.z<b.z?a.z:b.z) && p.z <= (a.z>b.z?a.z:b.z);
}
static int strictly_inside(PeStudioMeshPoint p, const PeStudioMeshFace *face) {
    long long a=cross(face->point[0],face->point[1],p), b=cross(face->point[1],face->point[2],p), c=cross(face->point[2],face->point[0],p);
    return (a>0 && b>0 && c>0) || (a<0 && b<0 && c<0);
}
static int faces_overlap(const PeStudioMeshFace *a,const PeStudioMeshFace *b) {
    for (int i=0;i<3;i++) {
        if (strictly_inside(a->point[i],b) || strictly_inside(b->point[i],a)) return 1;
        PeStudioMeshPoint p=a->point[i],q=a->point[(i+1)%3];
        for (int j=0;j<3;j++) {
            PeStudioMeshPoint r=b->point[j],s=b->point[(j+1)%3];
            long long x=cross(p,q,r),y=cross(p,q,s),z=cross(r,s,p),w=cross(r,s,q);
            if (((x<0 && y>0)||(x>0 && y<0)) && ((z<0 && w>0)||(z>0 && w<0))) return 1;
            /* Reject T-junctions and partial collinear overlaps; shared endpoints and whole edges are valid. */
            if ((between(p,q,r) && !equal(r,p) && !equal(r,q)) || (between(p,q,s) && !equal(s,p) && !equal(s,q)) ||
                (between(r,s,p) && !equal(p,r) && !equal(p,s)) || (between(r,s,q) && !equal(q,r) && !equal(q,s))) return 1;
        }
    }
    return 0;
}
int pe_studio_mesh_build(PeStudioMesh *out,const PeStudioMeshFace *faces,unsigned count,int height) {
    if (!out || !faces || !count || count>PE_STUDIO_MESH_TRIANGLES || height < -32768 || height > 32767) return 0;
    PeStudioMesh *m=calloc(1,sizeof *m); EdgeIndex *edges=calloc(PE_STUDIO_MESH_EDGES,sizeof *edges);
    if (!m || !edges) { free(m);free(edges);return 0; }
    int good=1;
    for (unsigned i=0;i<count && good;i++) {
        int v[3];
        for(int j=0;j<3;j++) { v[j]=vertex(m,faces[i].point[j].x,faces[i].point[j].z); if(v[j]<0) good=0; }
        if(!good)break;
        /* A reversed duplicate has opposite edge directions yet still overlaps. */
        for (unsigned prior=0;prior<i;prior++) {
            const u16 *old=m->triangles[prior].layout.links.vertices;
            int matches=0;
            for (int j=0;j<3;j++) for (int k=0;k<3;k++) if (v[j]==old[k]) matches++;
            if (matches==3) {good=0;break;}
        }
        if(!good)break;
        for (unsigned prior=0;prior<i;prior++) if (faces_overlap(&faces[i],&faces[prior])) {good=0;break;}
        if(!good)break;
        long long ax=(s16)m->vertices[v[1]].x-(s16)m->vertices[v[0]].x;
        long long az=(s16)m->vertices[v[1]].z-(s16)m->vertices[v[0]].z;
        long long bx=(s16)m->vertices[v[2]].x-(s16)m->vertices[v[0]].x;
        long long bz=(s16)m->vertices[v[2]].z-(s16)m->vertices[v[0]].z;
        if(ax*bz-az*bx==0) {good=0;break;}
        CollisionTriangleXZ *t=&m->triangles[i];
        for(int j=0;j<3;j++) {t->layout.links.vertices[j]=(u16)v[j];t->layout.links.neighbours[j]=0xFFFF;}
        m->ntriangles++;
        for(unsigned j=0;j<3;j++) {
            int e=edge(m,edges,v[(j+2)%3],v[j],i,j);
            if(e<0){good=0;break;} t->layout.links.edgeIds[j]=(u16)e;
        }
        m->floor.indices[i]=(u16)i;
    }
    if(good) {
        memcpy(out,m,sizeof *out);
        out->floor.height=(s16)height;out->floor.count=(u16)count;
        out->regions[0].flat=(CollisionFlatRegion *)&out->floor;
        out->db.regionCount=1;out->db.triangleCount=(u16)count;
        out->db.visitedWordCount=(u16)((out->nedges+31)/32);
        out->db.vertices.xz=out->vertices;out->db.triangles.xz=out->triangles;
        out->db.rampEdges.pointer=out->edges;out->db.regions=out->regions;
    }
    free(m);free(edges);return good;
}
