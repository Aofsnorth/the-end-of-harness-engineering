"""Export the reviewed sources, with an optional copy of the rendered research deliverables."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
from subprocess import check_output
import tomllib
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import audit_v7
from fetch_data import verified_inputs
from replica_setup import local_path

ROOT = Path(__file__).resolve().parents[1]
ALLOWED = {"src", "tests", "scripts", "docs", "report", "live", ".github", "data", "metadata"}
ROOT_FILES = {
    ".gitattributes", ".gitignore", "CITATION.cff", "LICENSE", "README.md", "README.id.md", "biome.json",
    "package-lock.json", "package.json", "pixi.lock", "pixi.toml", "tsconfig.json",
    "cli.mts", "experiment.mts", "integration.mts", "pi.mts", "tasks.mts", "tests.mts",
}
EXCLUDE = {".git", "agents.md", "teohe-codex", ".pixi", ".local", "node_modules", "__pycache__", ".quarto", "logs"}
REPORT_SOURCES = {"reports/capstone.qmd", "reports/capstone.id.qmd", "reports/v7.qmd",
                  "reports/v7.id.qmd", "reports/dory.qmd", "reports/dory.id.qmd",
                  "reports/v8-gpu.qmd", "reports/v8-gpu.id.qmd", "reports/v9.qmd",
                  "reports/v9.id.qmd"}
EDITIONS = ("v6", "v7")
GENERATED = {".jsonl", ".log", ".safetensors", ".gguf", ".bin", ".pt", ".onnx", ".html", ".zip"}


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
        if path.parts[0] not in ALLOWED and item not in ROOT_FILES and item not in REPORT_SOURCES:
            raise ValueError(f"Review unlisted file before packaging: {item}")
        if item not in inputs and (any(ext.lower() in GENERATED for ext in path.suffixes)
                                   or item.startswith(("data/raw/", "data/derived/"))):
            raise ValueError(f"Unexpected generated input: {item}")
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


def check_checkout(git):
    """Use the same repository boundary and HEAD as checkoutInfo in src/manifest.mts."""
    if not (ROOT / ".git").exists():
        return
    head = check_output(["git", "rev-parse", "HEAD"], cwd=ROOT).decode().strip()
    if (not head or git.get("head") != head or git.get("dirty") is not False
            or check_output(["git", "status", "--porcelain"], cwd=ROOT).strip()):
        raise ValueError("V7 submission requires a smoke run from the same clean Git checkout")


def cpu_report():
    """Bind the latest CPU report to the audited run and the current report sources."""
    latest = local_path(ROOT, Path("reports/v7.html")).read_bytes()
    metadata = local_path(ROOT, Path("reports/v7.json")).read_text(encoding="utf8")
    receipt = json.loads(metadata, object_pairs_hook=audit_v7.unique)
    if not isinstance(receipt, dict) or receipt.get("html") != sha256(latest).hexdigest():
        raise ValueError("V7 CPU report checksum mismatch")
    run_id = audit_v7.identifier(receipt.get("id"))
    summary = audit_v7.audit(run_id)
    if (summary["id"] != run_id or summary["checksum"] != receipt.get("checksum")
            or summary["config"] != "data/v7/smoke.json" or summary["key"] != "qwen-coder"
            or summary["setup"]["errors"] or summary["evaluation"]["errors"]
            or not summary["messages"]["all"]["calls"]):
        raise ValueError("Expected matching, successful V7 CPU smoke evidence")
    check_checkout(summary["git"])
    folder = Path("logs", run_id + "-report")
    saved = local_path(ROOT, folder / "summary.json").read_text(encoding="utf8")
    if saved != json.dumps(summary, indent=2, allow_nan=False) + "\n":
        raise ValueError("Saved V7 summary differs from independent audit")
    for source in (Path("report/v7.lua"), Path("reports/v7.qmd")):
        if local_path(ROOT, source).read_bytes() != local_path(ROOT, folder / source.name).read_bytes():
            raise ValueError("Stale V7 report source " + source.name)
    path = local_path(ROOT, folder / "v7.html")
    digest = local_path(ROOT, folder / "v7.html.sha256").read_text(encoding="ascii").strip()
    html = latest.decode("utf8")
    if (digest != receipt["html"] or path.read_bytes() != latest
            or not all(marker in html for marker in ("TEOHE", "V7", "Qwen", "<table", run_id, summary["checksum"]))
            or 'id="v7-results"' in html or "{{< include" in html):
        raise ValueError("Incomplete or mismatched V7 CPU report")
    # Package the verified per-run copy even if another smoke run updates 'latest'.
    return "reports/v7.html", path


def save_bundle(out, content):
    """A rerun may confirm an identical snapshot, never replace a prior submission."""
    digest = sha256(content).hexdigest()
    files_to_write = [(out, content), (out.with_suffix(".zip.sha256"),
                                       f"{digest}  {out.name}\n".encode("ascii"))]
    for path, data in files_to_write:
        if path.is_symlink() or (path.exists() and path.read_bytes() != data):
            raise FileExistsError(f"Archive existing ZIP and checksum together before repackaging: {path}")
    for path, data in files_to_write:
        if not path.exists():
            with path.open("xb") as handle:
                handle.write(data)
    print(digest, out.name)


def package(submission=False, edition="v6"):
    if edition not in EDITIONS:
        raise ValueError("Unsupported study edition")
    kind = "submission" if submission else "source"
    out = ROOT / "reports" / f"TEOHE-{release_version(ROOT)}-{edition}-{kind}.zip"
    if out.parent.is_symlink() or out.parent.is_junction():
        raise ValueError("Redirected release directory")
    out.parent.mkdir(exist_ok=True)
    inventory = list(files())
    if edition == "v7" and "reports/v7.qmd" not in dict(inventory):
        raise ValueError("Missing V7 report source")
    if submission:
        inventory.extend(deliverables())
        if edition == "v7":
            inventory.append(cpu_report())
    # Windows temporary directories can use aliases. Compare resolved paths on both sides.
    release_root = ROOT.resolve(strict=True)
    buffer = BytesIO()
    with ZipFile(buffer, "w", compression=ZIP_DEFLATED) as archive:
        for item, source in inventory:
            if source.is_symlink() or not source.resolve(strict=True).is_relative_to(release_root):
                raise ValueError("Invalid release file " + item)
            entry = ZipInfo("TEOHE/" + item, (2026, 12, 30, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            archive.writestr(entry, source.read_bytes())
    with ZipFile(buffer) as archive:
        if archive.testzip() is not None or len(archive.namelist()) != len(inventory):
            raise ValueError("Invalid archive")
        for item, source in inventory:
            if archive.read("TEOHE/" + item) != source.read_bytes():
                raise ValueError("Archive differs from working source " + item)
        print(len(archive.namelist()), "files")
    save_bundle(out, buffer.getvalue())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--submission", action="store_true")
    parser.add_argument("--edition", choices=EDITIONS, default="v6")
    args = parser.parse_args()
    package(args.submission, args.edition)
