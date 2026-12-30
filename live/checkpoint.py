"""Pinned, non-executable LFM3 artifacts. Run this file to fetch or verify them."""
import hashlib
import urllib.request
from pathlib import Path

MODEL = "LiquidAI/LFM3-1.7B"
REV = "f72dfe953f534820b0cbbbff63b003fd2d43ced5"
ROOT = Path(__file__).resolve().parents[1] / ".local" / "models" / REV
FILES = {
    "LICENSE": "4d28ca14dedc0b3d0fcc2b3339f0e79931faa33874f3d24f522183a8fc70068c",
    "config.json": "8c6ae8b8f6d88c87cfb98cf4b5e34e943d0ee07e24215c4121b3159a46e1399d",
    "generation_config.json": "0095ba7158e938b1e2d3082d412f00d8be85e42cbbd7608b63866f7a081cf270",
    "tokenizer_config.json": "bf028f813efc6137bc07ed045cafe71820df9a5e26a38e39954706ed1e30a457",
    "special_tokens_map.json": "7946f864cbfb62a1b041bda937244210a1a87f4a6cab3a48b791131b2cd57f88",
    "chat_template.jinja": "9587f19b9e5a7bff8fb919556267f33fa886c7dce6818a68fe074175b616a094",
    "tokenizer.json": "7e226e34bface23ccf6e495d157bf77186c1c30a7659880e1a8994db528c3701",
    "model.safetensors": "135922caef64e81e52af88ede8b7c3ddaa9d6da220a9737fb3065275dbfb4330",
}


def verify(download=False):
    ROOT.mkdir(parents=True, exist_ok=True)
    for name, expected in FILES.items():
        path = ROOT / name
        source = path
        if download and not path.exists():
            url = f"https://huggingface.co/{MODEL}/resolve/{REV}/{name}"
            source = path.with_suffix(".part")
            with urllib.request.urlopen(url, timeout=90) as response, source.open("wb") as out:
                while block := response.read(1024 * 1024):
                    out.write(block)
        with source.open("rb") as data:
            if hashlib.file_digest(data, "sha256").hexdigest() != expected:
                raise ValueError(f"SHA-256 mismatch: {name}")
        if source != path:
            source.replace(path)


if __name__ == "__main__":
    verify(download=True)
    print(f"{MODEL}@{REV} SHA-256 OK")
