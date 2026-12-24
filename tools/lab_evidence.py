"""Observe a disposable loopback connection and temporary file read, with local aliases."""

import json
import socket
import tempfile
from time import time


def collect():
    events = []

    def record(a, u, b, v, kind):
        events.append(
            dict(
                source=a,
                sourceType=u,
                target=b,
                targetType=v,
                kind=kind,
                at=time(),
                risk=0,
            )
        )

    with socket.socket() as listener, tempfile.TemporaryFile() as document:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        listener.settimeout(3)
        record("Python probe", "process", "Local machine", "host", "executes")
        record("Local machine", "host", "Loopback listener", "service", "serves")
        with socket.create_connection(listener.getsockname(), timeout=3) as client:
            conn, addr = listener.accept()
            with conn:
                record(addr[0], "ip", "Loopback listener", "service", "connects")
                client.sendall(b"observation")
                conn.settimeout(3)
                document.write(conn.recv(32))
                document.seek(0)
                if document.read():
                    record(
                        "Python probe", "process", "Temporary file", "asset", "accesses"
                    )
    return events


if __name__ == "__main__":
    print(json.dumps(collect(), indent=2))
