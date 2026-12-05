import { FormControl, FormLabel, Checkbox, Text } from "@hope-ui/solid";
import { createEffect, createSignal, Show } from "solid-js";
import { assertValueDefined, getKey, setKey } from "@utils";
import { Config, NOOP } from "@config/config-def";

declare module "@config/config-def" {
  interface Config {
    useNVKD3D11DLSS: boolean;
  }
}

const CONFIG_KEY = "config_use_dlss_d3d11_nvk";

// Petit Planet renders with Direct3D 11 and has no D3D12 renderer, so its DLSS
// switch is separate from the shared D3D12 one. It only applies to the NVK
// backend; the DXMT route enables DLSS through the NVIDIA extension instead.
export default async function ({
  config,
  nativeNVK,
}: {
  config: Partial<Config>;
  nativeNVK: boolean;
}) {
  try {
    config.useNVKD3D11DLSS = (await getKey(CONFIG_KEY)) == "true";
  } catch {
    config.useNVKD3D11DLSS = false; // default value
  }

  const [value, setValue] = createSignal(config.useNVKD3D11DLSS);

  async function onSave(apply: boolean) {
    assertValueDefined(config.useNVKD3D11DLSS);
    if (!apply) {
      setValue(config.useNVKD3D11DLSS);
      return NOOP;
    }
    if (config.useNVKD3D11DLSS == value()) return NOOP;
    config.useNVKD3D11DLSS = value();
    await setKey(CONFIG_KEY, config.useNVKD3D11DLSS ? "true" : "false");
    return NOOP;
  }

  createEffect(() => {
    value();
    onSave(true);
  });

  return [
    function UI() {
      return (
        <Show when={nativeNVK}>
          <FormControl id="nvkD3D11DLSS">
            <FormLabel>DLSS support (experimental)</FormLabel>
            <Checkbox
              checked={value()}
              size="md"
              onChange={() => setValue(x => !x)}
            >
              Enable NVIDIA NGX / NVAPI
            </Checkbox>
            <Text size="xs" color="$neutral10">
              Petit Planet renders with Direct3D 11 on this backend. DLSS SR
              runs through DXVK and DXVK-NVAPI and needs an RTX GPU and a driver
              provider with NGX/NVAPI (the driver's 3.2-nvk provider is the
              tested one). Select DLSS in the game's graphics settings. Known
              driver issue: a game that shuts NGX down before closing may crash
              on exit.
            </Text>
          </FormControl>
        </Show>
      );
    },
  ] as const;
}
