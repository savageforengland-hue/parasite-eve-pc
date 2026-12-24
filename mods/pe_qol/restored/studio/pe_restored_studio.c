/* Optional Studio NPCs on existing PE1 fields. Read only an explicit local TSV.
 * NPC geometry and idle animations come from the player's own game disc. */
#include "../pe_restored.h"
#include "pe_studio_route.h"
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
        a.room<1 || a.room>450 || a.view < -1 || a.view>127 || a.donor<1 || a.donor>450 ||
        a.slot<0 || a.slot>255 || a.disc<1 || a.disc>2 || a.x < -32768 || a.x>32767 ||
        a.y < -32768 || a.y>32767 || a.z < -32768 || a.z>32767 || a.yaw<0 || a.yaw>4095 ||
        a.radius<1 || a.radius>2000) return 0;
    snprintf(a.name,sizeof a.name,"%s",name);
    snprintf(a.text,sizeof a.text,"%s",separator);
    *out=a;
    return 1;
}
static void studio_init(const char *mod, int *enabled) {
    const char *path=SDL_getenv("PE_STUDIO_NPCS");
    (void)enabled;
    s_count=0;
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
        }
    }
}
static void studio_foreground(int room,void *ordering,int slot) {
    (void)room;(void)ordering;(void)slot;
    if(s_active)pe_npc_draw_owner(OWNER);
}
const PeRestoredModule g_pe_restored_studio={.id="studio_npcs",.label="Studio NPCs",
    .description="Load disc-sourced Studio NPCs from PE_STUDIO_NPCS, if configured.",.default_enabled=1,
    .init=studio_init,.on_scene_start=studio_scene,.on_frame=studio_frame,.on_foreground=studio_foreground};
