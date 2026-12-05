#!/usr/bin/env python3
"""Combine fresh ZZZ/GI/HSR (and optionally Petit Planet) launcher builds without bundling any runtime."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
from update_manifest import write_manifest

parser = argparse.ArgumentParser(description=__doc__)
for name in ("zzz", "gi", "hsr", "output"):
    parser.add_argument("--" + name, type=Path, required=True)
parser.add_argument("--pp", type=Path, help="optional Petit Planet build; leave it out for the original three-game package")
args = parser.parse_args()
repo = Path(__file__).resolve().parents[2]
output = args.output.absolute()
if output.exists() or output.is_symlink():
    raise SystemExit("Use a new output directory")
sources = {game: getattr(args, game.lower()).resolve(strict=True) for game in ("ZZZ", "GI", "HSR")}
if args.pp:
    sources["PP"] = args.pp.resolve(strict=True)
records = {}
for game, source in sources.items():
    if source == output.resolve() or source in output.resolve().parents:
        raise SystemExit("Output must be outside the source packages")
    record = json.loads((source / "LAUNCHER-BUILD.json").read_text())
    if record["game"] != game.lower() or record["source_diff"]:
        raise SystemExit("Use clean, matching game builds")
    if any((source / "launcher-data" / name).exists() for name in ("wineprefix-nvk", "nvk-state", "logs")):
        raise SystemExit("Use fresh builds without game prefixes or launcher/account state")
    if record["game_install_dir"] is not None:
        raise SystemExit("Release builds must let the recipient choose their game directory")
    for name, expected in record["files"].items():
        with (source / name).open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
                raise SystemExit("Changed launcher artifact: " + name)
    if any(record.get(name) for name in ("bundled_runtime", "bundled_wine", "bundled_dxvk")) or any((source / name).exists() for name in ("runtime", "wine-nvk", "dxvk-nvk")):
        raise SystemExit("Release archives must contain launchers only; use the installed driver runtime")
    records[game] = record

if (len({record["version"] for record in records.values()}) != 1
    or len({record["yaagl_revision"] for record in records.values()}) != 1
    or len({record["region"] for record in records.values()}) != 1):
    raise SystemExit("Use game builds from the same version, region and source revision")
output.mkdir(parents=True)
for game, source in sources.items():
    shutil.copytree(source, output / game, symlinks=True)
shutil.copyfile(repo / "LICENSE", output / "YAAGL-LICENSE.txt")
shutil.copyfile(repo / "docs/NVK.md", output / "GUIDE.md")
shutil.copyfile(repo / "tools/nvk/update-launcher.sh", output / "Update YAAGL NVK.command")
(output / "Update YAAGL NVK.command").chmod(0o755)
shutil.copyfile(repo / "tools/nvk/update-launcher.js", output / "update-launcher.js")
region = next(iter(records.values()))["region"]
folders = list(sources)
titles = [{"PP": "Petit Planet"}.get(game, game) for game in folders]
petit = "PP" in sources
(output / "README.md").write_text("""# YAAGL NVK — @TITLES@

Extract this entire folder. Open @FOLDERS@ and use its Start YAAGL NVK.command.
Each launcher keeps its own prefix, settings, logs and caches. Choose your game installation directory
on first use; these builds contain no game files or account state.

To update an existing installation, quit its launchers and games, extract this
new archive into a separate folder, and run Update YAAGL NVK.command from here.
Choose the existing combined folder to update @UPDATED@, or one game folder
to update only that game. The command replaces program files while preserving
Wine installations, prefixes, settings, accounts and caches. It verifies the
incoming files and saves a rollback backup beside the existing installation.
Use the Rollback YAAGL NVK.command in that backup to restore the old program files.
Keep the existing installation folder when updating; Finder's whole-folder
Replace can discard its launcher-data and Wine prefixes.
@ADDED@
Install HighDelay's matching NVIDIA driver first. The NVK backend requires
/Library/GPUBundles/nvmtl/wine, including its matched DXVK pair. The launcher
downloads and prepares the pinned Wine 11.0-1 build on first setup. This archive
contains no Wine, NVK or DXVK runtime, and there is no bundled renderer fallback.
Select Settings → Wine → NVIDIA NVK + DXVK (local, experimental).
Wine helpers and games use WINEMSYNC=1. Steam Patch and Timeout fix default
on for ZZZ/GI and off for HSR.@PETIT_DEFAULTS@ Apply Recommended Settings to update older
GI preferences while keeping the NVK profile. HSR Launch Fix (block hosts)
defaults on; saved choices are retained. Apply Recommended Settings to enable
it in an existing HSR profile.

ZZZ and HSR Global gameplay are confirmed on RTX 2060 SUPER / Tahoe 26.7.1.
ZZZ D3D12 and DLSS SR are also user-confirmed; they require the 2.6.4 Wine/NVK
driver provider or newer. GI in-world rendering is user-confirmed on RTX 4060
Laptop with Steam Patch and Timeout fix enabled. @PETIT_STATUS@Frame generation, ray tracing,
CN gameplay and sustained sessions remain unqualified. These are global
builds. See GUIDE.md for setup, runtime checks, rollback and validation limits.
Driver dependency licenses and source records are in its Wine/NVK runtime.
Wine's download identity and installed hashes are recorded in wine-nvk/nvk-wine.json
inside each launcher's data folder after setup. No games are included.
""".replace("These are global\nbuilds.", "These are " + ("CN" if region == "cn" else "global") + "\nbuilds.")
    .replace("@TITLES@", ", ".join(titles[:-1]) + " and " + titles[-1])
    .replace("@FOLDERS@", ", ".join(folders[:-1]) + " or " + folders[-1] + (" (PP is Petit Planet)" if petit else ""))
    .replace("@UPDATED@", "all three games" if not petit else "every game it contains")
    .replace("@ADDED@", """
A game folder that is new in this archive (PP, Petit Planet) is not created by an
update. Copy that folder from the archive into your existing installation to add
it; the update then keeps it current with the others.
""" if petit else "")
    .replace("@PETIT_DEFAULTS@", " Petit Planet defaults Steam Patch on and Timeout fix off." if petit else "")
    .replace("@PETIT_STATUS@", "Petit Planet is Direct3D 11 only, with an optional experimental DLSS setting\n(NVIDIA NGX / NVAPI) that follows the driver's D3D11 DLSS setup. That path passed the\ndriver's probe, but no D3D11 game, Petit Planet included, has been tested, and a game\nthat shuts NGX down before closing may crash on exit. " if petit else ""))
record = {"version": next(iter(records.values()))["version"],
          "packaging_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip(),
          "installed_provider": "/Library/GPUBundles/nvmtl/wine", "bundled_runtime": False, "games": records}
(output / "COMBINED-BUILD.json").write_text(json.dumps(record, indent=2) + "\n")
write_manifest(output)
print(json.dumps({"root": str(output), "bundled_runtime": False, "games": list(records)}, indent=2))
