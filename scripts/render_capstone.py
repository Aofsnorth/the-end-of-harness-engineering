"""Render the audited V6 tables using Quarto's embedded Pandoc Lua filter."""
from replica_setup import ROOT
from replica_report import render_quarto


def render():
    output = render_quarto(ROOT / "reports/capstone.qmd")
    html = output.read_text(encoding="utf8")
    required = ("LiquidAI/LFM3-1.7B", "Nanbeige/Nanbeige4.3-3B", "V6 lokal", "Panggilan")
    if any(t not in html for t in required) or 'id="v6-results"' in html:
        raise ValueError("Main report was not completely rendered")


if __name__ == "__main__":
    render()
