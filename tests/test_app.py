import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app  # noqa: E402


class QuietHandler(app.Handler):
    def log_message(self, *args):
        pass


class ApiTest(unittest.TestCase):
    def setUp(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.url = f"http://127.0.0.1:{server.server_port}"

    def get(self, path):
        with urllib.request.urlopen(self.url + path, timeout=5) as response:
            return json.load(response)

    def test_health(self):
        self.assertEqual(self.get("/health"), {"status": "ok"})

    def test_items(self):
        self.assertEqual(self.get("/items"), {"items": app.ITEMS})

    def test_unknown_path_is_404(self):
        with self.assertRaises(urllib.error.HTTPError) as raised:
            self.get("/nope")
        raised.exception.close()
        self.assertEqual(raised.exception.code, 404)


if __name__ == "__main__":
    unittest.main()
