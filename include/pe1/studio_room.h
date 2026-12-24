#ifndef PE_STUDIO_ROOM_H
#define PE_STUDIO_ROOM_H
typedef struct StudioField {
    struct CollisionDatabase *floor;
    int projection, depth, x, z, face;
} StudioField;
extern StudioField *g_StudioField;
#endif
