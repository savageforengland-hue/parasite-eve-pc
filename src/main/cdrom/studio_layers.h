/* Immutable PLFS v2 overlays. Payload only, never touch sync bytes or the image. */
#ifndef PE_STUDIO_LAYERS_H
#define PE_STUDIO_LAYERS_H
#include <stdint.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>

typedef struct StudioLayers {
    unsigned count;
    unsigned char bytes[];
} StudioLayers;

static uint32_t studio_u32(const unsigned char *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1]<<8) | ((uint32_t)p[2]<<16) | ((uint32_t)p[3]<<24);
}

static StudioLayers *studio_read_layers(FILE *file, unsigned disc, unsigned region) {
    unsigned char header[32];
    if (!file || fread(header, 1, 32, file) != 32 ||
        memcmp(header, "PLFS", 4) || studio_u32(header+4) != 2 ||
        studio_u32(header+8) != disc || studio_u32(header+12) != region ||
        studio_u32(header+28)) return NULL;
    unsigned count = studio_u32(header+16), size = studio_u32(header+24);
    if (!count || count > 4096 || !size || size > 256u*1024*1024) return NULL;
    size_t total = count*160u + size;
    StudioLayers *layers = malloc(sizeof(*layers) + total);
    if (!layers) return NULL;
    layers->count = count;
    if (fread(layers->bytes, 1, total, file) != total) goto invalid;
    for (unsigned i=0; i<count; ++i) {
        unsigned char *e = layers->bytes + 160*i;
        unsigned pos = studio_u32(e+16), len = studio_u32(e+24);
        if (studio_u32(e+20) || studio_u32(e+28) || pos > size || len > size-pos ||
            !len || len != (uint64_t)studio_u32(e+4)*2048) goto invalid;
    }
    return layers;
invalid:
    free(layers);
    return NULL;
}

static void studio_overlay(const StudioLayers *layers, uint64_t offset, unsigned stride,
                           unsigned prefix, unsigned char *dst, size_t size) {
    while (size) {
        uint64_t sector = offset/stride;
        unsigned start = offset%stride;
        size_t step = size < stride-start ? size : stride-start;
        unsigned lo = start > prefix ? start : prefix;
        unsigned hi = start+step < prefix+2048 ? start+step : prefix+2048;
        for (unsigned i=0; hi>lo && i<layers->count; ++i) {
            const unsigned char *e = layers->bytes + i*160;
            uint64_t relative = sector-studio_u32(e);
            if (relative >= studio_u32(e+4)) continue;
            const unsigned char *data = layers->bytes + layers->count*160 + studio_u32(e+16);
            memcpy(dst+(lo-start), data + relative*2048 + (lo-prefix), hi-lo);
        }
        dst += step;
        offset += step;
        size -= step;
    }
}
#endif
