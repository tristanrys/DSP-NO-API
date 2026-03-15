"""
AudiVo - Local Server
Run this instead of Live Server to fix the CORS error.

HOW TO RUN:
1. Open terminal in your project folder
2. Type: python server.py
3. Open browser and go to: http://localhost:8000
"""

import http.server
import socketserver

PORT = 8000

class CORSHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # These two headers are required for Transformers.js to work
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def log_message(self, format, *args):
        print(f"  → {args[0]} {args[1]}")

print(f"\n✅ AudiVo server running!")
print(f"👉 Open your browser and go to: http://localhost:{PORT}")
print(f"   Press Ctrl+C to stop the server.\n")

with socketserver.TCPServer(("", PORT), CORSHandler) as httpd:
    httpd.serve_forever()