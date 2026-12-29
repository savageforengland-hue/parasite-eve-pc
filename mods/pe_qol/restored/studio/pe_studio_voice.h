#include <SDL3/SDL.h>
#include <stdio.h>
#include <string.h>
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
