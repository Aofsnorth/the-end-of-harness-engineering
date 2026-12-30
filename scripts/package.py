"""Export the reviewed sources, with an optional copy of the rendered research deliverables."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
from subprocess import check_output
import tomllib
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
from fetch_data import verified_inputs

ROOT = Path(__file__).resolve().parents[1]
ALLOWED = {"src", "tests", "scripts", "docs", "report", "live", ".github", "data", "metadata"}
ROOT_FILES = {
    ".gitattributes", ".gitignore", "CITATION.cff", "LICENSE", "README.md", "biome.json",
    "package-lock.json", "package.json", "pixi.lock", "pixi.toml", "tsconfig.json",
    "cli.mts", "experiment.mts", "integration.mts", "pi.mts", "tasks.mts", "tests.mts",
}
EXCLUDE = {".git", "agents.md", "teohe-codex", ".pixi", ".local", "node_modules", "__pycache__", ".quarto"}


def release_version(root):
    version = json.loads((root / "package.json").read_text(encoding="utf8"))["version"]
    workspace = tomllib.loads((root / "pixi.toml").read_text(encoding="utf8"))["workspace"]
    citation = (root / "CITATION.cff").read_text(encoding="utf8").splitlines()
    if (not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version)
            or workspace["version"] != version or f'version: "{version}"' not in citation):
        raise ValueError("Inconsistent release version")
    return version


def files():
    inventory = check_output(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], cwd=ROOT)
    inputs = set(verified_inputs(ROOT))
    for item in sorted((set(inventory.decode().split("\0")) - {""}) | inputs):
        path = Path(item)
        if path.parts[0] not in ALLOWED and item not in ROOT_FILES and item != "reports/capstone.qmd":
            raise ValueError(f"Review unlisted file before packaging: {item}")
        if (EXCLUDE & set(part.lower() for part in path.parts) or ".." in path.parts
                or path.is_absolute() or path.name.startswith(".env") or (ROOT / path).is_symlink()
                or (ROOT / path).stat().st_size > 8 * 1024 * 1024):
            raise ValueError(f"Refusing unsafe path: {item}")
        yield item, ROOT / path


def deliverables():
    directory = ROOT / "data" / "derived"
    manifest = directory / "SHA256SUMS"
    names = {"summary.json", "trials.csv", "results.md", "slide.md", "transfer.md", "harness.md", "fresh.md", "v6.md"}
    for row in manifest.read_text(encoding="utf8").splitlines():
        expected, name = row.split("  ", 1)
        if name not in names or sha256((directory / name).read_bytes()).hexdigest() != expected:
            raise ValueError("Unexpected derived artifact " + name)
        names.remove(name)
        yield "data/derived/" + name, directory / name
    if names:
        raise ValueError("Missing derived files")
    yield "data/derived/SHA256SUMS", manifest
    capstone = ROOT / "reports/capstone.html"
    if "TEOHE" not in capstone.read_text(encoding="utf8") or "v6-results" in capstone.read_text(encoding="utf8"):
        raise ValueError("Incomplete main result")
    yield "reports/capstone.html", capstone
    for item in ["reports/index.html", "reports/slides.html"]:
        path = ROOT / item
        html = path.read_text(encoding="utf8")
        if ("The End Of Harness Engineering" not in html or "shadowPlain" not in html
                or "TEOHE v3" not in html or "TEOHE v4" not in html or "TEOHE v5" not in html
                or "TEOHE v6" not in html
                or "Qwen" not in html or "Nanbeige4.3-3B" not in html or "{{< include" in html
                or not all(name in html for name in ("Claude Code", "OpenCode", "MiniMax Code", "DeepSeek Harness"))):
            raise ValueError("Report incomplete " + item)
        yield item, path


def package(submission=False):
    kind = "submission" if submission else "source"
    out = ROOT / "reports" / f"TEOHE-{release_version(ROOT)}-v6-{kind}.zip"
    out.parent.mkdir(exist_ok=True)
    inventory = list(files())
    if submission:
        inventory.extend(deliverables())
    with ZipFile(out, "w", compression=ZIP_DEFLATED) as archive:
        for item, source in inventory:
            if source.is_symlink() or not source.resolve().is_relative_to(ROOT):
                raise ValueError("Invalid release file " + item)
            entry = ZipInfo("TEOHE/" + item, (2026, 12, 30, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            archive.writestr(entry, source.read_bytes())
    with ZipFile(out) as archive:
        if archive.testzip() is not None or len(archive.namelist()) != len(inventory):
            raise ValueError("Invalid archive")
        for item, source in inventory:
            if archive.read("TEOHE/" + item) != source.read_bytes():
                raise ValueError("Archive differs from working source " + item)
        print(len(archive.namelist()), "files")
    digest = sha256(out.read_bytes()).hexdigest()
    out.with_suffix(".zip.sha256").write_text(f"{digest}  {out.name}\n", encoding="ascii")
    print(digest, out.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--submission", action="store_true")
    package(parser.parse_args().submission)
