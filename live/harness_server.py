"""Serve the pinned Nanbeige engine across the single-turn CLI comparison."""
import argparse
from http.server import HTTPServer
import json
from pathlib import Path
import re

from nanbeige_runtime import NanbeigeRuntime
from portable_serve import Handler, probe


def serve(name):
    if not re.fullmatch("[a-z0-9-]{1,55}", name):
        raise ValueError("Invalid server session")
    root = Path(".local") / name
    root.mkdir(exist_ok=False)
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = NanbeigeRuntime()
        check = probe(server.runtime)
        if not check["valid"]:
            raise RuntimeError("Empty model probe")
        server.runtime.info["probe"] = check
        server.timeout = 1
        (root / "port").write_text(str(server.server_port), encoding="ascii")
        print(json.dumps(dict(port=server.server_port, mode=server.runtime.info["effectiveMode"])),
              flush=True)
        try:
            while not (root / "stop").exists():
                server.handle_request()
        finally:
            (root / "port").unlink()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    serve(parser.parse_args().name)
