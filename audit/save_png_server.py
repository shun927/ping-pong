from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import re


OUTPUT_DIR = Path(__file__).resolve().parent
SAFE_NAME = re.compile(r"^[0-9]{2}-[a-z0-9-]+\.png$")


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        name = parse_qs(urlparse(self.path).query).get("name", [""])[0]
        if not SAFE_NAME.fullmatch(name):
            self.send_error(400, "invalid filename")
            return

        length = int(self.headers.get("Content-Length", "0"))
        data = self.rfile.read(length)
        (OUTPUT_DIR / name).write_bytes(data)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()

    def log_message(self, *_args):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 4174), Handler).serve_forever()
