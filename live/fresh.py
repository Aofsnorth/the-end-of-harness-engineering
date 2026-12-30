"""One GPU at a time. Use each profile's separately locked Python environment."""
import argparse
from http.server import HTTPServer
import os
from pathlib import Path
import re
import subprocess
from threading import Thread

from portable_runtime import PortableRuntime, load_profile
from portable_serve import Handler, probe


def runtime(key):
    if key == "nanbeige":
        from nanbeige_runtime import NanbeigeRuntime
        return NanbeigeRuntime()
    if key == "lfm3":
        return PortableRuntime(load_profile("data/profiles/lfm3.json"))
    raise ValueError("Unplanned engine")


def run(key, name):
    if not re.fullmatch("[a-z0-9-]{1,60}", name):
        raise ValueError("Expected a lowercase run ID")
    if any(Path("logs", name + suffix).exists() for suffix in (".jsonl", ".jsonl.sha256")):
        raise FileExistsError(name)
    cli = Path("live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js")
    sol = Path(".local/sol/src/sol-pi/index.ts")
    env = dict(os.environ, TEOHE_PI_JS=str(cli.resolve(strict=True)),
               TEOHE_SOL_TS=str(sol.resolve(strict=True)))
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = runtime(key)
        check = probe(server.runtime)
        if not check["valid"]:
            raise ValueError("Empty probe")
        server.runtime.info["probe"] = check
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            print("Text probe OK", server.runtime.info["model"], flush=True)
            command = ["pixi", "run", "--locked", "node", "cli.mts", "fresh", "live",
                       key, name, str(server.server_port)]
            return subprocess.run(command, env=env, check=False).returncode
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("key", choices=["lfm3", "nanbeige"])
    parser.add_argument("name")
    args = parser.parse_args()
    raise SystemExit(run(args.key, args.name))
