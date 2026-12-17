# NeuralFX PS5

Experimental optional renderer extension. Not NVIDIA DLSS and not yet connected to the game.

## Benchmark contract
Compile benchmark.comp with a GLSL 450 to SPIR-V compiler. Check actual backend compute and storage buffer support before attempting execution. Existing PE_PS5_GAME selects a native GPU path but does not establish Vulkan support.
Allocate two distinct width*height*16 float32 buffers and 16*9*16 float32 weights. Initialize deterministic finite input and weights. Bind input, output, weights at set 0 bindings 0,1,2. Push width and height as two uint32 values. Dispatch ceil(width/8), ceil(height/8),1. For six layers, ping-pong buffers with compute write-to-read synchronization between dispatches. Verify output against CPU reference before timing. Use GPU timestamps if available, otherwise synchronized wall time labelled as such. Warm up 30 iterations and record median and p95 of 120 iterations. Test 480x270, 960x540, 1280x720, 1920x1080; 4K only if memory budget permits. Report allocation size, GPU backend and failures. At 540p two feature buffers consume approximately 63.3 MiB. Six layers require approximately 14.33 GFLOP (multiply-add counted as two operations).

## Integration gates
1. Inspect staged PSYZ_DIR native GPU backend and test actual compute availability on PS5.
2. Implement benchmark host and compare CPU/GPU results. Do not enable effects by default.
3. Implement optional scene-only spatial reconstruction before HUD composition if available, otherwise retain original presentation.
4. Add depth and motion only where renderer can supply valid buffers; reset history on scene changes.
5. Evaluate independently trained compact model with temporal stability tests. Synthetic benchmark is not an image enhancement model.
6. Preserve original gameplay, camera, skeletons, collision and timing. Fall back to original rendering on unsupported devices or allocation failure.

60 FPS budget is 16.67 ms total, not a guaranteed outcome. Measure original renderer first; target no more than 4 ms added GPU time initially. No physical PS5 measurements have been performed.
