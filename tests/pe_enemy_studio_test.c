#include "pe_enemy_studio.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
FILE *pe_file_open(const char *path,const char *mode) { return fopen(path,mode); }
int main(int argc,char **argv) {
    assert(argc==2);
    FILE *f=fopen(argv[1],"wb");assert(f);
    fputs("# Studio test\nTester\t321\t2\t0:7:100\t1:33:50\nBroken\t999\t2\t0:4:100\t9:3:50\nSupport\t321\t3\t0:7:100\t-2:50:50\t-1:0:100\nInvalid\t321\t1\t-3:1:100\n",f);fclose(f);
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
    puts("Studio native enemy rules passed");
}
