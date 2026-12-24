"""Project locally obtained CIC, CSE-CIC or ToN-IoT network CSVs without identifiers."""

import argparse
import csv
from pathlib import Path

NORMALIZED = ["dur", "spkts", "dpkts", "sbytes", "dbytes", "Label"]
SCHEMAS = {
    "2017": [
        "Flow Duration",
        "Total Fwd Packets",
        "Total Backward Packets",
        "Total Length of Fwd Packets",
        "Total Length of Bwd Packets",
        "Label",
    ],
    "2018": [
        "Flow Duration",
        "Tot Fwd Pkts",
        "Tot Bwd Pkts",
        "TotLen Fwd Pkts",
        "TotLen Bwd Pkts",
        "Label",
    ],
    "ton": ["duration", "src_pkts", "dst_pkts", "src_bytes", "dst_bytes", "type"],
}


def project(source, output, schema, limit=None):
    with (
        source.open(encoding="latin1", newline="") as inp,
        output.open("x", newline="", encoding="utf8") as out,
    ):
        rows = csv.reader(inp)
        names = [s.strip() for s in next(rows)]
        indices = [names.index(name) for name in SCHEMAS[schema]]
        writer = csv.writer(out)
        writer.writerow(NORMALIZED)
        count = 0
        for row in rows:
            if len(row) != len(names):
                continue
            projected = [row[i].strip() for i in indices]
            if schema == "ton":
                try:
                    projected[0] = float(projected[0]) * 1e6
                except ValueError:
                    continue
                if projected[-1].lower() == "normal":
                    projected[-1] = "BENIGN"
            writer.writerow(projected)
            count += 1
            if limit and count >= limit:
                break
        if limit and count < limit:
            raise ValueError("Requested range exceeds available complete rows")
        return count


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("schema", choices=SCHEMAS)
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--limit", type=int)
    a = p.parse_args()
    print(project(a.source, a.output, a.schema, a.limit))
