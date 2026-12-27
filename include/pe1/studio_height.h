#ifndef PE_STUDIO_HEIGHT_H
#define PE_STUDIO_HEIGHT_H
typedef struct StudioSurface {
    int x[3],z[3],height[3];
} StudioSurface;

/* Heights are positive up. Leave the last supported height in place when
 * a foot reaches beyond the edge of the walk mesh. */
static inline double studio_height(const StudioSurface *faces,int count,double x,double z,double fallback){
    for(int i=0;i<count;i++){
        const StudioSurface *t=faces+i;
        double ax=t->x[1]-t->x[0],az=t->z[1]-t->z[0];
        double bx=t->x[2]-t->x[0],bz=t->z[2]-t->z[0];
        double dx=x-t->x[0],dz=z-t->z[0],det=ax*bz-az*bx;
        if(!det)continue;
        double u=(dx*bz-dz*bx)/det,v=(ax*dz-az*dx)/det;
        if(u>=-1e-7 && v>=-1e-7 && u+v<=1.0000001)
            return (1-u-v)*t->height[0]+u*t->height[1]+v*t->height[2];
    }
    return fallback;
}
#endif
