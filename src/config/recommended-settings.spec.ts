import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../utils", () => ({
  getKeyOrDefault: vi.fn(),
  setKey: vi.fn(),
}));

import { getKeyOrDefault, setKey } from "../utils";
import { NVK_RUNTIME_ID } from "../wine/nvk-contract";
import {
  applyRecommendedSettings,
  RECOMMENDED_WINE_TAG,
  RECOMMENDED_WINE_URL,
} from "./recommended-settings";

const storage = new Map<string, string>();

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
      expect(await applyRecommendedSettings(channel)).toBe(NVK_RUNTIME_ID);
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
      await applyRecommendedSettings(channel);
      expect(storage.get("config_use_d3d12_nvk")).toBe("true");
      expect(storage.get("config_use_dlss_nvk")).toBe("true");
      expect(storage.get("config_use_dlss_d3d11_nvk")).toBe("true");
      expect(
        vi.mocked(setKey).mock.calls.some(([key]) => /d3d12|dlss/.test(key))
      ).toBe(false);
    });
  }

  it("keeps NVK selected for recommended first setup", async () => {
    expect(await applyRecommendedSettings("hkrpgos", NVK_RUNTIME_ID)).toBe(
      NVK_RUNTIME_ID
    );
    expect(storage.get("wine_state")).toBe("update");
    expect(storage.get("wine_update_tag")).toBe(NVK_RUNTIME_ID);
    expect(storage.get("wine_update_url")).toBe("local://nvk-runtime");
    expect(storage.get("config_block_net")).toBe("true");
  });

  it("repairs a pending ordinary-Wine recommendation for a selected NVK profile", async () => {
    storage.set("wine_state", "update");
    storage.set("wine_tag", NVK_RUNTIME_ID);
    storage.set("wine_update_tag", RECOMMENDED_WINE_TAG);
    storage.set("wine_update_url", RECOMMENDED_WINE_URL);
    await applyRecommendedSettings("hkrpgos");
    expect(storage.get("wine_update_tag")).toBe(NVK_RUNTIME_ID);
    expect(storage.get("wine_update_url")).toBe("local://nvk-runtime");
  });

  it("preserves the ordinary-Wine recommendation when NVK is not selected", async () => {
    storage.set("wine_tag", "9.9-dxmt");
    expect(await applyRecommendedSettings("hk4eos")).toBe(RECOMMENDED_WINE_TAG);
    expect(storage.get("wine_update_tag")).toBe(RECOMMENDED_WINE_TAG);
    expect(storage.get("wine_update_url")).toBe(RECOMMENDED_WINE_URL);
    expect(storage.get("config_steam_patch")).toBe("true");
  });

  for (const channel of ["hygos", "hygcn"]) {
    it(`${channel}: the ordinary-Wine recommendation enables only the Steam helper`, async () => {
      storage.set("wine_tag", "9.9-dxmt");
      expect(await applyRecommendedSettings(channel)).toBe(
        RECOMMENDED_WINE_TAG
      );
      expect(storage.get("wine_update_tag")).toBe(RECOMMENDED_WINE_TAG);
      expect(storage.get("config_steam_patch")).toBe("true");
      expect(storage.has("config_timeout_fix")).toBe(false);
      expect(storage.has("config_block_net")).toBe(false);
    });
  }
});
