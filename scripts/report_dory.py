"""Recompute paired Dory results from audited logs and render a standalone Quarto report."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import platform
import re
import subprocess

from audit_dory import audit
from audit_fresh import paired
from audit_transfer import require
from replica_report import render_quarto
from replica_setup import ROOT, find_exe, local_path
from report_v8 import NAMES, number, provenance


def literal(value):
    """Limit untrusted log labels to plain text in generated Quarto source."""
    require(isinstance(value, str) and re.fullmatch(r"[\w .()/:+@-]{1,180}", value), "Unsafe label")
    return "`" + value + "`"


def shared_tasks(run):
    core = {g["arm"] for g in run["core"]}
    tasks = {row["task"] for row in run["taskResults"] if row["arm"] not in core}
    require(len(tasks) == 3, "Expected three common tasks")
    return tasks


def observations(run, panel, arm):
    shared = shared_tasks(run)
    result = {r["task"]: r for r in run["taskResults"] if r["arm"] == arm
              and (panel == "core" or r["task"] in shared)}
    require(len(result) == (8 if panel == "core" else 3), "Incomplete task panel")
    return result


def prepare(run):
    require(run["backend"] == "local" and run["loops"] in (1, 2, 3, 4), "Unexpected runtime")
    run["complete"] = not run["errors"] and run["calls"] > 0 and run["calls"] == run["replies"]
    if run["complete"]:
        rows = run["taskResults"]
        require(len(rows) == run["slots"] == len({(r["arm"], r["task"]) for r in rows}),
                "Duplicate or missing trial")
        by_model = [r for r in rows if r["calls"]]
        run["unique"] = dict(passed=sum(r["pass"] for r in rows), withModel=len(by_model),
                             modelPass=sum(r["pass"] for r in by_model),
                             localPass=sum(r["pass"] and not r["calls"] for r in rows),
                             measuredMs=sum(r["ms"] for r in rows) + run["setup"])
        for panel in ("core", "matched"):
            for group in run[panel]:
                tasks = observations(run, panel, group["arm"])
                for field in ("input", "output"):
                    group[field] = sum(r[field] for r in tasks.values())
                require(group["tokens"] == group["input"] + group["output"], "Token total disagrees")
                group["outputPerCall"] = group["output"] / group["calls"] if group["calls"] else None
    return run


def compare(complete):
    """Match by task, not shuffled trial position. Each task contributes once per contrast."""
    pairs = []
    if not complete:
        return pairs
    baseline = complete[0]
    for run in complete[1:]:
        for key in ("protocol", "versions", "pi"):
            require(run[key] == baseline[key], "Different study or clients. Render separately.")
        for key in ("source", "device", "binary", "weights"):
            require(run["runtime"][key] == baseline["runtime"][key], "Different runtimes. Render separately.")
        for panel in ("core", "matched"):
            for group in run[panel]:
                arm = group["arm"]
                left = observations(baseline, panel, arm)
                right = observations(run, panel, arm)
                require(left.keys() == right.keys(), "Unpaired tasks")
                gained = sorted(t for t in left if right[t]["pass"] and not left[t]["pass"])
                lost = sorted(t for t in left if left[t]["pass"] and not right[t]["pass"])
                before = sum(t["output"] for t in left.values())
                change = 100 * (group["output"] / before - 1) if before else None
                pairs.append(dict(panel=panel, arm=arm, baseline=baseline["loops"], loops=run["loops"],
                                  gained=gained, lost=lost, outputChangePct=change, **paired(right, left)))
    return pairs


def percentage(change):
    return "NA" if change is None else f"{change:+.1f}%".replace(".", ",")


def panel_table(complete, panel):
    lines = ["| Konfigurasi | k | Lulus | Lokal | Panggilan | Keluar | Token | Detik | Token/lulus | Detik/lulus |",
             "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for group in complete[0][panel]:
        for run in complete:
            g = next(row for row in run[panel] if row["arm"] == group["arm"])
            lines.append(f"| {NAMES[g['arm']]} | {run['loops']} | {g['passed']}/{g['n']} | {g['localPass']} | "
                         f"{g['calls']} | {g['output']} | {g['tokens']} | {number(g['ms'], 1000)} | "
                         f"{number(g['tokensPerPass'])} | {number(g['msPerPass'], 1000)} |")
    return "\n".join(lines)


def contrasts(pairs, panel):
    if not pairs:
        return ""
    lines = [f"### Perubahan terhadap k = {pairs[0]['baseline']}", "",
             "| Konfigurasi | k | Tambah | Seri | Hilang | Perubahan token keluar | Tugas baru lulus | Tugas tak lagi lulus |",
             "|---|---:|---:|---:|---:|---:|---|---|"]
    for p in pairs:
        if p["panel"] == panel:
            gained, lost = (", ".join(map(literal, p[key])) or "—" for key in ("gained", "lost"))
            lines.append(f"| {NAMES[p['arm']]} | {p['loops']} | {p['wins']} | {p['ties']} | {p['losses']} | "
                         f"{percentage(p['outputChangePct'])} | {gained} | {lost} |")
    return "\n".join(lines)


def results(runs, pairs):
    complete = [r for r in runs if r["complete"]]
    lines = ["## Kelengkapan data", "", "| k | Slot | Panggilan | Respons | Token terukur | Status |",
             "|---:|---:|---:|---:|---:|---|"]
    for r in runs:
        status = "Lengkap" if r["complete"] else "Dikecualikan"
        lines.append(f"| {r['loops']} | {r['slots']} | {r['calls']} | {r['replies']} | "
                     f"{r['observedTokens']} | {status} |")
    for r in runs:
        if not r["complete"]:
            errors = ", ".join(f"{literal(k)} ({v})" for k, v in r["errors"].items()) or "respons tidak lengkap"
            lines.extend(["", f"Eksekusi {literal(r['id'])} dikeluarkan dari perbandingan karena {errors}. "
                          "Galat operasi tidak dihitung sebagai jawaban salah."])
    if not complete:
        return "\n".join(lines + ["", "Belum ada eksekusi lengkap yang bisa dibandingkan."])
    lines.extend(["", "## Hasil per jumlah putaran", "",
                  "| k | Lulus | Tanpa panggilan | Lulus pada slot dengan model | Detik terukur | Terpotong |",
                  "|---:|---:|---:|---:|---:|---:|"])
    for r in complete:
        u = r["unique"]
        lines.append(f"| {r['loops']} | {u['passed']}/{r['slots']} | {u['localPass']} | "
                     f"{u['modelPass']}/{u['withModel']} | {number(u['measuredMs'], 1000)} | {r['truncated']} |")
    best = max(r["unique"]["passed"] for r in complete)
    tied = [r for r in complete if r["unique"]["passed"] == best]
    fastest = min(tied, key=lambda r: r["unique"]["measuredMs"])
    if len(complete) > 1:
        labels = " dan ".join(f"k = {r['loops']}" for r in tied)
        lines.extend(["", f"**{labels}** mencapai jumlah kelulusan tertinggi, {best} dari {fastest['slots']} slot."])
        if len(tied) > 1:
            lines.append(f"Di antara hasil yang seri, k = {fastest['loops']} mencatat waktu terendah "
                         f"({number(fastest['unique']['measuredMs'], 1000)} detik) dalam pengukuran ini.")
    lines.extend(["", "Satu slot adalah satu pasangan tugas dan konfigurasi. Tabel ini menghitung setiap slot "
                  "sekali dan menambahkan satu kalibrasi per eksekusi. Kolom tanpa panggilan hanya menghitung "
                  "solusi yang ditemukan pengendali sendiri. Slot dengan model dapat mencakup revisi dan pencarian lokal. "
                  "Gunakan kontrol langsung untuk menilai satu jawaban model per soal.",
                  "", "## Panjang jawaban langsung", "",
                  "Kontrol langsung memakai satu panggilan per tugas. Perubahan jumlah percobaan pada "
                  "strategi lain juga dapat mengubah total token keluaran.", "",
                  "| k | Lulus | Token masuk | Token keluar | Keluar/panggilan | Detik/lulus |",
                  "|---:|---:|---:|---:|---:|---:|"])
    for r in complete:
        g = next(row for row in r["core"] if row["arm"] == "direct")
        lines.append(f"| {r['loops']} | {g['passed']}/{g['n']} | {g['input']} | {g['output']} | "
                     f"{number(g['outputPerCall'])} | {number(g['msPerPass'], 1000)} |")
    if pairs:
        lines.extend(["", "Setiap perbandingan memakai nilai k lengkap terkecil sebagai acuan. "
                      "Tambah dan hilang menghitung perubahan status lulus untuk tugas yang sama. "
                      "Seri mencakup tugas yang sama-sama lulus atau sama-sama gagal. Persentase "
                      "mengukur perubahan total keluaran pada konfigurasi yang sama."])
    else:
        lines.extend(["", "Satu nilai k lengkap belum cukup untuk menilai perubahan antarputaran."])
    tasks = ", ".join(map(literal, sorted(shared_tasks(complete[0]))))
    lines.extend(["", "## Enam konfigurasi pada delapan soal", "", panel_table(complete, "core"), "",
                  contrasts(pairs, "core"), "", "## Sebelas konfigurasi pada tiga soal bersama", "",
                  f"Gunakan panel ini untuk membandingkan semua klien pada {tasks}. "
                  "Enam konfigurasi inti menggunakan kembali pengamatan dari panel sebelumnya. "
                  "Kedua panel tidak boleh dijumlahkan.", "", panel_table(complete, "matched"), "",
                  contrasts(pairs, "matched")])
    return "\n".join(lines)


def evidence(runs, versions):
    lines = ["```sh", "pixi run --locked python scripts/report_dory.py " + " ".join(r["id"] for r in runs),
             "```", "", "Lingkungan laporan menggunakan " + ", ".join(
                 f"{key} {literal(value)}" for key, value in versions.items()) + "."]
    for r in runs:
        info = r["runtime"]
        clients = ", ".join(f"{NAMES[k]} {literal(v)}" for k, v in r["versions"].items())
        lines.extend(["", f"### k = {r['loops']} · {literal(r['id'])}", "",
                      f"Eksekusi {literal(r['model'])} dimulai {r['started']} {provenance(r)}. "
                      f"Kalibrasi memerlukan {r['setup']} ms.", "",
                      f"- Perangkat {literal(info['device'])}. Pi {literal(r['pi'])}, {clients}.",
                      f"- Revisi llama.cpp {literal(info['source'])}",
                      f"- SHA-256 program {literal(info['binary'])}",
                      f"- SHA-256 bobot {literal(info['weights'])}",
                      f"- SHA-256 protokol {literal(r['protocol'])}",
                      f"- SHA-256 log {literal(r['checksum'])}"])
    return "\n".join(lines)


def save(path, text):
    if path.exists():
        require(path.read_text(encoding="utf8") == text, "Different report already exists")
    else:
        with path.open("x", encoding="utf8", newline="\n") as stream:
            stream.write(text)


def versions_used():
    # Use the version file beside Quarto's Windows distribution to avoid the .cmd wrapper.
    win = Path(os.environ.get("CONDA_PREFIX", "")) / "Library/share/quarto/version"
    quarto = (win.read_text(encoding="utf8") if os.name == "nt" and win.is_file()
              else subprocess.check_output([find_exe("quarto"), "--version"], text=True))
    node = subprocess.check_output([find_exe("node"), "--version"], text=True)
    return {"Python": platform.python_version(), "Node": node.strip(), "Quarto": quarto.strip()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="+")
    ids = parser.parse_args().runs
    require(len(ids) == len(set(ids)) and all(re.fullmatch(r"dory-[0-9a-f-]{36}", i) for i in ids),
            "Expected unique Dory run IDs")
    runs = sorted((prepare(audit(i)) for i in ids), key=lambda r: (r["loops"], r["id"]))
    complete = [r for r in runs if r["complete"]]
    require(len({r["loops"] for r in complete}) == len(complete), "Supply one complete run per k")
    pairs = compare(complete)
    versions = versions_used()
    data = json.dumps(dict(versions=versions, runs=runs, pairs=pairs), allow_nan=False,
                      ensure_ascii=False, sort_keys=True, indent=2) + "\n"
    markdown = local_path(ROOT, Path("reports/dory.qmd")).read_text(encoding="utf8")
    for key, body in (("RESULTS", results(runs, pairs)), ("EVIDENCE", evidence(runs, versions))):
        marker = f"<!-- DORY_{key} -->"
        require(markdown.count(marker) == 1, "Missing Dory template marker")
        markdown = markdown.replace(marker, body)
    name = "dory-" + sha256((data + markdown).encode("utf8")).hexdigest()[:12]
    folder = local_path(ROOT, Path("reports", name))
    folder.mkdir(parents=True, exist_ok=True)
    source = local_path(folder, Path("hasil.qmd"))
    save(source, markdown)
    save(local_path(folder, Path("hasil.json")), data)
    local_path(folder, Path("hasil.html"))
    html = render_quarto(source)
    text = html.read_text(encoding="utf8")
    require("<table" in text and all(r["checksum"] in text and r["id"] in text for r in runs),
            "Incomplete Dory report")
    print("Verified", html.relative_to(ROOT), "and hasil.json")


if __name__ == "__main__":
    main()
