# YAAGL NVK

Native NVIDIA Vulkan for **Zenless Zone Zero, Genshin Impact, Honkai: Star Rail and Petit Planet**,
including global/CN launch configurations, with [HighDelay's NVIDIA driver](https://github.com/HighDelay/nvidia-macos-driver).

```text
D3D11 game → DXVK → Wine Vulkan bridge → native NVK → NVIDIA GPU
```

Game rendering bypasses MoltenVK and NVMTL shader conversion. Wine, DXVK's
D3D11/SPIR-V conversion and NVK compilation remain. The installed driver handles
GPU-copy presentation into macOS Metal drawables. Fewer layers do not establish
a measured FPS gain.

## Install

Requires Intel macOS **15.5+ / Tahoe**, a supported NVIDIA GPU and this fork's
matching driver **with the Wine/NVK runtime installed**.

1. Install the [driver package](https://github.com/HighDelay/nvidia-macos-driver/releases) and reboot.
2. Extract the YAAGL NVK archive. In the combined build, open `ZZZ/`, `GI/`, `HSR/` or `PP/` (Petit Planet).
3. Open **Start YAAGL NVK.command** inside that game's folder. Keep the app and
   `launcher-data` together. The Start command passes the original location when
   macOS runs a downloaded app from a temporary, read-only location. If macOS
   blocks the command, allow that downloaded command in **System Settings →
   Privacy & Security → Open Anyway**, then open it again. Select **Settings →
   Wine → NVIDIA NVK + DXVK (local, experimental)**.
4. Setup verifies the installed driver runtime, downloads the pinned compatible
   Wine **11.0-1** archive, verifies its SHA-256 and prepares a private `wine-nvk`
   installation. It initializes its separate `wineprefix-nvk` and installs the
   driver's matched DXVK pair with original-file backups.
5. Choose/install the game directory and launch. D3D11, descriptor sets and the
   FPS/frame-time/device overlay are selected automatically. Use SDR and leave
   ReShade off for this backend.
6. **Steam Patch** and **Timeout fix** default on for **GI and ZZZ**, including
   **Apply Recommended Settings**. Existing saved choices are preserved; apply
   recommended settings to enable both in an older GI profile. Keep both off for
   the verified **HSR** configuration. **Petit Planet** defaults Steam Patch on
   and Timeout fix off.

**HSR Launch Fix (block hosts)** defaults on for both Global and CN, including
custom first setup and Apply Recommended Settings. It temporarily blocks the
game's startup host and can request administrator authentication. Existing saved
choices are retained; apply recommended settings to enable it in an older profile.
HSR's Steam Patch and Timeout fix remain off by default.

## Update an existing launcher

1. Quit the installed launchers and their games. Extract the new archive into a
   separate folder.
2. Run **Update YAAGL NVK.command** from the new archive and choose your existing
   YAAGL NVK folder. Select the combined folder to update every game in it, or a
   game folder to update only that game. Global and CN installations stay separate.
3. Open the existing installation's Start command after the update finishes.

The updater replaces the app, frontend, helper tools and setup documents. It keeps
the existing Wine installations, `wineprefix-nvk`, other prefixes, `.storage`
preferences, game location, account state, download progress, logs and shader
caches in place. Saved HSR Launch Fix choices are preserved. No migration or
second Wine download is required for an already configured installation.

Petit Planet joined after the first combined packages. An installation without a
`PP/` folder is updated as before, and the command reports that Petit Planet was
not added: an update never creates a game's first-run settings, so copy the `PP/`
folder from the new archive into your installation to add it. Later updates then
keep it current. An older archive without `PP/` leaves an installed Petit Planet
unchanged.

The command uses macOS's built-in tools. It verifies the incoming program files,
checks the game/region, refuses a running launcher or a downgrade, and stages a
verified backup before installing. An identical repeat update changes nothing.
Failed installs restore the previous program files automatically.

Backups are under `.yaagl-update-backups` in the existing installation. Run
**Rollback YAAGL NVK.command** inside the chosen backup to restore the previous
launcher program files. Prefixes and settings changed since the update are kept.
Rollback refuses changed program files or a damaged backup. An interrupted update
also leaves its recovery command there.

Use this command when updating the combined package: Finder's **Replace** for
the entire installation folder can remove `launcher-data` and its prefixes.
Replacing only the `.app` leaves the external frontend/helpers at their previous
version. The updater replaces those program files together.

For a preview, run this from the newly extracted folder:

```sh
./Update\ YAAGL\ NVK.command --target /absolute/existing-folder --dry-run
```

**The launcher archive contains no Wine or graphics runtime.** Both NVK and the
patched x64 `d3d11.dll` / `dxgi.dll` come from **`/Library/GPUBundles/nvmtl/wine`**.
There is no bundled provider fallback or separate DXVK download. To update DXVK,
update both DLLs in the driver runtime and regenerate its manifest/checksums;
YAAGL uses that installed pair. Close the game and restore the old DLL setup
before selecting a different pair.

Wine is downloaded directly from YAAGL's `wine-crossover-11.0-1-signed` release,
SHA-256 `89fa7e90fb626523a90d5867a03c6be785d017176739c6320a3b86c7838c3a35`.
Setup applies the launcher's existing Wine INF certificate fragment and re-signs
only the two private Wine loaders with `com.apple.security.get-task-allow`, as
required by the tested Tahoe task-port exchange. Installed files/hashes and the
vendor archive identity are recorded in `launcher-data/wine-nvk/nvk-wine.json`.
No ordinary Wine tree, CrossOver installation, macOS certificates, hosts file or
boot arguments change. The vendor release does not identify its exact CrossOver
patch revision; the launcher does not redistribute that binary archive.

The confirmed D3D11 launch configurations are:

| Game | Steam Patch | Timeout fix | Confirmed hardware |
| --- | --- | --- | --- |
| ZZZ Global | On | On | RTX 2060 SUPER / Tahoe 26.7.1 |
| HSR Global | Off | Off | RTX 2060 SUPER / Tahoe 26.7.1 |
| GI | On | On | RTX 4060 Laptop GPU |
| Petit Planet | On | Off | Author-confirmed (boot and DLSS) |

The ZZZ and GI packages enable both options; HSR defaults to off, and Petit
Planet enables only Steam Patch (it has no timeout fix).
HSR uses its ordinary Jadeite route, with the required `--`
separator before game arguments. An explicitly enabled Steam route also installs
its helpers. **Apply Recommended Settings** preserves an already selected NVK
profile and uses these game-specific defaults. Existing users can apply
those settings without replacing their NVK prefix.

ZZZ and HSR Global gameplay are confirmed on RTX 2060 SUPER / Tahoe 26.7.1,
including world rendering, characters and UI. HSR 4.6.0 was confirmed after this
startup repair, with Steam Patch and the timeout fix off. The supplied screenshots
show about 60 FPS; they are not a controlled performance comparison.
On 2026-10-31, the user also confirmed GI startup and in-world rendering with
both options enabled. The photo shows native NVK/Mesa 26.3.0-devel on RTX 4060
Laptop with characters, scenery and UI. OS/Wine versions were not supplied.
**CN gameplay remains unqualified.**

## Wine MSync

All launchers set **`WINEMSYNC=1`** for Wine's Mach-based synchronization,
including prefix initialization, configuration, registry setup/rollback helpers,
games and wineserver commands. This replaces the old `WINEESYNC` launch setting,
which the pinned macOS Wine 11.0-1 build does not implement. Using the same mode
from the first Wine helper avoids starting a mismatched wineserver session.
No Start-command environment override is needed.

On RTX 2060 SUPER / Tahoe 26.7.1 / Wine 11.0-1, the user reported ZZZ D3D11/DXVK
at **1080p High improving from 41–50 to 60–74 FPS** after enabling MSync and
restarting the session. Logs and process samples confirmed MSync was active.
This is a user-reported comparison, not an automated benchmark or a guaranteed
gain in other games. CN gameplay and commercial CrossOver remain unqualified.

Close the game's Wine processes before changing synchronization modes; stop
only that launcher's private prefix. MSync must be supported by the selected
Wine build. [Standalone Wine and CrossOver setup](https://github.com/HighDelay/nvidia-macos-driver-nvk/blob/main/nvk/wine-macos/INSTALL.md#wine-msync)
documents the equivalent scoped configuration outside YAAGL.

## Rendering settings and logs

### ZZZ D3D12 and optional DLSS

**Settings → Game → DirectX 12 (vkd3d-proton)** is an explicit, default-off
choice for ZZZ, saved separately from D3DMetal. It requests `-use-d3d12` without
`-force-d3d11`. Turning it off returns to D3D11. HSR/GI keep their D3D11 routes.
The installed driver must contain the matched vkd3d-proton 3.1 `d3d12.dll` and
`d3d12core.dll`; DXGI still comes from the existing DXVK pair.

**DLSS support (experimental)** is a separate, default-off checkbox in the same
panel. It requires D3D12 and a provider containing the pinned NVIDIA Wine NGX
pair and DXVK-NVAPI. The driver's helper installs those DLLs with backups and
registers NGX in this launcher's private prefix using its matching Wine loader.
Then select DLSS Quality/Performance inside the game. Disabling this launcher
option restores only NGX/NVAPI and its original registry value before the next
launch, preserving D3D12/DXVK. Turn off DLSS in the game before doing so.

DLSSG is not forced on or blocked: the game/library keeps its normal hardware
checks. DLSS SR is user-confirmed on RTX 2060 SUPER; frame generation, ray
tracing and other GPUs remain unqualified. ZZZ's Steam Patch and timeout fix
remain enabled. Use the supplied Start command and normal Launch button; direct
Wine shortcuts missed the full preparation flow and crashed during diagnosis.

The D3D12 path is `D3D12 → vkd3d-proton → Wine Vulkan → native NVK → NVIDIA GPU`.
ZZZ D3D12 scenery, characters, UI and DLSS Quality/HUD were user-confirmed on
RTX 2060 SUPER / Tahoe 26.7.1. Native tests cover DXIL shaders, readback, fences,
120 presentations and resize; DLSS evaluated three frames with 4,680 checked
colour values and zero mismatches. These are correctness checks, not FPS gains.

**Driver dependency:** D3D12/NGX require the 2.6.4 Wine/NVK provider or newer.
This launcher still supports older providers' existing D3D11 path, and refuses
requested new features with an update message before modifying prefix DLLs.
It does not download a separate vkd3d/NGX runtime.
For isolated testing, `YAAGL_NVK_RUNTIME_ROOT=/absolute/provider` selects a
validated provider; normal launches use `/Library/GPUBundles/nvmtl/wine`.

### Petit Planet: Direct3D 11 and optional DLSS

Petit Planet renders with Direct3D 11 only, so it has no D3D12 control: its NVK
launch always passes `-force-d3d11`, even if an old D3D12 preference was saved.
The DXMT/Metal route keeps upstream's behavior, including its NVIDIA extension
for DLSS, and receives no NVK environment.

**Settings → Game → DLSS support** appears for the NVK backend and
defaults off. It is a separate saved choice (`config_use_dlss_d3d11_nvk`) from
ZZZ's D3D12-route DLSS and follows the driver's documented D3D11 setup: the
helper's `install-dlss` adds the pinned NVIDIA Wine NGX pair and DXVK-NVAPI to
the DXVK pair with backups, and the launch sets `DXVK_ENABLE_NVAPI=1`,
`WINE_NVK_EXPERIMENTAL=dlss` and native overrides for
`d3d11,dxgi,nvapi64,nvngx,_nvngx`, with no D3D12 DLLs. The game keeps its own
`nvngx_dlss.dll`, and still renders through DXVK, so the DXVK overlay remains its
HUD. Select DLSS in the game's graphics settings. Disabling the launcher option
restores only NGX/NVAPI and the original registry value before the next launch;
turn off DLSS in the game before doing so.

It needs an RTX GPU and a provider containing NGX/NVAPI; older providers get an
update message before the prefix is touched. **Status, from the driver's notes:**
DLSS SR passed the driver's bounded D3D11 probe (three 320×180 → 640×360 frames,
4,680 colour values) on RTX 2060 SUPER / Tahoe 26.7.3 with the 3.2-nvk provider.
The author then confirmed Petit Planet booting and DLSS working. The driver
notes one **known issue**: a game that shuts NGX down before closing may crash
on exit.

### HUD

Settings → General → **DXVK / NVK HUD** toggles the overlay for this backend
in normal settings and custom first setup. It defaults on and takes effect on
the next game launch. D3D11 uses the existing DXVK device/FPS/frame-time HUD;
D3D12 uses a native presentation FPS/ms box. It includes application stalls,
not just GPU time. The small cached bitmap is copied by the GPU, with a CPU
upload refreshed up to four times per second and no game-frame CPU readback.

When disabled, both `DXVK_HUD` and Wine-forwarded `WINE_NVK_HUD` are cleared.
Host `DXVK_HUD`/`NVK_HUD` values can customize the enabled path. Other Wine
backends keep their existing Metal HUD control.

### D3D11 settings

`dxvk.enableDescriptorBuffer = False` remains the default: descriptor buffers lost
ZZZ characters and HUD text; descriptor sets restored both. DXVK logs should say
`Binding model: Legacy`. FPS/device/frame-time HUD defaults to 1.25× scale.
Host `DXVK_CONFIG` values remain available for diagnostics. Other Wine backends
keep their existing Metal HUD control.

Each launcher has separate data, prefix, caches and logs. Every game run records
`runtime.json` and DXVK logs beside its normal log in a `.nvk` folder. D3D12
also records `vkd3d.log`, and `runtime.json` identifies the selected API and
vkd3d version. Caches remain in the launcher's private `nvk-state`. The record
identifies the installed provider and private Wine paths separately. Library logs
must identify the installed `libnvk_wine.dylib` and `libnvk_renderer.dylib`.
The runtime's `libMoltenVK.dylib` is an alias to its NVK frontend, not MoltenVK.
DXVK may emulate an AMD PCI vendor to a D3D11 app; check the underlying Vulkan
NVK/NVIDIA device rather than that emulated vendor alone.

## Restore

Quit the game and its Wine processes. From a game launcher's folder:

```sh
env WINEMSYNC=1 /Library/GPUBundles/nvmtl/wine/bin/nvk-runtime restore \
  /Library/GPUBundles/nvmtl/wine "$(pwd)/launcher-data/wineprefix-nvk" \
  "$(pwd)/launcher-data/wine-nvk/bin/wine"
```

The helper preflights all original DLL groups and the NGX registry value before
restoring them. The Wine argument is required when DLSS was installed; it may
be omitted on older D3D11-only helpers. It refuses
unexpected modified DLLs/backups. The journal remains restorable after updating
the runtime. A byte-identical DLL pair may adopt a new runtime identity without
losing originals. Selecting another Wine distribution uses its ordinary prefix.

## Build

Configure dependencies, Neutralino and Sophon using YAAGL's build tooling. Use
Node 22+, pnpm 9 with the frozen lockfile, Python 3.12+ and Xcode command line tools.
The NVK launcher targets Intel; `./build-sophon.sh --arch x86_64` builds its helper
on a Command Line Tools host. Calling that script without arguments retains
upstream's universal build, which needs full Xcode. Additional explicit Swift
build arguments can select job counts and private cache/output locations.
Build each frontend sequentially because
Vite shares `dist/`. Fresh package folders are required; omit `--game-dir` for a
release so recipients choose their own game location.

```sh
python3 tools/nvk/package.py --game zzz --region global --output /absolute/new/YAAGL-NVK-ZZZ
python3 tools/nvk/package.py --game gi --region global --output /absolute/new/YAAGL-NVK-GI
python3 tools/nvk/package.py --game hsr --region global --output /absolute/new/YAAGL-NVK-HSR
python3 tools/nvk/package.py --game pp --region global --output /absolute/new/YAAGL-NVK-PP
python3 tools/nvk/combine.py \
  --zzz /absolute/new/YAAGL-NVK-ZZZ --gi /absolute/new/YAAGL-NVK-GI \
  --hsr /absolute/new/YAAGL-NVK-HSR --pp /absolute/new/YAAGL-NVK-PP \
  --output /absolute/new/YAAGL-NVK-0.3.0-Global
```

To build, verify and archive both `YAAGL-NVK-x.x.x-Global.tar.gz`,
`YAAGL-NVK-x.x.x-CN.tar.gz` and `SHA256SUMS` in one step (including manifest
hashes, ad-hoc code signatures, `x86_64` architecture checks and clean archive
content checks):

```sh
python3 tools/nvk/release.py --version 0.3.1 --output /absolute/new/release-assets
```

In GitHub Actions, **Release YAAGL NVK** (`.github/workflows/build-ontag.yaml`)
runs automatically on `v<x.x.x>-nvk` tags or manually via `workflow_dispatch`
with a `version` input, producing both Global and CN archives plus `SHA256SUMS`
as workflow artifacts and a draft GitHub Release for review.

Add `--pp /absolute/new/YAAGL-NVK-PP` to the combiner to include Petit Planet;
without it the archive stays the original three-game package.
Use `--region cn` for CN builds, or pass `--version x.y.z` to `package.py`.
The combiner verifies fresh launcher file hashes
and excludes runtime, prefix and account state. Upstream self-updates remain
disabled until this fork has its own update channel. Do not release used launcher
folders or raw launcher console logs, which can include local RPC credentials.

## Validation

Backend tests cover all four games, provider validation, private prefixes,
native DLL overrides and the existing DXMT/Steam/Jadeite routes. TypeScript and
all three frontend builds are checked. Path tests cover absolute/relative data
locations, repeat resolution and file writes. Packaged-entry tests cover normal
and relocated app paths, including folder names with spaces. Native/Windows Vulkan GPU readbacks and
D3D11 presentation/depth/blend/shared-texture fallback probes pass on RTX 2060
SUPER / Tahoe. The optional `nvk-wine-setup.spec.ts` smoke test uses the pinned
cached vendor archive, real extraction/codesign/hash checks and a private folder;
it checks repeat setup, tamper detection and preservation of ordinary Wine.
Set `YAAGL_TEST_WINE_ARCHIVE` and a fresh `YAAGL_TEST_WINE_WORK` to run it.

Petit Planet's D3D11 and DLSS wiring is covered by launch, Wine-environment,
provider-preparation and updater tests that use mocked providers. The author
confirmed Petit Planet booting and DLSS on real hardware.

These checks do not replace sustained gameplay, video/scene-transition and repeat
launch testing. GI in-world rendering is user-confirmed as described above;
CN gameplay, an automated performance comparison and commercial CrossOver
qualification have not been done.
