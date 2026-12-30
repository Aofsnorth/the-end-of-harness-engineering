"""Run one V6 block. Additional compatible profiles always have extension status."""
import argparse
from http.server import HTTPServer
import os
from pathlib import Path
import re
import subprocess
from threading import Thread

from fresh import runtime
from portable_runtime import PortableRuntime, load_profile
from portable_serve import Handler, probe


def run(key, name):
    if any(not re.fullmatch("[a-z0-9-]{1,60}", part) for part in (key, name)):
        raise ValueError("Invalid profile or run ID")
    if any(Path("logs", name + suffix).exists() for suffix in (".jsonl", ".jsonl.sha256")):
        raise FileExistsError(name)
    cli = Path("live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js")
    sol = Path(".local/sol/src/sol-pi/index.ts")
    env = dict(os.environ, TEOHE_PI_JS=str(cli.resolve(strict=True)),
               TEOHE_SOL_TS=str(sol.resolve(strict=True)))
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = (runtime(key) if key in ("lfm3", "nanbeige") else
                          PortableRuntime(load_profile(Path("data/profiles", key + ".json"))))
        check = probe(server.runtime)
        if not check["valid"]:
            raise ValueError("Empty probe")
        server.runtime.info["probe"] = check
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            print("Probe OK", server.runtime.info["model"], flush=True)
            command = ["pixi", "run", "--locked", "node", "cli.mts", "v6", "live",
                       key, name, str(server.server_port)]
            return subprocess.run(command, env=env, check=False).returncode
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("key")
    parser.add_argument("name")
    args = parser.parse_args()
    raise SystemExit(run(args.key, args.name))
