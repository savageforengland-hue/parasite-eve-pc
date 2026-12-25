#ifndef PE_STUDIO_ACTOR_H
#define PE_STUDIO_ACTOR_H
typedef struct StudioActor StudioActor;
StudioActor *studio_actor_load(const char *manifest, int id);
void studio_actor_free(StudioActor *actor);
void studio_actor_draw(StudioActor *actor, void *ordering, int slot, int x, int y, int z, int yaw);
#endif
