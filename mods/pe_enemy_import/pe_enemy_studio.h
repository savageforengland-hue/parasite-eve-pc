#ifndef PE_ENEMY_STUDIO_H
#define PE_ENEMY_STUDIO_H
/* Studio-native battle scripts for already installed enemy packs. */
#define PE_STUDIO_ATTACKS 4
#define PE_STUDIO_STEPS 16
#define PE_STUDIO_WAIT (-1)
#define PE_STUDIO_HEAL (-2)
typedef struct PeStudioAttack { int index, power, below, bone, axis, wind, strike, hit, duration; } PeStudioAttack;
typedef struct PeStudioBattle { int hp, count, speed, charge, radius, stagger, defense, exp, reach; PeStudioAttack action[PE_STUDIO_STEPS]; } PeStudioBattle;
/* 1 matched; 0 no match; -1 invalid matching row. No partial writes. */
int pe_studio_battle_read(const char *path, const char *name, int available_attacks, PeStudioBattle *out);
/* Position in the script, or -1 if no eligible and reachable action. */
int pe_studio_battle_next(const PeStudioBattle *rule, int cursor, int hp, unsigned reachable);
#endif
