/* Analytic two-link solve in posed model space. The incoming foot lift is
 * preserved, and terrain height is relative to the actor's collision floor. */
#ifndef PE_ENEMY_IK_H
#define PE_ENEMY_IK_H
#include "../../include/pe1/studio_limb.h"
typedef IkFrame Frame;
static void ik_terrain(const PeEnemyPack *p,Frame *f,double rest[][3],PeEnemyGround ground,void *ctx){
    int bottom=-32768,top=32767,children[PE_ENEMY_MAX_BONES]={0};
    int sole[PE_ENEMY_MAX_BONES],links[PE_ENEMY_MAX_BONES]={0};
    for(int i=0;i<p->bones;i++){
        sole[i]=-1;
        if(i)children[p->bone[i].parent]++;
    }
    for(int i=0;i<p->vertices;i++){
        int y=p->vertex[i].y;
        if(y>bottom)bottom=y;
        if(y<top)top=y;
    }
    for(int i=0;i<p->vertices;i++){
        const PeEnemyVertex *v=p->vertex+i;
        if(bottom-v->y>(bottom-top)*.025)continue;
        int id=v->bone,n=0,chain[PE_ENEMY_MAX_BONES];
        for(;id>0;id=p->bone[id].parent)chain[n++]=id;
        while(n>2&&children[chain[n-1]]>1)n--;
        if(n<2)continue;
        int h=chain[n-1],k=chain[n-2];
        if(children[h]!=1||children[k]>1)continue;
        if(sole[h]<0||p->vertex[sole[h]].y<v->y){sole[h]=i;links[h]=n;}
    }
    for(int h=1;h<p->bones;h++){
        if(sole[h]<0)continue;
        const PeEnemyVertex *v=p->vertex+sole[h];
        int tip=v->bone,k=tip;
        for(int n=links[h];n>2;n--)k=p->bone[k].parent;
        IkVec local=ik_sub((IkVec){v->x,v->y,v->z},ik_read(rest[tip]));
        double point[3];
        for(int j=0;j<3;j++)point[j]=f[tip].t[j]+ik_dot(ik_read(f[tip].m[j]),local);
        IkVec end=ik_read(point);
        double dy=ground(ctx,end.x,end.z);
        if(fabs(dy)<.001)continue;
        if(links[h]>2){
            int ankle=tip;
            while(p->bone[ankle].parent!=k)ankle=p->bone[ankle].parent;
            end=ik_read(f[ankle].t);
        }
        IkVec goal=end,shift;
        goal.y+=dy;
        if(!ik_solve(f+h,f+k,end,goal,&shift))continue;
        for(int i=k+1;i<p->bones;i++){
            int j=i;
            while(j>k)j=p->bone[j].parent;
            if(j==k)ik_write(f[i].t,ik_add(ik_read(f[i].t),shift));
        }
    }
}
#endif
