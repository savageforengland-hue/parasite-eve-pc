# Studio native room work

The current separately numbered rooms are still backed by a disc room. They are not independent: they retain its scene tasks, actors, camera and collision. The work in this document is development infrastructure, not a released game feature.

## Native floor compilation

`mods/pe_qol/restored/studio/pe_studio_mesh.c` converts a list of integer X/Z triangles on one horizontal Y plane into the PC port's native flat `CollisionDatabase` layout. It creates shared vertices and edge IDs, reciprocal neighbors, boundary sentinels and the fixed-point edge lengths and directions used by `Geo_ClipToFloorBoundary`. The conversion rejects zero-area and duplicate triangles, intersecting triangles, T-junctions, non-manifold edges, inconsistent shared-edge directions and out-of-range coordinates. The output and its pointers remain owned by the caller; moving or copying it invalidates those pointers.

`mod-studio-mesh` tests the builder, including a 512-triangle grid and atomic failure. `mod-studio-mesh-engine` exercises the resulting triangles and edge records with the original `Geo_PointInTri` and `Geo_ClipToFloorBoundary` implementations. These checks do not install a new mesh in a running scene.

`tools/expansion/disc.js` exposes the source camera's projection and a tested `unprojectGround` helper. It maps an editor point to an integer world X/Z point on a chosen horizontal plane, including points outside the disc room's walkable triangles. It still uses the disc template's camera. Near the horizon, behind-camera points and out-of-range results are rejected.

## Integration still required

1. Give Studio rooms their own scene bootstrap. `Draw_InitPipeline` relocates the floor and `Script_DrawSyncAndFlush` creates actors from the disc task block. `Scene_LoadMap` allocates Aya and attaches her script from that block. Replacing the block with a self-contained, validated Studio player/bootstrap script is necessary before disc actors and scripts can be removed safely.
2. Add an independently authored camera, use the same projection in the editor and game, and account for actors, NPC rendering, foreground objects and input direction. The current `unprojectGround` only prepares geometry using an existing camera.
3. Export editor triangles and a spawn point in a versioned, bounded format. Validate the full room and cross-references atomically. Install the compiled collision database before actor scripts reference floor indices, and retain its memory until the scene has ended. Restore all global collision pointers and invalidate cached actor face pointers across room changes. Do not activate the new mesh if any required actor or spawn cannot be placed safely.
4. Replace disc room events and script dependencies with a bounded Studio event runtime, including transitions, dialogue, state and save/load semantics. Test actor lifecycle and effects rather than only a single entry/exit path.
5. Exercise actual movement along triangle edges and outside boundaries in a running disc-backed game, save/reload, repeated room transitions, malformed content and clean uninstallation. Continue warning that current Studio rooms need their template and should use disposable saves until those checks pass.

No game images, music, model files or other disc assets belong in the compiler, tests or repository.
