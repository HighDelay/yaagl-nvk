import { getKeyOrDefault, setKey } from "../utils";
import { getWineDistributions, WineDistribution } from "../wine/distro";
import { NVK_RUNTIME_ID } from "../wine/nvk-contract";

export const RECOMMENDED_ARM64_WINE_TAG = "wine-12-0-rc3-arm64-v0-8-0-alpha-1";
export const RECOMMENDED_WINE_TAG = "11.0-1-crossover-signed-experimental";
export const RECOMMENDED_WINE_URL =
  "https://github.com/yaagl/anime-game-wine/releases/download/wine-crossover-11.0-1-signed/wine-crossover-11.0-1-osx64-signed.tar.xz";

export async function getRecommendedWineDistribution(options?: {
  channelClient?: string;
  preferredWineTag?: string;
}): Promise<WineDistribution | undefined> {
  const channelClient =
    options?.channelClient ?? String(import.meta.env["YAAGL_CHANNEL_CLIENT"]);
  const currentWineTag =
    options?.preferredWineTag ?? (await getKeyOrDefault("wine_tag", ""));
  const versions = await getWineDistributions();
  if (currentWineTag === NVK_RUNTIME_ID) {
    return versions.find(x => x.id === NVK_RUNTIME_ID);
  }
  const preferArm64Wine12 =
    channelClient.startsWith("hk4e") ||
    channelClient.startsWith("nap") ||
    channelClient.startsWith("hkrpg");
  return (
    (preferArm64Wine12
      ? versions.find(x => x.id === RECOMMENDED_ARM64_WINE_TAG)
      : undefined) ?? versions.find(x => x.id === RECOMMENDED_WINE_TAG)
  );
}

export function recommendedUsesCrossarch(
  wineDistro?: WineDistribution,
  channelClient = String(import.meta.env["YAAGL_CHANNEL_CLIENT"])
): boolean {
  return (
    wineDistro?.attributes.supportsCrossarch === true &&
    (channelClient.startsWith("hk4e") || channelClient.startsWith("nap"))
  );
}

export interface ApplyRecommendedSettingsOptions {
  channelClient?: string;
  preferredWineTag?: string;
  wineDistro?: WineDistribution;
  enableCrossarch?: boolean;
}

export async function applyRecommendedSettings(
  options?: ApplyRecommendedSettingsOptions
) {
  const channelClient =
    options?.channelClient ?? String(import.meta.env["YAAGL_CHANNEL_CLIENT"]);
  const currentWineState = await getKeyOrDefault("wine_state", "");
  const currentWineTag = await getKeyOrDefault("wine_tag", "");

  const preferredTag = options?.preferredWineTag ?? options?.wineDistro?.id;
  const native = (preferredTag ?? currentWineTag) === NVK_RUNTIME_ID;

  if (native) {
    const recommendedTag = NVK_RUNTIME_ID;
    const recommendedUrl = "local://nvk-runtime";
    if (currentWineState !== "ready" || currentWineTag !== recommendedTag) {
      await setKey("wine_state", "update");
      await setKey("wine_update_tag", recommendedTag);
      await setKey("wine_update_url", recommendedUrl);
    }
    // ZZZ and GI use their confirmed startup workarounds; Petit Planet uses
    // upstream's recommended Steam helper and has no timeout fix; HSR keeps
    // Jadeite. D3D12/DLSS choices are never changed here.
    const workarounds =
      channelClient.startsWith("nap") || channelClient.startsWith("hk4e");
    await setKey(
      "config_steam_patch",
      String(workarounds || channelClient.startsWith("hyg"))
    );
    await setKey("config_timeout_fix", String(workarounds));
    await setKey("config_block_net", String(channelClient.startsWith("hkrpg")));
    return recommendedTag;
  }

  const targetDistro =
    options?.wineDistro ??
    (await getRecommendedWineDistribution({
      channelClient,
      preferredWineTag: options?.preferredWineTag,
    }));
  const targetWineTag = targetDistro?.id ?? RECOMMENDED_WINE_TAG;
  const targetWineUrl = targetDistro?.remoteUrl ?? RECOMMENDED_WINE_URL;
  const isArm64Wine12 = targetWineTag === RECOMMENDED_ARM64_WINE_TAG;
  const enableCrossarch =
    options?.enableCrossarch === true &&
    recommendedUsesCrossarch(targetDistro, channelClient);

  if (currentWineState !== "ready" || currentWineTag !== targetWineTag) {
    await setKey("wine_state", "update");
    await setKey("wine_update_tag", targetWineTag);
    await setKey("wine_update_url", targetWineUrl);
  }

  await setKey("config_use_crossarch", enableCrossarch ? "true" : "false");
  await setKey("config_monitor_refresh_rate_custom", "false");
  await setKey("config_patch_off", "false");

  if (channelClient.startsWith("hk4e")) {
    await setKey("config_hk4e_enable_hdr", "false");
    await setKey("config_workaround3", "false");
    await setKey("config_steam_patch", "true");
    await setKey("config_block_net", "false");
    await setKey("config_resolution_custom", "false");
    await setKey("config_timeout_fix", "true");
  }

  if (channelClient.startsWith("nap")) {
    await setKey("config_resolution_custom", "false");
    await setKey("config_block_net", "false");
    await setKey("config_steam_patch", "true");
    await setKey("config_timeout_fix", "true");
    await setKey("config_use_d3d12", "false");
  }

  if (channelClient.startsWith("hyg")) {
    await setKey("config_steam_patch", "true");
  }

  if (channelClient.startsWith("hkrpg")) {
    await setKey("config_block_net", isArm64Wine12 ? "false" : "true");
  }
  return targetWineTag;
}
