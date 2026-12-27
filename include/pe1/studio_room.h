#ifndef PE_STUDIO_ROOM_H
#define PE_STUDIO_ROOM_H
typedef struct StudioField {
    struct CollisionDatabase *floor;
    int projection, depth, x, z, face;
    int angle; /* cinematic plate, quarter turns around the floor origin */
    int zoom, pan_x, pan_y; /* zoom above 100%, offset in native pixels */
} StudioField;
extern StudioField *g_StudioField;
#endif
