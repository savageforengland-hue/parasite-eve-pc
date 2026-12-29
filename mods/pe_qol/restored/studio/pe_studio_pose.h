#include "pe_studio_path.h"
/* Optional snapshot of the current room. Validate the roster before assigning
 * coordinates from an older project to a different actor. */
typedef struct {int16_t x,z;uint16_t yaw;uint8_t target,valid;} StudioPose;
static struct {uint32_t roster;StudioPose actors[8];} pose_data;
static const PeSaveRecord pose_record={.name="pe_qol.studio_pose",.version=1,.data=&pose_data,.size=sizeof pose_data};
#include "pe_extension_store.h"
static struct {uint32_t roster;StudioPose actors[PE_NPC_MAX_SLOTS];} extended_poses;
static const PeExtensionSection pose_section={.key="pe_qol/actors",.version=1,.min_reader=1,
    .data=&extended_poses,.size=sizeof extended_poses};
static int extended_registered,large_cast;
static int pose_slots[LIMIT],pose_registered,pose_ready,pose_room,pose_restore;
static void pose_init(void){
    extended_registered=pe_extension_register(&pose_section)==0;
    pose_registered=pe_save_register_conditional(&pose_record)==0;
}
static void pose_scene(int room,int loading){
    uint32_t hash=2166136261u^(unsigned)room;
    int count=0;
    pose_ready=pose_room=pose_restore=0;
    for(int i=0;i<s_count;i++){
        StudioNpc *a=s_rows+i;
        pose_slots[i]=-1;
        if(a->room!=room||count==PE_NPC_MAX_SLOTS)continue;
        pose_slots[i]=count++;
        for(const unsigned char *p=(const unsigned char *)a->name;*p;p++)hash=(hash^*p)*16777619u;
        hash=(hash^(unsigned)a->x)*16777619u;
        hash=(hash^(unsigned)a->z)*16777619u;
        hash=(hash^(unsigned)a->route.count)*16777619u;
    }
    if(!count||!pose_registered)return;
    pose_room=room;
    /* Keep using the companion once linked. Both records may not fit together. */
    large_cast=count>8||extended_poses.roster!=0;
    if(large_cast){
        pose_restore=loading&&extended_poses.roster==hash;
        if(!pose_restore)memset(&extended_poses,0,sizeof extended_poses);
        extended_poses.roster=hash;
        return;
    }
    pose_restore=loading&&pose_data.roster==hash;
    if(!pose_restore)memset(&pose_data,0,sizeof pose_data);
    pose_data.roster=hash;
}
static void pose_admit(int room){
    if(room!=pose_room||pose_ready)return;
    if(large_cast){
        /* A slot may already contain the previous room's smaller snapshot. */
        pe_save_retire_record(&pose_record);
        pose_ready=extended_registered&&pe_extension_enable(&pose_section)==PE_REG_OK?1:-1;
        pe_mod_log("pe_qol","Studio extended actor save %s",pose_ready==1?"enabled":"unavailable");
        return;
    }
    int code=pe_save_enable_record(&pose_record);
    pose_ready=code?-1:1;
    if(code)pe_mod_log("pe_qol","Studio actor save unavailable %d",code);
}
static void save_pose(StudioNpc *a){
    int i=pose_slots[a-s_rows];
    if(!pose_room||i<0||a->room!=pose_room)return;
    (large_cast?extended_poses.actors:pose_data.actors)[i]=(StudioPose){(int16_t)a->route.x,(int16_t)a->route.z,
        (uint16_t)a->current_yaw,(uint8_t)a->route.target,1};
}
static void restore_pose(StudioNpc *a){
    int i=pose_slots[a-s_rows];
    if(i<0||!pose_restore)return;
    StudioPose p=(large_cast?extended_poses.actors:pose_data.actors)[i];
    if(!p.valid||p.yaw>4095||p.target>=SDL_max(1,a->route.count)||!studio_floor(p.x,p.z))return;
    a->current_yaw=p.yaw;a->route.x=p.x;a->route.z=p.z;a->route.target=p.target;
    pe_npc_set_pose(a->handle,p.x,a->y,p.z,p.yaw);
    pe_mod_log("pe_qol","Studio restored actor %s at %d,%d",a->name,p.x,p.z);
}

/* Cache the corridor for each patrolling actor until its next authored stop. */
static PeStudioMesh disc_mesh;
static const PeStudioMesh *route_mesh(int room){
    if(floors[room])return floors[room];
    return studio_disc_mesh(&disc_mesh,g_CollisionDb,g_CollisionPlaneTable!=NULL)?&disc_mesh:NULL;
}
static StudioPath patrol_paths[PE_NPC_MAX_SLOTS];
static int patrol_step(StudioNpc *a,double *x,double *z,int *yaw){
    PeStudioRoute *r=&a->route;
    int slot=pose_slots[a-s_rows];
    if(slot<0)return pe_studio_route_step(r,3,x,z,yaw);
    StudioPath *path=patrol_paths+slot;
    if(r->count<2)return 0;
    if(path->next==path->count){
        PeStudioPoint here={(int)r->x,(int)r->z};
        if(!studio_path(path,route_mesh(a->room),here,r->points[r->target])){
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
