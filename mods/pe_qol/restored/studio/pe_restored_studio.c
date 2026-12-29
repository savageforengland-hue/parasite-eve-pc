/* Optional Studio NPCs on existing PE1 fields. Read only an explicit local TSV.
 * NPC geometry and idle animations come from the player's own game disc. */
#include "../pe_restored.h"
#include "pe_studio_route.h"
#include "pe_studio_doors.h"
#include "pe_hooks.h"
#include "pe1/asset_table.h"
#include "pe1/scene_room.h"
#include "pe1/field_collision.h"
#include "pe_npc_loader.h"
#include "pe1/geom_state.h"
#include "pe_mod_host.h"
#include "pe_studio_fight.h"
#include "pe_file_io.h"
#include <SDL3/SDL.h>
#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "pe1/studio_room.h"
#include "pe_studio_mesh.h"
#include "pe_studio_actor.h"
static StudioField fields[1000];
static PeStudioMesh *floors[1000];
#define LIMIT 128
#define OWNER "studio"
#include "pe_save_emission.h"
#include "pe1/player_entity.h"
#include "pe1/pad_state.h"
#include "pe1/field_actor.h"
typedef struct {
    uint32_t schema, flags;
    int16_t room, x, z, yaw;
} StoryState;
static int pending_restore, tracking;
static int upgrade_story(void *out, const uint8_t *old, unsigned size, unsigned version) {
    if (version!=1 || size!=8) return -1;
    memset(out,0,sizeof(StoryState));
    memcpy(out,old,size);
    return 0;
}
static int story_loaded(void *ctx, void *user) {
    (void)ctx; (void)user;
    pending_restore=1;
    tracking=0;
    return 0;
}
typedef struct { char code[33]; } Story;
static Story npc_story[LIMIT], door_story[LIMIT];
static StoryState progress;
static uint32_t schema;
static int registered;
static const PeSaveRecord story_record={
    .name="pe_qol.studio_story", .version=2, .upgrade=upgrade_story, .data=&progress, .size=sizeof progress
};

/* Optional per-row prefix @schema:opcode,index,...|. */
static int read_story(char **line, Story *story) {
    char *p=*line;
    *story=(Story){0};
    if (*p!='@') return 1;
    char *end;
    unsigned long id=strtoul(p+1,&end,16);
    if (end!=p+9 || *end!=':' || !id || id>UINT32_MAX || (schema && schema!=id)) return 0;
    p=end+1;
    int n=0;
    while (*p && *p!='|') {
        if (n>=32 || !strchr("+-?",p[0]) || p[1]<'A' || p[1]>96) return 0;
        story->code[n++]=*p++;
        story->code[n++]=*p++;
    }
    if (!n || *p!='|') return 0;
    *line=p+1;
    schema=(uint32_t)id;
    return 1;
}

static int prepare_story(const Story *story, uint32_t *flags) {
    *flags=progress.flags;
    if (!story->code[0]) return 1;
    if (progress.schema && progress.schema!=schema) {
        pe_restored_text_show("Different Studio story. Load a matching save.");
        return 0;
    }
    for (const char *p=story->code; *p; p+=2) {
        uint32_t bit=UINT32_C(1)<<(p[1]-'A');
        if (*p=='?' && !(*flags & bit)) {
            pe_mod_log("pe_qol","Studio requirement missing: %d",p[1]-'A');
            pe_restored_text_show("Locked. Something is missing.");
            return 0;
        }
        if (*p=='+') *flags|=bit;
        if (*p=='-') *flags&=~bit;
    }
    if (*flags!=progress.flags && (!registered || pe_save_enable_record(&story_record)!=0)) {
        pe_restored_text_show("No space for Studio progress in this save.");
        pe_mod_log("pe_qol","Studio save admission failed");
        return 0;
    }
    return 1;
}

static void commit_story(uint32_t flags) {
    if (flags!=progress.flags) {
        progress.schema=schema;
        progress.flags=flags;
        pe_mod_log("pe_qol","Studio story flags %08X",(unsigned)flags);
    }
}

typedef struct StudioNpc {
    int room, view, donor, slot, disc, x, y, z, yaw, radius;
    char name[64], text[257], prompt[27], branch[2][1025];
    PeStudioRoute route;
    StudioActor *actor;
    int current_yaw;
    int handle, route_blocked, route_logged;
} StudioNpc;
static StudioNpc s_rows[LIMIT];
static int s_count, s_active;
static PeStudioDoor s_doors[LIMIT];
static int s_door_count;
static int s_room_carriers[1000];
static int *s_module_enabled;
static int studio_room_template(void *ctx, void *user) {
    PeHookRoomTemplate *room=ctx; (void)user;
    if (room && s_module_enabled && *s_module_enabled && room->room>=451 && room->room<=999 && s_room_carriers[room->room])
    {
        room->carrier=s_room_carriers[room->room];
        if (fields[room->room].floor) {
            g_StudioField=&fields[room->room];
            pe_mod_log("pe_qol","Studio independent M%03d: %u faces",room->room,floors[room->room]->ntriangles);
        }
    }
    return 0;
}
static int studio_has_room(int room) {
    if (room>=1 && room<=450) return g_RoomSectorTable[room-1].roomSectors!=0;
    return room>=451 && room<=999 && s_module_enabled && *s_module_enabled && s_room_carriers[room] &&
        (fields[room].floor || g_RoomSectorTable[s_room_carriers[room]-1].roomSectors!=0);
}

static int safe_text(const char *s, size_t max) {
    size_t n=strlen(s);
    if (!n || n > max) return 0;
    for (size_t i=0;i<n;i++) if ((unsigned char)s[i] < 32 || (unsigned char)s[i] > 126) return 0;
    return 1;
}
static int parse_int(char **cursor, int *out) {
    char *end;
    errno=0;
    long value=strtol(*cursor,&end,10);
    if(errno || end==*cursor || *end!='\t' || value<INT_MIN || value>INT_MAX) return 0;
    *out=(int)value;*cursor=end+1;return 1;
}
static int parse_row(char *line, StudioNpc *out) {
    StudioNpc a = {0};
    char *next=line;
    int *values[]={&a.room,&a.view,&a.donor,&a.slot,&a.disc,&a.x,&a.y,&a.z,&a.yaw,&a.radius};
    for(unsigned i=0;i<sizeof values/sizeof values[0];i++) if(!parse_int(&next,values[i]))return 0;
    char *name=next, *separator=strchr(name,'\t');
    if (!separator) return 0;
    *separator++=0;
    separator[strcspn(separator,"\r\n")]=0;
    char *route=strchr(separator,'\t');
    if (route) *route++=0;
    if (route && *route=='?') {
        char *prompt=route+1, *yes=strchr(prompt,'\t');
        if (!yes) return 0;
        *yes++=0;
        char *no=strchr(yes,'\t');
        if (!no) return 0;
        *no++=0;
        route=strchr(no,'\t');
        if (route) *route++=0;
        if (!safe_text(prompt,26) || !safe_text(yes,1024) || !safe_text(no,1024)) return 0;
        strcpy(a.prompt,prompt);
        strcpy(a.branch[1],yes);
        strcpy(a.branch[0],no);
    }
    if ((route && !pe_studio_route_parse(&a.route,a.x,a.z,route)) || !safe_text(name,63) || !safe_text(separator,256) ||
        a.room<1 || a.room>999 || a.view < -1 || a.view>127 || a.donor<0 || a.donor>450 || (!a.donor && (a.slot<1 || a.slot>128)) ||
        a.slot<0 || a.slot>255 || a.disc<1 || a.disc>2 || a.x < -32768 || a.x>32767 ||
        a.y < -32768 || a.y>32767 || a.z < -32768 || a.z>32767 || a.yaw<0 || a.yaw>4095 ||
        a.radius<1 || a.radius>2000) return 0;
    snprintf(a.name,sizeof a.name,"%s",name);
    snprintf(a.text,sizeof a.text,"%s",separator);
    *out=a;
    return 1;
}
static int read_field(FILE *file,int room,char *cursor) {
    StudioField field={0};
    int count;
    if (!parse_int(&cursor,&field.projection) || !parse_int(&cursor,&field.depth) ||
        !parse_int(&cursor,&field.x) || !parse_int(&cursor,&field.z) ||
        !parse_int(&cursor,&count) || (strcmp(cursor,"v1\n") && strcmp(cursor,"v2\n")) ||
        field.projection<200 || field.projection>800 || field.depth<1000 || field.depth>6000 ||
        field.x < -16000 || field.x>16000 || field.z < -16000 || field.z>16000 ||
        count<1 || count>PE_STUDIO_MESH_TRIANGLES) return 0;
    int elevated=!strcmp(cursor,"v2\n");
    StudioSurface surface[PE_STUDIO_MESH_TRIANGLES];
    PeStudioMeshFace faces[PE_STUDIO_MESH_TRIANGLES];
    for (int i=0;i<count;i++) {
        char line[128];
        if (!fgets(line,sizeof line,file)) return 0;
        cursor=line;
        for (int j=0;j<3;j++)
            if (!parse_int(&cursor,&faces[i].point[j].x) || !parse_int(&cursor,&faces[i].point[j].z)) return 0;
        if(elevated)for(int j=0;j<3;j++){
            surface[i].x[j]=faces[i].point[j].x;
            surface[i].z[j]=faces[i].point[j].z;
            int *h=&surface[i].height[j];
            if(!parse_int(&cursor,h)||*h < -1000||*h>1000)return 0;
        }
        if (strcmp(cursor,"f\n")) return 0;
    }
    PeStudioMesh *mesh=calloc(1,sizeof *mesh);
    if (!mesh) return 0;
    if (pe_studio_mesh_build(mesh,faces,count,0)) {
        for (int i=0;i<count;i++) {
            int signs=0;
            for (int j=0;j<3;j++) {
                PeStudioMeshPoint a=faces[i].point[j], b=faces[i].point[(j+1)%3];
                long long side=(long long)(b.x-a.x)*(field.z-a.z)-(long long)(b.z-a.z)*(field.x-a.x);
                signs |= side>0 ? 1 : side<0 ? 2 : 0;
            }
            if (signs==3) continue;
            field.face=i;
            field.floor=&mesh->db;
            if(elevated){
                field.surface=malloc(sizeof *surface*count);
                if(!field.surface){free(mesh);return 0;}
                memcpy(field.surface,surface,sizeof *surface*count);
                field.surfaces=count;
                pe_mod_log("pe_qol","Studio terrain M%d loaded %d triangles",room,count);
            }
            fields[room]=field;
            floors[room]=mesh;
            return 1;
        }
    }
    free(mesh);
    return 0;
}
static void program_load(void);
static void pose_init(void);
static void save_pose(StudioNpc *npc);
static void studio_init(const char *mod, int *enabled) {
    const char *path=SDL_getenv("PE_STUDIO_NPCS");
    for (int i=451;i<1000;i++) { free(fields[i].surface); free(floors[i]); floors[i]=NULL; }
    memset(fields,0,sizeof fields);
    pending_restore=tracking=0;
    pe_hook_add(PE_HOOK_SAVE_READ,story_loaded,NULL,PE_PRIORITY_NORMAL,mod);
    schema=0;
    program_load();
    pose_init();
    registered=pe_save_register_conditional(&story_record)==0;
    s_module_enabled=enabled;
    s_count=0; s_door_count=0;
    memset(s_room_carriers,0,sizeof s_room_carriers);
    const char *rooms=SDL_getenv("PE_STUDIO_ROOMS");
    if (rooms && *rooms) {
        FILE *file=pe_file_open(rooms,"rb");
        if (file) {
            char line[128]; int line_no=0, bad=0;
            while (fgets(line,sizeof line,file)) {
                line_no++;
                if (line[0]=='#' || line[0]=='\n' || line[0]=='\r') continue;
                int room; char *cursor=line, *end; long carrier;
                if (!strchr(line,'\n') && !feof(file)) { bad=1; break; }
                if (!parse_int(&cursor,&room)) { bad=1; break; }
                errno=0; carrier=strtol(cursor,&end,10);
                if (errno || end==cursor) { bad=1; break; }
                if (*end=='\t') {
                    if (room<451 || room>999 || s_room_carriers[room] || carrier!=2 ||
                        !read_field(file,room,end+1)) { bad=1; break; }
                    *end=0;
                }
                if (*end=='\r') end++;
                if (*end=='\n') end++;
                if (*end || room<451 || room>999 || carrier<1 || carrier>450 || s_room_carriers[room]) { bad=1; break; }
                s_room_carriers[room]=(int)carrier;
            }
            if (ferror(file)) bad=1;
            fclose(file);
            if (bad) { memset(s_room_carriers,0,sizeof s_room_carriers); pe_mod_log(mod,"Studio rooms invalid at line %d; none loaded",line_no); }
            else pe_mod_log(mod,"Studio room templates loaded");
        } else pe_mod_log(mod,"Studio rooms: could not open %s",rooms);
    }
    pe_hook_add(PE_HOOK_ROOM_TEMPLATE,studio_room_template,NULL,PE_PRIORITY_NORMAL,mod);
    const char *doors=SDL_getenv("PE_STUDIO_DOORS");
    if (doors && *doors) {
        FILE *file=pe_file_open(doors,"rb");
        if (file) {
            char line[384]; int row=0;
            while (fgets(line,sizeof line,file)) {
                row++;
                if (line[0]=='#' || line[0]=='\n' || line[0]=='\r') continue;
                if (!strchr(line,'\n') && !feof(file)) { pe_mod_log(mod,"Studio doors: line %d too long",row); break; }
                PeStudioDoor entry;
                char *record=line; Story story;
                if (!read_story(&record,&story) || !pe_studio_door_parse(record,&entry)) { pe_mod_log(mod,"Studio doors: invalid line %d",row); continue; }
                if (s_door_count==LIMIT) { pe_mod_log(mod,"Studio doors: maximum %d entries",LIMIT); break; }
                door_story[s_door_count]=story;
                s_doors[s_door_count++]=entry;
            }
            fclose(file);
            pe_mod_log(mod,"Studio doors: %d entries loaded",s_door_count);
        } else pe_mod_log(mod,"Studio doors: could not open %s",doors);
    }
    if (!path || !*path) return;
    FILE *f=pe_file_open(path,"rb");
    if (!f) { pe_mod_log(mod,"Studio NPCs: could not open %s",path); return; }
    char line[4096]; int row=0;
    while (fgets(line,sizeof line,f)) {
        row++;
        if (line[0]=='#' || line[0]=='\n' || line[0]=='\r') continue;
        if (!strchr(line,'\n') && !feof(f)) { pe_mod_log(mod,"Studio NPCs: line %d too long",row); break; }
        StudioNpc entry;
        char *record=line; Story story;
        if (!read_story(&record,&story) || !parse_row(record,&entry)) { pe_mod_log(mod,"Studio NPCs: invalid line %d",row); continue; }
        if (s_count==LIMIT) { pe_mod_log(mod,"Studio NPCs: maximum %d entries",LIMIT); break; }
        npc_story[s_count]=story;
        s_rows[s_count++]=entry;
    }
    fclose(f);
    pe_mod_log(mod,"Studio NPCs: %d entries loaded",s_count);
}
static void start_tracking(int room) {
    int restore=pending_restore;
    tracking=pending_restore=0;
    if (room<451 || room>999 || !floors[room] || !g_PlayerEntity ||
        g_CollisionDb!=&floors[room]->db || (progress.schema && progress.schema!=schema)) return;
    if (!registered || pe_save_enable_record(&story_record)!=0) {
        pe_mod_log("pe_qol","Studio position unavailable for this save");
        return;
    }
    tracking=room;
    FieldActor *a=g_PlayerEntity;
    if (restore && progress.room==room) {
        for (unsigned i=0;i<floors[room]->ntriangles;i++) {
            CollisionTriangleXZ *face=&floors[room]->triangles[i];
            if (!Geo_PointInTri(face,progress.x,progress.z)) continue;
            a->pos_x=a->base_x=progress.x*65536;
            a->pos_z=a->base_z=progress.z*65536;
            a->rot_y=a->saved_rot_y=progress.yaw;
            a->collision_face=a->collision_face_mirror=face;
            pe_mod_log("pe_qol","Studio restored M%03d at %d,%d",room,progress.x,progress.z);
            break;
        }
    }
    progress.room=room;
    progress.x=a->pos_x>>16;
    progress.z=a->pos_z>>16;
    progress.yaw=a->rot_y;
}
/* The textbox owns input during dialogue. Between pages the scene
 * advances only on free field frames and suspends ordinary patrols. */
static struct {
    StudioNpc *npc;
    uint32_t flags;
    const char *next;
    int delay, elapsed, duration;
    int from[3], to[3], control[3], curved;
} scene;

static void camera_pose(int zoom,int x,int y) {
    if (!g_StudioField) return;
    StudioField *field=g_StudioField;
    field->zoom=zoom;
    field->pan_x=x;
    field->pan_y=y;
    GeomStateAddress address,base;
    GEOM_STATE_OFFSET(address,base,entry_offset_1C,0);
    int lens=field->projection*(100+zoom)/100;
    address.viewport->prefix.gpu.geom_screen=lens;
    *g_GeomScroll.words.projectionDistance=lens;
    g_GeomScroll.state.position.screenOffsetX=160+x;
    g_GeomScroll.state.position.screenOffsetY=112+y;
}

static void camera_cut(int angle) {
    if (!g_StudioField) return;
    static const int cos90[]={1,0,-1,0}, sin90[]={0,1,0,-1};
    int c=cos90[angle],s=sin90[angle];
    GeomStateAddress address,base;
    GEOM_STATE_OFFSET(address,base,entry_offset_1C,0);
    GeomViewportGpuPrefix *v=&address.viewport->prefix.gpu;
    v->half02=4096*c; v->half06=4096*s;
    v->half08=2896*s; v->half0C=-2896*c;
    v->half0E=-2896*s; v->half12=2896*c;
    g_StudioField->angle=angle;
    camera_pose(0,0,0);
}

static int studio_floor(int x,int z);
static void choose_branch(int yes, void *user) {
    if (!scene.npc || scene.npc!=user) return;
    if (yes && strncmp(scene.npc->branch[1],"/arena ",7) && !strstr(scene.npc->branch[1],"|/arena ") && strncmp(scene.npc->branch[1],"/fight ",7) && !strstr(scene.npc->branch[1],"|/fight ")) commit_story(scene.flags);
    if (!yes) scene.flags=progress.flags;
    scene.next=scene.npc->branch[!!yes];
    pe_mod_log("pe_qol","Studio choice %s",yes ? "yes" : "no");
}

static int play_scene(int room) {
    StudioNpc *npc=scene.npc;
    if (!npc) return 0;
    if (npc->room!=room || !scene.next) {
        scene.npc=NULL;
        return 0;
    }
    g_FieldPadBits=g_FieldPadPressed=0;
    if (scene.elapsed<scene.duration) {
        double t=(double)++scene.elapsed/scene.duration;
        t=t*t*(3-2*t);
        int pose[3];
        for (int i=0;i<3;i++) {
            double v=scene.from[i]+(scene.to[i]-scene.from[i])*t;
            if (scene.curved) v+=t*(1-t)*(2*scene.control[i]-scene.from[i]-scene.to[i]);
            pose[i]=(int)v;
        }
        for(int i=1;i<=2;i++){
            int limit=pose[0]*(i==1?160:112)/100;
            if(abs(pose[i])>limit)pose[i]=pose[i]<0?-limit:limit;
        }
        camera_pose(pose[0],pose[1],pose[2]);
        return 1;
    }
    if (scene.delay>0) { scene.delay--; return 1; }
    if (!*scene.next) { camera_cut(0); scene.npc=NULL; return 1; }
    char line[1025];
    size_t len=strcspn(scene.next,"|");
    memcpy(line,scene.next,len);
    line[len]=0;
    scene.next+=len;
    if (*scene.next) scene.next++;
    if (g_StudioField && !strncmp(line,"/cut ",5) && line[5]>='0' && line[5]<='3' && !line[6]) {
        camera_cut(line[5]-'0');
        return 1;
    }
    int curved=!strncmp(line,"/curve ",7);
    if ((curved || !strncmp(line,"/camera ",8)) && g_StudioField) {
        int zoom,x,y,frames,offset=8;
        if(curved){
            int a,b,c,n=0;
            if(sscanf(line+7,"%4d %4d %4d %n",&a,&b,&c,&n)!=3 || !n ||
                a<100 || a>200 || abs(b)>(a-100)*160/100 || abs(c)>(a-100)*112/100)return 1;
            scene.control[0]=a-100;scene.control[1]=b;scene.control[2]=c;
            offset=7+n;
        }
        char extra;
        if (sscanf(line+offset,"%4d %4d %4d %4d%c",&zoom,&x,&y,&frames,&extra)==4 &&
            zoom>=100 && zoom<=200 && abs(x)<=(zoom-100)*160/100 &&
            abs(y)<=(zoom-100)*112/100 && frames>=1 && frames<=600) {
            scene.from[0]=g_StudioField->zoom;
            scene.from[1]=g_StudioField->pan_x;
            scene.from[2]=g_StudioField->pan_y;
            scene.to[0]=zoom-100; scene.to[1]=x; scene.to[2]=y;
            scene.curved=curved;
            scene.duration=frames; scene.elapsed=0;
            pe_mod_log("pe_qol","Studio camera %d %d %d over %d",zoom,x,y,frames);
        }
        return 1;
    }
    if (!strncmp(line,"/arena ",7)) {
        camera_cut(0);
        const PeStudioFight *api=pe_service_get("studio_fight",1);
        PeStudioSpawn team[PE_STUDIO_FOES]={0};
        char *entry=line+7;
        int count=0, group=!strncmp(entry,"team ",5);
        if (group) entry+=5;
        scene.npc=NULL;
        while (*entry && count<PE_STUDIO_FOES) {
            PeStudioSpawn *slot=&team[count];
            int n=0;
            if (sscanf(entry,"%6d %6d %n",&slot->x,&slot->z,&n)!=2 || !n ||
                slot->x < -32768 || slot->x>32767 || slot->z < -32768 || slot->z>32767 ||
                !studio_floor(slot->x,slot->z)) break;
            entry+=n;
            int len=(int)strlen(entry);
            if (group) {
                n=0;
                if (sscanf(entry,"%2d:%n",&len,&n)!=1 || !n) break;
                entry+=n;
            }
            if (len<1 || len>31 || strlen(entry)<(size_t)len) { count=0; break; }
            memcpy(slot->name,entry,len);
            entry+=len;
            for (int i=0;i<count;i++)
                if (team[i].x==slot->x && team[i].z==slot->z) {
                    pe_restored_text_show("Separate the enemy spawns."); return 1;
                }
            count++;
        }
        if (*scene.next || *entry || !count || !api ||
            !api->start(NULL,count,team,commit_story,scene.flags))
            pe_restored_text_show("Arena unavailable. Check spawn and pack.");
        return 1;
    }
    if (!strncmp(line,"/fight ",7)) {
        camera_cut(0);
        const PeStudioFight *api=pe_service_get("studio_fight",1);
        scene.npc=NULL;
        if (*scene.next || line[7]<'1' || line[7]>'3' || (line[8] && line[8]!=' ') ||
            !api || !api->start(line[8] ? line+9 : "",line[7]-'0',NULL,commit_story,scene.flags))
            pe_restored_text_show("Fight unavailable. Check Enemy import and pack.");
        return 1;
    }
    if (!strncmp(line,"/turn ",6) || !strncmp(line,"/wait ",6)) {
        char *end;
        long value=strtol(line+6,&end,10);
        if (end==line+6 || *end || value<0 || value>4095) {
            scene.npc=NULL;
            return 1;
        }
        if (line[1]=='w') scene.delay=(int)value;
        else {
            npc->current_yaw=(int)value;
            save_pose(npc);
            pe_npc_set_pose(npc->handle,(int)npc->route.x,npc->y,(int)npc->route.z,(int)value);
        }
    } else if (!pe_restored_text_show(line)) scene.npc=NULL;
    pe_mod_log("pe_qol","Studio scene step %.24s",line);
    return 1;
}

static void *studio_face(int x,int z);
#include "pe_studio_pose.h"
#include "pe_studio_program.h"
static void studio_scene(int room) {
    program_scene(room);
    memset(&scene,0,sizeof scene);
    camera_cut(0);
    int loading=pending_restore;
    start_tracking(room);
    pose_scene(room,loading);
    memset(patrol_paths,0,sizeof patrol_paths);
    for (int i=0;i<s_count;i++) {
        studio_actor_free(s_rows[i].actor);
        s_rows[i].actor=NULL;
    }
    pe_npc_despawn_owner(OWNER);s_active=0;
    for(int i=0;i<s_count;i++) {
        StudioNpc *a=&s_rows[i];
        if (a->room!=room) continue;
        PeNpcSpec spec={.owner=OWNER,.name=a->name,.donor_map=a->donor,.donor_slot=(uint8_t)a->slot,
            .disc=(uint8_t)a->disc,.x=a->x,.y=a->y,.z=a->z,.yaw=a->yaw,.talk_radius=a->radius,
            .view_group=a->view,.dialogue=a->text};
        a->current_yaw=a->yaw;
        if (a->donor) a->handle=pe_npc_spawn(&spec);
        else {
            a->actor=studio_actor_load(SDL_getenv("PE_STUDIO_NPCS"),a->slot);
            a->handle=a->actor ? pe_npc_spawn_external(&spec) : -1;
            if (a->handle<0) pe_mod_log("pe_qol","Studio custom NPC %s unavailable",a->name);
        }
        a->route.x=a->x; a->route.z=a->z; a->route.target=a->route.count>1 ? 1 : 0;
        a->route_blocked=0; a->route_logged=0;
        if(a->handle>=0){s_active++;restore_pose(a);}
    }
}
/* A small per-frame step must remain on a native floor triangle. This is not
 * a multi-level check and does not account for obstacles or multiple height levels. */
static void *studio_face(int x, int z) {
    if (!g_CollisionDb || !g_CollisionDb->regionCount) return 0;
    for (unsigned region=0;region<g_CollisionDb->regionCount;region++) {
        if (!g_CollisionPlaneTable) {
            const CollisionFlatRegion *floor=g_RegionHeightTable.entries[region].flat;
            if (!floor) continue;
            for (unsigned i=0;i<floor->triangleCount;i++)
                if (Geo_PointInTri(&g_CollisionDb->triangles.xz[floor->triangleIndices[i]],(s16)x,(s16)z))
                    return &g_CollisionDb->triangles.xz[floor->triangleIndices[i]];
        } else {
            const CollisionPlaneRegion *floor=g_RegionHeightTable.entries[region].plane;
            if (!floor) continue;
            for (unsigned i=0;i<floor->triangleCount;i++)
                if (Geo_PointInTri(&g_CollisionDb->triangles.xyz[floor->triangleIndices[i]].face,(s16)x,(s16)z))
                    return &g_CollisionDb->triangles.xyz[floor->triangleIndices[i]].face;
        }
    }
    return 0;
}
static int studio_floor(int x,int z){return studio_face(x,z)!=NULL;}
static void studio_frame(int room, uint32_t pressed, int x, int y, int z) {
    (void)y;
    pose_admit(room);
    if (play_scene(room)||program_tick(room,pressed,x,z)) return;
    if (tracking && room==tracking && g_PlayerEntity) {
        progress.x=x;
        progress.z=z;
        progress.yaw=g_PlayerEntity->rot_y;
    }
    for (int i=0;i<s_count;i++) {
        StudioNpc *a=&s_rows[i]; double nx,nz; int yaw;
        if (a->room!=room || a->handle<0 || a->route_blocked ||
            !patrol_step(a,&nx,&nz,&yaw)) continue;
        if (!studio_floor((int)nx,(int)nz)) {
            a->route_blocked=1;
            pe_mod_log("pe_qol","Studio NPC %s route stopped at the native floor boundary",a->name);
            continue;
        }
        a->route.x=nx; a->route.z=nz;
        if (!a->route_logged) {
            pe_mod_log("pe_qol","Studio NPC %s route started at (%d, %d)",a->name,(int)nx,(int)nz);
            a->route_logged=1;
        }
        a->current_yaw=yaw;
        save_pose(a);
        pe_npc_set_pose(a->handle,(int)nx,a->y,(int)nz,yaw);
    }
    if ((pressed & PE_RESTORED_BTN_CROSS) && s_active) {
        PeNpcSpec npc;
        int handle=pe_npc_find_near(x,z,OWNER,&npc);
        if (handle>=0 && npc.dialogue && (npc.view_group<0 || npc.view_group==(int)g_GeomScroll.state.position.groupSelect)) {
            int index=0;
            while (index<s_count && (s_rows[index].room!=room || s_rows[index].handle!=handle)) index++;
            uint32_t flags;
            if (index<s_count && program_trigger(room,"npc",index+1))return;
            if (index==s_count || !prepare_story(&npc_story[index],&flags)) return;
            StudioNpc *speaker=&s_rows[index];
            if (*speaker->prompt) {
                if (pe_restored_confirm(speaker->prompt,"Yes","No",choose_branch,speaker)) {
                    scene.npc=speaker;
                    scene.flags=flags;
                    scene.next=NULL;
                    scene.delay=0;
                }
                return;
            }
            int shown=pe_restored_text_show(npc.dialogue);
            if (shown) commit_story(flags);
            pe_mod_log("pe_qol","Studio NPC %s dialogue %s",npc.name,shown ? "opened" : "unavailable");
            if (shown) return;
        }
    }
    if (pressed & PE_RESTORED_BTN_CROSS) {
        for (int i=0;i<s_door_count;i++) {
            PeStudioDoor *door=&s_doors[i];
            if (!pe_studio_door_near(door,room,(int)g_GeomScroll.state.position.groupSelect,x,z)) continue;
            if(program_trigger(room,"door",i+1))return;
            uint32_t token=pe_studio_door_token(door->target,g_Base32CharTable);
            if (!token || !studio_has_room(door->target)) {
                pe_mod_log("pe_qol","Studio door target M%03d is unavailable",door->target); return;
            }
            uint32_t flags;
            if (!prepare_story(&door_story[i],&flags)) return;
            commit_story(flags);
            /* A disc room's entry script understands its real neighbours, not a Studio id. */
            int previous = room > 450 && room <= 999 ? s_room_carriers[room] : room;
            pe_restored_transfer(token,(uint32_t)previous,"studio-door");
            return;
        }
    }
}
static void studio_foreground(int room,void *ordering,int slot) {
    (void)room;(void)ordering;(void)slot;
    if(s_active)pe_npc_draw_owner(OWNER);
    for (int i=0;i<s_count;i++) {
        StudioNpc *a=&s_rows[i];
        if (!a->actor || a->handle<0 || a->room!=room ||
            (a->view>=0 && a->view!=g_GeomScroll.state.position.groupSelect)) continue;
        studio_actor_draw(a->actor,ordering,slot,(int)a->route.x,a->y,(int)a->route.z,a->current_yaw);
    }
    for (int i=0;i<s_door_count;i++) {
        const PeStudioDoor *d=&s_doors[i];
        if (d->room!=room || (d->view>=0 && d->view!=(int)g_GeomScroll.state.position.groupSelect)) continue;
        pe_studio_door_draw(d,ordering,slot,i);
    }
}
const PeRestoredModule g_pe_restored_studio={.id="studio_npcs",.label="Studio NPCs",
    .description="Load Studio NPCs and room exits, if configured.",.default_enabled=1,
    .init=studio_init,.on_scene_start=studio_scene,.on_frame=studio_frame,.on_foreground=studio_foreground};
