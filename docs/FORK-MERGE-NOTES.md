# YAAGL NVK merge notes

Keep the fork's launcher/provider contract when merging upstream:

- NVK, DXVK and optional VKD3D/NGX come from the installed driver-owned
  `/Library/GPUBundles/nvmtl/wine` provider. Launcher archives contain no Wine,
  graphics runtime, prefix, game files or account data. Wine downloads during setup.
- Preserve `WINEMSYNC=1` for setup, configuration, registry helpers, games and
  wineserver operations, including non-NVK Wine profiles.
- Preserve the selected NVK profile when applying recommended settings.
  Steam Patch and Timeout fix default on for ZZZ/GI and off for HSR; Petit Planet
  defaults Steam Patch on and Timeout fix off. Saved explicit
  choices survive updates. HSR retains its Jadeite route and argument separator.
  HSR Launch Fix (`config_block_net`) defaults on for Global/CN, including first
  setup and recommended settings; explicit saved choices survive ordinary loading.
- D3D11 stays the default. ZZZ's D3D12 and DLSS controls remain independent,
  default-off choices; retain provider capability checks, separate rollback
  journals, private registry originals and HUD controls.
- Petit Planet (`hyg`) is Direct3D 11 only: no `supportsD3d12`, D3D12 argument
  or shared D3D12 control, and its Wine props always carry `useNVKD3D12: false`.
  Its DLSS is a separate default-off choice (`config_use_dlss_d3d11_nvk`,
  `useNVKD3D11DLSS`) that `setProps`, `prepareNVKGame` and `nvkEnvironment` honor
  only on the D3D11 route, using the driver's documented D3D11 launch
  (`d3d11,dxgi,nvapi64,nvngx,_nvngx` overrides, no D3D12 DLLs). ZZZ's D3D12-route
  DLSS keeps its own gating. The DXMT route keeps upstream's NVIDIA extension
  (`setNVExtension`, `DXMT_ENABLE_NVEXT`) and receives no NVK environment.
- Retain absolute launcher data-path handling and the Start command's
  `--yaagl-root` argument. Production restarts must forward that original folder
  to the app wrapper after the old process exits, including relocated apps and
  paths containing spaces or apostrophes.
- Keep upstream quit/restart cleanup and HSR manifest-based installation
  detection. Download-folder checks must use directory boundaries, including
  normalized paths, while allowing unrelated folders with similar names.
- Preserve the macOS update command in both combined and per-game packages.
  Its program manifest excludes Wine, prefixes, preferences and all other
  persistent data. Keep source identity/checksum verification, a shared update
  lock, verified staging/backups, automatic failure recovery and guarded rollback.
  Updating or rolling back must retain data modified since the last program update.
  Petit Planet (`PP/`) is an optional game folder: archives and installations
  from before it still update, and an update never creates its first-run settings.
- Preserve aria2 download recovery: retry a failed/removed task by clearing only
  that task's result, resume paused jobs, and follow active/queued jobs without
  adding duplicates. Completed downloads are reusable only while their output
  exists. Keep the original server error visible and avoid polling without a delay.

Build Global and CN archives containing ZZZ, GI and HSR (plus Petit Planet with
`combine.py --pp`) with `tools/nvk/`.
Record source identities and hashes for rebuilt/reused helpers. Keep public
manifests portable and raw local build logs outside the archives. Run unit,
TypeScript, lint, formatting and packaged-entry checks; validate signatures,
architectures, deployment targets, hashes and clean archive contents. Prepare a
draft release for review; application gameplay still needs separate confirmation.

## Upstream Petit Planet and ARM64 merge

Git reported conflicts in three files, but three more behaviors needed manual repair.
Check them on future merges:

- Upstream's `getWineAvailability()` filters distributions by architecture and macOS
  version. The NVK entry lives there; a separate list is bypassed by `checkWine()`.
- Upstream's Petit Planet launcher sets `WINEESYNC`/`WINEMSYNC` itself. Leave the sync
  mode to the Wine factory (`WINE_SYNC_ENV`) so every command shares `WINEMSYNC=1`.
- Upstream's inline `hyg` settings (Steam helper on) are dropped when the conflicted
  `applyRecommendedSettings` is resolved toward the fork. They now live in
  `src/config/recommended-settings.ts` with tests.

## Upstream Wine 12 ARM64, CrossArch, live settings and Sophon merge

Check these interactions on future merges:

- Upstream's `getRecommendedWineDistribution()` prefers Wine 12 ARM64 and
  `recommendedUsesCrossarch()` triggers the Apple CrossArchitecture license flow.
  Both live in `src/config/recommended-settings.ts` and must preserve an active
  or preferred `driver-nvk-wine-11.0-1` profile so NVK never switches runtimes
  or prompts for Apple CrossArchitecture.
- `Wine.setProps` accepts optional `useCrossarch` and writes `Wow64\amd64` only
  when `distro.attributes.supportsCrossarch` is true (never on NVK).
- `openCmdWindow` accepts `useActiveSyncEnv` from live Settings while keeping
  `WINEMSYNC=1` from `WINE_SYNC_ENV`.
- Upstream `src/config/index.tsx` wraps the Settings modal body in a `VStack`
  for the running-game banner; keep `<DH />` (DXVK / NVK HUD) inside the
  General tab for `dxvk-nvk` rather than letting git misplace it near Game tab.
