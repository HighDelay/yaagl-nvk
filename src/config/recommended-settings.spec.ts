import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../utils", () => ({
  getKeyOrDefault: vi.fn(),
  setKey: vi.fn(),
}));
vi.mock("../wine/distro", () => ({
  getWineDistributions: vi.fn(),
}));

import { getKeyOrDefault, setKey } from "../utils";
import { getWineDistributions, WineDistribution } from "../wine/distro";
import { NVK_RUNTIME_ID } from "../wine/nvk-contract";
import {
  applyRecommendedSettings,
  getRecommendedWineDistribution,
  recommendedUsesCrossarch,
  RECOMMENDED_ARM64_WINE_TAG,
  RECOMMENDED_WINE_TAG,
  RECOMMENDED_WINE_URL,
} from "./recommended-settings";

const storage = new Map<string, string>();

const NVK_DISTRO: WineDistribution = {
  id: NVK_RUNTIME_ID,
  displayName: "NVIDIA NVK + DXVK (local, experimental)",
  remoteUrl: "local://nvk-runtime",
  attributes: {
    architecture: "x86_64",
    minimumMacOSVersion: "15.0.0",
    renderBackend: "dxvk-nvk",
    supportsD3d12: true,
  },
};

const X64_DISTRO: WineDistribution = {
  id: RECOMMENDED_WINE_TAG,
  displayName: "Wine 11.0-1 Crossover (signed, experimental)",
  remoteUrl: RECOMMENDED_WINE_URL,
  attributes: {
    architecture: "x86_64",
    minimumMacOSVersion: "15.0.0",
    renderBackend: "dxmt",
    winePath: "wine",
  },
};

const ARM64_DISTRO: WineDistribution = {
  id: RECOMMENDED_ARM64_WINE_TAG,
  displayName: "Wine 12.0-rc3 ARM64 (Alpha)",
  remoteUrl:
    "https://github.com/yaagl/anime-game-wine/releases/download/wine-12-0-rc3-alpha1/wine-12-0-rc3-arm64-v0-8-0-alpha-1.tar.xz",
  attributes: {
    architecture: "arm64",
    minimumMacOSVersion: "26.4.0",
    renderBackend: "dxmt",
    supportsCrossarch: true,
    winePath: "wine",
  },
};

describe("recommended Wine and launch settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storage.clear();
    vi.mocked(getKeyOrDefault).mockImplementation(
      async (key, fallback) => storage.get(key) ?? fallback
    );
    vi.mocked(setKey).mockImplementation(async (key, value) => {
      if (value == null) storage.delete(key);
      else storage.set(key, value);
    });
    vi.mocked(getWineDistributions).mockResolvedValue([NVK_DISTRO, X64_DISTRO]);
  });

  for (const channel of [
    "napos",
    "napcn",
    "hk4eos",
    "hk4ecn",
    "hkrpgos",
    "hkrpgcn",
    "hygos",
    "hygcn",
  ]) {
    it(`${channel}: keeps a configured NVK profile and uses game-specific defaults`, async () => {
      storage.set("wine_state", "ready");
      storage.set("wine_tag", NVK_RUNTIME_ID);
      expect(await applyRecommendedSettings({ channelClient: channel })).toBe(
        NVK_RUNTIME_ID
      );
      expect(storage.get("wine_state")).toBe("ready");
      expect(storage.has("wine_update_tag")).toBe(false);
      expect(storage.has("wine_update_url")).toBe(false);
      expect(
        vi.mocked(setKey).mock.calls.some(([key]) => key.startsWith("wine_"))
      ).toBe(false);
      // Petit Planet has no timeout fix; it takes upstream's Steam helper.
      const expected = String(
        channel.startsWith("nap") || channel.startsWith("hk4e")
      );
      expect(storage.get("config_steam_patch")).toBe(
        String(expected === "true" || channel.startsWith("hyg"))
      );
      expect(storage.get("config_timeout_fix")).toBe(expected);
      expect(storage.get("config_block_net")).toBe(
        String(channel.startsWith("hkrpg"))
      );
    });
  }

  for (const channel of ["napos", "napcn", "hygos", "hygcn"]) {
    it(`${channel}: never changes the saved D3D12 or DLSS choices`, async () => {
      storage.set("wine_state", "ready");
      storage.set("wine_tag", NVK_RUNTIME_ID);
      storage.set("config_use_d3d12_nvk", "true");
      storage.set("config_use_dlss_nvk", "true");
      storage.set("config_use_dlss_d3d11_nvk", "true");
      await applyRecommendedSettings({ channelClient: channel });
      expect(storage.get("config_use_d3d12_nvk")).toBe("true");
      expect(storage.get("config_use_dlss_nvk")).toBe("true");
      expect(storage.get("config_use_dlss_d3d11_nvk")).toBe("true");
      expect(
        vi.mocked(setKey).mock.calls.some(([key]) => /d3d12|dlss/.test(key))
      ).toBe(false);
    });
  }

  it("keeps NVK selected for recommended first setup and never requests CrossArch", async () => {
    vi.mocked(getWineDistributions).mockResolvedValue([
      NVK_DISTRO,
      ARM64_DISTRO,
      X64_DISTRO,
    ]);
    const distro = await getRecommendedWineDistribution({
      channelClient: "napos",
      preferredWineTag: NVK_RUNTIME_ID,
    });
    expect(distro?.id).toBe(NVK_RUNTIME_ID);
    expect(recommendedUsesCrossarch(distro, "napos")).toBe(false);
    expect(
      await applyRecommendedSettings({
        channelClient: "hkrpgos",
        preferredWineTag: NVK_RUNTIME_ID,
      })
    ).toBe(NVK_RUNTIME_ID);
    expect(storage.get("wine_state")).toBe("update");
    expect(storage.get("wine_update_tag")).toBe(NVK_RUNTIME_ID);
    expect(storage.get("wine_update_url")).toBe("local://nvk-runtime");
    expect(storage.get("config_block_net")).toBe("true");
  });

  it("preserves a saved NVK selection in getRecommendedWineDistribution even when Wine 12 ARM64 is available", async () => {
    vi.mocked(getWineDistributions).mockResolvedValue([
      NVK_DISTRO,
      ARM64_DISTRO,
      X64_DISTRO,
    ]);
    storage.set("wine_tag", NVK_RUNTIME_ID);
    const distro = await getRecommendedWineDistribution({
      channelClient: "hk4eos",
    });
    expect(distro?.id).toBe(NVK_RUNTIME_ID);
    expect(recommendedUsesCrossarch(distro, "hk4eos")).toBe(false);
  });

  it("repairs a pending ordinary-Wine recommendation for a selected NVK profile", async () => {
    storage.set("wine_state", "update");
    storage.set("wine_tag", NVK_RUNTIME_ID);
    storage.set("wine_update_tag", RECOMMENDED_WINE_TAG);
    storage.set("wine_update_url", RECOMMENDED_WINE_URL);
    await applyRecommendedSettings({ channelClient: "hkrpgos" });
    expect(storage.get("wine_update_tag")).toBe(NVK_RUNTIME_ID);
    expect(storage.get("wine_update_url")).toBe("local://nvk-runtime");
  });

  it("preserves the ordinary-Wine recommendation when NVK is not selected", async () => {
    storage.set("wine_tag", "9.9-dxmt");
    expect(await applyRecommendedSettings({ channelClient: "hk4eos" })).toBe(
      RECOMMENDED_WINE_TAG
    );
    expect(storage.get("wine_update_tag")).toBe(RECOMMENDED_WINE_TAG);
    expect(storage.get("wine_update_url")).toBe(RECOMMENDED_WINE_URL);
    expect(storage.get("config_steam_patch")).toBe("true");
    expect(storage.get("config_use_crossarch")).toBe("false");
  });

  it("selects Wine 12 ARM64 and CrossArch on capable ARM64 systems when NVK is not selected", async () => {
    vi.mocked(getWineDistributions).mockResolvedValue([
      NVK_DISTRO,
      ARM64_DISTRO,
      X64_DISTRO,
    ]);
    storage.set("wine_tag", "9.9-dxmt");
    const distro = await getRecommendedWineDistribution({
      channelClient: "napos",
    });
    expect(distro?.id).toBe(RECOMMENDED_ARM64_WINE_TAG);
    expect(recommendedUsesCrossarch(distro, "napos")).toBe(true);
    expect(recommendedUsesCrossarch(distro, "hkrpgos")).toBe(false);

    expect(
      await applyRecommendedSettings({
        channelClient: "napos",
        wineDistro: distro,
        enableCrossarch: true,
      })
    ).toBe(RECOMMENDED_ARM64_WINE_TAG);
    expect(storage.get("config_use_crossarch")).toBe("true");
    expect(storage.get("config_use_d3d12")).toBe("false");

    storage.clear();
    storage.set("wine_tag", "9.9-dxmt");
    expect(
      await applyRecommendedSettings({
        channelClient: "hkrpgos",
        wineDistro: distro,
        enableCrossarch: false,
      })
    ).toBe(RECOMMENDED_ARM64_WINE_TAG);
    expect(storage.get("config_block_net")).toBe("false");
  });

  for (const channel of ["hygos", "hygcn"]) {
    it(`${channel}: the ordinary-Wine recommendation enables only the Steam helper`, async () => {
      storage.set("wine_tag", "9.9-dxmt");
      expect(await applyRecommendedSettings({ channelClient: channel })).toBe(
        RECOMMENDED_WINE_TAG
      );
      expect(storage.get("wine_update_tag")).toBe(RECOMMENDED_WINE_TAG);
      expect(storage.get("config_steam_patch")).toBe("true");
      expect(storage.has("config_timeout_fix")).toBe(false);
      expect(storage.has("config_block_net")).toBe(false);
    });
  }
});
