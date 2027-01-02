"""Render audited GPU V8 measurements in separate panels for each local model."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re

from audit_transfer import require
from audit_v8_gpu import audit
from replica_report import render_quarto
from replica_setup import ROOT, local_path
from report_dory import literal, observations, save, shared_tasks, versions_used
from report_v8 import NAMES, number, provenance

LABELS = {"LiquidAI/LFM3-1.7B": "LFM3-1.7B · BF16",
          "Nanbeige/Nanbeige4.3-3B": "Nanbeige4.3-3B · NF4"}


def prepare(run):
    """Charge calibration once for elapsed work, separately from per-strategy costs."""
    require(run["model"] in LABELS and run["engine"]["model"] == run["model"], "Unexpected GPU model")
    run["complete"] = not run["errors"] and run["calls"] > 0 and run["calls"] == run["replies"]
    rows = run["taskResults"]
    require(len(rows) == run["slots"] == 63 == len({(r["arm"], r["task"]) for r in rows}),
            "Missing or duplicated GPU trial")
    require(len(run["core"]) == 6 and len(run["matched"]) == 11, "Missing comparison arms")
    require(sum(r["calls"] for r in rows) == run["calls"] and len(run["receipts"]) == run["replies"]
            and sum(r["input"] + r["output"] for r in run["receipts"]) == run["observedTokens"],
            "GPU call or token total disagrees")
    # A broken auxiliary client excludes the full study. Only describe the fixed
    # 48-slot panel if every core result, including every failed solution, is present.
    core = {g["arm"] for g in run["core"]}
    failures = [r for r in rows if r["error"]]
    run["coreComplete"] = (run["calls"] > 0 and len(failures) == sum(run["errors"].values())
                           and all(r["arm"] not in core for r in failures)
                           and all(not g["errors"] and g["tokens"] is not None for g in run["core"]))
    if not run["coreComplete"]:
        return run
    if run["complete"]:
        with_model = [r for r in rows if r["calls"]]
        run["unique"] = dict(passed=sum(r["pass"] for r in rows),
                             modelPass=sum(r["pass"] for r in with_model), withModel=len(with_model),
                             localPass=sum(r["pass"] and not r["calls"] for r in rows),
                             measuredMs=sum(r["ms"] for r in rows) + run["setup"])
    for panel in (("core", "matched") if run["complete"] else ("core",)):
        for group in run[panel]:
            tasks = observations(run, panel, group["arm"])
            receipts = [r for r in run["receipts"] if r["arm"] == group["arm"] and r["task"] in tasks]
            for field in ("input", "output"):
                group[field] = sum(r[field] for r in receipts)
                require(group[field] == sum(r[field] for r in tasks.values()), "GPU receipt mismatch")
            require(group["input"] + group["output"] == group["tokens"] and len(receipts) == group["calls"],
                    "GPU panel cost mismatch")
    return run


def table(groups):
    lines = ["| Konfigurasi | Lulus | Lokal | Panggilan | Masuk | Keluar | Token | Detik | Token/lulus | Detik/lulus |",
             "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for g in groups:
        lines.append(f"| {NAMES[g['arm']]} | {g['passed']}/{g['n']} | {g['localPass']} | {g['calls']} | "
                     f"{g['input']} | {g['output']} | {g['tokens']} | {number(g['ms'], 1000)} | "
                     f"{number(g['tokensPerPass'])} | {number(g['msPerPass'], 1000)} |")
    return "\n".join(lines)


def task_names(tasks):
    return ", ".join(literal(t) for t in sorted(tasks)) or "—"


def task_table(run):
    panels = [observations(run, "core", arm) for arm in ("teohe6", "v7Hybrid", "teohe8")]
    lines = ["### Hasil per soal", "",
             "Tiga kolom hasil memakai penguji akhir yang sama. Empat kolom terakhir hanya mengukur V8. "
             "Angka nol pada kolom panggilan berarti pengendali bekerja tanpa model.", "",
             "| Soal | V6 | V7 Hybrid | V8 | Panggilan | Terpotong | Token | Pemeriksaan |",
             "|---|---|---|---|---:|---:|---:|---:|"]
    for task, row in sorted(panels[-1].items()):
        verdicts = " | ".join("Lulus" if panel[task]["pass"] else "Gagal" for panel in panels)
        clipped = sum(r["finish"] == "length" for r in run["receipts"]
                      if r["arm"] == "teohe8" and r["task"] == task)
        lines.append(f"| {literal(task)} | {verdicts} | {row['calls']} | {clipped} | "
                     f"{row['input'] + row['output']} | {row['checks']} |")
    return "\n".join(lines)


def comparison(run):
    target = observations(run, "core", "teohe8")
    local = [t for t, row in target.items() if row["pass"] and not row["calls"]]
    failed = [t for t, row in target.items() if not row["pass"]]
    lines = ["### V8 dan pembanding pada delapan soal", "",
             "Kolom menang dan kalah memakai sudut pandang V8 pada soal yang sama. Seri berarti keduanya "
             "lulus atau keduanya gagal. Uji McNemar eksak dua sisi bersifat eksploratif. "
             "Jika seluruh hasil seri, nilai p ditulis NA.", "",
             "| Pembanding | Menang | Seri | Kalah | Nilai p | Hanya V8 lulus | Hanya pembanding lulus |",
             "|---|---:|---:|---:|---:|---|---|"]
    for arm, pair in run["pairs"].items():
        other = observations(run, "core", arm)
        require(target.keys() == other.keys(), "Unmatched GPU tasks")
        won = [t for t in target if target[t]["pass"] and not other[t]["pass"]]
        lost = [t for t in target if other[t]["pass"] and not target[t]["pass"]]
        require((pair["wins"], pair["ties"], pair["losses"]) == (len(won), 8 - len(won) - len(lost), len(lost)),
                "Incorrect GPU pair counts")
        lines.append(f"| {NAMES[arm]} | {pair['wins']} | {pair['ties']} | {pair['losses']} | "
                     f"{number(pair['exact'])} | {task_names(won)} | {task_names(lost)} |")
    if local:
        lines.extend(["", f"V8 menyelesaikan {task_names(local)} tanpa memanggil model."])
    if failed:
        lines.extend(["", f"V8 gagal pada {task_names(failed)}."])
    return "\n".join(lines)


def results(runs):
    lines = ["## Kelengkapan data", "",
             "| Model | Slot | Panggilan | Respons | Token terukur | Terpotong | Status |",
             "|---|---:|---:|---:|---:|---:|---|"]
    for r in runs:
        status = "Lengkap" if r["complete"] else "Hanya panel inti" if r["coreComplete"] else "Dikecualikan"
        lines.append(f"| {LABELS[r['model']]} | {r['slots']} | {r['calls']} | {r['replies']} | "
                     f"{r['observedTokens']} | {r['truncated']} | {status} |")
    for r in runs:
        if not r["complete"]:
            errors = ", ".join(f"{literal(key)} ({n})" for key, n in r["errors"].items()) or "respons tidak lengkap"
            lines.extend(["", f"**Studi penuh dikecualikan.** {literal(r['id'])} memiliki {errors}. "
                          "Galat operasional tidak dihitung sebagai jawaban salah. "
                          "Penggunaan yang tercatat dipertahankan tanpa memberi peringkat."])
            for row in r["taskResults"]:
                if row["error"]:
                    lines.extend(["", f"- {NAMES[row['arm']]} pada {literal(row['task'])} "
                                  f"mengalami {literal(row['error'])}."])
    for r in runs:
        if not r["complete"]:
            if r["coreComplete"]:
                lines.extend(["", "## " + LABELS[r["model"]], "",
                              "Seluruh 48 slot inti memiliki pengukuran lengkap. Setelah menemukan galat pada "
                              "klien tambahan, kami menyajikan panel inti secara deskriptif. Panel dengan 11 "
                              "konfigurasi dan total kelulusan 63 slot tidak digunakan untuk perbandingan.",
                              "", "### Enam konfigurasi pada delapan soal", "", table(r["core"]),
                              "", task_table(r)])
            continue
        u = r["unique"]
        lines.extend(["", "## " + LABELS[r["model"]], "",
                      f"**{u['passed']} dari {r['slots']} slot lulus.** Pengendali menemukan {u['localPass']} "
                      f"solusi tanpa panggilan. Dari {u['withModel']} slot yang memanggil model, "
                      f"{u['modelPass']} lulus. Total waktu terukur {number(u['measuredMs'], 1000)} detik "
                      f"termasuk satu kalibrasi selama {r['setup']} ms.",
                      "", "### Enam konfigurasi pada delapan soal", "", table(r["core"]),
                      "", task_table(r), "", comparison(r),
                      "", "### Sebelas konfigurasi pada tiga soal bersama", "",
                      f"Seluruh klien mengerjakan {task_names(shared_tasks(r))}. "
                      "Bandingkan semua konfigurasi hanya pada panel ini.", "", table(r["matched"])])
    return "\n".join(lines)


def evidence(runs, versions):
    lines = ["```sh", "pixi run --locked python scripts/report_v8_gpu.py " + " ".join(r["id"] for r in runs),
             "```", "", "Laporan menggunakan " + ", ".join(f"{k} {literal(v)}" for k, v in versions.items()) + "."]
    for r in runs:
        engine = r["engine"]
        software = ", ".join(f"{k} {literal(engine[k])}" for k in
                             ("python", "torch", "cuda", "transformers", "bitsandbytes") if k in engine)
        clients = ", ".join(f"{NAMES[k]} {literal(v)}" for k, v in r["versions"].items())
        lines.extend(["", f"### {LABELS[r['model']]}", "",
                      f"Eksekusi {literal(r['id'])} dimulai {r['started']} {provenance(r)}.", "",
                      f"- Model {literal(r['model'])} pada revisi {literal(engine['revision'])}",
                      f"- Perangkat {literal(engine['hardware'])} dengan {software}",
                      f"- Pi {literal(r['pi'])}, {clients}",
                      f"- SHA-256 templat percakapan {literal(engine['templateSha256'])}",
                      f"- SHA-256 protokol {literal(r['protocol'])}",
                      f"- SHA-256 log {literal(r['checksum'])}"])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="+")
    ids = parser.parse_args().runs
    require(len(ids) == len(set(ids)) and all(re.fullmatch(r"v8gpu-[0-9a-f-]{36}", i) for i in ids),
            "Expected unique V8 GPU run IDs")
    runs = sorted((prepare(audit(i)) for i in ids), key=lambda r: (r["model"], r["id"]))
    models = [r["model"] for r in runs if r["coreComplete"]]
    require(len(set(models)) == len(models), "Supply one core panel per model")
    versions = versions_used()
    data = json.dumps(dict(versions=versions, runs=runs), ensure_ascii=False, allow_nan=False,
                      sort_keys=True, indent=2) + "\n"
    markdown = local_path(ROOT, Path("reports/v8-gpu.qmd")).read_text(encoding="utf8")
    for key, body in (("RESULTS", results(runs)), ("EVIDENCE", evidence(runs, versions))):
        marker = f"<!-- GPU_{key} -->"
        require(markdown.count(marker) == 1, "Missing GPU template marker")
        markdown = markdown.replace(marker, body)
    name = "v8-gpu-" + sha256((data + markdown).encode("utf8")).hexdigest()[:12]
    folder = local_path(ROOT, Path("reports", name))
    folder.mkdir(parents=True, exist_ok=True)
    source = local_path(folder, Path("hasil.qmd"))
    save(source, markdown)
    save(local_path(folder, Path("hasil.json")), data)
    local_path(folder, Path("hasil.html"))
    html = render_quarto(source)
    text = html.read_text(encoding="utf8")
    require("<table" in text and all(r["checksum"] in text and r["id"] in text for r in runs),
            "Incomplete V8 GPU report")
    print("Verified", html.relative_to(ROOT), "and hasil.json")


if __name__ == "__main__":
    main()
