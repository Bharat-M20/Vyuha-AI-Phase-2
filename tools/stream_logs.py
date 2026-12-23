"""Forward newline-delimited Zeek connections or Suricata EVE alerts to Vyuha."""
import argparse
from getpass import getpass
import hashlib
import json
import os
from pathlib import Path
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def sender(server, key):
    parsed = urlsplit(server)
    if (not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment
            or parsed.path not in ("", "/")
            or not (parsed.scheme == "https" or (parsed.scheme == "http" and
                    parsed.hostname in ("127.0.0.1", "localhost", "::1")))):
        raise ValueError("Use a local HTTP or trusted HTTPS server origin")
    opener = build_opener(NoRedirect())

    def post(data):
        request = Request(server.rstrip("/") + "/api/ingest", data=data, headers={
            "Authorization": "Bearer " + key, "Content-Type": "application/json"})
        try:
            with opener.open(request, timeout=30) as response:
                if response.status != 204:
                    summary = json.load(response)
                    print(f'{summary["imported"]} imported, {summary["duplicates"]} duplicates', flush=True)
        except HTTPError as error:
            if error.code == 400:
                # One malformed record must not discard the rest of a batch.
                rows = json.loads(data)
                if isinstance(rows, list) and len(rows) > 1:
                    for row in rows:
                        post(json.dumps([row], separators=(",", ":")).encode())
                    return
                print("Skipped one record rejected by the server", file=sys.stderr)
                return
            if error.code < 500 and error.code != 429:
                raise SystemExit(f"Collector stopped (HTTP {error.code}). Check server and key.") from None
            raise
    return post


def checkpoint(stream, offset):
    stat = os.fstat(stream.fileno())
    stream.seek(max(0, offset - 128))
    signature = hashlib.sha256(stream.read(min(128, offset))).hexdigest()
    return {"file": [stat.st_dev, stat.st_ino], "offset": offset, "tail": signature}


def save(path, state):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(state), encoding="utf-8")
    temp.replace(path)


def poll(path, state, post, from_start=False):
    with path.open("rb") as stream:
        if state.exists():
            saved = json.loads(state.read_text(encoding="utf-8"))
            offset = saved["offset"]
            if checkpoint(stream, offset) != saved:  # Rotation or truncation
                offset = 0
        else:
            offset = 0 if from_start else stream.seek(0, os.SEEK_END)
            save(state, checkpoint(stream, offset))
        stream.seek(offset)
        batch = []
        size = 2
        for _ in range(100):
            start = stream.tell()
            line = stream.readline(95001)
            if not line.endswith(b"\n"):
                if len(line) > 95000:
                    raise SystemExit(f"Line exceeds 95 KB at byte {start}. Supply filtered JSON logs.")
                stream.seek(start)  # Incomplete write
                break
            try:
                row = json.loads(line)
                if not isinstance(row, dict):
                    raise ValueError()
                if row.get("event_type") != "alert" and "uid" not in row:
                    continue
                payload = json.dumps(row, separators=(",", ":"), allow_nan=False).encode()
            except (ValueError, RecursionError):
                print(f"Skipped invalid JSON at byte {start}", file=sys.stderr)
                continue
            if len(payload) > 94997:
                raise SystemExit(f"Encoded record exceeds 95 KB at byte {start}.")
            if size + len(payload) + 1 > 95000:
                stream.seek(start)
                break
            batch.append(payload)
            size += len(payload) + 1
        end = stream.tell()
        if batch:
            post(b"[" + b",".join(batch) + b"]")
        if end != offset:
            save(state, checkpoint(stream, end))
        return end != offset


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path)
    parser.add_argument("--server", default="http://127.0.0.1:8080")
    parser.add_argument("--state", type=Path)
    parser.add_argument("--from-start", action="store_true", help="Include existing lines on first run")
    parser.add_argument("--once", action="store_true", help="Drain complete lines and exit")
    args = parser.parse_args()
    key = os.environ.get("VYUHA_COLLECTOR_KEY") or getpass("Collector key: ").strip()
    post = sender(args.server, key)
    identity = hashlib.sha256((args.server + str(args.log.resolve())).encode()).hexdigest()[:16]
    state = args.state or Path.home() / (".vyuha-" + identity + ".json")
    if state.resolve() == args.log.resolve() or state.with_suffix(".tmp").resolve() == args.log.resolve():
        parser.error("Choose a checkpoint separate from the log")
    last = float("-inf")
    delay = 1
    while True:
        try:
            if time.monotonic() - last >= 30:
                args.log.stat()
                post(b'{"heartbeat":true}')
                last = time.monotonic()
            progressed = poll(args.log, state, post, args.from_start)
            delay = 1
            if not progressed:
                if args.once:
                    return
                time.sleep(1)
        except (URLError, ConnectionError, TimeoutError, FileNotFoundError) as error:
            if args.once:
                raise
            print(f"{type(error).__name__}, retrying in {delay}s", file=sys.stderr)
            time.sleep(delay)
            delay = min(delay * 2, 30)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
