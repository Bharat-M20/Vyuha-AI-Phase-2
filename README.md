# Vyuha AI · Phase 2

[Dashboard and feature guide](docs/DASHBOARD.md)

A shared incident workspace built with React, Express, Socket.IO and MongoDB. New sensor imports run through a versioned flow model inside Node. Python provides training, offline comparison and a separate optional inference API. Development takes place on `develop`.

## Research lab

Administrators and analysts can open [Research lab](http://localhost:8080/research) after signing in. Replay a synthetic case, inspect evidence from a sensor event or linked incident, compare the measured experiments, explore the simulated decoy policy and review STIX indicator context. Imported data stays within its organization. Isolated observations have a separate graph.

The normal build includes trained research artifacts. It preserves the deployed flow classifier. **The experimental flow detectors missed all retained scans at their test cutoff.** All rankings on imported data are exploratory. The decoy simulator has no control over infrastructure.

- [Research report and paper draft](docs/RESEARCH.md) covers research questions, results and limitations.
- [Demo and reproduction guide](docs/REPRODUCE.md) covers the observation schema, training, local explanation worker and isolated Cowrie lab.

## Run locally

Use a fresh database for Phase 2. Legacy accounts and records without an organization are excluded. Do not point this build at the original project's database.

### Docker Compose

From the repository root, set a persistent random secret in your environment or an ignored root .env file. For a temporary local run you can use the following commands.

```sh
export JWT_SECRET="$(openssl rand -hex 32)"
docker compose up --build
```

Open [Vyuha AI](http://localhost:8080/register). The app listens on loopback and MongoDB persists in a named volume. Reuse the secret across restarts to preserve existing sessions. This setup is for local evaluation. It includes the web app and database. Python inference runs separately.

### Node and MongoDB

Use Node 24 and MongoDB 8. Start MongoDB, then run the backend and frontend in separate terminals from the repository root.

```sh
cd backend
npm ci
export JWT_SECRET="$(openssl rand -hex 32)"
export MONGO_URI=mongodb://127.0.0.1:27017/vyuha_ai_phase2
npm start
```

```sh
cd frontend/vyuha-ai
npm ci
npm run dev
```

Open [the development app](http://localhost:5173/register). Vite proxies /api and /socket.io to port 5000. To serve a single built app, run `npm run build` in the frontend directory, then start the backend with `SERVE_UI=true` and set `CLIENT_ORIGIN` to the browser origin. Keep secrets out of Git. Gemini chat is disabled unless GEMINI_API_KEY is configured in the backend. When enabled, prompts go to Google.

## Try a shared investigation

1. Register with **Create organization**. You become the administrator of a new team, even if another organization has the same name.
2. Open **Team**, enter a new email, select Analyst or Viewer, and generate a code. Share it privately. No email is sent. Each code works once, expires after 24 hours and is replaced if reissued.
3. In separate browser profiles choose **Join with code** and register using the invited addresses. A single email supports one organization. Team lists members, presence and your sessions. Role changes and suspension revoke existing sessions.
4. As an admin or analyst open **Threat Simulation**, select a teammate by email or use the demo account, then choose a scenario and click **Launch Simulation**. Simulated records appear in the feeds with a Lab label and are excluded from operational metrics and reports.
5. Open **Incidents**, inspect the record, assign an investigator and add a note. Watch the update from another signed-in browser. Viewers can read. Analysts and admins can resolve. Conflicting assignments are rejected and simultaneous notes append independently.

Passwords require 10 or more characters and at most 72 bytes. Five failed attempts lock the account for 15 minutes. Sessions last 24 hours and are stored per browser tab. Closing a tab removes its local token. Use logout or Team to revoke a session on the server.

## Threat Simulation Lab

The dropdown lists registered members of the current organization, including viewers, plus a demo account. If an email is missing, check **Team**. A pending invitation or an account created under a separate organization will not be listed.

The nine exercises cover brute force, port scan, DDoS, suspicious login, SQL injection indicators, insider threat indicators, abnormal data transfer, phishing and malware. Each creates one synthetic alert and incident. [Evaluator mode](docs/EVALUATION.md) compares rule-based lab controls with independent CICIDS2017 predictions for four supported scenarios. No exercise sends network traffic to a target.

[Run a two-browser exercise](docs/EXERCISES.md) to see the target notification, choose mitigation, time recovery, replay the incident and download a report. The active monitor and personal notices apply to new exercises. Automatic containment begins after 15 seconds and recovery completes after two minutes unless an operator intervenes.

Brute force sets five simulated failures and a lab lock for the selected target. **Reset lab state** clears only that target's simulated lock and attempts. It preserves alerts, incidents and history. Real account access, passwords and sessions are independent. The last 15 lab actions are shared across operators and refresh on reconnect.

## Sensor events and live scoring

Admins and analysts can import up to 100 records per batch under [Sensor events](http://localhost:8080/events). Upload a JSON array or newline-delimited JSON up to 95 KB. The authenticated API accepts one JSON object or an array at `POST /api/events`. The server scores new records during ingestion and shares updates with the signed-in team. There is no background packet capture. No Python service, external API or extra download is needed for scoring.

For a quick check in a **disposable test organization**, import [examples/zeek-review.json](examples/zeek-review.json). With flow-v1 expect three imported records, two scored and one flagged. The synthetic examples are stored as ordinary sensor records. Escalating one creates an operational incident. They have historical timestamps and can fall outside the latest 100 on busy teams.

| Source | Required to import | Additional fields for scoring |
| --- | --- | --- |
| Zeek conn | ts (Unix seconds), uid, id.orig_h, id.resp_h | proto, duration (seconds), orig_pkts, resp_pkts, orig_ip_bytes, resp_ip_bytes |
| Suricata EVE alert | event_type set to alert, timestamp, src_ip, dest_ip, alert.signature, alert.severity (1–3) | proto, flow.start (or flow.age in seconds if start is absent), flow.pkts_toserver, flow.pkts_toclient, flow.bytes_toserver, flow.bytes_toclient |

Scoring supports TCP and UDP. It requires nonnegative measurements and at least one originating packet. For Suricata, elapsed time runs from flow.start to the alert timestamp. Missing measurements, an unsupported protocol or an unavailable model leave the record unscored with a reason. Prior records retain their original assessments. Reimporting an existing event skips it, even after a model change.

- Open **Active model** to check the selected version, held-out results and class recall. Expand any scored row to see the six measured inputs. Scores are uncalibrated. A 100% score can occur in a pure training leaf and does not establish malicious activity.
- **Awaiting review** shows pending model flags at or above 95%, behavioral anomalies and correlated patterns without an incident. An admin or analyst can select **Open incident** after checking the underlying evidence. The server permits one incident per event, even during concurrent requests. Viewers can inspect results. Opening or resolving an incident does not block traffic.
- Suricata alerts retain their original severity. Severity 1 opens an incident automatically even if the model score is low or missing. Other levels create alerts. Risk uses the highest of the rounded score out of 100, the applicable sensor floor (90, 60 or 30 for high, medium or low) and any behavioral or correlation floor. Choose **Open by risk first** in Incidents to prioritize open work, using severity for incidents without a score.
- Only import authorized logs. The latest 100 records appear by observation time. Events are deduplicated per organization. Alerts and incidents affect operational metrics. Writes span multiple documents without a transaction, so check for partial records after a database failure.

### Continuous monitoring

The included Python 3 collector follows a growing JSON log. Run it on a machine with read access to an authorized Zeek conn.log or Suricata eve.json. The sensor handles network capture. The collector reads one file, skips unrelated EVE event types, and sends complete lines to `POST /api/ingest`. You can run a separate process per log.

1. In **Sensor events**, an admin selects **Create collector key**. Copy the key before leaving. It allows ingestion for that organization only. The server stores a digest. One key can be active per organization. Revoking it stops all associated collectors. The issuing admin and organization must remain active.
2. Run the command below in PowerShell from the repository root, using the path to your sensor JSON log. Enter the key at the hidden prompt. For managed services you can instead supply the VYUHA_COLLECTOR_KEY environment variable through a secret manager.
3. Leave the process running. Use **Log collector** to check activity. A heartbeat is sent every 30 seconds. A check-in older than 90 seconds shows as stale. Status reflects the last contact for the shared key. It does not confirm packets are arriving.

```powershell
py tools/stream_logs.py "C:\sensors\conn.log"
```

The default URL is http://127.0.0.1:8080. For a remote server supply a trusted HTTPS origin with `--server`. Redirects are disabled. The collector starts at the end of the log on the first run. Add `--from-start` to include existing lines. Checkpoints in the user's home directory are specific to the server and log path. Use a distinct `--state` file per organization and process. Complete lines resume after restart. Changed file identities, truncation or a changed checkpoint suffix restart reading at byte zero. Keep rotated logs for reconciliation because rotation between polls can miss unread lines.

Transient failures retry with backoff. Duplicate records are skipped by the server. Invalid JSON or rejected rows are reported and skipped. Lines over 95 KB stop collection. Inspect the collector output and provision log retention according to local policy. This deployment targets low-volume teams. Each imported row creates an activity log and live updates.

### Try all six features in a disposable organization

Use a fresh test organization. The included examples create ordinary records. Create a collector key and run this test from the repository root.

```powershell
py tools/stream_logs.py examples/monitor.ndjson --from-start --once
```

The first run imports 11 synthetic observations. The last one sends 120,000 bytes after ten flows with a median of 345 bytes. It also completes a sequence of five distinct destination ports. In **Patterns**, check the **Behavior** and **Correlation** evidence and follow the [MITRE ATT&CK T1046](https://attack.mitre.org/techniques/T1046/) link. Open an incident, add a note, then select **Download investigation report** in its details. The server generates a text report using current case data, sample observations, notes and review guidance. It labels simulations separately. Only team members with access to the incident can retrieve it. Treat exported reports as sensitive.

**How detections work**

Each incoming event uses up to 200 previously stored observations for the same organization and source address in the preceding seven days. The server sorts each batch by observation time. Findings are snapshots. Late arrivals and concurrent batches do not recompute earlier results.

- The volume rule compares 10–50 earlier measured flows of the same sensor type and protocol. Sent bytes must exceed 65,536, five times the median, and the median plus six scaled median absolute deviations. This is a heuristic.
- Correlation flags at least five distinct destination ports between the same hosts or three Suricata alerts between them within five minutes. Use numeric `id.resp_p` or `dest_port` for port correlation. A finding raises review priority to at least 80. It does not automatically block traffic.
- Port fan-out suggests T1046. Suricata rule metadata in `alert.metadata.mitre_technique_id` can supply T1046, T1110, T1071, T1041 or T1190. These technique suggestions require validation. A metadata tag alone does not raise risk.

### Analyst feedback

In **Sensor events**, admins and analysts can use **Label for retraining** on a scored flow and select the verified class. The latest label and reviewer appear alongside the original prediction. Concurrent edits require a refresh. Normal clears a pending review and preserves existing incidents. Labels do not change the running model.

An admin can **Export labels** for up to 10,000 reviewed flows in the organization. The CSV contains the six input fields and reviewed class. It excludes IP addresses, notes, timestamps and identities. Keep the file private. Never use the synthetic demo labels for a deployed model. Inspect labels for errors and duplicate examples before training. Models are shared across organizations, so only train on records authorized for that use.

To include reviewed rows, save the CSV in ai-service/datasets and append `--feedback datasets/reviewed-flows.csv` to the training command below. Feedback augments training only. Unknown classes and matches against the retained evaluation set stop training. Evaluate on an independent holdout and compare the candidate before activation.

### Model evidence and limits

The bundled flow-v1 uses a binary decision tree for detection. At a score of 50% or above a second decision tree suggests an attack family. It weights samples by inverse square root of family frequency to emphasize rarer attacks. Both use depth 12, minimum leaf size 20 and seed 42. The family suggestion is independent of the higher review threshold.

Using the UNSW-NB15 split described below, 143,229 TCP/UDP rows trained the trees. Removing 28,087 test rows that matched training inputs at float32 precision left 44,426 test flows. At the 95% review threshold, the detector flagged 8,300 attacks and 712 normal flows, missing 8,028 attacks. It cleared 27,386 normal flows. This is a review aid with limited coverage. Counters and direction conventions can differ across sensors and datasets. Validate locally before operational reliance.

Compared with equal sample weights, family weighting increased Backdoor recall from 42.1% to 78.9% and Shellcode recall from 22.2% to 59.9%. Exploits recall fell from 91.0% to 78.3% and macro F1 fell from 41.10% to 40.91%. These results use the 50% classification cutoff. The six-input sensor model is separate from the 39-feature offline comparison.

### Retrain, activate and roll back

Use the Python benchmark environment and the two CSVs described below. From ai-service run the following command to create a new version. For custom labeled CSVs include proto (tcp or udp), dur in seconds, spkts, dpkts, sbytes, dbytes and attack_cat (Normal or a family name). Use independent training and evaluation captures with normal traffic and at least two attack families each. Choose an accurate dataset name.

```sh
python -m app.training.sensor datasets/UNSW_NB15_testing-set.csv datasets/UNSW_NB15_training-set.csv --version flow-v2 --dataset UNSW-NB15
```

The command writes a new JSON model to backend/src/modules/events/models and refuses to overwrite a version. It includes the trees, input hashes and aggregate evaluation metrics. Only use trusted, shareable model artifacts. The selected version applies to every organization. Review the metrics, then set FLOW_MODEL_VERSION=flow-v2 in the root .env and run `docker compose up --build -d` from the repository root. Check **Active model**. To roll back, select flow-v1 and restart with the same command. A missing or invalid selection disables scoring while imports continue.

## Offline classifier comparison

Admins and analysts can open **Model comparison** at [/models](http://localhost:8080/models) immediately after starting Compose. Select a classifier to explore per-class metrics, a confusion matrix, and the tradeoff between false alarms and missed attacks. Download JSON includes all aggregate results and input file hashes. These are offline measurements. Neither the controls nor the benchmark change live alerts, simulations or sensor imports.

### Public benchmark

The bundled report uses the [UNSW-NB15 dataset](https://research.unsw.edu.au/projects/unsw-nb15-dataset) by N. Moustafa and J. Slay (2015). It combines normal and attack traffic in a historical testbed. The evaluation covers nine attack categories plus BENIGN.

- Training used 175,341 rows. Of 82,332 original test rows, 8,683 matched training feature vectors and were excluded before evaluation. Within-split repetitions remain. This filtered evaluation differs from studies using the unfiltered split.
- The pipeline uses 39 numeric features. It excludes id, the binary label and three categorical fields (proto, service and state). Normal maps to BENIGN and attack_cat supplies the class. The seed is 42. Timings depend on hardware.
- Models are logistic regression, decision tree, random forest, extra trees, Gaussian naive Bayes and histogram gradient boosting. The ranking uses multiclass macro F1. The top decision tree achieved 78.57% accuracy and 53.29% macro F1. It recognized only about 6.6% of Backdoor flows as that specific class.
- The table and confusion matrix use the highest-scoring class. The slider instead flags a flow when 1 − P(BENIGN) reaches the chosen cutoff. This binary score also underlies ROC AUC and average precision. Scores are uncalibrated. Choose deployment thresholds on separate validation traffic and retest on fresh captures.
- Tree SHAP shows average absolute contributions to that binary score on a fixed random sample of 32 test flows for decision tree, random forest and extra trees. The script checks that signed contributions plus baseline reconstruct each score. This small sample gives an illustration of model behavior, with no assurance it represents rare classes.

### Reproduce or evaluate your own captures

Use a separate Python 3.12 environment from the inference service. From the repository root run the following commands.

```sh
cd ai-service
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-benchmark.txt
python -m unittest app.tests.test_phase2 app.tests.test_sensor
```

On Windows PowerShell activate with `.\.venv\Scripts\Activate.ps1` after creating the environment. To reproduce the public results download the two split CSVs from the [Kaggle mirror](https://www.kaggle.com/datasets/mrwellsdavid/unsw-nb15) into ai-service/datasets. This mirror reverses the filenames relative to the published split sizes. Pass the 175,341-row file first. Compare SHA-256 values with backend/src/modules/dashboard/unsw-reference.json.

```sh
python -m app.training.benchmark datasets/UNSW_NB15_testing-set.csv datasets/UNSW_NB15_training-set.csv --dataset unsw-nb15 --explain
```

For custom captures use identical numeric feature columns, a Label column containing BENIGN and attack labels, and optionally SourceFile. Split by collection period or source before running. Remove identifiers and features derived from the expected label. Exact cross-split feature overlap is rejected for custom captures.

```sh
python -m app.training.benchmark datasets/train.csv datasets/holdout.csv --explain
```

Both commands replace ai-service/saved_models/benchmark.json. Refresh **Model comparison → Local report** or **Security Reports → AI Model Performance** to see it. This deployment-wide report is shared across organizations. Use only data whose aggregate metrics, feature and class names can be shared with all admins and analysts. No raw captures or fitted weights are exported. Omit `--explain` to skip SHAP computation.

## Optional inference API

The optional FastAPI service requires trusted artifacts in ai-service/saved_models. To train locally on CICIDS2017, put compatible CSVs in datasets/raw and run the following from ai-service with a separate virtual environment active.

```sh
python -m pip install -r requirements.txt
python -m app.training.prepare_dataset
python -m app.training.train_random_forest
python -m app.training.train_isolation_forest
python -m app.training.train_xgboost
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

The existing training pipeline uses a stratified random split. Validate generalization separately. Use /predict with features in the saved column order. /predict-event builds synthetic features and is for demonstrations only. Both endpoints accept optional assetCriticality. The triage score is capped at 100 and equals (85 + impact weight) × estimated non-benign probability plus 15 for an Isolation Forest anomaly. Standard (default), high and critical assets have weights of 0, 10 and 20. Responses include riskFactors, modelAttackScores and modelsDisagree. Disagreement means model scores fall on opposite sides of the 0.5 cutoff. This heuristic requires calibration on representative traffic. Never load untrusted joblib artifacts.

## Verification

- From the repository root run `python tests/test_stream.py` to test checkpoints, rotation, retry handling and batching.

- In backend run `npm test` with an isolated local MongoDB instance. TEST_MONGO_URI defaults to mongodb://127.0.0.1:27017. Tests create and drop a unique temporary database.
- In frontend/vyuha-ai run `npm run lint` and `npm run build`.
- In ai-service run `python -m unittest app.tests.test_phase2 app.tests.test_sensor`. Tests use synthetic data and model doubles. Install the benchmark dependencies to include the SHAP test.

## Deployment limits

Use one Node instance. Presence and socket revocation are local to that instance. Cross-instance messaging, distributed rate limiting, email verification, MFA, recovery, production secret management and externally validated models remain future work. Before sharing over the internet, provision TLS with WebSocket forwarding, authenticated database access, monitoring and backups. Configure a separate Phase 2 database for all users.

### Browser smoke test

Run this against a disposable local instance. The test registers an admin, analyst and viewer in separate browser contexts. It checks the live roster, simulates a lock for the viewer, verifies a reset by the analyst and checks that the viewer receives a note without editing access. It also verifies benchmark navigation, role restrictions, threshold controls, matrix display, JSON export, scored log import, escalation to a linked incident, report downloads, collector ingestion, pattern detection, analyst feedback, CSV export and key revocation. Use the default flow-v1 model for the test. It leaves that organization and its test data in the local database.

```sh
python -m pip install playwright
python -m playwright install chromium
TEST_PORT=8080 python tests/team_browser.py
```

Set CHROMIUM_PATH to use an existing Chromium binary. For Docker builds behind a TLS-inspecting proxy, the optional BuildKit secret npm_ca accepts a trusted PEM certificate for npm installation only.
