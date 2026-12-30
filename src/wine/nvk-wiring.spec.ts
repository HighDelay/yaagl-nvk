import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@utils", () => ({
  exec: vi.fn(async () => ({ exitCode: 0 })),
  exec2: vi.fn(async () => ({ exitCode: 0 })),
  getKey: vi.fn(async () => "DESKTOP-TESTING"),
  setKey: vi.fn(),
  stats: vi.fn(async () => ({})),
  resolve: (value: string) =>
    "/Volumes/Games/launcher/" + value.replace(/^\.\//, ""),
  generateRandomString: () => "TESTING",
  log: vi.fn(),
  build: (segments: string[], env?: Record<string, string>) =>
    JSON.stringify({ segments, env }),
  writeFile: vi.fn(),
  env: vi.fn(async () => ""),
}));
vi.mock("./nvk", () => ({
  loadNVKRuntime: vi.fn(async () => ({
    root: "/Library/GPUBundles/nvmtl/wine",
    wineRoot: "/Volumes/Games/launcher/wine-nvk",
    wine: "/Volumes/Games/launcher/wine-nvk/bin/wine",
    id: "test-runtime",
    supportsD3d12: true,
    supportsDLSS: true,
  })),
  initializeNVKState: vi.fn(async () => "/Volumes/Games/launcher/nvk-state"),
  recordNVKLaunch: vi.fn(),
}));

import { createWine } from "./wine";
import { exec, exec2, env as hostEnvironment, writeFile } from "@utils";
import { loadNVKRuntime, recordNVKLaunch } from "./nvk";

const X64 = { architecture: "x86_64", minimumMacOSVersion: "15.0.0" } as const;

describe("actual Wine factory dispatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hostEnvironment).mockResolvedValue("");
  });

  it("uses the packaged loader/private prefix, then preserves native overrides at game launch", async () => {
    const wine = await createWine({
      prefix: "/Volumes/Games/launcher/wineprefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await wine.exec("wineboot", ["-u"]);
    const bootstrap = vi.mocked(exec).mock.calls[0];
    expect(bootstrap[0]).toEqual([
      "/Volumes/Games/launcher/wine-nvk/bin/wine",
      "wineboot",
      "-u",
    ]);
    expect(bootstrap[1]).toMatchObject({
      WINEMSYNC: "1",
      WINEPREFIX: "/Volumes/Games/launcher/wineprefix-nvk",
      DYLD_LIBRARY_PATH: "/Library/GPUBundles/nvmtl/wine/lib",
      WINEDLLOVERRIDES: "",
    });
    await wine.exec2(
      "game.exe",
      [],
      {
        WINEDLLOVERRIDES: "wininet=b;d3d11=b",
        HTTP_PROXY: "http://localhost:8080",
      },
      "/Volumes/Games/game.log"
    );
    const game = vi.mocked(exec2).mock.calls[0];
    expect(game[1]).toMatchObject({
      WINEMSYNC: "1",
      WINEDLLOVERRIDES: "wininet=b;d3d11,dxgi=n",
      HTTP_PROXY: "http://localhost:8080",
      DXVK_LOG_PATH: "/Volumes/Games/game.log.nvk",
    });
    expect(recordNVKLaunch).toHaveBeenCalledOnce();
    await wine.killServer();
    expect(vi.mocked(exec2).mock.calls[1][0]).toEqual([
      "/Volumes/Games/launcher/wine-nvk/bin/wineserver",
      "-k",
    ]);
    await wine.waitUntilServerOff();
    for (const call of vi.mocked(exec2).mock.calls) {
      expect(call[1]).toMatchObject({ WINEMSYNC: "1" });
    }
    expect(wine.prefix).toBe("/Volumes/Games/launcher/wineprefix-nvk");
    expect(wine.attributes).toMatchObject({
      nvkRuntimeRoot: "/Library/GPUBundles/nvmtl/wine",
      nvkWineRoot: "/Volumes/Games/launcher/wine-nvk",
    });
  });

  it("keeps the original loader, prefix and caller overrides for DXMT", async () => {
    const wine = await createWine({
      prefix: "/Volumes/Games/launcher/wineprefix",
      distro: {
        id: "dxmt",
        displayName: "DXMT",
        remoteUrl: "test",
        attributes: { ...X64, renderBackend: "dxmt" },
      },
    });
    await wine.setProps({ retina: false, leftCmd: false, dxvkHud: false });
    expect(vi.mocked(exec).mock.calls[0][1]).toMatchObject({ WINEMSYNC: "1" });
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({ WINEMSYNC: "1" });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], { WINEDLLOVERRIDES: "d3d11=b" });
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      WINEMSYNC: "1",
      WINEPREFIX: "/Volumes/Games/launcher/wineprefix",
      WINEDLLOVERRIDES: "d3d11=b",
    });
    expect(vi.mocked(exec2).mock.calls[0][1]).not.toHaveProperty(
      "DYLD_LIBRARY_PATH"
    );
    expect(vi.mocked(exec2).mock.calls[0][1]).not.toHaveProperty("DXVK_HUD");
  });
  it("records and launches D3D12 only after explicitly selecting it", async () => {
    const wine = await createWine({
      prefix: "/prefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await wine.setProps({ retina: false, leftCmd: false, useNVKD3D12: true });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], {}, "/run/game.log");
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      WINEDLLOVERRIDES: "d3d11,dxgi,d3d12,d3d12core=n",
      VKD3D_LOG_FILE: "Z:\\run\\game.log.nvk\\vkd3d.log",
    });
    expect(recordNVKLaunch).toHaveBeenLastCalledWith(
      expect.anything(),
      "/run/game.log.nvk",
      true,
      false
    );
    await wine.setProps({ retina: false, leftCmd: false, useNVKD3D12: false });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", []);
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      WINEDLLOVERRIDES: "d3d11,dxgi=n",
    });
  });
  it("propagates the explicit DLSS setting to the real Wine child environment and launch record", async () => {
    const wine = await createWine({
      prefix: "/prefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await wine.setProps({
      retina: false,
      leftCmd: false,
      useNVKD3D12: true,
      useNVKDLSS: true,
    });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], {}, "/dlss/game.log");
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      DXVK_ENABLE_NVAPI: "1",
      WINE_NVK_EXPERIMENTAL: "dlss",
      WINEDLLOVERRIDES: "d3d11,dxgi,d3d12,d3d12core,nvapi64,nvngx,_nvngx=n",
    });
    expect(recordNVKLaunch).toHaveBeenLastCalledWith(
      expect.anything(),
      "/dlss/game.log.nvk",
      true,
      true
    );
    await wine.setProps({
      retina: false,
      leftCmd: false,
      useNVKD3D12: false,
      useNVKDLSS: true,
    });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", []);
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      DXVK_ENABLE_NVAPI: "0",
      WINE_NVK_EXPERIMENTAL: "",
    });
  });

  it("applies the D3D11 route's own DLSS choice to the real Wine child environment and launch record", async () => {
    const wine = await createWine({
      prefix: "/prefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await wine.setProps({
      retina: false,
      leftCmd: false,
      useNVKD3D11DLSS: true,
    });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], {}, "/d3d11/game.log");
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      DXVK_ENABLE_NVAPI: "1",
      WINE_NVK_EXPERIMENTAL: "dlss",
      WINEDLLOVERRIDES: "d3d11,dxgi,nvapi64,nvngx,_nvngx=n",
      DXVK_HUD: "devinfo,fps,frametimes,scale=1.25",
      NVK_HUD: "0",
    });
    expect(recordNVKLaunch).toHaveBeenLastCalledWith(
      expect.anything(),
      "/d3d11/game.log.nvk",
      false,
      true
    );

    // The shared choice belongs to the D3D12 route and cannot enable it here.
    await wine.setProps({ retina: false, leftCmd: false, useNVKDLSS: true });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], {}, "/shared/game.log");
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      DXVK_ENABLE_NVAPI: "0",
      WINEDLLOVERRIDES: "d3d11,dxgi=n",
    });
    expect(recordNVKLaunch).toHaveBeenLastCalledWith(
      expect.anything(),
      "/shared/game.log.nvk",
      false,
      false
    );

    // Once D3D12 is selected, the shared choice governs and this one is ignored.
    await wine.setProps({
      retina: false,
      leftCmd: false,
      useNVKD3D12: true,
      useNVKD3D11DLSS: true,
    });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], {}, "/d3d12/game.log");
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      DXVK_ENABLE_NVAPI: "0",
      WINEDLLOVERRIDES: "d3d11,dxgi,d3d12,d3d12core=n",
    });
    expect(recordNVKLaunch).toHaveBeenLastCalledWith(
      expect.anything(),
      "/d3d12/game.log.nvk",
      true,
      false
    );
  });

  it("rejects the D3D11 DLSS choice on a provider without NGX/NVAPI", async () => {
    vi.mocked(loadNVKRuntime).mockResolvedValueOnce({
      root: "/Library/GPUBundles/nvmtl/wine",
      wineRoot: "/Volumes/Games/launcher/wine-nvk",
      wine: "/Volumes/Games/launcher/wine-nvk/bin/wine",
      id: "old-runtime",
      supportsD3d12: true,
      supportsDLSS: false,
    } as Awaited<ReturnType<typeof loadNVKRuntime>>);
    const wine = await createWine({
      prefix: "/prefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await expect(
      wine.setProps({ retina: false, leftCmd: false, useNVKD3D11DLSS: true })
    ).rejects.toThrow("containing NGX/NVAPI");
  });

  it("ignores the D3D11 DLSS choice on a backend that is not NVK", async () => {
    const wine = await createWine({
      prefix: "/prefix",
      distro: {
        id: "dxmt",
        displayName: "DXMT",
        remoteUrl: "test",
        attributes: { ...X64, renderBackend: "dxmt" },
      },
    });
    await wine.setProps({
      retina: false,
      leftCmd: false,
      useNVKD3D11DLSS: true,
    });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], {}, "/dxmt/game.log");
    const environment = vi.mocked(exec2).mock.calls[0][1] ?? {};
    for (const name of [
      "DXVK_ENABLE_NVAPI",
      "WINE_NVK_EXPERIMENTAL",
      "NVK_EXPERIMENTAL",
    ])
      expect(environment).not.toHaveProperty(name);
    expect(recordNVKLaunch).not.toHaveBeenCalled();
  });

  it("forwards explicit host HUD/config options only through the NVK factory", async () => {
    vi.mocked(hostEnvironment).mockImplementation(async name =>
      name === "DXVK_HUD" ? "fps,scale=2" : "dxgi.syncInterval = 0"
    );
    const wine = await createWine({
      prefix: "/Volumes/Games/launcher/wineprefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await wine.exec2("game.exe", []);
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      DXVK_CONFIG: "dxvk.enableDescriptorBuffer = False;dxgi.syncInterval = 0",
      DXVK_HUD: "fps,scale=2",
    });
  });

  it("applies the saved HUD toggle to NVK launches and restores custom styles when enabled", async () => {
    vi.mocked(hostEnvironment).mockImplementation(async name =>
      name === "DXVK_HUD" ? "fps,scale=2" : ""
    );
    const wine = await createWine({
      prefix: "/Volumes/Games/launcher/wineprefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await wine.setProps({ retina: false, leftCmd: false, dxvkHud: false });
    vi.mocked(exec).mockClear();
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", [], { DXVK_HUD: "devinfo,fps" });
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({ DXVK_HUD: "0" });
    await wine.exec("cmd", ["/c", "child.exe"]);
    expect(vi.mocked(exec).mock.calls[0][1]).toMatchObject({ DXVK_HUD: "0" });

    await wine.setProps({ retina: false, leftCmd: false, dxvkHud: true });
    vi.mocked(exec2).mockClear();
    await wine.exec2("game.exe", []);
    expect(vi.mocked(exec2).mock.calls[0][1]).toMatchObject({
      DXVK_HUD: "fps,scale=2",
    });
  });

  it("ignores CrossArch on NVK and writes the emulator key only for CrossArch-capable runtimes", async () => {
    const nvkWine = await createWine({
      prefix: "/prefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    await nvkWine.setProps({
      retina: false,
      leftCmd: false,
      useCrossarch: true,
    });
    expect(vi.mocked(writeFile).mock.calls[0][1]).not.toContain("Wow64\\amd64");

    vi.mocked(writeFile).mockClear();
    const armWine = await createWine({
      prefix: "/prefix",
      distro: {
        id: "wine-12-arm64",
        displayName: "Wine 12 ARM64",
        remoteUrl: "test",
        attributes: {
          architecture: "arm64",
          minimumMacOSVersion: "26.4.0",
          renderBackend: "dxmt",
          supportsCrossarch: true,
        },
      },
    });
    await armWine.setProps({
      retina: false,
      leftCmd: false,
      useCrossarch: true,
    });
    expect(vi.mocked(writeFile).mock.calls[0][1]).toContain(
      "libcrossarchitecture.dll"
    );

    vi.mocked(writeFile).mockClear();
    await armWine.setProps({
      retina: false,
      leftCmd: false,
      useCrossarch: false,
    });
    expect(vi.mocked(writeFile).mock.calls[0][1]).toContain("xtajit64.dll");
  });

  it("keeps WINEMSYNC=1 when opening a Wine terminal while the game is running", async () => {
    const wine = await createWine({
      prefix: "/Volumes/Games/launcher/wineprefix",
      distro: {
        id: "nvk",
        displayName: "NVK",
        remoteUrl: "local://nvk-runtime",
        attributes: { ...X64, renderBackend: "dxvk-nvk" },
      },
    });
    vi.mocked(exec2).mockClear();
    await wine.openCmdWindow({
      gameDir: "/Volumes/Games/game",
      useActiveSyncEnv: true,
    });
    expect(vi.mocked(exec2).mock.calls[0][0].join(" ")).toContain(
      '\\"WINEMSYNC\\":\\"1\\"'
    );
  });
});
