"""Private loopback transport. Only text is returned, no generated commands are run."""
import argparse
import json
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from runtime import Runtime


def probe(runtime):
    tool = {"type": "function", "function": {
        "name": "lookup", "description": "Look up a book by title",
        "parameters": {"type": "object", "properties": {"title": {"type": "string"}},
                       "required": ["title"]}}}
    result = runtime.infer([{"role": "user", "content": "Call lookup for the book Dune. Use the tool."}], [tool])
    pattern = r"<tool_call>\s*<function=lookup>\s*<parameter=title>\s*Dune\s*</parameter>\s*</function>\s*</tool_call>"
    return dict(valid=bool(re.fullmatch(pattern, result["text"].strip())), response=result["text"],
                execution=False, schema=tool)


class Handler(BaseHTTPRequestHandler):
    def send(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/v1/meta":
            self.send(200, self.server.runtime.info)
        else:
            self.send(404, {})

    def do_POST(self):
        if self.path != "/v1/infer" or self.headers.get("Origin"):
            return self.send(403, {})
        try:
            size = int(self.headers["Content-Length"])
            if not 1 <= size <= 65536:
                raise ValueError("size")
            q = json.loads(self.rfile.read(size))
            if q["model"] != self.server.runtime.info["model"]:
                raise ValueError("wrong model")
            result = self.server.runtime.infer(q["messages"], q.get("tools", []))
        except (KeyError, ValueError, TypeError) as error:
            return self.send(400, {"error": type(error).__name__})
        except RuntimeError as error:
            return self.send(500, {"error": type(error).__name__})
        self.send(200, result)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=31804)
    server = HTTPServer(("127.0.0.1", parser.parse_args().port), Handler)
    server.runtime = Runtime()
    server.runtime.info["probe"] = probe(server.runtime)
    print(json.dumps(server.runtime.info), flush=True)
    server.serve_forever()
