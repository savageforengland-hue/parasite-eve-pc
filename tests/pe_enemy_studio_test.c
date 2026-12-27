#include "pe_enemy_studio.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
FILE *pe_file_open(const char *path,const char *mode) { return fopen(path,mode); }
int main(int argc,char **argv) {
    assert(argc==2);
    FILE *f=fopen(argv[1],"wb");assert(f);
    fputs("# Studio test\nTester\t321\t2\t0:7:100\t1:33:50\nBroken\t999\t2\t0:4:100\t9:3:50\nSupport\t321\t3\t0:7:100\t-2:50:50\t-1:0:100\nInvalid\t321\t1\t-3:1:100\n",f);fputs("Long\t123\t16\t@12:70:210:1:9:25:1500",f);
    for (int i=0;i<16;i++) fputs("\t0:40:100",f);
    fputs("\nBad\t123\t1\t@12:0:210:1\t0:40:100\n",f);
    fputs("Motion\t35\t1\t~6:0:-35:85:13:32:0:5:100\nBadMotion\t35\t1\t~0:1:5:10:12:12:0:4:100\n",f);
    fclose(f);
    PeStudioBattle rule={0};
    assert(pe_studio_battle_read(argv[1],"missing",2,&rule)==0);
    assert(pe_studio_battle_read(argv[1],"Tester",2,&rule)==1);
    assert(rule.hp==321 && rule.count==2 && rule.action[0].power==7 && rule.action[1].power==33);
    assert(pe_studio_battle_next(&rule,0,321,3)==0);
    assert(pe_studio_battle_next(&rule,1,321,3)==0);
    assert(pe_studio_battle_next(&rule,1,160,3)==1);
    assert(pe_studio_battle_next(&rule,0,160,2)==1);
    assert(pe_studio_battle_next(&rule,0,321,0)==-1);
    assert(pe_studio_battle_read(argv[1],"Support",2,&rule)==1);
    assert(rule.action[1].index==PE_STUDIO_HEAL && rule.action[2].index==PE_STUDIO_WAIT);
    assert(pe_studio_battle_next(&rule,1,160,0)==1);
    assert(pe_studio_battle_next(&rule,1,321,0)==2);
    PeStudioBattle old=rule;
    assert(pe_studio_battle_read(argv[1],"Invalid",2,&rule)==-1 && !memcmp(&old,&rule,sizeof rule));
    assert(pe_studio_battle_read(argv[1],"Broken",2,&rule)==-1 && !memcmp(&old,&rule,sizeof rule));
    assert(pe_studio_battle_read(argv[1],"Bad",2,&rule)==-1 && !memcmp(&old,&rule,sizeof rule));
    assert(pe_studio_battle_read(argv[1],"Long",2,&rule)==1);
    assert(rule.speed==12 && rule.charge==70 && rule.radius==210 && rule.stagger==1 && rule.exp==25 && rule.defense==9 && rule.reach==1500);
    assert(pe_studio_battle_next(&rule,15,123,1)==15);
    assert(pe_studio_battle_read(argv[1],"Motion",1,&rule)==1);
    assert(rule.action[0].bone==6 && rule.action[0].wind==-35 && rule.action[0].duration==32);
    assert(pe_studio_battle_read(argv[1],"BadMotion",1,&rule)==-1);
    puts("Studio native enemy rules passed");
}
