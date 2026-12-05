import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@hope-ui/solid", () => ({}));
vi.mock("@utils", () => ({
  assertValueDefined: vi.fn(),
  getKey: vi.fn(async () => ""),
  setKey: vi.fn(),
}));
vi.mock("../../sophon/game", () => ({
  createSophonGame: vi.fn(async () => ({
    canLaunch: vi.fn(async () => canLaunch),
    installDir: () => "/Volumes/Games/test/game",
  })),
}));
vi.mock("./artwork", () => ({ getGameArtwork: vi.fn(async () => ({})) }));
vi.mock("./patch", () => ({
  patchRevertProgram: async function* () {
    return;
  },
}));
vi.mock("../../downloadable-resource", () => ({
  checkAndDownloadDXMT: vi.fn(async function* () {
    return;
  }),
  checkAndDownloadReshade: vi.fn(async function* () {
    return;
  }),
}));
vi.mock("../../wine/nvk", () => ({
  prepareNVKGame: vi.fn(async () => undefined),
}));
vi.mock("./hyg/program-launch-game", () => ({
  launchGameProgram: vi.fn(async function* () {
    return;
  }),
}));
vi.mock("./nap/program-launch-game", () => ({
  launchGameProgram: vi.fn(async function* () {
    return;
  }),
}));

import { getKey } from "@utils";
import { checkAndDownloadDXMT } from "../../downloadable-resource";
import { prepareNVKGame } from "../../wine/nvk";
import { launchGameProgram as launchPP } from "./hyg/program-launch-game";
import { launchGameProgram as launchZZZ } from "./nap/program-launch-game";
import { createHYGChannelClient } from "./hyg";
import { createNAPChannelClient } from "./nap";
import type { Aria2 } from "@aria2";
import type { Config } from "@config";
import type { Locale } from "@locale";
import type { Server } from "@constants";
import type { Wine } from "@wine";

let canLaunch = true;

function wine(backend: "dxvk-nvk" | "dxmt") {
  return { attributes: { renderBackend: backend } } as unknown as Wine;
}

// ZZZ has a D3D12 renderer and offers the shared D3D12/DLSS controls. Petit
// Planet is Direct3D 11 only: no D3D12 control, and DLSS has its own choice.
const stored = {
  useNVKD3D12: true,
  useNVKDLSS: true,
  useNVKD3D11DLSS: true,
};
const clients = [
  {
    name: "ZZZ",
    create: createNAPChannelClient,
    id: "nap_global",
    launch: launchZZZ,
    d3d12: true,
    prepared: { d3d12: true, dlss: true },
  },
  {
    name: "Petit Planet",
    create: createHYGChannelClient,
    id: "hyg_global",
    launch: launchPP,
    d3d12: false,
    prepared: { d3d11Dlss: true },
  },
];

describe("NVK launch preparation in the game clients", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getKey).mockImplementation(async () => "");
    canLaunch = true;
  });

  for (const client of clients) {
    const make = (instance: Wine) =>
      client.create({
        server: { id: client.id, executable: "game.exe" } as Server,
        locale: {} as Locale,
        aria2: {} as Aria2,
        wine: instance,
      });
    const run = async (instance: Wine, config: Partial<Config>) => {
      const created = await make(instance);
      for await (const step of created.launch(config as Config)) void step;
    };

    it(`${client.name}: ${
      client.d3d12 ? "offers" : "does not offer"
    } the shared D3D12 control`, async () => {
      expect(Boolean((await make(wine("dxvk-nvk"))).supportsD3d12)).toBe(
        client.d3d12
      );
    });

    it(`${client.name}: passes only its own graphics choices to the NVK preparation`, async () => {
      const instance = wine("dxvk-nvk");
      await run(instance, { reshade: false, ...stored });
      expect(prepareNVKGame).toHaveBeenCalledOnce();
      expect(prepareNVKGame).toHaveBeenCalledWith(
        instance,
        "/Volumes/Games/test/game",
        { reshade: false, ...client.prepared }
      );
      // A game with no D3D12 renderer never asks for the D3D12 route.
      if (!client.d3d12)
        expect(vi.mocked(prepareNVKGame).mock.calls[0][2].d3d12).toBeFalsy();
    });

    it(`${client.name}: D3D12 and DLSS stay off unless chosen`, async () => {
      await run(wine("dxvk-nvk"), { reshade: false });
      const options = vi.mocked(prepareNVKGame).mock.calls[0][2];
      expect(options.d3d12).toBeFalsy();
      expect(options.dlss).toBeFalsy();
      expect(options.d3d11Dlss).toBeFalsy();
    });

    it(`${client.name}: prepares NVK before the game starts`, async () => {
      await run(wine("dxvk-nvk"), {});
      expect(
        vi.mocked(prepareNVKGame).mock.invocationCallOrder[0]
      ).toBeLessThan(vi.mocked(client.launch).mock.invocationCallOrder[0]);
    });

    it(`${client.name}: downloads DXMT only for the DXMT backend`, async () => {
      await run(wine("dxvk-nvk"), {});
      expect(checkAndDownloadDXMT).not.toHaveBeenCalled();
      await run(wine("dxmt"), {});
      expect(checkAndDownloadDXMT).toHaveBeenCalledOnce();
    });

    it(`${client.name}: neither prepares nor launches while the game cannot launch`, async () => {
      canLaunch = false;
      await run(wine("dxvk-nvk"), stored);
      expect(prepareNVKGame).not.toHaveBeenCalled();
      expect(client.launch).not.toHaveBeenCalled();
    });
  }

  describe("Petit Planet DLSS setting", () => {
    async function loadConfig(saved: string, backend: "dxvk-nvk" | "dxmt") {
      vi.mocked(getKey).mockImplementation(async key =>
        key === "config_use_dlss_d3d11_nvk" ? saved : ""
      );
      const config: Partial<Config> = {};
      // Solid warns that these controls are built outside a render root.
      const warn = vi
        .spyOn(console, "warn")
        .mockImplementation(() => undefined);
      try {
        const created = await createHYGChannelClient({
          server: { id: "hyg_global", executable: "game.exe" } as Server,
          locale: {} as Locale,
          aria2: {} as Aria2,
          wine: wine(backend),
        });
        await created.createConfig({} as Locale, config);
      } finally {
        warn.mockRestore();
      }
      return config;
    }

    it("is off by default", async () => {
      expect((await loadConfig("", "dxvk-nvk")).useNVKD3D11DLSS).toBe(false);
    });

    it("restores the saved choice", async () => {
      expect((await loadConfig("true", "dxvk-nvk")).useNVKD3D11DLSS).toBe(true);
      expect((await loadConfig("false", "dxvk-nvk")).useNVKD3D11DLSS).toBe(
        false
      );
    });
  });
});
