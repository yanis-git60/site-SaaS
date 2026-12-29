from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from urllib.parse import unquote, urlsplit
from build import DIST, ALLOW


class Static(SimpleHTTPRequestHandler):
    def handle(self):
        try:
            super().handle()
        except (ConnectionResetError, BrokenPipeError):
            # Un onglet peut fermer une connexion anticipée avant la requête.
            return

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        name = "index.html" if path == "/" else path[1:]
        if (
            not path.startswith("/")
            or name not in ALLOW
            or not (DIST / name).resolve().is_relative_to(DIST)
        ):
            self.send_error(404)
            return
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    from functools import partial

    with ThreadingHTTPServer(
        ("127.0.0.1", int(os.getenv("PORT", "4173"))),
        partial(Static, directory=str(DIST)),
    ) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
