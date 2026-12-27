#include "pe_enemy_studio.h"
#include "../host/pe_file_io.h"
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static int number(char **s, long min, long max, char separator, int *out) {
    char *end; errno=0;
    long v=strtol(*s,&end,10);
    if(errno || end==*s || v<min || v>max || *end!=separator) return 0;
    *s=end+1;*out=(int)v;return 1;
}
int pe_studio_battle_read(const char *path,const char *name,int available,PeStudioBattle *out) {
    if(!path || !*path || !name || !out || available<0 || available>PE_STUDIO_ATTACKS)return 0;
    FILE *f=pe_file_open(path,"rb");if(!f)return 0;
    char line[1200];int result=0;
    while(fgets(line,sizeof line,f)) {
        if(line[0]=='#' || line[0]=='\n' || line[0]=='\r')continue;
        char *tab=strchr(line,'\t');if(!tab)continue;*tab=0;
        if(strcmp(line,name))continue;
        PeStudioBattle tmp={0};char *p=tab+1;result=-1;
        if(!strchr(p,'\n') && !feof(f))break;
        if(!number(&p,1,1000000,'\t',&tmp.hp) || !number(&p,1,PE_STUDIO_STEPS,'\t',&tmp.count))break;
        /* Optional behavior overrides precede the first action. */
        if (*p=='@') {
            ++p;
            if (!number(&p,0,200,':',&tmp.speed) ||
                !number(&p,1,2000,':',&tmp.charge) ||
                !number(&p,20,4000,':',&tmp.radius) ||
                !number(&p,0,1,':',&tmp.stagger) ||
                !number(&p,-1,9999,':',&tmp.defense) ||
                !number(&p,-1,65535,':',&tmp.exp) ||
                !number(&p,-1,30000,'\t',&tmp.reach)) break;
        }
        int good=1;
        for(int i=0;i<tmp.count;i++){
            char end=i==tmp.count-1?'\n':'\t';
            PeStudioAttack *a=&tmp.action[i];
            if (*p=='~') {
                ++p;
                if (!number(&p,0,31,':',&a->bone) || !number(&p,0,2,':',&a->axis) ||
                    !number(&p,-180,180,':',&a->wind) || !number(&p,-180,180,':',&a->strike) ||
                    !number(&p,2,119,':',&a->hit) || !number(&p,a->hit+1,120,':',&a->duration)) {
                    good=0; break;
                }
            }
            if(!number(&p,PE_STUDIO_HEAL,available-1,':',&tmp.action[i].index) || !number(&p,0,65535,':',&tmp.action[i].power) || !number(&p,1,100,end,&tmp.action[i].below)){good=0;break;}
            if (a->duration && a->index<0) { good=0; break; }
        }
        if(good && *p==0){*out=tmp;result=1;}break;
    }
    fclose(f);return result;
}
int pe_studio_battle_next(const PeStudioBattle *rule,int cursor,int hp,unsigned reachable) {
    if(!rule || rule->count<1 || rule->count>PE_STUDIO_STEPS || rule->hp<1 || cursor<0 || hp<0)return -1;
    for(int i=0;i<rule->count;i++){
        int step=(cursor+i)%rule->count;const PeStudioAttack *a=&rule->action[step];
        if (((a->index == PE_STUDIO_WAIT || a->index == PE_STUDIO_HEAL) ||
             (a->index >= 0 && a->index < PE_STUDIO_ATTACKS && (reachable & (1u << a->index)))) &&
            (long long)hp*100 <= (long long)rule->hp*a->below) return step;
    }
    return -1;
}
