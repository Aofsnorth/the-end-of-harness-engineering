"""Run a Pi reference block and the entire frozen transfer schedule against one GPU process."""
import argparse
from http.server import HTTPServer
import os
from pathlib import Path
import re
import subprocess
from threading import Thread

from nanbeige_runtime import NanbeigeRuntime
from portable_serve import Handler, probe


def run(name, probe_only=False):
    if not re.fullmatch("[a-z0-9-]{1,55}", name):
        raise ValueError("Expected a new lowercase run name")
    blocks = [("one-shot", name + "-pi"), ("transfer", name)]
    for _, run_id in blocks:
        if any(Path("logs", run_id + ext).exists() for ext in (".jsonl", ".jsonl.sha256")):
            raise FileExistsError(run_id)
    cli = Path("live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js")
    sol = Path(".local/sol/src/sol-pi/index.ts")
    env = dict(os.environ, TEOHE_PI_JS=str(cli.resolve(strict=True)),
               TEOHE_SOL_TS=str(sol.resolve(strict=True)))
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = NanbeigeRuntime()
        check = probe(server.runtime)
        if not check["valid"]:
            raise ValueError("Empty text probe")
        server.runtime.info["probe"] = check
        print("Text probe OK", server.runtime.info["model"], server.runtime.info["linear4bit"],
              "NF4 layers", flush=True)
        if probe_only:
            return 0
        subprocess.run(["pixi", "run", "--locked", "node", "--input-type=module", "-e",
                        "import {verifyPlan} from './src/supplement/plan.mts'; verifyPlan();"],
                       env=env, check=True)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            status = 0
            for cmd, run_id in blocks:
                args = ["pixi", "run", "--locked", "node", "cli.mts", cmd, "live",
                        "nanbeige", run_id, str(server.server_port)]
                code = subprocess.run(args, env=env, check=False).returncode
                if code not in (0, 2):
                    return code
                status = max(status, code)
            return status
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--probe-only", action="store_true")
    args = parser.parse_args()
    raise SystemExit(run(args.name, args.probe_only))
