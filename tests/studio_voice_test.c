/* Exercise the shipping PCM reader and SDL callback on a local recording. */
#define pe_file_open fopen
#define Psyz_AudioGetOutputVolume() 100
#define pe_mod_log(owner,...) fprintf(stderr,__VA_ARGS__)
#include "pe_studio_voice.h"
int main(void){
    if(!voice_start(0,1,1))return 2;
    SDL_Delay(1200);
    voice_close(voices);
    SDL_Quit();
    return 0;
}
