#include "pe_studio_path.h"
/* Optional snapshot of the current room. Validate the roster before assigning
 * coordinates from an older project to a different actor. */
typedef struct {int16_t x,z;uint16_t yaw;uint8_t target,valid;} StudioPose;
static struct {uint32_t roster;StudioPose actors[8];} pose_data;
static const PeSaveRecord pose_record={.name="pe_qol.studio_pose",.version=1,.data=&pose_data,.size=sizeof pose_data};
static int pose_slots[LIMIT],pose_registered,pose_ready,pose_room,pose_restore;
static void pose_init(void){
    pose_registered=pe_save_register_conditional(&pose_record)==0;
}
static void pose_scene(int room,int loading){
    uint32_t hash=2166136261u^(unsigned)room;
    int count=0;
    pose_ready=pose_room=pose_restore=0;
    for(int i=0;i<s_count;i++){
        StudioNpc *a=s_rows+i;
        pose_slots[i]=-1;
        if(a->room!=room||count==8)continue;
        pose_slots[i]=count++;
        for(const unsigned char *p=(const unsigned char *)a->name;*p;p++)hash=(hash^*p)*16777619u;
        hash=(hash^(unsigned)a->x)*16777619u;
        hash=(hash^(unsigned)a->z)*16777619u;
        hash=(hash^(unsigned)a->route.count)*16777619u;
    }
    if(!count||!pose_registered)return;
    pose_room=room;
    pose_restore=loading&&pose_data.roster==hash;
    if(!pose_restore)memset(&pose_data,0,sizeof pose_data);
    pose_data.roster=hash;
}
static void pose_admit(int room){
    if(room!=pose_room||pose_ready)return;
    int code=pe_save_enable_record(&pose_record);
    pose_ready=code?-1:1;
    if(code)pe_mod_log("pe_qol","Studio actor save unavailable %d",code);
}
static void save_pose(StudioNpc *a){
    int i=pose_slots[a-s_rows];
    if(!pose_room||i<0||a->room!=pose_room)return;
    pose_data.actors[i]=(StudioPose){(int16_t)a->route.x,(int16_t)a->route.z,
        (uint16_t)a->current_yaw,(uint8_t)a->route.target,1};
}
static void restore_pose(StudioNpc *a){
    int i=pose_slots[a-s_rows];
    if(i<0||!pose_restore)return;
    StudioPose p=pose_data.actors[i];
    if(!p.valid||p.yaw>4095||p.target>=SDL_max(1,a->route.count)||!studio_floor(p.x,p.z))return;
    a->current_yaw=p.yaw;a->route.x=p.x;a->route.z=p.z;a->route.target=p.target;
    pe_npc_set_pose(a->handle,p.x,a->y,p.z,p.yaw);
    pe_mod_log("pe_qol","Studio restored actor %s at %d,%d",a->name,p.x,p.z);
}

/* Cache the corridor for each patrolling actor until its next authored stop. */
static StudioPath patrol_paths[8];
static int patrol_step(StudioNpc *a,double *x,double *z,int *yaw){
    PeStudioRoute *r=&a->route;
    int slot=pose_slots[a-s_rows];
    if(slot<0||!floors[a->room])return pe_studio_route_step(r,3,x,z,yaw);
    StudioPath *path=patrol_paths+slot;
    if(r->count<2)return 0;
    if(path->next==path->count){
        PeStudioPoint here={(int)r->x,(int)r->z};
        if(!studio_path(path,floors[a->room],here,r->points[r->target])){
            a->route_blocked=1;
            return 0;
        }
    }
    PeStudioPoint goal=path->point[path->next];
    double dx=goal.x-r->x,dz=goal.z-r->z,d=hypot(dx,dz);
    if(d<=3){
        *x=goal.x;*z=goal.z;
        if(++path->next==path->count)r->target=(r->target+1)%r->count;
    }else{
        *x=r->x+3*dx/d;*z=r->z+3*dz/d;
    }
    *yaw=d?(int)lround(atan2(dx,dz)*4096/(2*3.141592653589793))&4095:a->current_yaw;
    return 1;
}
