"""Build the Dory llama.cpp fork from its verified commit archive with CMake + Ninja."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile

from audit_transfer import require
from run_dory import CFG, HOME, digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cuda", action="store_true", help="Requires the CUDA toolkit")
    parser.add_argument("--jobs", type=int, default=4)
    opts = parser.parse_args()
    HOME.mkdir(parents=True, exist_ok=True)
    archive = HOME / "src.zip"
    if not archive.exists():
        url = "https://codeload.github.com/shan18/llama.cpp/zip/" + CFG["source"]
        with urlopen(url, timeout=120) as response, tempfile.NamedTemporaryFile(dir=HOME, delete=False) as tmp:
            shutil.copyfileobj(response, tmp)
        require(digest(Path(tmp.name)) == CFG["sourceZip"], "Unexpected archive")
        Path(tmp.name).rename(archive)
    require(digest(archive) == CFG["sourceZip"], "Unexpected llama.cpp archive")
    dest = HOME / ("gpu" if opts.cuda else "cpu") / "bin"
    name = "llama-server.exe" if os.name == "nt" else "llama-server"
    flags = ["-DCMAKE_BUILD_TYPE=Release", "-DLLAMA_BUILD_TESTS=OFF", "-DLLAMA_BUILD_SERVER=ON",
             "-DLLAMA_BUILD_EXAMPLES=OFF", "-DLLAMA_BUILD_APP=OFF", "-DLLAMA_BUILD_UI=OFF",
             "-DLLAMA_USE_PREBUILT_UI=OFF", "-DLLAMA_OPENSSL=OFF", "-DGGML_NATIVE=ON",
             "-DBUILD_SHARED_LIBS=OFF"]
    if opts.cuda:
        flags.extend(["-DGGML_CUDA=ON", "-DCMAKE_CUDA_ARCHITECTURES=native"])
    if os.name == "nt":
        require(shutil.which("cl"), "Open a Visual Studio x64 Native Tools prompt")
        os.environ.update(CC="cl", CXX="cl")
    with tempfile.TemporaryDirectory(prefix="dory-") as work:
        root = Path(work)
        with ZipFile(archive) as zipped:
            zipped.extractall(root)
        (root / ("llama.cpp-" + CFG["source"])).rename(root / "src")
        subprocess.run(["cmake", "-S", "src", "-B", "build", "-G", "Ninja", *flags], cwd=root, check=True)
        subprocess.run(["cmake", "--build", "build", "--target", "llama-server", "--parallel", str(opts.jobs)],
                       cwd=root, check=True)
        dest.mkdir(parents=True, exist_ok=True)
        shutil.copy2(root / "build/bin" / name, dest / name)
    info = dict(source=CFG["source"], sourceZip=CFG["sourceZip"], binary=digest(dest / name))
    (dest / "build.json").write_text(json.dumps(info, indent=2) + "\n", encoding="utf8")
    print(dest / name, info)


if __name__ == "__main__":
    main()
