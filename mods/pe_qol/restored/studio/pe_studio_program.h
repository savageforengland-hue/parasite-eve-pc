/* Included by the restored field module. Only Studio's fixed PCM format is
 * accepted. Paths are derived from the configured room manifest, never text. */
#include <psyz/audio.h>
#include "pe1/aya.h"
#include "pe1/inventory.h"
#include "pe1/inventory_queries.h"
#include "pe_game.h"
#include "pe1/render_camera.h"
static int disc_dark;
static void reset_disc_camera(void){
    g_StudioPan.active=0;
    if(disc_dark){Render_SetFadeColour(8);disc_dark=0;}
}
#include "pe_studio_path.h"
static StudioPath movement;
static int moving_step=-1;
#include "pe_studio_voice.h"
typedef struct {
    int room,condition,answer,a,b,c;
    char op[12],text[257];
} StudioStep;
#define OP(s) (!strcmp(step->op,s))
static StudioStep program[2048];
static int entry_error,program_count,pc=-1,delay_frames,program_room;
static unsigned program_id,battle_ticket;
static int waiting_battle;
static struct {uint32_t id; unsigned char values[32];} decisions;
static const PeSaveRecord decision_record={.name="pe_qol.studio_events",.version=1,.data=&decisions,.size=sizeof decisions};
static int decision_registered;
static int valid_slot(int i){return i>=1&&i<=160;}
static int value_at(int i){
    if(!valid_slot(i))return 0;
    return i<=128?(decisions.values[(i-1)/4]>>(2*((i-1)%4))&3):!!(progress.flags&(UINT32_C(1)<<(i-129)));
}
static void set_value(int i,int value){
    if(!valid_slot(i))return;
    if(i<=128){
        unsigned char *packed=decisions.values+(i-1)/4;
        int shift=2*((i-1)%4);
        *packed=(unsigned char)((*packed&~(3<<shift))|(value<<shift));
    }
    else{
        uint32_t bit=UINT32_C(1)<<(i-129);
        commit_story(value?progress.flags|bit:progress.flags&~bit);
    }
}
static int is_trigger(const StudioStep *step){
    return OP("entry")||OP("npc")||OP("area")||OP("door");
}
static int parse_program(FILE *file){
    char line[512],extra;
    unsigned id;
    if(!fgets(line,sizeof line,file)||sscanf(line,"STUDIO1 %10u %c",&id,&extra)!=1||!id)return 0;
    int count=0,active=0;
    while(fgets(line,sizeof line,file)){
        if(count>=2048||!strchr(line,'\n'))return 0;
        StudioStep *step=&program[count++];
        int n=0;
        if(sscanf(line,"%5d\t%5d\t%5d\t%11[a-zA-Z]\t%6d\t%6d\t%6d%n",
            &step->room,&step->condition,&step->answer,step->op,&step->a,&step->b,&step->c,&n)!=7||
            line[n]!='\t'||step->room<1||step->room>999||
            step->condition<0||step->condition>128||step->answer<0||step->answer>2||
            abs(step->a)>32767||abs(step->b)>32767||abs(step->c)>32767)return 0;
        char *text=line+n+1;
        text[strcspn(text,"\r\n")]=0;
        if(!safe_text(text,256))return 0;
        strcpy(step->text,text);
        if(is_trigger(step)){
            if(active||step->condition)return 0;
            active=step->room;
        }else if(OP("music")||OP("ambient")){
            if(active)return 0;
        }else{
            if(active!=step->room)return 0;
            if(OP("stop"))active=0;
            else if(!(OP("ask")||OP("Say")||OP("End")||OP("Inventory")||OP("Give")||OP("Take")||OP("Flag")||
                OP("reward")||OP("Require")||OP("sound")||OP("unlock")||OP("go")||OP("battle")||OP("Heal")||
                OP("Wait")||OP("Fade")||OP("focus")||OP("walk")))return 0;
        }
    }
    if(active||ferror(file))return 0;
    program_id=id;
    return count;
}
static void program_load(void){
    program_count=0;
    pc=-1;
    decision_registered=pe_save_register_conditional(&decision_record)==0;
    FILE *file=studio_file("Studio-Story.tsv");
    if(!file)return;
    program_count=parse_program(file);
    fclose(file);
    pe_mod_log("pe_qol","Studio visual story: %d instructions",program_count);
}
static void program_scene(int room){
    reset_disc_camera();
    moving_step=-1;
    pc=-1;entry_error=delay_frames=waiting_battle=0;program_room=room;
    if(g_StudioField)g_StudioField->darkness=0;
    for(int i=0;i<8;i++)voice_close(voices+i);
    for(int i=0;i<program_count;i++){
        StudioStep *step=program+i;
        if(step->room==room&&(OP("music")||OP("ambient"))&&
           !voice_start(OP("ambient"),step->a,step->b))
            pe_mod_log("pe_qol","Studio failed to play A%03d",step->a);
    }
}
static int program_stop(const char *reason){
    reset_disc_camera();
    moving_step=-1;
    pc=-1;waiting_battle=delay_frames=0;
    if(g_StudioField){camera_cut(0);g_StudioField->darkness=0;}
    if(reason)pe_restored_text_show(reason);
    return 1;
}
static int program_begin(int i){
    StudioStep *step=program+i;
    int saved=pe_save_enable_record(&decision_record),position=pe_save_enable_record(&story_record);
    if(!decision_registered||!registered||saved||position||(decisions.id&&decisions.id!=program_id)||
       (progress.schema&&progress.schema!=schema))
    {
        entry_error=1;
        pe_mod_log("pe_qol","Studio save unavailable: %d %d",saved,position);
        return program_stop("Use a matching Studio save with free space.");
    }
    decisions.id=program_id;
    if(OP("door")&&step->b&&!value_at(step->b))return program_stop("Locked.");
    if(OP("entry"))set_value(step->a,1);
    pc=i+1;
    return 1;
}
static int program_trigger(int room,const char *op,int index){
    for(int i=0;i<program_count;i++){
        StudioStep *step=program+i;
        if(step->room==room&&step->a==index&&OP(op))return program_begin(i);
    }
    return 0;
}
static void program_answer(int yes,void *user){
    StudioStep *step=user;
    if(pc<1||step!=program+pc-1)return;
    if(step->a)set_value(step->a,yes?1:2);
    else if(!yes)program_stop(NULL);
}
static void program_won(unsigned ticket){
    if(pc>0&&waiting_battle&&battle_ticket==ticket){
        set_value(program[pc-1].c,1);
        waiting_battle=0;
    }
}
static int program_move(StudioStep *step){
    StudioNpc *npc=NULL;
    FieldActor *actor=g_PlayerEntity;
    if(step->a){
        if(step->a<1||step->a>s_count)return program_stop("Missing actor.");
        npc=s_rows+step->a-1;
        if(npc->room!=step->room||npc->handle<0)return program_stop("Actor unavailable.");
    }
    if(!actor)return program_stop(NULL);
    int x=npc?(int)npc->route.x:actor->pos_x>>16,z=npc?(int)npc->route.z:actor->pos_z>>16;
    if(moving_step!=pc){
        if(!floors[step->room]){
            movement.next=0;movement.count=1;
            movement.point[0]=(PeStudioPoint){step->b,step->c};
            /* Reject the whole leg before moving if the segment leaves the floor. */
            int n=SDL_max(abs(step->b-x),abs(step->c-z));
            for(int i=0;i<=n;i++){
                int xx=x+(int)((int64_t)i*(step->b-x)/SDL_max(1,n));
                int zz=z+(int)((int64_t)i*(step->c-z)/SDL_max(1,n));
                if(!studio_floor(xx,zz))return program_stop("Walk crosses a floor edge.");
            }
        }else if(!studio_path(&movement,floors[step->room],(PeStudioPoint){x,z},(PeStudioPoint){step->b,step->c}))
            return program_stop("No connected path.");
        moving_step=pc;
    }
    PeStudioPoint goal=movement.point[movement.next];
    int dx=goal.x-x,dz=goal.z-z;
    int distance=SDL_max(abs(dx),abs(dz));
    if(distance>8){dx=dx*8/distance;dz=dz*8/distance;pc--;}
    else if(++movement.next<movement.count)pc--;
    else moving_step=-1;
    x+=dx;z+=dz;
    if(!studio_floor(x,z))return program_stop("Movement blocked.");
    if(npc){
        npc->route.x=x;npc->route.z=z;
        if(dx||dz)npc->current_yaw=(int)lround(atan2(dx,dz)*4096/(2*3.141592653589793))&4095;
        save_pose(npc);
        int slot=pose_slots[npc-s_rows];
        if(slot>=0){patrol_paths[slot].next=patrol_paths[slot].count=0;npc->route_blocked=0;}
        pe_npc_set_pose(npc->handle,x,npc->y,z,npc->current_yaw);
    }else{
        void *face=studio_face(x,z);
        if(!face)return program_stop("Movement blocked.");
        actor->pos_x=actor->base_x=x*65536;actor->pos_z=actor->base_z=z*65536;
        actor->collision_face=actor->collision_face_mirror=face;
    }
    return 1;
}
static int program_tick(int room,uint32_t pressed,int x,int z){
    if(!program_count||room!=program_room||room<1||room>999)return 0;
    if(pc<0){
        for(int i=0;i<program_count;i++){
            StudioStep *step=program+i;
            if(step->room!=room)continue;
            if(!entry_error&&OP("entry")&&!value_at(step->a))return program_begin(i);
            if(OP("area")&&(pressed&PE_RESTORED_BTN_CROSS)&&!value_at(step->c)&&
               abs(step->a-x)<150&&abs(step->b-z)<150)return program_begin(i);
        }
        return 0;
    }
    g_FieldPadBits=g_FieldPadPressed=0;
    if(waiting_battle){
        const PeStudioFight *api=pe_service_get("studio_fight",1);
        if(!api||!api->active())return program_stop(NULL);
        return 1;
    }
    if(delay_frames>0){delay_frames--;return 1;}
    if(pc>=program_count)return program_stop(NULL);
    StudioStep *step=program+pc++;
    if(step->room!=room)return program_stop(NULL);
    if(step->condition&&value_at(step->condition)!=step->answer)return 1;
    int a=step->a,b=step->b,c=step->c;
    if(!OP("walk"))pe_mod_log("pe_qol","Studio event %d %s",pc,step->op);
    if(OP("stop")){
        int start=pc-2;
        while(start>=0&&!is_trigger(program+start))start--;
        if(start>=0&&!strcmp(program[start].op,"area"))set_value(program[start].c,1);
        return program_stop(NULL);
    }
    if(!g_StudioField&&OP("focus")){
        g_StudioPan=(StudioPan){a!=0,b,c};
        delay_frames=10;
        return 1;
    }
    if(!g_StudioField&&OP("Fade")){
        int intensity=SDL_clamp(a,0,100)*255/100;
        if(intensity)CdRom_SetScreenPos(10,intensity,intensity,intensity,2);
        else Render_SetFadeColour(10);
        disc_dark=intensity;
        delay_frames=10;
        return 1;
    }
    if(OP("Inventory")){
        if(a<1||a>235||!pe_base_item(a))return program_stop("Unknown inventory item.");
        Inv_SelectActiveList(0);
        if(Inv_AddItem(a)!=0)return program_stop("No room for this item.");
        pe_mod_log("pe_qol","Studio inventory grant %d",a);
    }else if(OP("ask")){
        char question[257];strcpy(question,step->text);
        char *yes=strchr(question,'|'),*no=yes?strchr(yes+1,'|'):NULL;
        if(!no)return program_stop("Invalid question.");
        *yes++=0;*no++=0;
        if(!pe_restored_confirm(question,yes,no,program_answer,step))return program_stop(NULL);
    }else if(OP("Say")){
        if(!pe_restored_text_show(step->text))return program_stop(NULL);
    }else if(OP("End"))return program_stop(step->text);
    else if(OP("reward")||OP("Give")||OP("Flag")||OP("unlock"))set_value(a,1);
    else if(OP("Take"))set_value(a,0);
    else if(OP("Require")&&!value_at(a))return program_stop("Something is missing.");
    else if(OP("Wait"))delay_frames=a;
    else if(OP("Heal")&&a>0){
        g_AyaSaveState.current_hp=SDL_min(g_AyaSaveState.current_hp+a,g_AyaSaveState.max_hp);
    }else if(OP("walk"))return program_move(step);
    else if(OP("focus")&&a>=0&&a<=100&&abs(b)<=a*160/100&&abs(c)<=a*112/100)camera_pose(a,b,c);
    else if(OP("Fade"))g_StudioField->darkness=SDL_clamp(a,0,100);
    else if(OP("sound")){
        effect_voice=(effect_voice+1)%6;
        if(!voice_start(2+effect_voice,a,b))return program_stop("Recording unavailable.");
    }else if(OP("battle")){
        if(value_at(c)){
            if(pc<program_count&&!strcmp(program[pc].op,"reward")&&program[pc].b==c)pc++;
            return 1;
        }
        const PeStudioFight *api=pe_service_get("studio_fight",1);
        PeStudioSpawn enemy={.x=a,.z=b};
        reset_disc_camera();
        camera_cut(0);
        if(!api||!studio_floor(a,b)||strlen(step->text)>=sizeof enemy.name)
            return program_stop("Check enemy pack and placement.");
        strcpy(enemy.name,step->text);
        waiting_battle=1;
        if(!api->start(NULL,1,&enemy,program_won,++battle_ticket))
            return program_stop("Cannot start this battle.");
    }else if(OP("go")){
        program_stop(NULL);
        if(a<1||a>999||!studio_has_room(a))return program_stop("Room unavailable.");
        uint32_t token=pe_studio_door_token(a,g_Base32CharTable);
        if(token)pe_restored_transfer(token,(uint32_t)(room<=450?room:s_room_carriers[room]),"studio-event");
    }
    return 1;
}
#undef OP
