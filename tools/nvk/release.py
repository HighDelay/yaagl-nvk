#!/usr/bin/env python3
"""Build, verify and archive YAAGL-NVK Global and CN release packages."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import tarfile
import tempfile

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
REGION_LABELS = {"global": "Global", "cn": "CN"}
GAME_FOLDERS = {"zzz": "ZZZ", "gi": "GI", "hsr": "HSR", "pp": "PP"}
GAME_APPS = {
    "zzz": "YAAGL NVK - ZZZ.app",
    "gi": "YAAGL NVK - Genshin Impact.app",
    "hsr": "YAAGL NVK - Honkai Star Rail.app",
    "pp": "YAAGL NVK - Petit Planet.app",
}
GAME_CHANNELS = {"zzz": "nap", "gi": "hk4e", "hsr": "hkrpg", "pp": "hyg"}
FORBIDDEN_NAMES = {".DS_Store", "wineprefix", "wineprefix-nvk", "wine-nvk", "dxvk-nvk", "nvk-state", "runtime", "logs"}


def default_version() -> str:
    text = (HERE / "package.py").read_text()
    match = re.search(r'^DEFAULT_VERSION\s*=\s*"([^"]+)"', text, re.MULTILINE)
    if not match:
        raise SystemExit("Could not determine default version from tools/nvk/package.py")
    return match.group(1)


def sha256_file(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify_manifest(root: Path, expected_version: str, expected_kind: str) -> dict:
    manifest_path = root / "UPDATE-MANIFEST.json"
    if not manifest_path.is_file():
        raise SystemExit(f"Missing UPDATE-MANIFEST.json in {root}")
    manifest = json.loads(manifest_path.read_text())
    if manifest.get("schema_version") != 1 or manifest.get("kind") != expected_kind:
        raise SystemExit(f"Invalid manifest metadata in {manifest_path}")
    if manifest.get("version") != expected_version:
        raise SystemExit(
            f"Manifest version mismatch in {manifest_path}: expected {expected_version}, got {manifest.get('version')}"
        )
    for relative, meta in manifest["entries"].items():
        path = root / relative
        kind = meta["type"]
        if kind == "file":
            if not path.is_file() or path.is_symlink():
                raise SystemExit(f"Missing manifest file: {path}")
            actual = sha256_file(path)
            if actual != meta["sha256"]:
                raise SystemExit(f"Manifest checksum mismatch for {path}")
        elif kind == "directory":
            if not path.is_dir() or path.is_symlink():
                raise SystemExit(f"Missing manifest directory: {path}")
        elif kind == "symlink":
            if not path.is_symlink() or str(path.readlink()) != meta["target"]:
                raise SystemExit(f"Manifest symlink mismatch for {path}")
        else:
            raise SystemExit(f"Unsupported manifest entry type {kind!r} for {path}")
    return manifest


def verify_binary_x86_64(path: Path) -> None:
    subprocess.run(["/usr/bin/lipo", str(path), "-verify_arch", "x86_64"], check=True)


def verify_combined_dir(combined: Path, version: str, region: str, games: list[str]) -> None:
    combined_record = json.loads((combined / "COMBINED-BUILD.json").read_text())
    if combined_record.get("version") != version:
        raise SystemExit(f"COMBINED-BUILD.json version mismatch in {combined}")
    if combined_record.get("bundled_runtime") is not False:
        raise SystemExit(f"Unexpected bundled_runtime flag in {combined}")
    verify_manifest(combined, version, "combined")

    for game in games:
        folder = combined / GAME_FOLDERS[game]
        record = json.loads((folder / "LAUNCHER-BUILD.json").read_text())
        expected_channel = GAME_CHANNELS[game] + ("os" if region == "global" else "cn")
        if (
            record.get("version") != version
            or record.get("game") != game
            or record.get("region") != region
            or record.get("channel") != expected_channel
            or record.get("source_diff")
            or record.get("bundled_runtime") is not False
            or record.get("game_install_dir") is not None
        ):
            raise SystemExit(f"Invalid LAUNCHER-BUILD.json in {folder}")
        manifest = verify_manifest(folder, version, "game")
        expected_app_id = "com.highdelay.yaagl.nvk." + expected_channel
        if manifest.get("application_id") != expected_app_id:
            raise SystemExit(f"Application ID mismatch in {folder}: {manifest.get('application_id')}")

        app = folder / GAME_APPS[game]
        info = plistlib.loads((app / "Contents/Info.plist").read_bytes())
        if (
            info.get("CFBundleIdentifier") != expected_app_id
            or info.get("CFBundleVersion") != version
            or info.get("CFBundleShortVersionString") != version
            or info.get("LSMinimumSystemVersion") != "15.5"
        ):
            raise SystemExit(f"Unexpected Info.plist values in {app}")

        subprocess.run(["/usr/bin/codesign", "--verify", "--deep", "--strict", str(app)], check=True)
        verify_binary_x86_64(app / "Contents/MacOS/Yaagl")

        for helper in (
            folder / "launcher-data/sidecar/sophon/SophonCLI",
            folder / "launcher-data/sidecar/aria2/aria2c",
            folder / "launcher-data/sidecar/xdelta/xdelta3",
        ):
            subprocess.run(["/usr/bin/codesign", "--verify", "--strict", str(helper)], check=True)
            verify_binary_x86_64(helper)

    for item in combined.rglob("*"):
        parts = item.relative_to(combined).parts
        if any(part in FORBIDDEN_NAMES or part.startswith("._") for part in parts):
            raise SystemExit(f"Forbidden file or runtime state found in package: {item}")


def verify_archive(archive: Path, expected_root: str) -> None:
    prefix = expected_root + "/"
    entries = 0
    with tarfile.open(archive, "r:gz") as tf:
        for member in tf.getmembers():
            entries += 1
            name = member.name.lstrip("./")
            if name != expected_root and not name.startswith(prefix):
                raise SystemExit(f"Archive member outside {expected_root}/: {member.name}")
            parts = Path(name).parts
            if any(part in FORBIDDEN_NAMES or part.startswith("._") for part in parts):
                raise SystemExit(f"Forbidden archive entry: {member.name}")
    if entries == 0:
        raise SystemExit(f"Archive is empty: {archive}")


def create_archive(parent: Path, folder_name: str, archive: Path) -> None:
    env = {**os.environ, "COPYFILE_DISABLE": "1"}
    subprocess.run(
        ["/usr/bin/tar", "--no-xattrs", "--no-mac-metadata", "-czf", str(archive), "-C", str(parent), folder_name],
        env=env,
        check=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--version",
        default=default_version(),
        help="release version in x.y.z format (default: %(default)s)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        required=True,
        help="directory where release .tar.gz archives and SHA256SUMS will be written",
    )
    parser.add_argument(
        "--regions",
        nargs="+",
        choices=list(REGION_LABELS),
        default=["global", "cn"],
        help="regions to package (default: global cn)",
    )
    parser.add_argument(
        "--include-pp",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="include Petit Planet (PP/) in combined archives (default: true)",
    )
    parser.add_argument(
        "--work-dir",
        type=Path,
        help="optional staging directory (defaults to a fresh temporary directory)",
    )
    args = parser.parse_args()

    if not re.fullmatch(r"\d+\.\d+\.\d+", args.version):
        raise SystemExit("Version must use x.y.z format: " + args.version)

    games = ["zzz", "gi", "hsr"] + (["pp"] if args.include_pp else [])
    output = args.output.resolve()
    if output.exists() and any(output.iterdir()):
        raise SystemExit(f"Output directory must be empty or new: {output}")
    output.mkdir(parents=True, exist_ok=True)

    temp_ctx = None
    if args.work_dir:
        work = args.work_dir.resolve()
        if work.exists():
            raise SystemExit(f"Work directory already exists: {work}")
        work.mkdir(parents=True)
    else:
        temp_ctx = tempfile.TemporaryDirectory(prefix="yaagl-nvk-release-")
        work = Path(temp_ctx.name).resolve()

    archives: list[Path] = []
    try:
        for region in args.regions:
            region_stage = work / f"stage-{region}"
            game_dirs: dict[str, Path] = {}
            for game in games:
                dest = region_stage / f"YAAGL-NVK-{GAME_FOLDERS[game]}"
                subprocess.run(
                    [
                        sys.executable,
                        str(HERE / "package.py"),
                        "--game",
                        game,
                        "--region",
                        region,
                        "--version",
                        args.version,
                        "--output",
                        str(dest),
                    ],
                    cwd=REPO,
                    check=True,
                )
                game_dirs[game] = dest

            folder_name = f"YAAGL-NVK-{args.version}-{REGION_LABELS[region]}"
            combined = work / folder_name
            combine_cmd = [
                sys.executable,
                str(HERE / "combine.py"),
                "--zzz",
                str(game_dirs["zzz"]),
                "--gi",
                str(game_dirs["gi"]),
                "--hsr",
                str(game_dirs["hsr"]),
                "--output",
                str(combined),
            ]
            if "pp" in game_dirs:
                combine_cmd.extend(["--pp", str(game_dirs["pp"])])
            subprocess.run(combine_cmd, cwd=REPO, check=True)

            verify_combined_dir(combined, args.version, region, games)

            archive = output / f"{folder_name}.tar.gz"
            create_archive(work, folder_name, archive)
            verify_archive(archive, folder_name)
            archives.append(archive)

        sums_lines = [
            f"{sha256_file(archive)}  {archive.name}"
            for archive in sorted(archives, key=lambda path: path.name)
        ]
        sums_path = output / "SHA256SUMS"
        sums_path.write_text("\n".join(sums_lines) + "\n")
        subprocess.run(
            ["/usr/bin/shasum", "-a", "256", "-c", sums_path.name],
            cwd=output,
            check=True,
        )

        print(
            json.dumps(
                {
                    "version": args.version,
                    "output": str(output),
                    "archives": [a.name for a in sorted(archives, key=lambda p: p.name)],
                    "checksums": str(sums_path),
                },
                indent=2,
            )
        )
    finally:
        if temp_ctx is not None:
            temp_ctx.cleanup()


if __name__ == "__main__":
    main()
