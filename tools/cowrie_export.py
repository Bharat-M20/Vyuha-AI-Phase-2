"""Export only supported Cowrie metadata from the isolated Compose project."""

import subprocess
from pathlib import Path

EXPORT = """
from collections import deque
import json
kinds = {'cowrie.session.connect','cowrie.session.closed','cowrie.login.failed','cowrie.login.success'}
records = deque(maxlen=200)
with open('var/log/cowrie/cowrie.json') as logs:
    for line in logs:
        event = json.loads(line)
        if event.get('eventid') in kinds and event.get('src_ip'):
            records.append({k:event[k] for k in ('eventid','src_ip','timestamp')})
print(json.dumps(list(records)))
"""

if __name__ == "__main__":
    subprocess.run(
        [
            "docker",
            "compose",
            "-f",
            "compose.lab.yaml",
            "exec",
            "-T",
            "cowrie",
            "/cowrie/cowrie-env/bin/python3",
            "-c",
            EXPORT,
        ],
        cwd=Path(__file__).resolve().parents[1],
        check=True,
    )
