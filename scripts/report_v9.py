"""Replay V9 and compare it with V7 Hybrid and V8 on identical tasks."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

from audit_transfer import require
from audit_v7 import unique
from audit_v8 import validate_row
from replica_report import render_quarto
from replica_setup import ROOT, local_path
from report_dory import literal, save, versions_used
from report_v8 import number, provenance

ARMS = {"v7Hybrid": "V7 Hybrid", "teohe8": "V8", "teohe9": "V9"}
MODES = {"local": "Inferensi lokal", "api": "Permintaan API", "trace": "Simulasi jejak"}
UUID = r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}"
DORY_SCHEMA = "TEOHE-v9-dory-1"


def read_log(run, *, source=False):
    prefix = r"(?:v8gpu|dory|v8)-" if source else "v9-"
    require(isinstance(run, str) and re.fullmatch(prefix + UUID, run), "Invalid run ID")
    path = local_path(ROOT, Path("logs", run + ".jsonl"))
    sidecar = local_path(ROOT, Path("logs", run + ".jsonl.sha256"))
    raw = path.read_bytes()
    digest = sha256(raw).hexdigest()
    require(sidecar.read_text(encoding="ascii").strip() == digest, "Log checksum mismatch")
    head, *rows, footer = [json.loads(line, object_pairs_hook=unique) for line in raw.splitlines()]
    require(head["id"] == run and type(head["setup"]) is int and head["setup"] >= 0, "Invalid header")
    if source:
        require(footer["kind"] == "summary", "Incomplete baseline log")
    else:
        script = "scripts/v9-dory.mts" if head["schema"] == DORY_SCHEMA else "scripts/v9.mts"
        subprocess.run(["node", script, "replay", run], cwd=ROOT, check=True)
        require(path.read_bytes() == raw and sidecar.read_text(encoding="ascii").strip() == digest,
                "Log changed during replay")
    return head, rows, digest


def summarize(rows, arm, setup, simulated=False):
    """Count even partial receipts, but suppress unit costs for incomplete arms."""
    results = [r["result"] for r in rows]
    sent = [receipt for row in rows for receipt in validate_row(row)]
    replies = [receipt["reply"] for receipt in sent if "reply" in receipt]
    models = Counter(r["model"] or "unknown" for r in replies)
    for model in models:
        literal(model)
    errors = Counter(r["error"] for r in results if r["error"] is not None)
    passed = sum(r["pass"] for r in results)
    complete = not errors and len(sent) == len(replies)
    elapsed = None if simulated else setup + sum(r["ms"] for r in results)
    inputs = sum(r["input"] for r in replies)
    outputs = sum(r["output"] for r in replies)
    observed = inputs + outputs
    tasks = {}
    for row in rows:
        result = row["result"]
        tasks[row["task"]] = {key: result[key] for key in ("pass", "calls", "input", "output", "error")}
        tasks[row["task"]]["ms"] = None if simulated else result["ms"]
    return dict(arm=arm, n=len(rows), passed=passed, complete=complete, simulated=simulated,
                errors=sum(errors.values()), errorCounts=dict(errors), reportedModels=dict(models),
                localPass=sum(r["pass"] and not r["calls"] for r in results),
                calls=len(sent), replies=len(replies), truncated=sum(r["finish"] == "length" for r in replies),
                observedTokens=observed, input=inputs, output=outputs,
                tokens=observed if len(replies) == len(sent) else None,
                tokensPerPass=observed / passed if complete and passed else None,
                setup=None if simulated else setup, ms=elapsed,
                msPerPass=elapsed / passed if complete and passed and elapsed is not None else None,
                tasks=tasks)


def comparison(v9, other, model):
    if not v9["complete"] or not other["complete"]:
        return None
    labels = set(v9["reportedModels"]) | set(other["reportedModels"])
    allowed = {model, model.split("/", 1)[-1]}
    if len(labels) != 1 or "auto" in labels or "unknown" in labels or not labels <= allowed:
        return None
    a, b = v9["tasks"], other["tasks"]
    require(a.keys() == b.keys(), "Mismatched comparison tasks")
    gained = sorted(t for t in a if a[t]["pass"] and not b[t]["pass"])
    lost = sorted(t for t in a if b[t]["pass"] and not a[t]["pass"])
    return dict(gained=gained, lost=lost, wins=len(gained), losses=len(lost),
                ties=len(a) - len(gained) - len(lost), noRegression=not lost)


def audit(run):
    head, rows, checksum = read_log(run)
    mode, model = head["backend"], head["model"]
    require(mode in MODES and re.fullmatch("[0-9a-f]{64}", head["protocol"]), "Invalid V9 header")
    literal(model)
    source = head["source"]
    live_dory = head.get("schema") == DORY_SCHEMA
    if live_dory:
        protocol = (ROOT / "data/v9/dory.sha256").read_text(encoding="ascii").strip()
        require(head["protocol"] == protocol and mode == "local" and model == "dory2-local",
                "Invalid Dory V9 runtime")
    source_hash = loops = None
    baseline_setup = head["setup"]
    if mode == "api":
        require(source is None and len(rows) == 24, "Expected three API arms")
    else:
        require(len(rows) == 8 and all(r["arm"] == "teohe9" for r in rows), "Expected V9 trials only")
        original, control, source_hash = read_log(source, source=True)
        require(source_hash == head["sourceSha256"] and original["model"] == model, "Baseline mismatch")
        require(mode != "local" or original["backend"] == "local", "Unexpected remote baseline")
        baseline_setup = original["setup"]
        loops = original.get("loops")
        if loops is not None:
            require(type(loops) is int and loops in (1, 2, 3, 4), "Invalid loop count")
        if live_dory:
            require(loops is not None and type(head["loops"]) is int and head["loops"] == loops
                    and head["key"] == f"dory{loops}" and source.startswith("dory-"),
                    "Dory V9 baseline depth mismatch")
        rows.extend(r for r in control if r["arm"] in ("v7Hybrid", "teohe8"))
    tasks = json.loads((ROOT / "data/v7/pilot.json").read_bytes(), object_pairs_hook=unique)["tasks"]
    expected = {(a, t) for a in ARMS for t in tasks}
    require(len(rows) == len(expected) == 24 and {(r["arm"], r["task"]) for r in rows} == expected,
            "Missing or duplicated task and strategy pair")
    groups = {}
    models = Counter()
    for arm in ARMS:
        setup = head["setup"] if arm == "teohe9" else baseline_setup
        groups[arm] = summarize([r for r in rows if r["arm"] == arm], arm, setup,
                                simulated=mode == "trace" and arm == "teohe9")
        models.update(groups[arm]["reportedModels"])
    pairs = {a: comparison(groups["teohe9"], groups[a], model) for a in ARMS if a != "teohe9"}
    label_match = len(models) == 1 and next(iter(models)) in (model, model.split("/", 1)[-1])
    unverified = not label_match or "auto" in models or "unknown" in models
    return dict(id=run, model=model, backend=mode, reportedModels=dict(models), loops=loops,
                label=model + (" (unverified)" if unverified else ""), source=source,
                sourceSha256=source_hash, checksum=checksum, groups=groups, pairs=pairs,
                **{k: head[k] for k in ("started", "git", "protocol")})


def title(run):
    loops = f" · k = {run['loops']}" if run["loops"] is not None else ""
    return f"{MODES[run['backend']]} · {literal(run['label'])}{loops}"


def names(values):
    return ", ".join(literal(t) for t in values) or "—"


def frequencies(items):
    return ", ".join(f"{literal(k)} ({n})" for k, n in items.items()) or "—"


def overview(runs):
    """Separate measured runs from simulations and retain the original trace report."""
    measured = [r for r in runs if r["backend"] != "trace"]
    if not any(r["model"] == "dory2-local" for r in measured):
        return ""
    eligible = [r for r in measured if all(r["pairs"].values())]
    lines = ["## Ringkasan inferensi", ""]
    if eligible:
        retained = sum(all(pair["noRegression"] for pair in r["pairs"].values()) for r in eligible)
        lines.extend([f"**V9 mempertahankan semua solusi V7 Hybrid dan V8 pada {retained} dari "
                      f"{len(eligible)} panel yang dapat dibandingkan.** Setiap kedalaman Dory dihitung sebagai "
                      "satu panel. Satu soal yang lulus pada salah satu pembanding dan gagal pada V9 sudah "
                      "cukup untuk menyatakan ada penurunan.", ""])
    lines.extend(["Tiga kolom pertama setelah nama model menunjukkan jumlah soal lulus. Tiga kolom berikutnya "
                  "menunjukkan token per solusi, termasuk biaya percobaan gagal. Angka yang lebih kecil "
                  "berarti lebih sedikit token per solusi.", "",
                  "| Model atau rute | V7 Hybrid | V8 | V9 | Token V7 Hybrid | Token V8 | Token V9 |",
                  "|---|---:|---:|---:|---:|---:|---:|"])
    counts = Counter((r["model"], r["loops"]) for r in measured)
    seen = Counter()
    for r in measured:
        key = r["model"], r["loops"]
        label = f"Dory2.0 4B · k = {r['loops']}" if r["loops"] else literal(r["label"])
        seen[key] += 1
        if counts[key] > 1:
            label += f" · uji {seen[key]}"
        groups = [r["groups"][a] for a in ARMS]
        scores = [f"{g['passed']}/{g['n']}" if g["complete"] else "Galat" for g in groups]
        costs = [number(g["tokensPerPass"]) for g in groups]
        lines.append("| " + " | ".join([label, *scores, *costs]) + " |")
    if len(eligible) < len(measured):
        lines.extend(["", "Panel dengan galat atau identitas respons yang belum dapat dicocokkan tetap "
                      "ditampilkan. Panel tersebut dikecualikan dari hitungan di atas."])
    if any(r["model"] == "qd/mmodel_latest" for r in measured):
        lines.extend(["", "Ketiga strategi meminta batas keluaran 1.536 token melalui `qd/mmodel_latest` "
                      "dan 96 token pada panel lain. Bandingkan strategi dalam baris yang sama."])
    if any(r["model"] == "cbai/deepseek-v4.1-flash" for r in measured):
        lines.extend(["", "Respons DeepSeek tidak mengonfirmasi label revisi 1214."])
    return "\n".join(lines) + "\n\n"


def panel(run):
    lines = ["## " + title(run), ""]
    if run["backend"] == "trace":
        lines.append("**Kontrafaktual tanpa inferensi V9 baru.** Simulasi memakai kembali respons V7 Hybrid "
                     "untuk permintaan yang cocok. Jumlah panggilan dan token V9 merupakan estimasi dari "
                     "jejak tersebut. Waktu V9 tidak ditampilkan. Waktu pembanding berasal dari arsip.")
    elif run["backend"] == "local":
        lines.append("V9 memakai inferensi lokal baru. Kedua pembanding berasal dari eksekusi terdahulu. "
                     "Perbedaan waktu dapat dipengaruhi perubahan beban mesin antareksekusi.")
    else:
        lines.append("Ketiga strategi menggunakan permintaan API pada eksekusi ini.")
    if "auto" in run["reportedModels"]:
        lines.extend(["", "Label respons `auto` tidak memastikan identitas model. "
                      "Angka di panel ini hanya berlaku untuk alias yang diminta dan tidak membuktikan MiniMax M4."])
    elif run["label"] != run["model"]:
        lines.extend(["", "Identitas respons belum sesuai dengan satu label yang dapat dicocokkan. "
                      "Hasil hanya mendeskripsikan rute yang diminta."])
    lines.extend(["", "| Strategi | Lulus | Lokal | Panggilan | Galat | Token teramati | Token/lulus | Detik/lulus |",
                  "|---|---:|---:|---:|---:|---:|---:|---:|"])
    for arm, g in run["groups"].items():
        lines.append(f"| {ARMS[arm]} | {g['passed']}/{g['n']} | {g['localPass']} | {g['calls']} | "
                     f"{g['errors']} | {g['observedTokens']} | {number(g['tokensPerPass'])} | "
                     f"{number(g['msPerPass'], 1000)} |")
    lines.extend(["", "### V9 dibandingkan dengan setiap strategi", ""])
    for arm, pair in run["pairs"].items():
        if pair is None:
            lines.extend([f"**{ARMS[arm]}** dikecualikan dari perbandingan dengan V9 karena galat, "
                          "respons tidak lengkap, atau label model berbeda.", ""])
            continue
        text = ("V9 mempertahankan semua solusi pembanding pada delapan soal ini."
                if pair["noRegression"] else f"V9 kehilangan {pair['losses']} solusi pembanding.")
        lines.extend([f"**{ARMS[arm]}** · {text}", "",
                      f"- Tambah ({pair['wins']}) {names(pair['gained'])}",
                      f"- Hilang ({pair['losses']}) {names(pair['lost'])}",
                      f"- Seri pada {pair['ties']} soal", ""])
    lines.extend(["### Penggunaan dan identitas respons", "",
                  "| Strategi | Respons | Label dan frekuensi | Masuk | Keluar | Terpotong | Kalibrasi (ms) |",
                  "|---|---:|---|---:|---:|---:|---:|"])
    for arm, g in run["groups"].items():
        setup = "NA" if g["setup"] is None else g["setup"]
        lines.append(f"| {ARMS[arm]} | {g['replies']} | {frequencies(g['reportedModels'])} | "
                     f"{g['input']} | {g['output']} | {g['truncated']} | {setup} |")
    for arm, g in run["groups"].items():
        if not g["complete"]:
            lines.extend(["", f"**{ARMS[arm]} dikecualikan.** Galat per jenis {frequencies(g['errorCounts'])}. "
                          f"Permintaan tanpa respons terukur sebanyak {g['calls'] - g['replies']}."])
    return "\n".join(lines)


def evidence(runs, versions):
    lines = ["```sh", "pixi run --locked python scripts/report_v9.py " + " ".join(r["id"] for r in runs),
             "```", "", "Perangkat lunak laporan meliputi " + ", ".join(
                 f"{k} {literal(v)}" for k, v in versions.items()) + "."]
    for r in runs:
        checkout = provenance(dict(r, pi=versions["Node"], versions={}))
        lines.extend(["", "### " + title(r), "",
                      f"Eksekusi {literal(r['id'])} dimulai {r['started']} {checkout}.", "",
                      f"- SHA-256 protokol {literal(r['protocol'])}",
                      f"- SHA-256 log V9 {literal(r['checksum'])}"])
        if r["source"]:
            lines.extend([f"- Log pembanding {literal(r['source'])}",
                          f"- SHA-256 log pembanding {literal(r['sourceSha256'])}"])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="+")
    ids = parser.parse_args().runs
    require(len(ids) == len(set(ids)), "Duplicate run ID")
    runs = [audit(i) for i in ids]
    versions = versions_used()
    data = json.dumps(dict(versions=versions, runs=runs), ensure_ascii=False, allow_nan=False,
                      sort_keys=True, indent=2) + "\n"
    markdown = local_path(ROOT, Path("reports/v9.qmd")).read_text(encoding="utf8")
    for key, body in (("OVERVIEW", overview(runs)), ("RESULTS", "\n\n".join(map(panel, runs))),
                      ("EVIDENCE", evidence(runs, versions))):
        marker = f"<!-- V9_{key} -->"
        require(markdown.count(marker) == 1, "Missing V9 template marker")
        markdown = markdown.replace(marker, body)
    name = "v9-" + sha256((data + markdown).encode("utf8")).hexdigest()[:12]
    folder = local_path(ROOT, Path("reports", name))
    folder.mkdir(parents=True, exist_ok=True)
    source = local_path(folder, Path("hasil.qmd"))
    save(source, markdown)
    save(local_path(folder, Path("hasil.json")), data)
    local_path(folder, Path("hasil.html"))
    html = render_quarto(source)
    text = html.read_text(encoding="utf8")
    require("<table" in text and all(r["checksum"] in text and r["id"] in text for r in runs),
            "Incomplete V9 report")
    print("Verified", html.relative_to(ROOT), "and hasil.json")


if __name__ == "__main__":
    main()
