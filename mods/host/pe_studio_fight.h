#ifndef PE_STUDIO_FIGHT_H
#define PE_STUDIO_FIGHT_H
#define PE_STUDIO_FOES 6
/* Empty name selects the arena's original encounter. Callback fires only on victory. */
typedef struct PeStudioSpawn { int x,z; char name[32]; } PeStudioSpawn;
typedef struct PeStudioFight {
    int (*start)(const char *name, int count, const PeStudioSpawn *team, void (*won)(unsigned), unsigned flags);
    int (*active)(void);
} PeStudioFight;
#endif
