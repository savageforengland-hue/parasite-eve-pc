#ifndef PE_STUDIO_ROUTE_H
#define PE_STUDIO_ROUTE_H
#define PE_STUDIO_ROUTE_MAX 16
typedef struct PeStudioPoint { int x, z; } PeStudioPoint;
typedef struct PeStudioRoute { PeStudioPoint points[PE_STUDIO_ROUTE_MAX + 1]; int count, target; double x, z; } PeStudioRoute;
/* Parse an optional list of world coordinates, preserving the start as the loop point. */
int pe_studio_route_parse(PeStudioRoute *route, int x, int z, const char *text);
/* Advance by at most speed units. Callers decide whether the proposed step is walkable. */
int pe_studio_route_step(PeStudioRoute *route, double speed, double *x, double *z, int *yaw);
#endif
