# Expansion Studio 0.1 • Offline desktop preview

Extract the entire archive to a writable folder. Open ExpansionStudio.exe on Windows or ExpansionStudio on Linux x64. Keep the resources and libraries together. No server, account, AI, or game disc is needed for the editor. These are unsigned preview builds.

## Try a story

Click Playtest. Walk with WASD or arrows, use E or the action button near a marker. Collect the key, go around the ticket desk, open the control door, beat the sentinel and activate the transmitter. Stop test returns to your project.

## Make your own

1. Choose New, then Campaign to name the project and set health, ability charges and the starting room.
2. Open Field. Click Room settings to add a background, ambience and chapter. Use a 16 by 9 image. Drag Start and markers. Walls are rectangular. Link doors to rooms in the inspector.
3. Select an object, then Events. Add commands in order. Require checks an exact item or flag name. Choice continues on Yes and exits on No. Events happen before pickups, battles and door travel. Use End for the final message. For an opening scene, enable Run once on first room entry on an Event. Combine Focus, Walk, Fade, Say and Wait. Entry events run together in object order. Save progress while exploring, then use Load progress in the same campaign to resume.
4. Music supports a 16-step pattern or recorded music. Sounds supports recorded clips. Preview applies volume, playback rate and trim. Save WAV renders one pass. Equipment powers apply automatically. Medicines are single-use.
5. Models previews self-contained GLB, FBX and OBJ assets with WebGL. Choose a clip and adjust speed, orientation or scale, then bake a new GLB. Assign it as an interaction portrait in Field. OBJ material sidecars are unsupported. Rig and texture editing require separate tools.
6. Save writes an editable JSON file with embedded media. Save often. Open restores that file. Export ZIP includes project.json and a standalone Play.html for offline play. Use small assets because export builds the archive in memory.
7. The desktop app can open project.json from an extracted ZIP. For the PC port copy exported pe_calls text into the profile's pe_calls folder. Place compatible humanoid GLBs from costumes into F1 → Import → Open the folder and scan again. See the fork's docs/CUSTOM_MODELS.md. Port support depends on your build. The separate Studio player handles custom rooms, combat, music and events. These do not replace the original game campaign.

Only open projects and playable files from trusted sources. Original game assets are not bundled.
