"""Render a separate report without altering the archived research."""
import json
import os
from pathlib import Path
import sys

from audit_transfer import require
from replica_setup import find_exe, run_step


def fmt_sec(ms):
    return "NA" if ms is None else f"{ms / 1000:.2f}"


def fmt_num(val):
    return "NA" if val is None else f"{val:.1f}"


def fmt_p(val):
    return "NA" if val is None else f"{val:.4f}"


def format_markdown(report, *, quarto=False):
    lines = []
    if quarto:
        lines.extend(
            [
                "---",
                f'title: "Replikasi eksperimen TEOHE V6 ({report["runId"]})"',
                "format:",
                "  html:",
                "    embed-resources: true",
                "---",
                "",
            ]
        )
    else:
        lines.append(f"# Replikasi eksperimen TEOHE V6 ({report['runId']})")
        lines.append("")
    lines.extend(
        [
            f"Dibuat pada `{report['generatedAtUtc']}`",
            "",
            f"- Kecocokan status lulus dan galat dengan arsip **{report['overallAgreedTrials']}/{report['overallTotalTrials']}**",
            f"- Rencana, penguji, revisi, batas, kalibrasi, runtime, prompt sistem, Pi dan SoL-Pi sesuai **{'Ya' if report['allIdentityMatched'] else 'Tidak'}**",
            f"- Jumlah percobaan dengan galat saat replikasi **{report['totalReplicationErrors']}**",
            "",
            "> Kolom awal mengacu pada arsip, kolom baru pada replikasi. Waktu dan jawaban bisa berubah akibat perangkat, presisi numerik dan beban sistem. Kode keluar 1 atau 2 menandakan masalah saat eksekusi. Audit log terpisah tidak mengetahui kode keluar proses awal.",
            "",
        ]
    )
    for model in report["models"]:
        lines.extend(
            [
                f"## {model['model']}",
                "",
                f"- Revisi `{model['revision']}`",
                f"- SHA-256 arsip `{model['originalChecksum']}`",
                f"- SHA-256 replikasi `{model['replicationChecksum']}`",
                f"- Kode keluar proses `{model['runnerExitCode'] if model['runnerExitCode'] is not None else 'tidak tercatat'}`",
                f"- Perangkat `{model['originalHardware']}` → `{model['replicationHardware']}`",
                f"- Waktu kalibrasi `{model['originalSetupMs']} ms` → `{model['replicationSetupMs']} ms`",
                f"- Status lulus dan galat yang sama **{model['agreedTrials']}/{model['totalTrials']}**",
                f"- Token pesan sistem per panggilan (dihitung terpisah) {model['referenceMessages']['systemTokens']} → {model['replicationMessages']['systemTokens']}",
                f"- Panggilan V6 dengan respons terukur {model['referenceMessages']['v6']['calls']} → {model['replicationMessages']['v6']['calls']}",
                "",
                "| Strategi | Lulus awal | Lulus baru | Selisih | Galat baru | dtk/lulus awal | dtk/lulus baru | token/lulus awal | token/lulus baru | dtk awal | dtk baru |",
                "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
            ]
        )
        for arm in model["arms"]:
            lines.append(
                f"| {arm['label']} | {arm['originalPassed']}/{arm['n']} | "
                f"{arm['replicationPassed']}/{arm['n']} | {arm['deltaPassed']:+d} | "
                f"{arm['replicationErrors']} | {fmt_sec(arm['originalChargedMsPerPass'])} | "
                f"{fmt_sec(arm['replicationChargedMsPerPass'])} | {fmt_num(arm['originalTokensPerPass'])} | "
                f"{fmt_num(arm['replicationTokensPerPass'])} | {fmt_sec(arm['originalMs'])} | "
                f"{fmt_sec(arm['replicationMs'])} |"
            )
        po = model["primaryContrastV6VsV4"]["original"]
        pr = model["primaryContrastV6VsV4"]["replication"]
        lines.extend(
            [
                "",
                "### Perbandingan utama V6 dengan V4",
                "",
                "| Data | Menang | Seri | Kalah | p eksak McNemar | Mendominasi | Titik impas (soal) |",
                "|---|---:|---:|---:|---:|---|---:|",
                f"| Arsip | {po['wins']} | {po['ties']} | {po['losses']} | {fmt_p(po['exact'])} | {'Ya' if po['dominates'] else 'Tidak'} | {po['breakEvenTasks'] if po['breakEvenTasks'] is not None else 'NA'} |",
                f"| Replikasi | {pr['wins']} | {pr['ties']} | {pr['losses']} | {fmt_p(pr['exact'])} | {'Ya' if pr['dominates'] else 'Tidak'} | {pr['breakEvenTasks'] if pr['breakEvenTasks'] is not None else 'NA'} |",
                "",
            ]
        )
        if model["mismatches"]:
            lines.extend(
                [
                    "### Soal dengan perubahan hasil",
                    "",
                    "| Strategi | Soal | Lulus awal | Lulus baru | Galat baru |",
                    "|---|---|---|---|---|",
                ]
            )
            for m in model["mismatches"]:
                err = m["replicationError"] or ""
                lines.append(
                    f"| {m['arm']} | {m['task']} | {m['originalPass']} | {m['replicationPass']} | `{err}` |"
                )
            lines.append("")
        else:
            lines.extend(["Seluruh status lulus dan galat sesuai dengan arsip. Waktu dan teks jawaban dapat berbeda.", ""])
        failed_ids = [k for k, v in model["identity"].items() if not v]
        if failed_ids:
            lines.extend([f"Identitas yang berbeda meliputi `{', '.join(failed_ids)}`", ""])
    return "\n".join(lines).rstrip() + "\n"


def write_report_files(report_dir, report):
    report_dir.mkdir(parents=True, exist_ok=False)
    json_path = report_dir / "comparison.json"
    md_path = report_dir / "comparison.md"
    qmd_path = report_dir / "replication.qmd"
    json_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8", newline="\n")
    md_path.write_text(format_markdown(report, quarto=False), encoding="utf8", newline="\n")
    qmd_path.write_text(format_markdown(report, quarto=True), encoding="utf8", newline="\n")
    return json_path, md_path, qmd_path


def render_quarto(qmd_path):
    env = dict(os.environ)
    if sys.platform == "win32":
        prefix = os.environ.get("CONDA_PREFIX")
        dom = os.environ.get("DENO_DOM_PLUGIN")
        if prefix and dom:
            deno = find_exe("deno")
            bin_dir = Path(prefix) / "Library/bin"
            quarto_js = bin_dir / "quarto.js"
            env.update(
                QUARTO_BIN_PATH=str(bin_dir),
                QUARTO_DENO_DOM=dom,
                DENO_NO_UPDATE_CHECK="1",
            )
            cmd = [
                deno,
                "run",
                "--cached-only",
                "--unstable-kv",
                "--unstable-ffi",
                "--no-config",
                "--no-lock",
                "--allow-all",
                "--no-check",
                "--v8-flags=--enable-experimental-regexp-engine",
                quarto_js,
                "render",
                qmd_path.name,
            ]
        else:
            cmd = [find_exe("quarto"), "render", qmd_path.name]
    else:
        if "DENO_DOM_PLUGIN" in os.environ:
            env["QUARTO_DENO_DOM"] = os.environ["DENO_DOM_PLUGIN"]
        cmd = [find_exe("quarto"), "render", qmd_path.name]
    run_step(cmd, cwd=qmd_path.parent, env=env)
    html_path = qmd_path.with_suffix(".html")
    require(html_path.is_file(), f"Quarto output missing: {html_path}")
    return html_path
