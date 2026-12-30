"""Single-process, loopback-only text inference. All model data comes from a local profile."""
import argparse
from http.server import BaseHTTPRequestHandler, HTTPServer
import json

from portable_runtime import PortableRuntime, load_profile, read_object


def validate_request(payload, model):
    if (not isinstance(payload, dict) or set(payload) - {"model", "messages", "tools"}
            or payload.get("model") != model or payload.get("tools", []) != []):
        raise ValueError("Invalid model, tools or arguments")
    messages = payload.get("messages")
    if not isinstance(messages, list) or len(messages) != 2:
        raise ValueError("Expected two messages")
    for message, role in zip(messages, ("system", "user")):
        if (not isinstance(message, dict) or set(message) != {"role", "content"}
                or message["role"] != role or not isinstance(message["content"], str)
                or not message["content"].strip()):
            raise ValueError("Expected text-only system and user messages")
    return messages


def probe(runtime):
    out = runtime.infer([
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Reply with the single word OK."}])
    return dict(kind="text", execution=False, valid=bool(out["text"].strip()), response=out["text"])


class Handler(BaseHTTPRequestHandler):
    def send(self, status, data):
        body = json.dumps(data).encode("utf8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/v1/meta" or "Origin" in self.headers:
            return self.send(403, {})
        self.send(200, self.server.runtime.info)

    def do_POST(self):
        if self.path != "/v1/infer" or "Origin" in self.headers:
            return self.send(403, {})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if (not 1 <= size <= 65536 or "Transfer-Encoding" in self.headers
                    or self.headers.get_content_type() != "application/json"):
                raise ValueError("Invalid envelope")
            payload = read_object(self.rfile.read(size))
            runtime = self.server.runtime
            messages = validate_request(payload, runtime.info["model"])
            result = runtime.infer(messages)
        except (ValueError, TypeError, KeyError, RecursionError):
            return self.send(400, {"error": "Invalid request"})
        except RuntimeError:
            return self.send(500, {"error": "Inference failed"})
        self.send(200, result)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", required=True)
    parser.add_argument("--port", type=int, default=31804)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Invalid port")
    with HTTPServer(("127.0.0.1", args.port), Handler) as server:
        runtime = PortableRuntime(load_profile(args.profile))
        runtime.info["probe"] = probe(runtime)
        if not runtime.info["probe"]["valid"]:
            raise RuntimeError("Empty text probe")
        server.runtime = runtime
        print(json.dumps(runtime.info), flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
