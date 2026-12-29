#ifndef PE_STUDIO_ROOM_H
#define PE_STUDIO_ROOM_H
#include "pe1/studio_height.h"
typedef struct StudioField {
    struct CollisionDatabase *floor;
    int projection, depth, x, z, face;
    StudioSurface *surface;
    int surfaces;
    int leg_mask,leg_seen;
    int angle; /* cinematic plate, quarter turns around the floor origin */
    int darkness;
    int zoom, pan_x, pan_y; /* zoom above 100%, offset in native pixels */
} StudioField;
extern StudioField *g_StudioField;
typedef struct StudioPan {int active,x,y,plate;} StudioPan;
extern StudioPan g_StudioPan;
#endif
