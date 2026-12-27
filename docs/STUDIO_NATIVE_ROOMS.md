# Studio native room work

Studio 0.10 adds opt-in independent fields on North American Disc 1. See the [authoring instructions](../tools/expansion/README.md#independent-fields-on-north-american-disc-1). Existing two-column room mappings keep the original template behavior.

## Native floor compilation

`mods/pe_qol/restored/studio/pe_studio_mesh.c` converts a list of integer X/Z triangles on one horizontal Y plane into the PC port's native flat `CollisionDatabase` layout. It creates shared vertices and edge IDs, reciprocal neighbors, boundary sentinels and the fixed-point edge lengths and directions used by `Geo_ClipToFloorBoundary`. The conversion rejects zero-area and duplicate triangles, intersecting triangles, T-junctions, non-manifold edges, inconsistent shared-edge directions and out-of-range coordinates. The output and its pointers remain owned by the caller; moving or copying it invalidates those pointers.

`mod-studio-mesh` tests the builder, including a 512-triangle grid and atomic failure. `mod-studio-mesh-engine` exercises the resulting triangles and edge records with the original `Geo_PointInTri` and `Geo_ClipToFloorBoundary` implementations. These checks do not install a new mesh in a running scene.

`tools/expansion/disc.js` exposes the source camera's projection and a tested `unprojectGround` helper. It maps an editor point to an integer world X/Z point on a chosen horizontal plane, including points outside the disc room's walkable triangles. Independent fields use the authored projection, fixed-point 45-degree rotation and distance with this helper. The editor compensates for the 960×540 canvas stretching to 320×224.

## Runtime

Studio-Rooms.tsv uses LF and tab-separated records. A v1 header contains room ID, return map 2, projection, distance, spawn X and Z, triangle count and v1. Each following row has three X/Z pairs and f. A malformed manifest disables its mappings. Each compiled floor stays allocated across scene changes. The room hook selects the active data before render preparation. The port resets the pointer on each map load, installs camera zero before render setup and installs the floor before allocating a single type-zero actor without a task node. Disc actor creation, fog setup and script descriptor installation are skipped. The Studio NPC and door modules own field interaction. Since 0.13, independent fields return before PeImage_FindRoom, allocate one viewport and request Disc 1 entity bank 12 (0.14 combat poses) and texture page 2. The return map supplies a compatible previous-map value on disc exits. Legacy two-column rooms still load their mapped archive.

Run the two mod-studio mesh tests, tools/expansion/independent_editor_test.py with a Disc 1 image and PNG from its directory, and tests/studio_independent.py from the repository root with Disc 1, a PNG and a disposable output directory. The latter recreates its play subdirectory. An optional fourth argument selects game content exported from Independent-451.json.

## Integration coverage

The Disc 1 chain test takes a disc path, the extracted Independent-451 content folder and a new work directory. It creates an additional test field using the same user-provided art, with a different camera, two floor faces, a different spawn point and no NPCs. After positioning the player at the entrance in M002, it uses directional input and interact for M451 → M452 → M003. The single-room test checks the rendered frame, dialogue log, movement limits, patrol startup and return to a disc room. The wider collision test layout deliberately reaches across the artwork. Subway-451.json is the narrower example for editing.

Use disposable saves. These checks cover an opening Disc 1 route. They do not verify Disc 2, battles within independent rooms, arbitrary story scripts or general campaign progression.

## 0.11 story and save tests

Use the Subway-Pass project exported via Game content. Both tests require isolated, disposable output directories. The first runs the Disc 1 introduction and uses the debug save-block command to build a real card image while the pass is active. The second starts a fresh game process with that image, uses Continue, checks player coordinates, consumes the pass and then repeats the exit after quick loading. A final load substitutes a floor excluding the saved point to exercise the Start fallback.

```sh
python tests/studio_story.py "$DISC1" "$CONTENT" "$WORK/card"
PYTHONPATH=harness python tests/studio_story_reload.py "$DISC1" "$DISC2" "$CONTENT" "$WORK/card" "$WORK/load"
```

Door and NPC data rows optionally start with @, an eight-digit hexadecimal schema identifier, a colon, one to sixteen pairs and a vertical bar. A pair encodes set (+), clear (-) or require (?) followed by the flag index added to ASCII 65. The identifier derives from the project start ID and sorted native flag names. The conditional pe_qol.studio_story record stores that identifier, 32 flags and the last free-field room, integer X/Z and yaw. Only a save read restores a position. Regular transfers use the destination's authored Start. Install matching content before loading. This test covers one Disc 1 route and does not establish general campaign, Disc 2 or battle reliability.


### Native encounters in 0.13

Use tests/studio_encounter.py with Disc 1, the extracted Subway-Battle export and a new work directory. An optional fourth argument points at the generated enemy-pack-test/good fixture to exercise a five-action pack override. The test uses the debug victory command after the battle starts and checks the story flag before and after the fight. tests/studio_choice.py and tests/studio_battle.py accept both disc paths, their respective extracted project exports, a studio_story.py work directory and a new capture directory with PYTHONPATH=harness.
