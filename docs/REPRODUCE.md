# Research lab guide

## Run and demonstrate

From an existing Phase 2 checkout on Windows, keep your original JWT_SECRET in the root .env file or the current PowerShell environment. Reusing the secret preserves existing sessions. Keep the existing MongoDB volume.

```powershell
cd D:\Vyuha-AI-2\Vyuha-AI-Phase-2
git switch develop
git pull --ff-only origin develop
docker compose up --build -d
```

1. Sign in as an administrator or analyst. Open [Research lab](http://localhost:8080/research). Viewers cannot access this feature.
2. In **Synthetic lab**, move the replay slider to the start, then the end. Select a candidate and an edge. Compare the final withheld forecast with the actual later target, the learned mask and the score after dropping individual events. The synthetic case is shared across deployments.
3. In **Isolated observations**, import [isolated.json](examples/isolated.json). Switch to **Team observations** to confirm separation. In **Sensor events** or a linked incident, use the evidence link to see an event-time graph window, ATT&CK findings when present, and the six-feature attribution when the original classifier and measurements are available. The graph takes up to 60 interactions by observation time. A late import can change a historical window.
4. In **Experiments**, compare temporal and static models. Choose each transfer capture. Inspect macro F1, recall and the SHAP contributions. **Decoy simulator** shows what the learned policy would select under different contexts and resource loads. It cannot change any service.
5. In **Intelligence**, export the current feed before replacing it. Only an administrator can replace it. [indicators.json](examples/indicators.json) is a historical example for a disposable organization. Its age is intentional. The main app makes no external intelligence requests.

## Observation contract

POST a JSON array to `/api/research/observations?source=isolated` for lab work or use `source=team` for authorized team evidence. The UI accepts arrays or JSON Lines, up to 200 rows and 95 KB per upload. Imports append, so avoid repeating the same file. Use pseudonyms. Only supply observed relationships.

| Field | Meaning |
|---|---|
| source, target | Nonempty local labels up to 80 characters, keyed by type |
| sourceType, targetType | user, host, server, ip, service, process, asset |
| kind | authenticates, connects, executes, accesses, serves, decoy |
| at | Unix seconds, including fractions |
| risk | Evidence score from 0 to 1 |

Zeek and Suricata still enter through the [existing sensor pipeline](../README.md). Flows contribute endpoint and observed port relationships. User, process and asset links require explicit observations. Imported Cowrie and decoy records are restricted to the isolated view. Only allowlisted connection, closure and login status events are converted. Do not upload raw logs containing credentials.

For an independent benign observation, run `python tools/lab_evidence.py` and import the JSON output in **Isolated observations**. It creates a disposable loopback connection and a temporary file. Its four records alone fall below the prediction threshold.

## Optional private graph explanations

The normal build includes the held-out example mask and dynamic counterfactuals. To compute GNNExplainer masks for imports too, use the override from the repository root. Allow additional disk space for CPU PyTorch.

```sh
docker compose -f compose.yaml -f compose.research.yaml up --build -d
```

The FastAPI process and its Redis cache have no published ports. Only the app connects to the worker. The worker sees node types, numeric indices, relative time and evidence features. The cache holds masks and scores under a content digest for five minutes with disk persistence disabled. Treat derived data as private. The app checks the worker's scores against the current Node model and falls back to sensitivity analysis on mismatch, contention or timeout. Run only on a trusted local deployment. To run manually in a separate Python 3.12 environment under ai-service, install requirements-explainer.txt after CPU PyTorch, start `python -m uvicorn research.service:app --host 127.0.0.1 --port 8000` and set RESEARCH_EXPLAINER_URL to http://127.0.0.1:8000 on a local Node process. Redis is optional in this mode.

## Cowrie isolation check

The lab has its own Compose project, network mode none, no host ports, no application mounts and no database access. Its two local volumes retain lab configuration and logs. Keep them private. The following commands read the SSH banner from inside the container and export the last 200 supported metadata records. No login is needed.

```sh
docker compose -f compose.lab.yaml up -d
docker compose -f compose.lab.yaml logs --tail 5
docker compose -f compose.lab.yaml exec -T cowrie /cowrie/cowrie-env/bin/python3 -c "import socket; s=socket.create_connection(('127.0.0.1',2222),timeout=4); print(s.recv(80)); s.close()"
python tools/cowrie_export.py
docker compose -f compose.lab.yaml down
```

Save the JSON output as UTF-8 for **Isolated observations**. In Windows PowerShell, use `python tools/cowrie_export.py | Set-Content -Encoding UTF8 cowrie.json`. Maintain isolation and keep all raw logs outside Git.

## Intelligence exchange

The app accepts a bounded STIX 2.1 subset of up to 200 objects with exact IPv4 or IPv6 equality patterns, valid_from, optional valid_until, confidence from 0 to 100 and one verdict label, malicious or benign. It skips unsupported patterns, revoked entries and ambiguous labels. Export rebuilds normalized indicators with fresh identifiers. Compound patterns, arbitrary metadata and original identifiers do not round-trip. The existing ATT&CK mappings cover T1046, T1110, T1071, T1041 and T1190. These are review hints.

Run the optional command from ai-service with requests installed. It writes a bundle for manual inspection and import. Use a trusted HTTPS TAXII 2.1 collection objects endpoint, optionally setting TAXII_TOKEN. The client reads one page and warns when more pages exist. Check labels and the object count before importing.

```sh
python -m research.intelligence taxii "$TRUSTED_OBJECTS_URL" --output indicators.json
python -m research.intelligence virustotal "$AUTHORIZED_PUBLIC_IP" --output vt.json
```

External IP reputation lookups send the specific address to the chosen provider. Use only approved public addresses. Choose virustotal with VT_API_KEY, abuseipdb with ABUSEIPDB_KEY or otx with OTX_KEY. These commands do not read application records. Provider-specific heuristics are weak evidence. Inspect results, especially OTX pulse associations, before importing. An empty result carries no benign verdict.

## Retraining and versioning

Use a separate Python 3.12 environment for research. The existing application inference environment has different pins. Commands below use a POSIX shell from ai-service. The four training modules write aggregate JSON and learned parameters. Rebuilding the app picks up changes to bundled artifacts.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements-research.txt
export OMP_NUM_THREADS=1
python -m research.graph
python -m research.memory
python -m research.decoys
```

A custom graph input is a JSON array of at least 30 cases. Each contains nodes with unique id, type and optional numeric intel in [0,1], chronological edges with source and target node IDs, kind, risk and at, plus nextTarget and nextAt from a later independently observed label. Use at least three entities. See `sample` in [graph.py](../ai-service/research/graph.py) for an example. Keep inventories and context fixed to information available at prediction time. The chronological split rejects overlap across boundaries and exactly repeated edge lists. Independently check session and host leakage. Use `python -m research.graph --episodes private.json --output research-runs/private`. The result contains the first test episode. Keep private outputs outside the shared app artifacts.

### Capture provenance

Use locally authorized copies of [CICIDS2017](https://www.unb.ca/cic/datasets/ids-2017.html) and [CSE-CIC-IDS2018](https://www.unb.ca/cic/datasets/ids-2018.html). This run used the [2017 CSV mirror](https://huggingface.co/datasets/c01dsnap/CIC-IDS2017/tree/main) and [2018 public archive](https://registry.opendata.aws/cse-cic-ids2018/), under Processed Traffic Data for ML Algorithms. Put the named source files under datasets. The projection creates new files and rejects truncated requested ranges. Compare the projected audit hashes with the [bundled report](../backend/src/modules/research/detection.json) before comparing values.

```sh
python -m research.captures 2017 datasets/Tuesday-WorkingHours.pcap_ISCX.csv datasets/tuesday.csv --limit 440000
python -m research.captures 2017 datasets/Friday-WorkingHours-Afternoon-DDos.pcap_ISCX.csv datasets/ddos.csv --limit 220000
python -m research.captures 2017 datasets/Friday-WorkingHours-Afternoon-PortScan.pcap_ISCX.csv datasets/scan.csv --limit 280000
python -m research.captures 2018 datasets/Wednesday-14-02-2018_TrafficForML_CICFlowMeter.csv datasets/cse.csv --limit 900000
python -m research.detection datasets/tuesday.csv --test "CICIDS2017 · DDoS" datasets/ddos.csv --test "CICIDS2017 · PortScan" datasets/scan.csv --test "CSE-CIC-IDS2018 · Feb 14" datasets/cse.csv --output research-runs/transfer
```

For [ToN-IoT](https://research.unsw.edu.au/projects/toniot-datasets), select network data with duration in seconds, src_pkts, dst_pkts, src_bytes, dst_bytes and type. Project using `python -m research.captures ton datasets/network.csv datasets/ton.csv`. Review the exporters' byte semantics before adding another test capture. Keep the independent UNSW-NB15 benchmark separate.

### Experiment tools and checks

Run `python -m research.track graph --output research-runs/profile` to record wall time, sampled process RSS and code digest locally. With requirements-experiments.txt installed, use `python -m research.track --mlflow graph --output research-runs/profile` for local MLflow or `python -m research.graph --tune --output research-runs/tuned` for Optuna temperature search using only the calibration split. The published results used the fixed grid. For optional DVC versioning initialize DVC at the repo root once, then run `dvc repro` under ai-service. The pipeline records data and code hashes in dvc.lock and caches experiment outputs locally. Keep raw data private and preserve your licensed source copies.

From the repository root, run `node tools/research_profile.mjs` to measure synthetic inference. Run `npm test` from backend with TEST_MONGO_URI pointing at a disposable MongoDB instance. Run `npm run lint` and `npm run build` from frontend/vyuha-ai. With a disposable server running, Python Playwright and Chromium available, run `python tests/research_browser.py` from the root. Set TEST_PORT and CHROMIUM_PATH as needed. Run `python -m unittest research.test_inputs` in ai-service to check offline input conversions.
