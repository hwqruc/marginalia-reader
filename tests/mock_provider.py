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
        supplied = json.loads(body["messages"][1]["content"])
        analysis = "materials" in supplied
        selected = supplied.get("selection","")
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        if "core_context" in supplied:
            assert set(supplied)=={"selection","instructions","mode","core_context"}
            assert len(selected)<=5000
            chunks=(json.dumps({"replacement":selected+" Make that warrant explicit.","reason":"State the relationship explicitly."}),)
        elif "sources" in supplied:
            sources=supplied["sources"]
            quote="Read for the work a passage performs."
            source=next((item for item in sources if quote in item["text"]),None)
            refs=[{"id":source["id"],"quote":quote}] if source else []
            if "Return only JSON" in body["messages"][0]["content"]:
                data={"sections":[{"category":"challenge","text":"Distinguish what a passage contributes to the argument.","citations":refs}],
                      "proposals":[
                        {"destination":"node","title":"Read for the work","text":"Recognize the function of each passage.",
                         "reason":"The guide explicitly recommends it.","category":"challenge","citations":refs},
                        {"destination":"question","title":"How should I test a warrant?","text":"Compare the warrant with its source.",
                         "reason":"The guide encourages direct verification.","citations":[{"id":"missing","quote":"A fabricated quotation."}]}]}
                chunks=(json.dumps(data),)
            else:
                citation=f" [[{source['id']}|{quote}]]" if source else ""
                chunks=("## Reading practice\n\nRecognize what the passage contributes. "+citation,"\n\nA formula example: $a^2+b^2=c^2$.")
        elif analysis:
            materials = supplied["materials"]
            if "Map the author" in body["messages"][0]["content"]:
                material = next((item for item in materials if "Read for the work" in item["text"]), materials[0])
                data = {"nodes":[
                    {"id":"good","title":"Read for the work","text":"The guide asks readers to recognize a passage's task.",
                     "category":"insight","material":material["id"],"quote":"Read for the work a passage performs."},
                    {"id":"bad","title":"Untraceable result","text":"This node tests the missing quotation indicator.",
                     "category":"finding","material":material["id"],"quote":"The test source has no such quotation."}],
                     "links":[{"start":"good","end":"bad","relation":"qualifies"}]}
            elif "Help the reader" in body["messages"][0]["content"]:
                data = {"answer":"Start by distinguishing the observation from the reasoning it supports."}
            else:
                data = {"findings":[{"text":"Check whether both sources specify comparable conditions.",
                                     "references":[item["id"] for item in materials[:2]]}]}
            chunks = (json.dumps(data),)
        else:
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
