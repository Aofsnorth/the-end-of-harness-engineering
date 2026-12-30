"""Run a single local experiment and close the loopback server on exit."""
from http.server import HTTPServer
import os
from pathlib import Path
import subprocess
import sys
from threading import Thread

from serve import Handler, Runtime, probe


def experiment(args):
    cli = Path("live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js")
    sol = Path(".local/sol/src/sol-pi/index.ts")
    env = dict(os.environ, TEOHE_PI_JS=str(cli.resolve(strict=True)),
               TEOHE_SOL_TS=str(sol.resolve(strict=True)))
    if len(args) == 2 and args[0] == "--confirm":
        name = args[1]
        action = ["confirm", "live", name]
    else:
        name, repeats, arms, tasks = args
        action = ["live", name, repeats, arms, tasks]
    if Path("logs", name + ".jsonl").exists():
        raise FileExistsError(name)
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = Runtime()
        check = probe(server.runtime)
        if not check["valid"]:
            raise ValueError("Tool format failed")
        server.runtime.info["probe"] = check
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            print("Probe passed", server.runtime.info["model"], flush=True)
            command = ["pixi", "run", "--locked", "node", "cli.mts", *action,
                       str(server.server_port)]
            return subprocess.run(command, env=env, check=False).returncode
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    if len(sys.argv) != 5 and not (len(sys.argv)==3 and sys.argv[1]=="--confirm"):
        sys.exit("session.py <name> <repeats> <arms> <tasks> | --confirm <name>")
    sys.exit(experiment(sys.argv[1:]))
