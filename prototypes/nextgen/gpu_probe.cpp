#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <dxgi1_6.h>
#include <d3d12.h>
#include <cstdio>
#include <cwchar>

int main() {
    IDXGIFactory1* factory = nullptr;
    if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) return 1;
    unsigned supported = 0;
    for (UINT i = 0;; ++i) {
        IDXGIAdapter1* adapter = nullptr;
        HRESULT hr = factory->EnumAdapters1(i, &adapter);
        if (hr == DXGI_ERROR_NOT_FOUND) break;
        if (FAILED(hr)) { factory->Release(); return 2; }
        DXGI_ADAPTER_DESC1 desc{};
        if (SUCCEEDED(adapter->GetDesc1(&desc)) &&
            !(desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE)) {
            ID3D12Device* device = nullptr;
            if (SUCCEEDED(D3D12CreateDevice(adapter, D3D_FEATURE_LEVEL_11_0,
                                            IID_PPV_ARGS(&device)))) {
                ++supported;
                D3D12_FEATURE_DATA_D3D12_OPTIONS5 options{};
                const bool known = SUCCEEDED(device->CheckFeatureSupport(
                    D3D12_FEATURE_D3D12_OPTIONS5, &options, sizeof(options)));
                std::wprintf(L"%ls | vendor=0x%04X | DX12=yes | DXR tier=%u | query=%ls\n",
                    desc.Description, desc.VendorId,
                    static_cast<unsigned>(options.RaytracingTier),
                    known ? L"ok" : L"unavailable");
                device->Release();
            } else {
                std::wprintf(L"%ls | DX12 unavailable\n", desc.Description);
            }
        }
        adapter->Release();
    }
    factory->Release();
    return supported ? 0 : 3;
}
