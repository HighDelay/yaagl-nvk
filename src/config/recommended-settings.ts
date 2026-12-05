import { getKeyOrDefault, setKey } from "../utils";
import { NVK_RUNTIME_ID } from "../wine/nvk-contract";

export const RECOMMENDED_WINE_TAG = "11.0-1-crossover-signed-experimental";
export const RECOMMENDED_WINE_URL =
  "https://github.com/yaagl/anime-game-wine/releases/download/wine-crossover-11.0-1-signed/wine-crossover-11.0-1-osx64-signed.tar.xz";

export async function applyRecommendedSettings(
  channelClient = String(import.meta.env["YAAGL_CHANNEL_CLIENT"]),
  preferredWineTag?: string
) {
  const currentWineState = await getKeyOrDefault("wine_state", "");
  const currentWineTag = await getKeyOrDefault("wine_tag", "");

  const native = (preferredWineTag ?? currentWineTag) === NVK_RUNTIME_ID;
  const recommendedTag = native ? NVK_RUNTIME_ID : RECOMMENDED_WINE_TAG;
  const recommendedUrl = native ? "local://nvk-runtime" : RECOMMENDED_WINE_URL;

  if (currentWineState !== "ready" || currentWineTag !== recommendedTag) {
    await setKey("wine_state", "update");
    await setKey("wine_update_tag", recommendedTag);
    await setKey("wine_update_url", recommendedUrl);
  }

  if (native) {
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

  if (channelClient.startsWith("hk4e") || channelClient.startsWith("nap")) {
    await setKey("config_steam_patch", "true");
    await setKey("config_timeout_fix", "true");
    await setKey("config_block_net", "false");
  }

  if (channelClient.startsWith("hyg")) {
    await setKey("config_steam_patch", "true");
  }

  if (channelClient.startsWith("hkrpg")) {
    await setKey("config_block_net", "true");
  }
  return recommendedTag;
}
