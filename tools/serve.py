"""Serve the site locally (and to your network) for previewing.

    python3 tools/serve.py            # http://localhost:8000 and http://<this-computer's-IP>:8000
    python3 tools/serve.py 8080       # another port

Like `python3 -m http.server --directory site`, but every response says
`Cache-Control: no-cache`, so browsers always check for a newer copy and never show a page
from before your last edit (unchanged files still come back as a quick 304).
"""
import functools
import http.server
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / 'site'


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    # The default backlog of 5 drops connections when a page asks for many files at once.
    request_queue_size = 128
    daemon_threads = True


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = functools.partial(Handler, directory=str(SITE))
    with Server(('', port), handler) as httpd:
        print('Serving %s at http://localhost:%d (Ctrl+C to stop)' % (SITE, port))
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
