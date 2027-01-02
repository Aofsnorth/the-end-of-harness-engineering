"""Render the audited V6 tables using Quarto's embedded Pandoc Lua filter."""
import argparse

from replica_setup import ROOT
from replica_report import render_quarto
from report_lang import add_argument, template


def render(lang="en"):
    output = render_quarto(template(ROOT, "capstone", lang))
    html = output.read_text(encoding="utf8")
    required = (("LiquidAI/LFM3-1.7B", "Nanbeige/Nanbeige4.3-3B", "V6 local", "Calls")
                if lang == "en" else
                ("LiquidAI/LFM3-1.7B", "Nanbeige/Nanbeige4.3-3B", "V6 lokal", "Panggilan"))
    if any(t not in html for t in required) or 'id="v6-results"' in html:
        raise ValueError("Main report was not completely rendered")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    add_argument(parser)
    render(parser.parse_args().lang)
