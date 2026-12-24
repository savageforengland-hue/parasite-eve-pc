# Studio native room work

Studio 0.10 adds opt-in independent fields on North American Disc 1. See the [authoring instructions](../tools/expansion/README.md#independent-fields-on-north-american-disc-1). Existing two-column room mappings keep the original template behavior.

## Native floor compilation

`mods/pe_qol/restored/studio/pe_studio_mesh.c` converts a list of integer X/Z triangles on one horizontal Y plane into the PC port's native flat `CollisionDatabase` layout. It creates shared vertices and edge IDs, reciprocal neighbors, boundary sentinels and the fixed-point edge lengths and directions used by `Geo_ClipToFloorBoundary`. The conversion rejects zero-area and duplicate triangles, intersecting triangles, T-junctions, non-manifold edges, inconsistent shared-edge directions and out-of-range coordinates. The output and its pointers remain owned by the caller; moving or copying it invalidates those pointers.

`mod-studio-mesh` tests the builder, including a 512-triangle grid and atomic failure. `mod-studio-mesh-engine` exercises the resulting triangles and edge records with the original `Geo_PointInTri` and `Geo_ClipToFloorBoundary` implementations. These checks do not install a new mesh in a running scene.

`tools/expansion/disc.js` exposes the source camera's projection and a tested `unprojectGround` helper. It maps an editor point to an integer world X/Z point on a chosen horizontal plane, including points outside the disc room's walkable triangles. Independent fields use the authored projection, fixed-point 45-degree rotation and distance with this helper. The editor compensates for the 960×540 canvas stretching to 320×224.

## Runtime

Studio-Rooms.tsv uses LF and tab-separated records. A v1 header contains room ID, resource archive 2, projection, distance, spawn X and Z, triangle count and v1. Each following row has three X/Z pairs and f. A malformed manifest disables its mappings. Each compiled floor stays allocated across scene changes. The room hook selects the active data before render preparation. The port resets the pointer on each map load, installs camera zero before render setup and installs the floor before allocating a single type-zero actor without a task node. Disc actor creation, fog setup and script descriptor installation are skipped. The Studio NPC and door modules own field interaction. The resource loader still parses the M002 archive and uses its assets.

Run the two mod-studio mesh tests, tools/expansion/independent_editor_test.py with a Disc 1 image and PNG from its directory, and tests/studio_independent.py from the repository root with Disc 1, a PNG and a disposable output directory. The latter recreates its play subdirectory. An optional fourth argument selects game content exported from Independent-451.json.

## Integration coverage

The Disc 1 chain test takes a disc path, the extracted Independent-451 content folder and a new work directory. It creates an additional test field using the same user-provided art, with a different camera, two floor faces, a different spawn point and no NPCs. After positioning the player at the entrance in M002, it uses directional input and interact for M451 → M452 → M003. The single-room test checks the rendered frame, dialogue log, movement limits, patrol startup and return to a disc room. The wider collision test layout deliberately reaches across the artwork. Subway-451.json is the narrower example for editing.

Use disposable saves. These checks cover an opening Disc 1 route. They do not verify loading a saved game inside a custom field, Disc 2, battles within independent rooms, arbitrary story scripts or general campaign progression.
