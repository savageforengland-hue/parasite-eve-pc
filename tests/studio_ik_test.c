#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>
#include "../mods/pe_enemy_import/pe_enemy_pack.h"
typedef struct { double m[3][3], t[3]; } Frame;
#include "../mods/pe_enemy_import/pe_enemy_ik.h"

static double incline(void *ctx,double x,double z){
    (void)z;
    return x* *(double *)ctx;
}
int main(int argc,char **argv){
    Frame h={.m={{1,0,0},{0,1,0},{0,0,1}}},k=h;
    k.t[0]=3;k.t[1]=4;
    IkVec shift;
    assert(ik_solve(&h,&k,(IkVec){0,8,0},(IkVec){0,6,0},&shift));
    assert(fabs(k.t[0]-4)<.001 && fabs(k.t[1]-3)<.001 && fabs(shift.y+2)<.001);
    assert(fabs(ik_len(ik_read(k.t))-5)<.001);
    assert(fabs(ik_len(ik_sub((IkVec){0,6,0},ik_read(k.t)))-5)<.001);
    for(int i=1;i<argc;i++){
        PeEnemyPack p={0}; char error[256];
        if(pe_enemy_pack_load(&p,argv[i],error,sizeof error)){puts(error);return 1;}
        int16_t flat[PE_ENEMY_MAX_VERTICES][3],slope[PE_ENEMY_MAX_VERTICES][3];
        int anim=pe_enemy_pack_anim(&p,"studio0"),changes=0;
        assert(anim>=0);
        for(int t=0;t<p.anim[anim].frames;t++){
            double angle=0;
            assert(!pe_enemy_pose(&p,anim,t,flat));
            assert(!pe_enemy_pose_ground(&p,anim,t,slope,-1,0,0,incline,&angle));
            assert(!memcmp(flat,slope,p.vertices*sizeof flat[0]));
            angle=-.065;
            assert(!pe_enemy_pose_ground(&p,anim,t,slope,-1,0,0,incline,&angle));
            int changed=0;
            for(int j=0;j<p.vertices;j++){
                if(flat[j][0]!=slope[j][0]||flat[j][2]!=slope[j][2])changed++;
                if(p.vertex[j].bone==0&&p.vertex[j].bone2==PE_ENEMY_NO_BONE)assert(!memcmp(flat[j],slope[j],sizeof flat[j]));
            }
            changes+=changed>0;
        }
        printf("%s: knee movement in %d/%d frames\n",p.name,changes,p.anim[anim].frames);
        assert(changes==p.anim[anim].frames);
        pe_enemy_pack_free(&p);
    }
}
