/* Included by the restored field module. Only Studio's fixed PCM format is
 * accepted. Paths are derived from the configured room manifest, never text. */
#include <psyz/audio.h>
#include "pe1/aya.h"
typedef struct { FILE *file; SDL_AudioStream *stream; int loop; } StudioVoice;
static StudioVoice voices[8];
static int effect_voice;
static FILE *studio_file(const char *name){
    const char *base=SDL_getenv("PE_STUDIO_ROOMS");
    if(!base || !*base)return NULL;
    const char *p=base+strlen(base);
    while(p>base && p[-1]!='/' && p[-1]!='\\')p--;
    char path[4096];
    if((size_t)(p-base)+strlen(name)>=sizeof path)return NULL;
    memcpy(path,base,p-base);
    strcpy(path+(p-base),name);
    return pe_file_open(path,"rb");
}
static void voice_close(StudioVoice *v){
    if(v->stream)SDL_DestroyAudioStream(v->stream);
    if(v->file)fclose(v->file);
    *v=(StudioVoice){0};
}
static void SDLCALL voice_feed(void *user,SDL_AudioStream *stream,int request,int total){
    (void)total;
    StudioVoice *v=user;
    unsigned char chunk[8192];
    while(request>0){
        size_t n=fread(chunk,1,request>8192?8192:request,v->file);
        if(!n){
            if(!v->loop || ferror(v->file) || fseek(v->file,44,SEEK_SET))return;
            n=fread(chunk,1,request>8192?8192:request,v->file);
            if(!n)return;
        }
        if(!SDL_PutAudioStreamData(stream,chunk,(int)n))return;
        request-=(int)n;
    }
}
static unsigned wav16(const unsigned char *p){return p[0]|(unsigned)p[1]<<8;}
static unsigned wav32(const unsigned char *p){return wav16(p)|wav16(p+2)<<16;}
static int voice_start(int channel,int number,int loop){
    char path[32];
    if(number<1||number>128)return 0;
    snprintf(path,sizeof path,"audio/A%03d.wav",number);
    StudioVoice *v=voices+channel;
    voice_close(v);
    v->file=studio_file(path);
    if(!v->file)return 0;
    unsigned char h[44];
    SDL_AudioSpec spec={.format=SDL_AUDIO_S16LE,.channels=2,.freq=44100};
    if(fread(h,1,44,v->file)!=44 || memcmp(h,"RIFF",4) ||
       memcmp(h+8,"WAVEfmt ",8)||memcmp(h+36,"data",4)||
       wav32(h+16)!=16||wav16(h+20)!=1||wav16(h+22)!=2||
       wav32(h+24)!=44100||wav16(h+34)!=16||
       wav32(h+40)<4||wav32(h+40)%4||wav32(h+40)>105840000||
       fseek(v->file,0,SEEK_END)||ftell(v->file)!=44L+wav32(h+40)||
       fseek(v->file,44,SEEK_SET))goto bad;
    if(!SDL_WasInit(SDL_INIT_AUDIO)&&!SDL_InitSubSystem(SDL_INIT_AUDIO))goto bad;
    v->loop=loop;
    v->stream=SDL_OpenAudioDeviceStream(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK,&spec,voice_feed,v);
    if(v->stream && SDL_SetAudioStreamGain(v->stream,Psyz_AudioGetOutputVolume()/100.0f)
       && SDL_ResumeAudioStreamDevice(v->stream)){pe_mod_log("pe_qol","Studio audio A%03d channel %d",number,channel);return 1;}
bad:
    pe_mod_log("pe_qol","Studio audio error %s",SDL_GetError());
    voice_close(v);
    return 0;
}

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
            line[n]!='\t'||step->room<451||step->room>999||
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
            else if(!(OP("ask")||OP("Say")||OP("End")||OP("Give")||OP("Take")||OP("Flag")||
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
    int dx=step->b-x,dz=step->c-z;
    int distance=SDL_max(abs(dx),abs(dz));
    if(distance>8){dx=dx*8/distance;dz=dz*8/distance;pc--;}
    x+=dx;z+=dz;
    if(!studio_floor(x,z))return program_stop("Movement blocked.");
    if(npc){
        npc->route.x=x;npc->route.z=z;
        pe_npc_set_pose(npc->handle,x,npc->y,z,npc->current_yaw);
    }else{
        PeStudioMesh *mesh=floors[step->room];
        if(!mesh)return program_stop(NULL);
        for(unsigned j=0;j<mesh->ntriangles;j++){
            CollisionTriangleXZ *face=mesh->triangles+j;
            if(!Geo_PointInTri(face,x,z))continue;
            actor->pos_x=actor->base_x=x*65536;actor->pos_z=actor->base_z=z*65536;
            actor->collision_face=actor->collision_face_mirror=face;
            return 1;
        }
        return program_stop("Movement blocked.");
    }
    return 1;
}
static int program_tick(int room,uint32_t pressed,int x,int z){
    if(!program_count||room!=program_room||!g_StudioField)return 0;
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
    if(OP("ask")){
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
        if(token)pe_restored_transfer(token,(uint32_t)s_room_carriers[room],"studio-event");
    }
    return 1;
}
#undef OP
