#ifndef PE_STUDIO_FIGHT_H
#define PE_STUDIO_FIGHT_H
/* Empty name selects the arena's original encounter. Callback fires only on victory. */
typedef struct PeStudioFight {
    int (*start)(const char *name, int count, int local, int x, int z, void (*won)(unsigned), unsigned flags);
} PeStudioFight;
#endif
