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
#include "pe_file_io.h"
#include <SDL3/SDL.h>
#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "pe1/studio_room.h"
#include "pe_studio_mesh.h"
static StudioField fields[1000];
static PeStudioMesh *floors[1000];
#define LIMIT 128
#define OWNER "studio"
typedef struct StudioNpc {
    int room, view, donor, slot, disc, x, y, z, yaw, radius;
    char name[64], text[257];
    PeStudioRoute route;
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
        g_RoomSectorTable[s_room_carriers[room]-1].roomSectors!=0;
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
    if ((route && !pe_studio_route_parse(&a.route,a.x,a.z,route)) || !safe_text(name,63) || !safe_text(separator,256) ||
        a.room<1 || a.room>999 || a.view < -1 || a.view>127 || a.donor<1 || a.donor>450 ||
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
        !parse_int(&cursor,&count) || strcmp(cursor,"v1\n") ||
        field.projection<200 || field.projection>800 || field.depth<1000 || field.depth>6000 ||
        field.x < -16000 || field.x>16000 || field.z < -16000 || field.z>16000 ||
        count<1 || count>PE_STUDIO_MESH_TRIANGLES) return 0;
    PeStudioMeshFace faces[PE_STUDIO_MESH_TRIANGLES];
    for (int i=0;i<count;i++) {
        char line[128];
        if (!fgets(line,sizeof line,file)) return 0;
        cursor=line;
        for (int j=0;j<3;j++)
            if (!parse_int(&cursor,&faces[i].point[j].x) || !parse_int(&cursor,&faces[i].point[j].z)) return 0;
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
            fields[room]=field;
            floors[room]=mesh;
            return 1;
        }
    }
    free(mesh);
    return 0;
}
static void studio_init(const char *mod, int *enabled) {
    const char *path=SDL_getenv("PE_STUDIO_NPCS");
    for (int i=451;i<1000;i++) { free(floors[i]); floors[i]=NULL; }
    memset(fields,0,sizeof fields);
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
            char line[256]; int row=0;
            while (fgets(line,sizeof line,file)) {
                row++;
                if (line[0]=='#' || line[0]=='\n' || line[0]=='\r') continue;
                if (!strchr(line,'\n') && !feof(file)) { pe_mod_log(mod,"Studio doors: line %d too long",row); break; }
                PeStudioDoor entry;
                if (!pe_studio_door_parse(line,&entry)) { pe_mod_log(mod,"Studio doors: invalid line %d",row); continue; }
                if (s_door_count==LIMIT) { pe_mod_log(mod,"Studio doors: maximum %d entries",LIMIT); break; }
                s_doors[s_door_count++]=entry;
            }
            fclose(file);
            pe_mod_log(mod,"Studio doors: %d entries loaded",s_door_count);
        } else pe_mod_log(mod,"Studio doors: could not open %s",doors);
    }
    if (!path || !*path) return;
    FILE *f=pe_file_open(path,"rb");
    if (!f) { pe_mod_log(mod,"Studio NPCs: could not open %s",path); return; }
    char line[1024]; int row=0;
    while (fgets(line,sizeof line,f)) {
        row++;
        if (line[0]=='#' || line[0]=='\n' || line[0]=='\r') continue;
        if (!strchr(line,'\n') && !feof(f)) { pe_mod_log(mod,"Studio NPCs: line %d too long",row); break; }
        StudioNpc entry;
        if (!parse_row(line,&entry)) { pe_mod_log(mod,"Studio NPCs: invalid line %d",row); continue; }
        if (s_count==LIMIT) { pe_mod_log(mod,"Studio NPCs: maximum %d entries",LIMIT); break; }
        s_rows[s_count++]=entry;
    }
    fclose(f);
    pe_mod_log(mod,"Studio NPCs: %d entries loaded",s_count);
}
static void studio_scene(int room) {
    pe_npc_despawn_owner(OWNER);s_active=0;
    for(int i=0;i<s_count;i++) {
        StudioNpc *a=&s_rows[i];
        if (a->room!=room) continue;
        PeNpcSpec spec={.owner=OWNER,.name=a->name,.donor_map=a->donor,.donor_slot=(uint8_t)a->slot,
            .disc=(uint8_t)a->disc,.x=a->x,.y=a->y,.z=a->z,.yaw=a->yaw,.talk_radius=a->radius,
            .view_group=a->view,.dialogue=a->text};
        a->handle=pe_npc_spawn(&spec);
        a->route.x=a->x; a->route.z=a->z; a->route.target=a->route.count>1 ? 1 : 0;
        a->route_blocked=0; a->route_logged=0;
        if(a->handle>=0) s_active++;
    }
}
/* A small per-frame step must remain on a native floor triangle. This is not
 * pathfinding and does not account for obstacles or multiple height levels. */
static int studio_floor(int x, int z) {
    if (!g_CollisionDb || !g_CollisionDb->regionCount) return 0;
    for (unsigned region=0;region<g_CollisionDb->regionCount;region++) {
        if (!g_CollisionPlaneTable) {
            const CollisionFlatRegion *floor=g_RegionHeightTable.entries[region].flat;
            if (!floor) continue;
            for (unsigned i=0;i<floor->triangleCount;i++)
                if (Geo_PointInTri(&g_CollisionDb->triangles.xz[floor->triangleIndices[i]],(s16)x,(s16)z)) return 1;
        } else {
            const CollisionPlaneRegion *floor=g_RegionHeightTable.entries[region].plane;
            if (!floor) continue;
            for (unsigned i=0;i<floor->triangleCount;i++)
                if (Geo_PointInTri(&g_CollisionDb->triangles.xyz[floor->triangleIndices[i]].face,(s16)x,(s16)z)) return 1;
        }
    }
    return 0;
}
static void studio_frame(int room, uint32_t pressed, int x, int y, int z) {
    (void)y;
    for (int i=0;i<s_count;i++) {
        StudioNpc *a=&s_rows[i]; double nx,nz; int yaw;
        if (a->room!=room || a->handle<0 || a->route_blocked ||
            !pe_studio_route_step(&a->route,3.0,&nx,&nz,&yaw)) continue;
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
        pe_npc_set_pose(a->handle,(int)nx,a->y,(int)nz,yaw);
    }
    if ((pressed & PE_RESTORED_BTN_CROSS) && s_active) {
        PeNpcSpec npc;
        if (pe_npc_find_near(x,z,OWNER,&npc)>=0 && npc.dialogue && (npc.view_group<0 || npc.view_group==(int)g_GeomScroll.state.position.groupSelect)) {
            int shown=pe_restored_text_show(npc.dialogue);
            pe_mod_log("pe_qol","Studio NPC %s dialogue %s",npc.name,shown ? "opened" : "unavailable");
            if (shown) return;
        }
    }
    if (pressed & PE_RESTORED_BTN_CROSS) {
        for (int i=0;i<s_door_count;i++) {
            PeStudioDoor *door=&s_doors[i];
            if (!pe_studio_door_near(door,room,(int)g_GeomScroll.state.position.groupSelect,x,z)) continue;
            uint32_t token=pe_studio_door_token(door->target,g_Base32CharTable);
            if (!token || !studio_has_room(door->target)) {
                pe_mod_log("pe_qol","Studio door target M%03d is unavailable",door->target); return;
            }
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
    for (int i=0;i<s_door_count;i++) {
        const PeStudioDoor *d=&s_doors[i];
        if (d->room!=room || (d->view>=0 && d->view!=(int)g_GeomScroll.state.position.groupSelect)) continue;
        pe_studio_door_draw(d,ordering,slot,i);
    }
}
const PeRestoredModule g_pe_restored_studio={.id="studio_npcs",.label="Studio NPCs",
    .description="Load Studio NPCs and room exits, if configured.",.default_enabled=1,
    .init=studio_init,.on_scene_start=studio_scene,.on_frame=studio_frame,.on_foreground=studio_foreground};
