import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@utils", () => ({
  mkdirp: vi.fn(async () => undefined),
  removeFile: vi.fn(async () => undefined),
  writeFile: vi.fn(async () => undefined),
  writeBinary: vi.fn(async () => undefined),
  readBinary: vi.fn(async () => new Uint8Array()),
  resolve: (path: string) => "/Volumes/Games/test/" + path.replace(/^\.\//, ""),
  log: vi.fn(async () => undefined),
  exec: vi.fn(async () => ({})),
  utf16le: (text: string) => new TextEncoder().encode(text),
  getKeyOrDefault: vi.fn(),
  resolvePreferredMaxFrameRate: vi.fn(async () => 0),
}));
vi.mock("../clients/mhy/patch", () => ({
  putLocal: vi.fn(),
  patchProgram: async function* () {
    return;
  },
  patchRevertProgram: async function* () {
    return;
  },
}));

import { writeFile } from "@utils";
import { launchGameProgram as launchZZZ } from "../clients/mhy/nap/program-launch-game";
import { launchGameProgram as launchGI } from "../clients/mhy/hk4e/program-launch-game";
import { launchGameProgram as launchHSR } from "../clients/mhy/hkrpg/program-launch-game";
import { launchGameProgram as launchPP } from "../clients/mhy/hyg/program-launch-game";
import type { Wine } from "./wine";
import type { Config } from "@config";
import type { Server } from "@constants";

function wine(backend: "dxvk-nvk" | "dxmt") {
  return {
    attributes: { renderBackend: backend, supportsD3d12: true },
    toWinePath: (path: string) => "Z:" + path.replace(/\//g, "\\"),
    setProps: vi.fn(async () => undefined),
    setNVExtension: vi.fn(async () => undefined),
    waitUntilServerOff: vi.fn(async () => undefined),
    exec: vi.fn(async () => {
      throw new Error("No prior webview registry key");
    }),
    exec2: vi.fn(
      async (
        _program: string,
        _args: string[],
        _env?: Record<string, string>,
        _log?: string
      ) => undefined
    ),
  };
}

// d3d12: the game has a DirectX 12 renderer and offers the shared controls.
// Petit Planet is Direct3D 11 only; its DLSS has a separate D3D11 setting.
// timeoutFix: the game passes the Wine timeout-fix setting to its process.
// nvExtension: the DXMT route registers the NVIDIA extension for DLSS.
const games = [
  {
    name: "ZZZ",
    id: "nap_global",
    launch: launchZZZ,
    d3d12: true,
    timeoutFix: true,
    nvExtension: false,
  },
  {
    name: "GI",
    id: "hk4e_global",
    launch: launchGI,
    d3d12: false,
    timeoutFix: true,
    nvExtension: false,
  },
  {
    name: "HSR",
    id: "hkrpg_global",
    launch: launchHSR,
    d3d12: false,
    timeoutFix: true,
    nvExtension: true,
  },
  {
    name: "Petit Planet",
    id: "hyg_global",
    launch: launchPP,
    d3d12: false,
    timeoutFix: false,
    nvExtension: true,
  },
];

describe("actual game launch programs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  for (const game of games.filter(game => game.d3d12)) {
    for (const steamPatch of [false, true]) {
      it(`${game.name}: native D3D12 removes forced D3D11 with Steam=${steamPatch}`, async () => {
        const instance = wine("dxvk-nvk");
        for await (const step of game.launch({
          gameDir: "/game",
          gameExecutable: "game.exe",
          wine: instance as unknown as Wine,
          config: { useD3D12: false, useNVKD3D12: true, steamPatch } as Config,
          server: { id: game.id } as Server,
        }))
          void step;
        const batch = vi
          .mocked(writeFile)
          .mock.calls.find(call => call[0].endsWith("config.bat"))?.[1];
        expect(batch).toContain("-use-d3d12");
        expect(batch).not.toContain("-force-d3d11");
        if (steamPatch)
          expect(instance.exec2.mock.calls[0][1]).toContain("-use-d3d12");
      });
    }
  }
  for (const game of games.filter(game => !game.d3d12)) {
    it(`${game.name}: a native D3D12 request never replaces its D3D11 route`, async () => {
      const instance = wine("dxvk-nvk");
      for await (const step of game.launch({
        gameDir: "/game",
        gameExecutable: "game.exe",
        wine: instance as unknown as Wine,
        config: { useD3D12: true, useNVKD3D12: true } as Config,
        server: { id: game.id } as Server,
      }))
        void step;
      const batch = vi
        .mocked(writeFile)
        .mock.calls.find(call => call[0].endsWith("config.bat"))?.[1];
      expect(batch).toContain("-force-d3d11");
      expect(batch).not.toContain("-use-d3d12");
    });
  }

  it("Petit Planet: a stored D3D12 choice never selects the D3D12 route in Wine", async () => {
    const instance = wine("dxvk-nvk");
    for await (const step of launchPP({
      gameDir: "/game",
      gameExecutable: "game.exe",
      wine: instance as unknown as Wine,
      config: {
        useD3D12: true,
        useNVKD3D12: true,
        useNVKDLSS: true,
        useNVKD3D11DLSS: true,
      } as Config,
      server: { id: "hyg_global" } as Server,
    }))
      void step;
    expect(instance.setProps).toHaveBeenCalledOnce();
    // The environment is built from these props: D3D11 route, D3D11 DLSS choice.
    expect(instance.setProps).toHaveBeenCalledWith(
      expect.objectContaining({
        useNVKD3D12: false,
        useNVKD3D11DLSS: true,
      })
    );
    const batch = vi
      .mocked(writeFile)
      .mock.calls.find(call => call[0].endsWith("config.bat"))?.[1];
    expect(batch).toContain("-force-d3d11");
    expect(batch).not.toContain("-use-d3d12");
  });
  it("Petit Planet: DLSS stays off unless its own D3D11 choice is saved", async () => {
    const instance = wine("dxvk-nvk");
    for await (const step of launchPP({
      gameDir: "/game",
      gameExecutable: "game.exe",
      wine: instance as unknown as Wine,
      config: { useNVKDLSS: true } as Config,
      server: { id: "hyg_global" } as Server,
    }))
      void step;
    expect(instance.setProps).toHaveBeenCalledWith(
      expect.not.objectContaining({ useNVKD3D11DLSS: true })
    );
  });

  for (const game of games) {
    for (const backend of ["dxvk-nvk", "dxmt"] as const) {
      it(`${game.name}: ${backend} retains its launch route and selects the expected API`, async () => {
        const instance = wine(backend);
        const config = { useD3D12: true } as Config;
        for await (const ignored of game.launch({
          gameDir: "/Volumes/Games/test/game",
          gameExecutable: "game.exe",
          wine: instance as unknown as Wine,
          config,
          server: { id: game.id } as Server,
        })) {
          void ignored;
        }
        const batch = vi
          .mocked(writeFile)
          .mock.calls.find(call => call[0].endsWith("config.bat"))?.[1];
        expect(batch).toBeTypeOf("string");
        expect(String(batch).includes("-force-d3d11")).toBe(
          backend === "dxvk-nvk"
        );
        expect(String(batch).includes("-use-d3d12")).toBe(
          game.d3d12 && backend === "dxmt"
        );
        if (game.name === "GI")
          expect(batch).toContain(
            "-platform_type CLOUD_THIRD_PARTY_PC -is_cloud 1"
          );
        if (game.name === "HSR") {
          expect(batch).toContain(
            '"Z:\\Volumes\\Games\\test\\jadeite\\jadeite.exe" "Z:\\Volumes\\Games\\test\\game\\game.exe" --'
          );
          if (backend === "dxvk-nvk")
            expect(batch).toContain('game.exe" -- -force-d3d11');
        }
        expect(instance.exec2.mock.calls[0][0]).toBe("cmd");
        expect(instance.setNVExtension).toHaveBeenCalledTimes(
          game.nvExtension && backend === "dxmt" ? 1 : 0
        );
      });
    }
    it(`${game.name}: Steam route forwards the D3D11 argument`, async () => {
      const instance = wine("dxvk-nvk");
      for await (const ignored of game.launch({
        gameDir: "/Volumes/Games/test/game",
        gameExecutable: "game.exe",
        wine: instance as unknown as Wine,
        config: {
          steamPatch: true,
          useD3D12: true,
          timeoutFix: true,
        } as Config,
        server: { id: game.id } as Server,
      })) {
        void ignored;
      }
      expect(instance.exec2.mock.calls[0][0]).toBe(
        "C:\\windows\\system32\\steam.exe"
      );
      expect(instance.exec2.mock.calls[0][1]).toContain("-force-d3d11");
      if (game.timeoutFix)
        expect(instance.exec2.mock.calls[0][2]).toMatchObject({
          WINE_ENABLE_TIMEOUT_FIX: "1",
        });
      else
        expect(instance.exec2.mock.calls[0][2]).not.toHaveProperty(
          "WINE_ENABLE_TIMEOUT_FIX"
        );
      if (game.name === "HSR") {
        expect(instance.exec2.mock.calls[0][1]).toEqual([
          "Z:\\Volumes\\Games\\test\\jadeite\\jadeite.exe",
          "Z:\\Volumes\\Games\\test\\game\\game.exe",
          "--",
          "-force-d3d11",
        ]);
      }
    });
    for (const backend of ["dxvk-nvk", "dxmt"] as const) {
      it(`${game.name}: ${backend} leaves the sync mode to the Wine factory`, async () => {
        const instance = wine(backend);
        for await (const ignored of game.launch({
          gameDir: "/Volumes/Games/test/game",
          gameExecutable: "game.exe",
          wine: instance as unknown as Wine,
          config: {} as Config,
          server: { id: game.id } as Server,
        })) {
          void ignored;
        }
        // WINEMSYNC=1 comes from the shared Wine environment for every
        // command; a launcher-level WINEESYNC would contradict it.
        const environment = instance.exec2.mock.calls[0][2] ?? {};
        expect(environment).not.toHaveProperty("WINEESYNC");
        expect(environment).not.toHaveProperty("WINEMSYNC");
      });
    }
    it(`${game.name}: the NVK route carries no DXMT environment`, async () => {
      const instance = wine("dxvk-nvk");
      for await (const ignored of game.launch({
        gameDir: "/Volumes/Games/test/game",
        gameExecutable: "game.exe",
        wine: instance as unknown as Wine,
        config: {} as Config,
        server: { id: game.id } as Server,
      })) {
        void ignored;
      }
      const names = Object.keys(instance.exec2.mock.calls[0][2] ?? {});
      expect(names.filter(name => /^DXMT_|^GST_/.test(name))).toEqual([]);
    });
  }
});
