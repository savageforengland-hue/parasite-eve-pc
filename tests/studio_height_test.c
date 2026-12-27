#include <stddef.h>
#include "pe1/studio_height.h"
#include <assert.h>

int main(void) {
    const StudioSurface faces[]={
        {{0,0,100},{0,100,0},{0,10,20}},
        {{100,0,100},{0,100,100},{20,10,30}}
    };
    assert(studio_height(faces,2,0,0,-5)==0);
    assert(studio_height(faces,2,25,25,-5)==7.5);
    assert(studio_height(faces,2,50,50,-5)==15);
    assert(studio_height(faces,2,75,75,-5)==22.5);
    assert(studio_height(faces,2,101,75,-5)==-5);
    assert(studio_height(NULL,0,20,30,0)==0);
    return 0;
}
