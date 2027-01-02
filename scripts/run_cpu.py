"""Run the CPU demonstration with its own output, even on a machine without a GPU."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
import subprocess
import sys
from uuid import uuid4

from audit_prompts import audit_messages
from audit_transfer import require
from audit_v6 import ARMS, TARGET, aggregate, check_usage
from replica_compare import ARM_LABELS, verify_reference_inputs
from replica_report import render_quarto
from replica_setup import PI_CLI_REL, ROOT, ensure_pi_deps
from report_lang import add_argument


def validate_report(run, log, summary):
    raw = log.read_text(encoding="utf8")
    head, *rows = map(json.loads, raw.splitlines())
    require(summary["id"] == head["id"] == run and head["source"] == "local-inference" and
            summary["checksum"] == sha256(raw.encode()).hexdigest(), "Unverified CPU replication")
    reference = ROOT / "data/v6/lfm3.jsonl"
    with reference.open(encoding="utf8") as stream:
        pi = json.loads(stream.readline())["pi"]
    require(head["pi"] == {k: pi[k] for k in ("bundle", "version")}, "Unexpected Pi build")
    model = head["engine"]["model"]
    require(summary["model"] == model, "Model mismatch")
    messages = audit_messages(rows, model)
    results = {arm: {} for arm in ARMS}
    for row in rows:
        check_usage(row)
        arm = row["arm"]
        require(row["task"] not in results[arm], "Duplicate CPU task")
        results[arm][row["task"]] = row["result"]
    for arm, records in results.items():
        actual = aggregate(records, head["setupMs"] if arm in ("local6", TARGET) else 0)
        reported, = [g for g in summary["groups"] if g["arm"] == arm]
        require(all(reported[k] == v for k, v in actual.items()), f"CPU accounting mismatch for {arm}")
    summary["messages"] = messages
    return summary


def report_text(summary, lang="en"):
    if lang == "en":
        lines = [
            "---", 'title: "TEOHE · Fresh inference on CPU"', "lang: en", "format:",
            "  html:", "    embed-resources: true", "---", "",
            f"Run \x60{summary['id']}\x60 with {summary['model']} at revision \x60{summary['revision']}\x60.",
            "Two V6 tasks exercise the inference and grading path. The two-model GPU comparison "
            "in the main report uses eight tasks and a separate protocol.", "",
            "| Method | Passed | Calls | Task time (ms) | Tokens | Errors |",
            "|---|---:|---:|---:|---:|---:|",
        ]
        for g in summary["groups"]:
            tokens = "NA" if g["tokens"] is None else g["tokens"]
            lines.append(f'| {ARM_LABELS[g["arm"]]} | {g["passed"]}/{g["n"]} | {g["calls"]} | '
                         f'{g["ms"]} | {tokens} | {g["errors"]} |')
        stats = summary["messages"]
        lines.extend(["", f"Separate calibration took {summary['setupMs']} ms. "
                      f"System messages are counted separately at {stats['systemTokens']} tokens per call. "
                      "Tokens in the table already include input and output. "
                      "NA means some cost was not measured.", "",
                      f"SHA-256 log \x60{summary['checksum']}\x60."])
        return "\n".join(lines) + "\n"
    lines = [
        "---", 'title: "TEOHE · Inferensi baru di CPU"', "lang: id", "format:",
        "  html:", "    embed-resources: true", "---", "",
        f"Percobaan \x60{summary['id']}\x60 dengan {summary['model']} pada revisi \x60{summary['revision']}\x60.",
        "Dua soal V6 menguji jalur inferensi dan penilaian. Perbandingan dua model GPU "
        "dalam laporan utama menggunakan delapan soal dan protokol tersendiri.", "",
        "| Metode | Lulus | Panggilan | Waktu tugas (ms) | Token | Galat |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for g in summary["groups"]:
        tokens = "NA" if g["tokens"] is None else g["tokens"]
        lines.append(f'| {ARM_LABELS[g["arm"]]} | {g["passed"]}/{g["n"]} | {g["calls"]} | '
                     f'{g["ms"]} | {tokens} | {g["errors"]} |')
    stats = summary["messages"]
    lines.extend(["", f"Kalibrasi terpisah selama {summary['setupMs']} ms. "
                  f"Pesan sistem dihitung terpisah sebanyak {stats['systemTokens']} token per panggilan. "
                  "Token pada tabel sudah mencakup masukan dan keluaran. "
                  "NA berarti ada biaya yang tidak terukur.", "",
                  f"SHA-256 log \x60{summary['checksum']}\x60."])
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    add_argument(parser)
    args = parser.parse_args()
    verify_reference_inputs()
    ensure_pi_deps()
    run = "cpu-" + datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-") + uuid4().hex[:8]
    folder = ROOT / "logs" / (run + "-report")
    folder.mkdir(parents=True, exist_ok=False)
    print(f"CPU live run {run}", flush=True)
    env = dict(os.environ, TEOHE_PI_JS=str(ROOT / PI_CLI_REL))
    subprocess.run([sys.executable, "-u", "live/cpu.py", run], env=env, cwd=ROOT, check=True)
    replay = subprocess.check_output(["node", "scripts/cpu-study.mts", run, "audit"],
                                     cwd=ROOT, env=env, encoding="utf8")
    summary = validate_report(run, ROOT / "logs" / (run + ".jsonl"), json.loads(replay))
    (folder / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf8")
    page = folder / "cpu.qmd"
    page.write_text(report_text(summary, args.lang), encoding="utf8")
    html = render_quarto(page)
    print("CPU report", html.relative_to(ROOT))
    for g in summary["groups"]:
        print(g["arm"], f"{g['passed']}/{g['n']}", g["calls"], "calls", g["errors"], "errors")
    if any(g["errors"] for g in summary["groups"]) or not summary["messages"]["all"]["calls"]:
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
