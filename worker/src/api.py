import asyncio
import json
from http.server import BaseHTTPRequestHandler
from src.pipeline.runner import process_pipeline


class handler(BaseHTTPRequestHandler):
    """Internal Vercel Python service entrypoint for ROMRadar worker."""

    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.rstrip("/") in ("", "/health"):
            self._send_json(200, {"ok": True, "service": "worker"})
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self):
        if self.path.rstrip("/") == "/run":
            try:
                asyncio.run(process_pipeline())
                self._send_json(200, {"ok": True, "status": "completed"})
            except Exception as err:
                self._send_json(500, {"ok": False, "error": str(err)})
            return
        self._send_json(404, {"error": "Not found"})
