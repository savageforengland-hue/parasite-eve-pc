# Expansion Studio 0.27.0 • Offline desktop preview

Extract the whole archive. Start ExpansionStudio.exe on Windows or ExpansionStudio on Linux x64. Keep the libraries together. This unsigned preview works offline.

## A choice that opens an exit

1. In **Field**, add an NPC, an enemy and a door. Set the door's destination. Place the exit away from the NPC's stopping point. For this exercise use a door without existing item requirements.
2. Open **Story → Events**. Select your room and click **＋ Room entry**. This creates a sequence that runs on the first visit. To start on interaction instead, select an existing object in the left column.
3. Add **Dialogue choice**. Ask “Help the passenger?” and name the answers “Help” and “Leave”. Studio remembers which answer the player chose.
4. Add **Move NPC**, choose the passenger and enter X and Y or copy a marker position. Choose a reachable location on the same connected floor. A patrol resumes afterwards.
5. Add **Cutscene** to insert camera focus, dialogue, a pause and a camera reset. Select the speaker and fill in the line. Add **Play audio** and use the arrows to position it before the dialogue.
6. Add **Start battle** and select the enemy. Add **Give story key** and enter “Pass”. Add **Unlock door**, select the exit and tick **Start this door locked**. This lock is independent of any other door requirements.
7. On each step meant only for the Help branch, set **Run if** to the Help answer. Leave shared steps on **Always**. You can use an earlier answer in another room. A retreat ends the sequence before the reward. First-entry events run once, so use an interactable event for a retryable fight.
8. Press **Test room** and try each answer. After winning, use **Save progress** to preserve the answer, item and door state. Project Save stores the design separately.

## Sound and music

Use **Left** and **Right** for a quiet speaker check before mixing. Import your own recording under **Assets → Sounds** or **Assets → Music**. Drag across its waveform to select a range. Adjust volume, playback speed and fades in seconds. **Preview** plays the edited clip. **Save WAV** renders a single pass in 44.1 kHz stereo, up to ten minutes. **Use full recording** resets the trim.

Choose **Use as music** or **Use as ambience** for the current room. Enable Loop on tracks that should repeat. **Room mix** previews both together. Use non-looping recordings for short event sounds.

## Where it runs

### Try an independent room

1. In **Field**, open an independent room with a background, triangular walk mesh, entrance and native exit. Enable a native model on the NPC and a native destination on the door.
2. In **Assets → Music** and **Assets → Sounds**, import your own recordings. Trim and set the levels. Choose **Use as music** or **Use as ambience** for the current room. Enable Loop for repeating recordings.
3. In **Story → Events**, add **Room entry**. Add **Play audio** for a one-shot effect. Add **Dialogue choice** and set two different answers. Set **Run if** on every step that should depend on an answer.
4. Add **Move NPC**, choose an actor, and pick a reachable destination. Both scripted NPC and player movement use connected floor triangles. Place all targets on the floor and check intervening triangles. Focus uses the authored marker position. Fade darkens the background.
5. Choose **Start battle** and an enemy linked to a native pack. Add **Give story key** and **Unlock door** after it. Enable the starting lock on that door. Victory resumes the sequence. A retreat cancels the rest. Use a repeatable interaction for fights that must be retried.
6. Choose **Game content → Install into bundled game**. Restart through **Start bundled game**. Turn on All mods, PE Enhancements, RE rooms and Enemy import in F1 and restart after changing settings. Enter from the configured source map. Use a separate test save.


### Give equipment on a real map

1. Open a disc map in **Scenes → Disc scenes** and add it to your project. Select the linked room.
2. Open **Story → Events → Room entry**. Add **Give inventory item**. Type a category, item name or number into the filter, then select the item from the list.
3. Choose **Game content → Install into bundled game**. Enter the map with free space in the inventory. The action runs on the first visit when normal field input is available.
4. For a reusable pickup, attach the action to a native NPC instead. Repeated interactions can grant additional items. If the bag is full, a failed grant ends that interaction. A first-visit event will not retry automatically.

**Give story key** keeps the old Give action. Use it for Require and Take conditions. **Give inventory item** adds an item through the game’s own inventory system. The Studio preview shows the item name. Use the game to test stats, stacking and capacity.

## Choose a trigger

A linked disc map supports first-entry events, native NPCs and native doors. Dialogue, choices, inventory, flags, sound, room music, ambience, waits, healing, unlocking and transfers use the native game. First entry applies to the map across its camera views. Original disc scripts remain active.

Disc events also support walking, scripted battles, camera focus and fades. Select the matching original view and load the disc before export. Focus pans within the available background. Walks and patrols follow connected native triangles. Use Camera cut to show up to three extra images, Wait to hold a view and Main view to return. Match the original perspective for actors. Independent rooms use quarter turns. Avoid overlapping floors, barriers and scenes controlled by the original script.

Use an independent room for free-standing event markers. Place route targets on connected triangles. Shared edges connect floors. Touching at a corner is insufficient. Recheck narrow triangles after projecting the floor into native coordinates. Routes do not avoid moving actors or handle stairs between overlapping floors.

## Keep matching saves

The game can store the current room’s first 16 native NPCs, including their integer floor coordinates, facing and patrol targets. For larger casts keep the hidden .pe-ext folder together with the save slot when making backups. A moving patrol resumes after load. Exact animation frames and unfinished event sequences are not saved. If the roster or floor changes, the game can fall back to the authored position. Optional records depend on free space in the game’s save extension. Use a separate test save when editing a room or changing its event order.

Use plain English text, up to 26 characters per question, 12 per answer and 256 per dialogue line. The export supports 128 saved values, 2,048 instructions and 128 recordings with a 128 MB combined WAV limit. Two room streams and six effect channels play through SDL. The game can still play its own soundtrack. Avoid clipping by lowering the two room levels before exporting.

## Find your way around

Use **Field** to draw walking areas and place objects. Select an NPC and expand **Walking route**, **Battle and opponents** or **Camera moves**. Studio remembers open sections for the session.

- **Dialogue** edits disc text. For a custom NPC, open **Field** and expand **Model and dialogue**.
- **Enemies** opens combat and animation tools.
- **Scenes** contains disc scenes, campaign settings and the live scene connection.
- **Story** contains events and calls.
- **Assets** contains models, music, sounds and equipment.
- **Game content** checks and installs changes. Press Ctrl+Shift+G to open it.
- **Project** includes draft recovery (Ctrl+Shift+O) and ZIP export (Ctrl+Shift+E).

Press **Ctrl+K** and type a room, object, workspace or setting in the current view. Use the arrow keys and Enter to choose a result. Settings results take you to the control so you can review it before making changes. Escape closes the menu.

## Open a real scene

1. Select your own North American Parasite Eve Disc 1 (SLUS_006.62) or Disc 2 (SLUS_006.68). Use a single-track Mode 2/2352 BIN or 2048-byte ISO. Select the BIN for a BIN/CUE pair. This reader does not support CHD, Japanese releases, or unusual track offsets.
2. Disc scenes indexes PE.IMG and camera records from the executable. Search for a map number, step between maps, and select a camera. The image uses original disc tiles with animation frozen. Views without static tiles may appear black. Show floor draws the projected geometry. Green indicates walkable triangles and red indicates barriers.
3. Click Use in selected room to replace its camera while keeping its objects. Add as room creates a separate room. In Field use Art only to hide markers. Toggle it off to drag Start, add walls, items, enemies or events. Snap rounds dragged positions to a 30 px grid. Arrow keys nudge selected objects, Shift moves 10 px. Copy room keeps local event targets linked to the new objects.
4. Events execute in order before the object action. Require uses an exact item or flag name. Give, Take, Choice, Go, Sound, Walk, Focus, Fade, Wait and End are supported. Entry events run together on first visit. Link doors to destinations. Campaign checks missing links and item sources.
5. Save writes an editable JSON project. Drafts restores recent local edits on the same device. Keep independent backups. Open accepts JSON or a Studio ZIP. Projects and exported Play.html require a game image on every launch. Disc backgrounds are referenced by serial, map and camera. Imported custom files are embedded. Do not distribute retail assets.
6. Playtest uses the separate Studio player. Use arrows or WASD, then E to interact. Save progress when idle. Editor overlays and wall objects only affect this player. Use native collision triangles and independent-room events in the PC game. Floor display is a reference, not automatic collision for the Studio player.

## Live scene • experimental

Use a separate test save. The desktop bundles include the port in Game. For editor-only builds, supply a compatible port. Copy Start-Live.cmd beside parasite-eve-pc.exe and run it there, or copy Start-Live.sh beside the Linux game and run sh Start-Live.sh. From a configured source checkout use python studio.py addons live. Use a trusted, mod-enabled build that supports PE_DEBUG_CONTROL. This opt-in file channel uses .pe-studio-live in your home directory. Close the game and launch normally to turn it off. Do not run multiple controllers at once.

Keep the game visible in windowed mode and load a save. In Live scene choose Connect video and approve the game window. The feed is local. Read current room or Follow actors uses the file channel independently of video. The game must be running and may pause while unfocused. Return focus to it if replies stall. Open current map selects its disc map, then choose the correct camera manually.

During free movement try Move near, or Use current position and adjust raw X/Z (65536 per unit) and yaw (4096 per turn). Change room transfers to another supported map. Story progress stays unchanged. In Disc scenes, Show floor and click a green triangle to calculate a position. Move player here checks the current map first. Changes affect the running session, not the disc. The port can reject off-floor positions. Use a dedicated test save and avoid saving over your main game.

## Other tools

Models previews embedded GLB, OBJ and FBX files. Adjust clip speed, scale and yaw, then bake a GLB. Rigging requires a separate tool. Music and Sounds support patterns, recording import, trim, speed and WAV export. The ZIP can include compatible GLBs for F1 → Import and phone dialogue for pe_calls. These editors do not extract retail character meshes, scripts or music. Only open trusted projects.

## Edit room dialogue

Choose a disc scene and click Dialogue. Type directly into a page. Keep the original control tokens in order. Search the full shared bank for lines missing from Room references, or use All dialogue to search across banks. Script analysis can miss dynamic references and include possible matches. Some rooms have no bank. Changes to a shared page appear everywhere it is used. Restore resets a page. Save keeps your project editable.

Save .pelang exports your edits for the port's language mod. Export ZIP includes the same file under lang when dialogue has changed. Keep the original disc unchanged. Check line widths in game. One reserved record in M035 (page 112) is read only.

## Swap a mesh

In Models import and select an animated, self-contained GLB. Choose Replace mesh, keep clips and pick your new GLB. Use the same named skeleton, hierarchy, rest pose and inverse bind matrices. The replacement supplies geometry, skin weights and materials. Its clips are replaced by the original tracks. Check contact points using pause and scrub before saving the selected GLB. The original stays in the project.

This is a GLB editing workflow. The native PC costume loader uses game motions and its own rig requirements. The tool does not extract native characters or automatically retarget unrelated skeletons. Different proportions and weights can still change how a pose looks.

## Studio fork 0.4

In Dialogue, choose Only M… under Edit scope for a room override. Shared pages remains the default for compatibility with older ports. Room overrides take priority on both discs. Restore removes the override. A pencil marks rooms with local edits. Switch back to Shared pages to search across banks. The full bank opens automatically if script analysis is incomplete.

Use the updated studio/modular PC port with mods enabled for room overrides and custom costume fitting. Older ports ignore room overrides. Install the .pelang via F1 → Language → Add a translation and select Studio Dialogue. Reimport custom humanoid GLBs through F1 → Import to rebuild the shoes and neck seam. Check your model in motion. The fitter can reshape shoe and collar geometry. Keep your original model.

The desktop editor and game executable are separate. The Linux port build requires libcurl and a compatible glibc. Windows users need a Windows build of the updated fork for the game-side changes.

### Find lines selected during play

Start the port using Start-Live on the same disc. Open a conversation in game. In the editor choose Dialogue → Read recent dialogue. The editor checks the last eight boxes and opens the latest matching room. Seen in game shows observed pages for that room, newest first. Repeat to collect more references before they leave the history. Only page numbers are remembered for the session. Save actual edits to keep them. Use Room references or Full shared bank to see other lines. This button reads the game and does not inject changes into an open box.

## Draw a walkable area

Choose a room, import your own background, and position Start on the floor. Select Draw walk area and click around the allowed floor. Finish area closes the outline and creates a mesh of small triangles. Undo point and Cancel area let you revise it. The outline cannot cross itself and must contain Start. Clear walk area removes the restriction. Save the project to keep it. The walkable area applies in Studio playtests and exported Studio campaigns. Independent rooms also export it as native collision. Original disc rooms keep their original collision.

## Add an NPC

For an animated NPC in the bundled game, import a self-contained GLB under Models. Select the NPC in the field, set **NPC model** and **NPC animation**, then choose **Use selected NPC model and clip** under **Native game model**. Adjust height and facing, add dialogue and a route, then choose **Game content → Install into bundled game**. Keep the actors folder together with Studio-NPCs.tsv when moving content.

Use an in-place clip. The game loops one clip even when stopped and moves the NPC along the route separately. The exporter samples posed vertices and converts textures to one shaded color per triangle. Keep each actor within 20,000 vertices, 20,000 triangles, 60 seconds, 600 sampled poses and 8 MB. Shorten the clip or simplify the mesh if needed.

Import a self-contained GLB, FBX or OBJ in Models. In Field choose + NPC and select the NPC to edit its name, model, dialogue and embedded animation. Choose Draw walking route, click waypoints on the field, then choose Finish route. The route returns to the starting point. Adjust speed, undo points or clear the route. Dialogue appears when the player approaches and interacts. Event commands can add more actions. Save the project to keep the NPC and its imported model.

In Studio playtests, animated NPC models are composited over the background. NPC routes stop at walls or the walkable area. Routes do not automatically avoid obstacles and are not native game scripts. Models, animation clips and dialogue in your projects are supplied by you.

## Create reusable enemies

Import a model in Models. In Enemies create a reusable definition and select its model, animation, maximum HP and drop. Add, reorder or remove battle actions. An action runs after a player turn when the enemy's remaining HP is at or below its threshold. The script loops. Attack uses attack power minus the player's best armor. Heal restores enemy HP up to its maximum. Wait and Message consume a turn.

In Field add an Enemy marker and select the definition. Several markers in different rooms can use the same enemy. Existing projects with room-specific enemy stats keep those stats. Save as reusable enemy converts a room enemy to a definition. Each marker remains a separate encounter. These definitions and battle scripts run in Studio campaigns. Supported actions can also be exported for existing native enemy packs, as described below.

## Native PC game content

The bundled modified port can load optional Studio content. Open Game content and choose Install into bundled game to install prepared files together, then choose Start bundled game. Existing Studio content is moved to a dated backup inside Game. You can also save a ZIP and install it manually. On the Field tab, import a background from an original disc scene and choose Export native backgrounds. Extract the PNG files to Game/Studio-Content/fields. Existing projects with imported images can link a target by selecting a disc scene and choosing Link as native background target. The image replaces that map and camera view on either disc. The original room, camera, walk mesh and story scripts remain in use. A single image has no native animated layers or foreground masks.

For a native NPC on an original disc scene, select an NPC, choose Torres or Wayne under Native game model, pick a position on a green native floor triangle, enter one-line English dialogue, and choose Export native NPCs. Place Studio-NPCs.tsv in Game/Studio-Content. Disc NPCs use models and idle animations from Disc 1. Pick native route points on the original scene and finish the route. The NPC follows them and loops back to its start, stopping if a step leaves the native floor. Movement uses its idle animation and fixed height. Keep route segments on one floor level and check them in game. Use native floor points for routes on disc scenes. Up to eight NPCs may be active at once.

### Independent fields on North American Disc 1

1. In Field, choose **＋ Independent room**. Each new room or copy gets its own number from 451 through 999. Existing separately numbered rooms keep legacy behavior until you enable **Independent room** in Room settings.
2. Import your background. Drag Start to a clear part of the floor. Draw walk area around the floor, including Start, and choose Finish area. Use 3–18 corners and leave space around narrow paths for the player's collision radius. This exports a single flat floor. Walls in the Studio playtest do not cut holes in it.
3. The camera looks down at 45 degrees. Increase focal length to enlarge characters or increase camera distance to make them smaller. Studio calculates all world positions again at export.
4. Add an NPC, choose a disc or imported model under Native game model and enter one line of English dialogue. Drag the marker onto the mesh. The ordinary Studio route supplies up to 16 patrol points. Keep the return path on the floor as well. Disc NPCs use an idle animation while moving.
5. Add a Door, enable its native exit, enter a destination map number and drag it onto the mesh. Add another native door in the starting disc room targeting your Studio number. On a disc room use Pick native exit position. The playtest Destination selector is separate from the game map number.
6. Choose Game content → Install into bundled game. Start the bundled game with Disc 1. Enable All mods, PE Enhancements and RE rooms in F1 and restart. Press interact near a sparkle or an NPC. To use the companion Independent-451.json project, choose Open after reading Disc 1. The entrance is on the right in M002 outside Carnegie Hall. The exit on the right of M451 leads to M003.

Use a disposable save. Independent fields build their camera and floor in memory. They load the player and common texture banks directly from Disc 1. On return to a disc room the port identifies the previous map as M002. Disc destinations can run story logic or expect a different entrance. Keep matching content installed. The subway test covers loading a card block and quick loading on Disc 1. Test each new route with a spare save. General Studio event chains and arbitrary script bytecode do not run in these fields.

### The subway pass and story progress

Open Subway-Pass.json with Disc 1, install it from Game content, then launch the bundled game. In M002 outside Carnegie Hall, interact with the sparkle on the right. In the subway, try the far exit before talking to Torres. Talk to him, then try the exit again. The pass is consumed on departure.

In Field, select a native NPC and choose Edit events. Give or Flag sets a named story flag. Select a native Door and choose Edit exit conditions. Choose the flag under Require an existing flag. Add Take after Require to consume a one-use pass. Each interaction can run 16 commands and the project supports 32 distinct names. These are story flags, separate from the inventory. Checks run in order and a missing requirement cancels the whole interaction.

For a checkpoint, enable Quick save and use F10 while standing in a free field. F11 reloads the selected slot. Keep your own save backup. Story flags and the last free-field player position and facing are stored with the save. Routes restart on room entry. A position outside a changed floor falls back to Start. Keep the same Studio content installed. Changing the starting room ID or the set of flag names changes the story identifier, so use a fresh save after such edits. A mismatched story blocks scripted interactions. Keep the same mod settings and use separate slots for different projects.

For an enemy imported into the port's F1 > Import system, enter its exact installed pack name in Enemies. Assign an existing native attack slot to each Studio Attack action and choose Export native battle rules. Put Studio-Battles.tsv in Game/Studio-Content. Rules override the matching imported pack's HP and up to 16 actions in the F1 fight picker. Attack, Heal and Wait actions follow their HP thresholds and repeat. Heal restores HP up to the maximum; Wait spends one charged turn. The pack provides the model, animation slots and base AI. Enable Override pack behavior to change speed, time bar charge, radius, stagger, defense, experience and attack range. Use −1 for the original defense, experience or range. Message and arbitrary Studio battles are not exported.

The first time, open F1 > Manage mods in the game, turn All mods on and restart. Review the enabled mods, including RE rooms, PE Enhancements and Enemy import for the content you use. Turning on All mods can also activate other enabled gameplay mods. Run Game/Start-Live to load any of these files. It also enables the local live-control channel. Original discs are not modified. Studio fields support exploration, conversations and exits. Test your entire route on a separate save.


## Native choices and fight scenes

Open Subway-Battle.json after reading North American Disc 1. Install the project under Game content. Enable Enemy import, RE rooms and PE Enhancements, restart and leave random battles enabled. Enter the sparkle on the right of M002 and speak to Walker. Declining leaves the exit locked on a fresh save. Accept the challenge and defeat the rats to earn the pass. The game returns you to the subway. Use the far door to reach M003.

Select a native NPC and enable **Ask a Yes / No question**. Write a short question and a sequence for each answer. Each line opens a separate dialogue box. Use /turn 2048 on its own line to turn the NPC, or /wait 30 to pause for one second. Facing uses 0–4095 for a full rotation. Patrols pause during the scene. Use plain English text without vertical bars. Each branch allows 1024 characters including commands. Keep the ordinary dialogue filled for Studio playtests.

**Battle after Yes** offers the M030 rat encounter or one to three copies of a named imported pack. Link the installed pack in Enemies first. The native game transfers to the M030 arena. It restores the original position after victory or escape. Require conditions are checked before the question. Give, Flag and Take run on Yes, deferred until victory if a fight is attached. A loss follows the game's Game Over path. Avoid saving during a fight trip. Branch scenes run in the bundled game only. The following section covers in-place combat and camera moves in independent fields.

# Exchange Station · Expansion Studio 0.27.0

## Play the example

1. Extract the x64 application and run ExpansionStudio.exe on Windows or ExpansionStudio on Linux. Choose your North American Disc 1 image.
2. Open Station-Live.json. The project already contains the guard and crawler packs. Choose **Game content → Install into bundled game** and start the bundled game.
3. Under **F1 → Manage mods**, enable All mods, PE Enhancements, RE rooms and Enemy import. Restart the game. Leave random battles enabled. Use a separate test save.
4. At the right side of Carnegie Hall exterior M002, interact with the sparkle. Talk to Walker in the subway. Choose Yes and defeat the six opponents. The far door consumes the pass and leads to M003.

For manual installation, extract Station-Live-Content.zip inside an empty Game/Studio-Content folder and use Game/Start-Live.cmd on Windows or Game/Start-Live.sh on Linux. Keep the actors, fields and foes folders alongside the TSV files. Back up other content first.

## Stage the fight

Select Walker in Field. Under **Battle after Yes**, select Platform Guard and enable **Fight on this walk mesh**. Choose **Add opponent** to place up to six enemies. Use each numbered placement button and click a separate walkable spot away from Start. The sample uses three Platform Guards and three Rail Crawlers. The guard uses 19 bones. The six-legged crawler uses 13. Guards have 7 HP and attack power 5. Crawlers have 4 HP, attack power 2 and a different wind-up.

## Animate a strike

In Enemies, select Platform Guard and choose **Edit skeletal timeline**. Scrub to frame 15 to see the impact. Select a bone, change its X, Y or Z rotation and play the clip. Use root travel to move the whole body. Save the timeline, save the project and export **Game content** again to update the game.

The 36-frame example uses seven keys across three bones and the root. Keys offset the source pose, with zero offsets at unkeyed endpoints. Choose smooth or linear interpolation. Each attack timeline supports 3–600 frames and up to 2,048 keys. Export needs a free animation slot per new clip within the 16-clip limit. The original attached pack stays unchanged.

For your own enemy, use **Attach native pack ZIP**. Include enemy.json, model.bin, texture.bin and anims/*.bin at the root of a format 1 pack. The importer accepts up to 8 MB uncompressed with no sounds, 32 bones, 4096 vertices and 5120 triangles. Use unique pack names.

## Blend and retarget motion

Open **Blend and retarget motion** beneath the preview. Choose an original attack from an attached enemy pack and select **Load motion**. This stores a snapshot of the source clip in the project. Reload it to pick up source changes.

Set **Blend** to 100% for full source rotation or 0% to keep the original. **Fade at each end** controls how much of the clip eases in and out. **Map target bones to source** lets you select a donor for each target bone. Choose **Keep original** to mask off a joint. Check the mappings before saving. For rigs with detectable feet, Studio matches leg chains by side and direction from the body. Multiple target legs can use one donor leg. Unmatched leg segments retain their own motion. For other branches Studio scores direction, relative position, branching and ancestry. It can match reordered limbs and look past zero-length helper joints. Ambiguous or unmatched joints may still require manual assignment. Check the source map, especially with extra heads, wings or tails. New layers align incoming joint directions automatically. Open the bone map and use **Twist °** to compensate for roll. Check root orientation and unusual chains manually. Existing saved motion layers retain their mappings until you load a source again.

**Keep lowest contact on floor** adjusts the body height after blending and pose edits. It uses the lowest point of the skinned mesh at each frame. Turn it off for airborne attacks. This option works independently of foot locks.

## Plant feet and bend knees

1. Open **Enemies → Edit skeletal timeline → Foot locks and terrain**. Choose **Plant all feet** or tick individual legs. The supplied project already locks both guard feet and all six crawler feet.
2. Set **start** and **end** for each plant, counting from frame zero. Shorten the first interval, scrub to a later free frame and choose **Plant leg at playhead** for that leg. A new interval ends just before the next plant or at the last frame. Adjust height separately for each contact. Intervals cannot overlap on the same leg. The example releases one foot on frames 11–20 and replants it on frame 21. During the interval the foot holds the first contact in model space. The hip and knee rotate, and the body can lower or shift its weight to reach the ground. Disable locks for jumping or sliding moves.
3. For a step, enter a positive **height** on the uphill side. Try 12 on one leg. For a modeled floor, open **Sample GLB at a fixed stance**, enter X, Z and yaw, then choose the room GLB. Studio casts a downward ray at each foot and stores the top surface height. Check for roofs, props or other surfaces above the floor. Use a floor-only GLB if necessary.
4. Scrub across both ends of every plant. Shorten a lock or reduce the height if a foot stretches beyond reach. Save the timeline, save the project and reinstall Game content.

The solver expects separate two-segment legs with sole vertices near the lowest part of the rest mesh. Locks operate within an attack. They do not cancel movement of the entire actor. Sampled heights stay with that attack across all uses. They do not change room collision or follow terrain during gameplay. Use level heights for attacks reused at different positions.

The optional travel control adds donor displacement relative to frame zero, scaled by skeleton size. Target pose keys apply after the blend. Save the timeline and project, then install Game content again.

## Live terrain

Use the 0.24 Windows or Linux game with this project. Station-Slope.glb is an inclined test surface under fixed station artwork. The player's collision height follows the triangular floor during movement. The port solves hip and knee rotations for supported imported enemy legs before applying the mesh weights. This keeps the segment lengths fixed. The solver preserves animation lift and limits unreachable steps to the leg's reach. Grounded chains need two movable segments without branching at the knee. On sloped Studio floors the renderer also solves the player's thighs and knees against the height under each ankle. This changes the pose for that frame only. Flat floors use the original pose. The solver recognizes the usual, long dress, evening and transformed body layouts. Only the starting body was tested in the station encounter.

For retargeting, **Load motion** estimates joint twist from neighboring mapped joints. Check the count of mapped bones and the list retaining original motion. After changing a bone assignment, choose **Recalculate joint twist** to replace existing twist values. Save the timeline. Other attacks on that enemy can reuse a saved map and twists when both rig hierarchies and rest positions match. New maps compare all candidate branches at each depth together, including child directions for overlapping sockets. Each leg receives a distinct source when enough legs exist. If the target has more legs, the mapper can reuse source legs. Identical branches without distinguishing geometry may need manual corrections. Existing saved mappings take precedence. To try a fresh automatic map without losing your edits, work in a copy of the project and remove saved motion layers for that rig pair before loading motion again.

On Windows, install Station-Live.json into the bundled game and close the game. With the Python 3 launcher available, drag the North American Disc 1 BIN onto Game/Check-Six.cmd. This optional test checks player elevation, both knees, six opponents, victory and the exit to M003. It uses a separate test folder. The Windows build passed dependency checks. The gameplay test ran on Linux.

Choose **Field → Room settings → Sample terrain**. Supply a self-contained Y-up GLB with just the visible floor, covering the entire walk mesh. Heights are measured at mesh corners in native units. Add smaller triangles around changes in slope. Re-sample after editing the walk mesh, lens or distance. Leave fixed attack heights at zero to avoid applying the same elevation twice.

Use **Return to flat terrain** to remove the surface. Rooms with live terrain use the new v2 floor format. Flat rooms continue to use v1. Older game builds cannot load v2 room lists.

## Direct the camera

In either answer box, put each shot on a separate line. Each /camera line sets zoom percent, horizontal and vertical shifts in native pixels, and duration in frames. A /curve line adds a control point before the destination. The command below bends toward 180% zoom at (70, −50) and arrives at 150% zoom at (−30, 0).

    /curve 180 70 -50 150 -30 0 24
    /turn 2048
    Defeat the guards for a pass.
    /camera 100 0 0 20

The illustrated move takes 0.8 seconds at 30 frames per second. Use 100–200 percent zoom and 1–600 frames. Shifts must keep the entire frame covered. A shot holds during dialogue and resets before combat. Chain moves for longer paths. Each move eases to a stop.

Under **Room settings → Cinematic views**, import matching backgrounds for 90°, 180° and 270° around the floor origin at the original 45° tilt and camera distance. Use /cut 1, /cut 2 or /cut 3 on its own line to switch the backdrop and actor view. Use /cut 0 for the main view. Each cut resets the zoom and pan. The example uses four views of Exchange.glb. To render them yourself, click **Render four views from GLB**, choose the file and confirm the replacement. Import a self-contained Y-up GLB under 64 MB with a floor at zero, in native units. Keep the origin at the center of the action. Re-render after changing the camera distance or lens. Only the rendered stills are stored in the project. Keep the GLB for editing. The walk mesh stays unchanged, so check the floor against your artwork. Camera moves within each shot pan and zoom a flat image.

Walker and the guard use adapted [Cesium Man](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan) © 2017 Cesium, logo © 2015 Cesium, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes include sampled poses, skeleton and palette conversion, and a new strike.
