/* Analytic two-link solve in posed model space. The incoming foot lift is
 * preserved, and terrain height is relative to the actor's collision floor. */
#ifndef PE_ENEMY_IK_H
#define PE_ENEMY_IK_H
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
static void ik_aim(Frame *f,IkVec old,IkVec next){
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
static int ik_solve(Frame *hip,Frame *knee,IkVec end,IkVec goal,IkVec *shift){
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
static void ik_terrain(const PeEnemyPack *p,Frame *f,double rest[][3],PeEnemyGround ground,void *ctx){
    int bottom=-32768,top=32767,children[PE_ENEMY_MAX_BONES]={0};
    int sole[PE_ENEMY_MAX_BONES],links[PE_ENEMY_MAX_BONES]={0};
    for(int i=0;i<p->bones;i++){
        sole[i]=-1;
        if(i)children[p->bone[i].parent]++;
    }
    for(int i=0;i<p->vertices;i++){
        int y=p->vertex[i].y;
        if(y>bottom)bottom=y;
        if(y<top)top=y;
    }
    for(int i=0;i<p->vertices;i++){
        const PeEnemyVertex *v=p->vertex+i;
        if(bottom-v->y>(bottom-top)*.025)continue;
        int id=v->bone,n=0,chain[PE_ENEMY_MAX_BONES];
        for(;id>0;id=p->bone[id].parent)chain[n++]=id;
        while(n>2&&children[chain[n-1]]>1)n--;
        if(n<2)continue;
        int h=chain[n-1],k=chain[n-2];
        if(children[h]!=1||children[k]>1)continue;
        if(sole[h]<0||p->vertex[sole[h]].y<v->y){sole[h]=i;links[h]=n;}
    }
    for(int h=1;h<p->bones;h++){
        if(sole[h]<0)continue;
        const PeEnemyVertex *v=p->vertex+sole[h];
        int tip=v->bone,k=tip;
        for(int n=links[h];n>2;n--)k=p->bone[k].parent;
        IkVec local=ik_sub((IkVec){v->x,v->y,v->z},ik_read(rest[tip]));
        double point[3];
        for(int j=0;j<3;j++)point[j]=f[tip].t[j]+ik_dot(ik_read(f[tip].m[j]),local);
        IkVec end=ik_read(point);
        double dy=ground(ctx,end.x,end.z);
        if(fabs(dy)<.001)continue;
        if(links[h]>2){
            int ankle=tip;
            while(p->bone[ankle].parent!=k)ankle=p->bone[ankle].parent;
            end=ik_read(f[ankle].t);
        }
        IkVec goal=end,shift;
        goal.y+=dy;
        if(!ik_solve(f+h,f+k,end,goal,&shift))continue;
        for(int i=k+1;i<p->bones;i++){
            int j=i;
            while(j>k)j=p->bone[j].parent;
            if(j==k)ik_write(f[i].t,ik_add(ik_read(f[i].t),shift));
        }
    }
}
#endif
