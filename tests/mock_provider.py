"""Loopback model fixture for requests launched by the browser suite."""
import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        self.reply(200 if self.path == "/health" else 404)

    def reply(self, status):
        self.send_response(status)
        self.end_headers()

    def do_POST(self):
        if self.path != "/v1/chat/completions":
            self.reply(404)
            return
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if body["model"] == "failure":
            self.reply(503)
            return
        selected = json.loads(body["messages"][1]["content"])["selection"]
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        chunks = ("译文：", selected)
        try:
            for chunk in chunks:
                if "Annotation turns" in selected:
                    time.sleep(0.6)
                payload = {"choices": [{"delta": {"content": chunk}}]}
                self.wfile.write(f"data: {json.dumps(payload)}\n\n".encode())
                self.wfile.flush()
            self.wfile.write(b"data: [DONE]\n\n")
        except (BrokenPipeError, ConnectionResetError):
            pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8766), Fixture).serve_forever()
