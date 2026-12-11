#!/usr/bin/env python3
"""Build the ARM GWD bundle from its checked x86 app and Electron ARM runtime.

The GWD app is JavaScript and static assets. Every native file is replaced by
Electron's matching ARM64 release, then checked before packaging.
"""

import hashlib
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "dist-release"
X86 = RELEASE / "umbra-gwd-0.4.0-x86_64-linux.tar.zst"
ARM = RELEASE / "umbra-gwd-0.4.0-aarch64-linux.tar.zst"
ELECTRON_VERSION = "45.4.1"
ELECTRON_SHA256 = "3da04c450fa682e3b80961e92a918a1c2a1a10796527a7e63dec7b8e466b6334"
ZIP_NAME = f"electron-v{ELECTRON_VERSION}-linux-arm64.zip"


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def main():
    if not X86.is_file():
        raise SystemExit(f"Build the x86 GWD archive first: {X86}")
    with tempfile.TemporaryDirectory(prefix="umbra-gwd-arm-") as temp:
        temp = Path(temp)
        if len(sys.argv) > 1:
            archive = Path(sys.argv[1]).resolve()
        else:
            run("gh", "release", "download", f"v{ELECTRON_VERSION}", "--repo", "electron/electron",
                "--pattern", ZIP_NAME, "--dir", str(temp))
            archive = temp / ZIP_NAME
        if hashlib.sha256(archive.read_bytes()).hexdigest() != ELECTRON_SHA256:
            raise SystemExit("Electron ARM archive failed its pinned SHA-256 check")
        stage = temp / "stage"
        stage.mkdir()
        with X86.open("rb") as source:
            decompressor = subprocess.Popen(["zstd", "-dc"], stdin=source, stdout=subprocess.PIPE)
            with tarfile.open(fileobj=decompressor.stdout, mode="r|") as tar:
                for member in tar:
                    path = Path(member.name)
                    if path.is_absolute() or ".." in path.parts or member.issym() or member.islnk():
                        raise SystemExit(f"Unsafe GWD archive member: {member.name}")
                    tar.extract(member, stage, filter="data")
            if decompressor.wait() != 0:
                raise SystemExit("GWD x86 archive failed decompression")
        runtime = stage / "lib/umbra-gwd/electron-runtime"
        for path in runtime.rglob("*"):
            path.chmod(path.stat().st_mode | 0o200)
        shutil.rmtree(runtime)
        runtime.mkdir()
        with zipfile.ZipFile(archive) as source:
            for member in source.infolist():
                path = Path(member.filename)
                if path.is_absolute() or ".." in path.parts:
                    raise SystemExit(f"Unsafe Electron member: {member.filename}")
                target = runtime / path
                if member.is_dir():
                    target.mkdir(parents=True, exist_ok=True)
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                with source.open(member) as incoming, target.open("wb") as outgoing:
                    shutil.copyfileobj(incoming, outgoing)
                target.chmod((member.external_attr >> 16) & 0o777 or 0o644)
        if (runtime / "version").read_text().strip() != ELECTRON_VERSION:
            raise SystemExit("Electron runtime version does not match the release")
        elf_count = 0
        for path in stage.rglob("*"):
            if not path.is_file():
                continue
            with path.open("rb") as source:
                header = source.read(20)
            if header.startswith(b"\x7fELF"):
                elf_count += 1
                if len(header) < 20 or struct.unpack_from("<H", header, 18)[0] != 183:
                    raise SystemExit(f"Non-ARM native file in GWD ARM bundle: {path}")
        if elf_count < 2:
            raise SystemExit("GWD ARM bundle has no usable Electron runtime")
        provenance = stage / "share/umbra-gwd/BUILD-PROVENANCE.txt"
        provenance.parent.mkdir(parents=True, exist_ok=True)
        provenance.write_text(
            "Umbra GWD 0.4.0 app assets from its x86 Nix release bundle.\n"
            f"Electron {ELECTRON_VERSION} Linux ARM64 from electron/electron; SHA-256 {ELECTRON_SHA256}.\n"
        )
        RELEASE.mkdir(exist_ok=True)
        with ARM.open("wb") as output:
            tar = subprocess.Popen([
                "tar", "--sort=name", "--mtime=@1", "--owner=0", "--group=0",
                "--numeric-owner", "-C", str(stage), "-cf", "-", ".",
            ], stdout=subprocess.PIPE)
            compressor = subprocess.Popen(["zstd", "-19", "-T0"], stdin=tar.stdout, stdout=output)
            tar.stdout.close()
            if compressor.wait() != 0 or tar.wait() != 0:
                raise SystemExit("GWD ARM packaging failed")
    print(ARM)


if __name__ == "__main__":
    main()
