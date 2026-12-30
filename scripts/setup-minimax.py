"""Install MiniMax Code into a fresh private folder, or verify the local files offline."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "live" / "minimax"
TARGET = ROOT / ".local" / "harness-minimax"
NODE = ROOT / ".pixi" / "envs" / "default" / "node.exe"
NPM = NODE.parent / "node_modules" / "npm" / "bin" / "npm-cli.js"
LOCK = "d3517e52d23ee3238a8a51c90a3674b21128052ead3f0348dbe6ce3c719ff9bf"
JS_TREE = "228b96c131f8c21dee247a72bce5e60b053bef891d948613853e33ab0777ffa3"
SQLITE_URL = ("https://github.com/WiseLibs/better-sqlite3/releases/download/v12.11.1/"
              "better-sqlite3-v12.11.1-node-v147-win32-x64.tar.gz")
ARCHIVE = "ff6d04d52e1625d4fbf4b7a62e4f282366953be40016ded4815a651b2160bff8"
BINARY = "1aabe4eeb892f0899e7bc9682c1ab3f5168ac02d08a9d4aa5f5828ece227e0dc"
MEMBER = "build/Release/better_sqlite3.node"
BINDING = Path("node_modules") / "better-sqlite3" / MEMBER


def check(data, expected):
    if sha256(data).hexdigest() != expected:
        raise ValueError("Unexpected MiniMax Code dependency digest")
    return data


def check_inputs():
    if TARGET.parent.is_symlink() or TARGET.parent.is_junction():
        raise ValueError("Redirected installation directory")
    command = "console.log(process.platform, process.arch, process.versions.modules)"
    if subprocess.check_output([NODE, "-e", command], text=True).strip() != "win32 x64 147":
        raise RuntimeError("Use the locked Pixi environment for Windows x64")
    check((SOURCE / "package-lock.json").read_text(encoding="utf8").encode(), LOCK)
    manifest = json.loads((SOURCE / "package.json").read_text(encoding="utf8"))
    if manifest != {"dependencies": {"@minimax-ai/code": "0.8.5"}}:
        raise ValueError("Unexpected MiniMax Code manifest")


def verify(folder):
    if folder.is_symlink() or folder.is_junction():
        raise ValueError("Redirected MiniMax Code installation")
    check((folder / "package-lock.json").read_text(encoding="utf8").encode(), LOCK)
    check((folder / BINDING).read_bytes(), BINARY)
    root = folder / "node_modules" / "@minimax-ai" / "code"
    package = json.loads((root / "package.json").read_text(encoding="utf8"))
    if package["name"] != "@minimax-ai/code" or package["version"] != "0.8.5":
        raise ValueError("Unexpected MiniMax Code package")
    digest = sha256()
    for path in sorted(root.rglob("*.js"), key=lambda p: p.relative_to(root).as_posix()):
        digest.update(path.relative_to(root).as_posix().encode() + b"\0")
        digest.update(sha256(path.read_bytes()).digest())
    if digest.hexdigest() != JS_TREE:
        raise ValueError("MiniMax Code JavaScript files differ from reference")


def install():
    TARGET.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=TARGET.parent) as temp:
        folder = Path(temp) / TARGET.name
        folder.mkdir()
        for filename in ("package.json", "package-lock.json"):
            shutil.copyfile(SOURCE / filename, folder / filename)
        subprocess.run([NODE, NPM, "ci", "--ignore-scripts", "--include=optional",
                        "--no-audit", "--no-fund", "--registry=https://registry.npmjs.org/"],
                       cwd=folder, check=True)
        # The upstream native addon install script is intentionally not run.
        with urlopen(SQLITE_URL, timeout=120) as response:
            compressed = check(response.read(), ARCHIVE)
        with tarfile.open(fileobj=BytesIO(compressed), mode="r:gz") as archive:
            member, = [m for m in archive if m.name.removeprefix("./") == MEMBER and m.isfile()]
            binary = check(archive.extractfile(member).read(), BINARY)
        target = folder / BINDING
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as output:
            output.write(binary)
        verify(folder)
        folder.rename(TARGET)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true", help="Check only, without downloads")
    args = parser.parse_args()
    check_inputs()
    if args.verify or TARGET.exists():
        verify(TARGET)
    else:
        install()
    print("Verified @minimax-ai/code 0.8.5 JS, lock and better-sqlite3 12.11.1 native binding")
