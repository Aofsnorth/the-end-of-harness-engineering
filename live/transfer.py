"""One locked experiment on a local checkpoint. The temporary server closes on exit."""
import argparse
from http.server import HTTPServer
import os
from pathlib import Path
import re
import subprocess
from threading import Thread

from portable_runtime import PortableRuntime, load_profile
from portable_serve import Handler, probe


def run(key, name):
    if not re.fullmatch("[a-z0-9-]{1,60}", key) or not re.fullmatch("[a-z0-9-]{1,64}", name):
        raise ValueError("Expected a lowercase profile key and run ID")
    if Path("logs", name + ".jsonl").exists() or Path("logs", name + ".jsonl.sha256").exists():
        raise FileExistsError(name)
    cli = Path("live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js")
    sol = Path(".local/sol/src/sol-pi/index.ts")
    env = dict(os.environ, TEOHE_PI_JS=str(cli.resolve(strict=True)),
               TEOHE_SOL_TS=str(sol.resolve(strict=True)))
    profile = load_profile(Path("data/profiles", key + ".json"))
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = PortableRuntime(profile)
        check = probe(server.runtime)
        if not check["valid"]:
            raise ValueError("Empty text probe")
        server.runtime.info["probe"] = check
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            print("Text probe returned a response", profile["model"], flush=True)
            command = ["pixi", "run", "--locked", "node", "cli.mts", "transfer", "live",
                       key, name, str(server.server_port)]
            return subprocess.run(command, env=env, check=False).returncode
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("key")
    parser.add_argument("run_id")
    args = parser.parse_args()
    raise SystemExit(run(args.key, args.run_id))
