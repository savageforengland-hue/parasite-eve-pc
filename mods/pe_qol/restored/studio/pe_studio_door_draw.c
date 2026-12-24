/* Independent per-door packets: several exits may be visible in one frame. */
#include "pe_studio_doors.h"
#include "pe1/geom_state.h"
#include "pe1/gte.h"
#include "pe1/psyq_gpu.h"
#include "pe1/render_camera.h"
#include "pe1/render_matrix_slot.h"
#include "pe1/render_prim.h"
#define STUDIO_DOOR_DRAW_MAX 128
static RenderColorTrianglePacket s_marks[2][STUDIO_DOOR_DRAW_MAX][2];
void pe_studio_door_draw(const PeStudioDoor *d, void *ordering, int slot, int index) {
    const GteMatrix *view=g_ViewMatrixSlot.value;
    RenderNativeTag *ot=ordering;
    if (!d || !ot || !view || (unsigned)slot>=2 || (unsigned)index>=STUDIO_DOOR_DRAW_MAX) return;
    GteShortVector v={(s16)d->x,(s16)d->y,(s16)d->z,0};
    int screen=0, perspective=0, flags=0;
    SetRotMatrix(view); SetTransMatrix(view); Render_SetGteScreenOffset();
    long depth=RotTransPers(&v,&screen,&perspective,&flags);
    Render_ResetGteScreenOffset();
    int sx=(s16)screen, sy=(s16)((u32)screen>>16);
    if (depth<=0 || flags<0 || sx<8 || sx>=312 || sy<8 || sy>=216) return;
    RenderColorTrianglePacket *p=s_marks[slot][index];
    const RenderPacketColor col={.bytes={210,210,210,0x20}};
    p[0]=(RenderColorTrianglePacket){.tag.length=4,.color=col,.x0=sx,.y0=sy-5,.x1=sx-1,.y1=sy+5,.x2=sx+1,.y2=sy+5};
    p[1]=(RenderColorTrianglePacket){.tag.length=4,.color=col,.x0=sx-5,.y0=sy,.x1=sx+5,.y1=sy-1,.x2=sx+5,.y2=sy+1};
    AddPrim(ot+3,&p[0]); AddPrim(ot+3,&p[1]);
}
