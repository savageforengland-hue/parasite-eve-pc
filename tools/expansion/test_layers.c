#include "../../src/main/cdrom/studio_layers.h"
#include <assert.h>

int main(void) {
    unsigned char bytes[32+160+4096] = {0};
    memcpy(bytes, "PLFS", 4);
    bytes[4]=2; bytes[8]=1; bytes[12]=2; bytes[16]=1; bytes[25]=16;
    bytes[32]=50; bytes[36]=2; bytes[57]=16;
    memset(bytes+192, 7, 2048);
    memset(bytes+192+2048, 9, 2048);
    FILE *f=tmpfile();
    assert(f);
    assert(fwrite(bytes,1,sizeof bytes,f)==sizeof bytes);
    rewind(f);
    assert(!studio_read_layers(f,1,1));
    rewind(f);
    assert(!studio_read_layers(f,2,2));
    rewind(f);
    StudioLayers *layers=studio_read_layers(f,1,2);
    assert(layers);
    unsigned char data[4704]={0};
    studio_overlay(layers,50*2352,2352,24,data,sizeof data);
    assert(!data[23] && data[24]==7 && data[2071]==7 && !data[2072]);
    assert(!data[2375] && data[2376]==9 && !data[4703]);
    studio_overlay(layers,51*2048-1,2048,0,data,2);
    assert(data[0]==7 && data[1]==9);
    free(layers);
    fseek(f,48,SEEK_SET);
    fputc(1,f);
    rewind(f);
    assert(!studio_read_layers(f,1,2));
    fclose(f);
    puts("PLFS v2 fixtures passed");
}
