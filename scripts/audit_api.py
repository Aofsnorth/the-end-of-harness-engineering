"""Check the API ledger against the observed calls and render a local pilot report."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

from audit_transfer import require
from replica_setup import ROOT, local_path


def check(header, rows, footer):
    config = header["config"]
    expected = {(task, arm) for task in config["taskIds"] for arm in config["arms"]}
    require(len(rows) == len(expected) and {(r["task"], r["arm"]) for r in rows} == expected,
            "Missing, duplicate or unplanned API trial")
    metrics = []
    models = Counter()
    for arm in config["arms"]:
        selected = [r for r in rows if r["arm"] == arm]
        counts = Counter()
        for row in selected:
            events, result = row["events"], row["result"]
            require(events[-1] == {"kind": "score", "data": result}, "API verdict mismatch")
            requests = [e["kind"] for e in events if e["kind"] in ("dispatch", "completion")]
            replies = [e["data"] for e in events if e["kind"] == "completion"]
            require(requests == ["dispatch", "completion"] * result["calls"], "Invalid API pairing")
            for key in ("input", "output"):
                require(sum(v[key] for v in replies) == result[key], "API usage mismatch")
            models.update(r["model"] or "NA" for r in replies)
            counts.update({k: result[k] for k in ("ms", "input", "output", "calls")})
            counts["hints"] += sum(e["kind"] == "hint" and e["data"] is not None for e in events)
            counts["passed"] += int(result["pass"])
            counts["localPass"] += int(result["pass"] and not replies)
        setup = header["setupMs"] if arm in ("teohe6", "v7Hybrid") else 0
        counts["ms"] += setup
        n = counts["passed"]
        metrics.append(dict(arm=arm, n=len(selected), setup=setup, **counts,
                            msPerPass=counts["ms"] / n if n else None,
                            tokensPerPass=(counts["input"] + counts["output"]) / n if n else None))
    require(0 < models.total() <= config["maxCalls"], "API call budget")
    require(footer == dict(kind="summary", groups=metrics), "API summary mismatch")
    return metrics, models


def number(value, divisor=1):
    return "NA" if value is None else f"{value / divisor:.3f}".replace(".", ",")


def render(header, rows, footer, digest):
    config = json.loads((ROOT / "data/api/pilot.json").read_text(encoding="utf8"))
    require(all(header["config"][k] == config[k] for k in
                ("model", "temperature", "maxOutput", "port", "maxCalls")), "Configuration mismatch")
    metrics, models = check(dict(header, config=config), rows, footer)
    require(all(re.fullmatch(r"[\w./:-]{1,150}", model) for model in models), "Unexpected model label")
    labels = ", ".join(f"`{model}` ({n})" for model, n in models.items())
    lines = [
        "# TEOHE · Pilot API melalui Pi", "",
        f"ID `{header['id']}` · {header['started']} · Git `{header['git']['head']}`.", "",
        f"Permintaan memakai `{config['model']}`. ID model pada respons mencakup {labels}. "
        "Versi bobot dan tarif aktual tidak dapat disimpulkan dari label ini.", "",
        "| Strategi | Lulus | Panggilan | Lulus lokal | Token masuk | Token keluar | Token/lulus | Detik/lulus | Petunjuk |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for g in metrics:
        lines.append(f"| {g['arm']} | {g['passed']}/{g['n']} | {g['calls']} | {g['localPass']} | "
                     f"{g['input']} | {g['output']} | {number(g['tokensPerPass'])} | "
                     f"{number(g['msPerPass'], 1000)} | {g['hints']} |")
    lines.extend(["", f"Durasi mencakup seluruh percobaan dan {header['setupMs']} ms persiapan lokal "
                  "sekali untuk masing-masing V6 dan V7 Hybrid. Token ditotal sesuai laporan gateway. "
                  "Tidak ada biaya uang, waktu model murni atau verifikasi tokenizer lokal.", "",
                  "## Urutan eksekusi", "",
                  "| No. | Tugas | Strategi | Lulus | Panggilan | Pemeriksaan | Waktu (ms) |",
                  "|---:|---|---|---|---:|---:|---:|"])
    for i, row in enumerate(rows, 1):
        r = row["result"]
        lines.append(f"| {i} | {row['task']} | {row['arm']} | {'ya' if r['pass'] else 'tidak'} | "
                     f"{r['calls']} | {r['checks']} | {r['ms']} |")
    lines.extend(["", "Satu pengulangan per pasangan pada soal lama. Waktu pertama dan variasi layanan "
                  "tetap dihitung. Hasil ini belum menguji keunggulan umum atau pembelajaran otomatis.",
                  "", f"SHA-256 log `{digest}`.", ""])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run")
    run = parser.parse_args().run
    require(re.fullmatch("api-[a-f0-9-]{36}", run), "Invalid run ID")
    path = Path("logs", run + ".jsonl")
    raw = local_path(ROOT, path).read_bytes()
    digest = sha256(raw).hexdigest()
    require(digest == local_path(ROOT, path.with_suffix(".jsonl.sha256")).read_text().strip(), "Wrong digest")
    subprocess.run(["node", "scripts/api-pilot.mts", "replay", run], cwd=ROOT, check=True)
    require(local_path(ROOT, path).read_bytes() == raw, "Log changed during replay")
    header, *rows, footer = map(json.loads, raw.splitlines())
    report = render(header, rows, footer, digest)
    output = local_path(ROOT, Path("reports", run + ".md"))
    output.parent.mkdir(exist_ok=True)
    if output.exists():
        require(output.read_text(encoding="utf8") == report, "Existing report differs")
    else:
        with output.open("x", encoding="utf8") as f:
            f.write(report)
    print("Verified", output.relative_to(ROOT))


if __name__ == "__main__":
    main()
