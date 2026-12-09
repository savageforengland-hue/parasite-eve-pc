# Parasite Eve: Modernized Edition

Desktop-first modernization of the existing native engine. Preserve original gameplay, story, save compatibility, animation timing, actor skeletons and classic renderer. Do not distribute disc assets.

## Additive development rules
- Audit the current fork and pinned PsyZ revision before each change; inventory existing functionality and tests, including platform-specific implementations.
- Enhance existing implementations in place when feasible. Add opt-in controls only for genuinely new features; leave original defaults unchanged. Avoid parallel settings, duplicate render paths without justification, and removal of existing features.
- Keep desktop and PS5 capabilities distinct. A desktop Vulkan feature must not silently alter PS5 behavior.
- Require before/after regression evidence for affected features; verify old config files and missing replacement assets behave as before.

## Milestone 1: baseline
- Pin game, PsyZ and SDL revisions. Build with CMake and run CTest with BUILD_TESTING=ON.
- Preserve all existing defaults, saved preferences, CLI options, settings UI, configuration formats and platform-specific behavior. Reuse existing scaling, interpolation, widescreen, AA, model filtering and HD background settings; do not duplicate them.
- Verify title, Carnegie Hall, first battle, menus, FMVs and save/load against classic settings. Record frame pacing and simulation timing.

## Milestone 2: HD asset and UI pipeline
- Audit src/main/asset/tim_textures.c, src/main/render/font.c, src/main/render/font_load.c, src/main/menu/ and src/main/battle/status_hud.c. Capture stable asset identifiers with palette/region distinctions. Preserve alpha, blend mode, ordering and layout; use native-resolution replacement textures and glyphs. Missing assets fall back to original. Keep existing HD background pack integration.
- Test all inventory, equipment, PE, battle HUD, dialogue, title and save screens at 1080p, 1440p and 4K; verify localization and navigation.

## Milestone 3: scene bridge
- Study existing PsyZ draw submissions, room geometry, camera transforms and Lighting Lab profile format. Preserve original actor skeleton and animation bindings for optional skinned GLB replacements. Export room IDs, transforms, depth/occlusion proxies and materials. Prototype Carnegie Hall. No unrestricted camera until reconstructed geometry and collision are verified.

## Milestone 4: optional Vulkan renderer
- Implement in a separately versioned PsyZ fork, retain classic backend and runtime fallback. Establish raster parity first. Probe acceleration structure, deferred host operations, ray query or ray tracing pipeline features before enabling hardware RT. Build BLAS/TLAS from verified room proxies and actor meshes; use correct transforms and depth, synchronize updates, and composite shadows/reflections with original plates. Add denoising and performance controls. Do not label screen-space approximations as hardware RT.
- Validate NVIDIA and AMD supported devices; unsupported hardware remains on raster. HDR and temporal upscaling are later optional features requiring exposure, depth and motion-vector correctness.

## Milestone 5: modern camera and tools
- Reconstruct one complete room, retain event camera overrides and classic camera toggle. Validate collision, doors, scripted movement, combat targeting and analogue camera-relative controls.
- Build asset extraction/replacement tools around verified formats; review licenses before adapting Dino Crisis Modern Edition code.


## Expanded feature backlog (owner requirements)
All items are additive; inspect existing desktop and PS5 implementations before assigning work. Existing features must be extended, not duplicated. New effects default off unless explicitly approved.

### Rendering and atmosphere
- Volumetric lighting and fog: depth-aware light shafts, temporal stabilization, adjustable quality; preserve original scene lighting.
- Extra particles: optional embers, dust, sparks, elemental effects and smoke; deterministic cosmetic emission independent of gameplay RNG, bounded budgets.
- Enhanced rain: depth-tested rain, splashes, wet materials and optional reflections where appropriate; reuse existing weather/effect hooks.
- Hardware ray tracing: optional shadows, reflections and indirect lighting, with raster fallback.
- DLSS / FSR / XeSS: investigate supported SDK versions, licenses, GPU and platform requirements; provide native rendering fallback. Temporal integrations require depth, motion vectors, jitter, reactive masks where appropriate, exposure and reset handling. Keep existing FSR implementation if present.
- HDR: linear lighting, tone mapping, supported swapchain/output negotiation, calibration controls and SDR fallback; UI luminance independent of scene exposure.
- Full tessellation and scenery relief: real geometry subdivision/displacement for reconstructed walls, floors and props; normal/parallax relief as lower-cost alternatives. Never pretend flat background plates have true tessellation. Preserve collision and camera alignment.
- Soft Ghost walls: interpret provisionally as optional camera-obstruction fading of foreground walls/props, with depth-aware transparency and stable transitions; preserve collision and scripted visibility. Confirm intended behavior before implementation.

### Assets and delivery
- New outfits: extend existing Wardrobe registrations, unlock rules and external skin/model pipeline; preserve rig, animation, save compatibility and existing outfits.
- 4K upscaled intro FMV and splash screens: extend existing media replacement paths; maintain aspect ratio, audio sync, subtitles, skip behavior and original fallback.
- Fixed textures: inspect palette, alpha, seams, UVs and scaling issues; preserve original material behavior; track each fix by stable asset ID.
- New asset delivery method: extend existing HD pack downloader rather than creating a duplicate. Versioned manifest, hashes, staged atomic installation, rollback, optional component packs, local/offline import and original fallback. Reject traversal and corrupt files; distribute only authorized replacement assets, not disc data.

### Interface and gameplay options
- Enhanced minimap: audit existing map functionality; derive from verified room/collision coordinates and transitions; preserve fog of discovery.
- Objective markers: optional story-state-derived markers and current objective text; avoid spoilers and do not alter event progression.
- Enemy HP: Off / All / Boss only; use verified encounter metadata, retain original Scan and gameplay mechanics; default off.
- More cheats: extend existing pe_cheats mod and UI, not a second cheat framework. Candidate options: EXP multiplier, encounter controls, item/weapon grants, battle speed; reuse existing equivalents wherever present. Cheats opt-in; validate saves and disable gameplay writes when inactive.
- Modern menu UI additions: extend existing graphics, mod and in-game menu screens; high-resolution icons/fonts, tooltips, previews and controller navigation; preserve original layout option and localization.

### Performance and reliability
- Profile CPU/GPU frame times before changes; optimize texture caching, asynchronous decode/upload, batching, resource lifetimes and shader/pipeline caching where measured. Maintain 60 Hz presentation target on declared test hardware, without changing simulation timing.
- Track reproducible bugs with baseline and regression tests; validate device loss, missing/corrupt packs, room transitions, FMV playback, menus, save/load and both discs. Preserve PS5 build and settings.
- Prioritize: (1) baseline and inventory, (2) asset delivery, UI/HP and existing mod extensions, (3) HD assets and atmospheric effects, (4) modern geometry and renderer, (5) RT/HDR/temporal upscalers, (6) full-game QA. Each feature needs a tested implementation, not merely a settings toggle.

## Release gates
No feature is complete without a reproducible build and relevant tests. Do not claim 60 FPS simulation from interpolation. Record actual measured performance on target hardware and original gameplay regression results. Preserve PS5 compile paths; desktop Vulkan RT is not a PS5 implementation.
