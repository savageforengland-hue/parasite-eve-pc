# NextGen Phase 1
Standalone Windows capability probe; does not alter the game renderer.

Build with Visual Studio C++ tools and a current Windows SDK:

    cmake -S prototypes/nextgen -B build-nextgen -A x64
    cmake --build build-nextgen --config Release
    build-nextgen\\Release\\pe-nextgen-probe.exe

Reports hardware adapters, vendor IDs and DXR tiers. Exit 0 means at least one hardware D3D12 device was created. No DLSS, FSR, rendering, or path tracing is implemented. Next: establish a scene bridge upstream of PS1 screen-space primitives, preserve PsyZ presentation fallback, and validate camera/depth/motion data before integrating vendor SDKs.
