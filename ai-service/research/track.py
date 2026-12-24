"""Measure local retraining cost and optionally log the aggregate run to local MLflow."""

import argparse
import hashlib
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import psutil


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "experiment", choices=["graph", "memory", "decoys", "detection"]
    )
    parser.add_argument("--mlflow", action="store_true")
    parser.add_argument("arguments", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    start = time.perf_counter()
    process = subprocess.Popen(
        [sys.executable, "-m", "research." + args.experiment, *args.arguments]
    )
    child = psutil.Process(process.pid)
    peak = 0
    while process.poll() is None:
        try:
            peak = max(peak, child.memory_info().rss)
        except psutil.NoSuchProcess:
            break
        time.sleep(0.1)
    if process.wait():
        raise SystemExit(process.returncode)
    result = dict(seconds=time.perf_counter() - start, peakMiB=peak / 2**20)
    folder = Path("research-runs")
    folder.mkdir(exist_ok=True)
    run = dict(
        experiment=args.experiment,
        at=datetime.now(timezone.utc).isoformat(),
        metrics=result,
        code=hashlib.sha256(
            Path(__file__).with_name(args.experiment + ".py").read_bytes()
        ).hexdigest(),
    )
    with (folder / "runs.jsonl").open("a", encoding="utf8") as out:
        out.write(json.dumps(run) + "\n")
    if args.mlflow:
        import mlflow

        mlflow.set_tracking_uri((folder / "mlruns").resolve().as_uri())
        mlflow.set_experiment("vyuha")
        with mlflow.start_run(run_name=args.experiment):
            mlflow.log_param("code", run["code"])
            mlflow.log_metrics(result)
    print(result)


if __name__ == "__main__":
    main()
