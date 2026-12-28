#ifndef PE_STUDIO_LIMB_H
#define PE_STUDIO_LIMB_H
#include <math.h>
typedef struct { double m[3][3],t[3]; } IkFrame;
typedef struct { double x,y,z; } IkVec;
static IkVec ik_read(const double a[3]){return (IkVec){a[0],a[1],a[2]};}
static IkVec ik_add(IkVec a,IkVec b){return (IkVec){a.x+b.x,a.y+b.y,a.z+b.z};}
static IkVec ik_scale(IkVec a,double k){return (IkVec){a.x*k,a.y*k,a.z*k};}
static IkVec ik_sub(IkVec a,IkVec b){return ik_add(a,ik_scale(b,-1));}
static double ik_dot(IkVec a,IkVec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static double ik_len(IkVec a){return sqrt(ik_dot(a,a));}
static IkVec ik_cross(IkVec a,IkVec b){
    return (IkVec){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};
}
static void ik_write(double v[3],IkVec p){v[0]=p.x;v[1]=p.y;v[2]=p.z;}
static void ik_aim(IkFrame *f,IkVec old,IkVec next){
    IkVec a=ik_scale(old,1/ik_len(old)),b=ik_scale(next,1/ik_len(next));
    IkVec axis=ik_cross(a,b);
    double denom=1+ik_dot(a,b);
    if(denom<1e-8)return;
    for(int j=0;j<3;j++){
        IkVec col={f->m[0][j],f->m[1][j],f->m[2][j]};
        IkVec v=ik_cross(axis,col);
        col=ik_add(ik_add(col,v),ik_scale(ik_cross(axis,v),1/denom));
        f->m[0][j]=col.x;f->m[1][j]=col.y;f->m[2][j]=col.z;
    }
}
static int ik_solve(IkFrame *hip,IkFrame *knee,IkVec end,IkVec goal,IkVec *shift){
    IkVec h=ik_read(hip->t),k=ik_read(knee->t),upper=ik_sub(k,h),lower=ik_sub(end,k);
    IkVec dir=ik_sub(goal,h);
    double a=ik_len(upper),b=ik_len(lower),d=ik_len(dir);
    if(a<.1||b<.1||d<.1)return 0;
    dir=ik_scale(dir,1/d);
    d=fmax(fabs(a-b)+.001,fmin(a+b-.001,d));
    double along=(a*a-b*b+d*d)/(2*d);
    IkVec pole=ik_sub(upper,ik_scale(dir,ik_dot(upper,dir)));
    if(ik_len(pole)<.0001)
        pole=ik_cross(dir,fabs(dir.x)<.9?(IkVec){1,0,0}:(IkVec){0,0,1});
    IkVec first=ik_add(ik_scale(dir,along),ik_scale(pole,sqrt(fmax(0,a*a-along*along))/ik_len(pole)));
    IkVec reach=ik_scale(dir,d);
    ik_aim(hip,upper,first);
    ik_aim(knee,lower,ik_sub(reach,first));
    ik_write(knee->t,ik_add(h,first));
    *shift=ik_sub(ik_add(h,reach),end);
    return 1;
}
#endif
