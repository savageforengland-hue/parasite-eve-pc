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

## Release gates
No feature is complete without a reproducible build and relevant tests. Do not claim 60 FPS simulation from interpolation. Record actual measured performance on target hardware and original gameplay regression results. Preserve PS5 compile paths; desktop Vulkan RT is not a PS5 implementation.
