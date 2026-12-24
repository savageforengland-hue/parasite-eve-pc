#ifndef PE_STUDIO_DOORS_H
#define PE_STUDIO_DOORS_H
#include <stdint.h>
typedef struct PeStudioDoor { int room, view, x, y, z, radius, target; } PeStudioDoor;
/* One tab-separated, bounded record, with no partial writes on failure. */
int pe_studio_door_parse(const char *line, PeStudioDoor *out);
uint32_t pe_studio_door_token(int map, const unsigned char *base32);
int pe_studio_door_near(const PeStudioDoor *door, int room, int view, int x, int z);
void pe_studio_door_draw(const PeStudioDoor *door, void *ordering, int slot, int index);
#endif
