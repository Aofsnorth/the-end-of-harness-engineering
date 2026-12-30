"""Only normalized Pi text requests can reach the V7 loopback model."""
from portable_runtime import read_object
from portable_serve import Handler as TextHandler, validate_request


def count_tokens(runtime, messages):
    """Apply the loaded checkpoint's actual template, including the generation prefix."""
    tokenizer = runtime.tokenizer
    rendered = tokenizer.apply_chat_template(
        messages, tokenize=False, add_generation_prompt=True, enable_thinking=False,
    )
    size = len(tokenizer.encode(rendered, add_special_tokens=False))
    system = len(tokenizer.encode(messages[0]["content"], add_special_tokens=False))
    limit, output = runtime.info["context"], runtime.info["maxOutput"]
    return dict(input=size, systemStandalone=system, rendered=rendered,
                maxOutput=output, context=limit, fits=0 < size <= limit - output)


def measured_infer(runtime, messages):
    # Recount here even when a caller skipped /count or changed a message afterwards.
    prediction = count_tokens(runtime, messages)
    if not prediction["fits"]:
        raise ValueError("Context limit")
    result = runtime.infer(messages)
    if any(prediction[k] != result.get(k) for k in ("input", "systemStandalone", "rendered")):
        raise RuntimeError("Tokenizer preflight mismatch")
    return result


class Handler(TextHandler):
    timeout = 10

    def log_request(self, code="-", size="-"):
        # Untrusted request paths may contain secrets. The runner records each event.
        pass

    def local(self):
        host = f"127.0.0.1:{self.server.server_port}"
        return (self.client_address[0] == "127.0.0.1" and "Origin" not in self.headers
                and self.headers.get_all("Host") == [host])

    def do_GET(self):
        if not self.local():
            return self.send(403, {})
        super().do_GET()

    def do_POST(self):
        if not self.local() or self.path not in ("/v1/count", "/v1/infer"):
            return self.send(403, {})
        try:
            lengths = self.headers.get_all("Content-Length", [])
            if (len(lengths) != 1 or not 1 <= int(lengths[0]) <= 65536
                    or "Transfer-Encoding" in self.headers
                    or self.headers.get_content_type() != "application/json"):
                raise ValueError("Invalid envelope")
            raw = self.rfile.read(int(lengths[0]))
            if len(raw) != int(lengths[0]):
                raise ValueError("Truncated request")
            runtime = self.server.runtime
            messages = validate_request(read_object(raw), runtime.info["model"])
            if messages[0]["content"] != self.server.system:
                raise ValueError("Unexpected system prompt")
            action = count_tokens if self.path == "/v1/count" else measured_infer
            result = action(runtime, messages)
        except (ValueError, TypeError, KeyError, RecursionError):
            return self.send(400, {"error": "Invalid request"})
        except RuntimeError:
            return self.send(500, {"error": "Inference failed"})
        self.send(200, result)
