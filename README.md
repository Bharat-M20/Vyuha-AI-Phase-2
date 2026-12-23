# Vyuha AI · Phase 2

A shared incident workspace built with React, Express, Socket.IO and MongoDB. The Python service provides a separate offline classifier benchmark and model inference API. Development takes place on `develop`.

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

The seven scenarios are brute force, port scan, DDoS, suspicious login, SQL injection indicators, insider threat indicators and abnormal data transfer. Each creates one synthetic alert and one incident. The lab exercises team workflows without generating network traffic to targets or running ML inference.

Brute force sets five simulated failures and a lab lock for the selected target. **Reset lab state** clears only that target's simulated lock and attempts. It preserves alerts, incidents and history. Real account access, passwords and sessions are independent. The last 15 lab actions are shared across operators and refresh on reconnect.

## Sensor events

Admins and analysts can import up to 100 records per batch under **Sensor events**. The UI accepts JSON arrays or newline-delimited JSON up to 95 KB. The API accepts one JSON object or an array at `POST /api/events` with a Bearer token.

- Zeek connection JSON requires ts in Unix seconds, uid, id.orig_h and id.resp_h.
- Suricata EVE alerts require event_type set to alert, timestamp, src_ip, dest_ip, alert.signature and alert.severity from 1 to 3. Severity 1 opens an incident. Other alert levels create alerts only.

Use authorized records. The server stores a normalized subset and deduplicates it by organization. The latest 100 events appear by observation time. These are sensor findings, with no automatic ML inference or network containment. Imports write multiple documents without a transaction. Check for partial records if the database fails during an import.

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
python -m unittest app.tests.test_phase2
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

- In backend run `npm test` with an isolated local MongoDB instance. TEST_MONGO_URI defaults to mongodb://127.0.0.1:27017. Tests create and drop a unique temporary database.
- In frontend/vyuha-ai run `npm run lint` and `npm run build`.
- In ai-service run `python -m unittest app.tests.test_phase2`. Tests use synthetic data and model doubles. Install the benchmark dependencies to include the SHAP test.

## Deployment limits

Use one Node instance. Presence and socket revocation are local to that instance. Cross-instance messaging, distributed rate limiting, email verification, MFA, recovery, live sensor streaming, production secret management and externally validated models remain future work. Before sharing over the internet, provision TLS with WebSocket forwarding, authenticated database access, monitoring and backups. Configure a separate Phase 2 database for all users.

### Browser smoke test

Run this against a disposable local instance. The test registers an admin, analyst and viewer in separate browser contexts. It checks the live roster, simulates a lock for the viewer, verifies a reset by the analyst and checks that the viewer receives a note without editing access. It also verifies benchmark navigation, role restrictions, threshold controls, matrix display and JSON export. It leaves that organization and its test data in the local database.

```sh
python -m pip install playwright
python -m playwright install chromium
TEST_PORT=8080 python tests/team_browser.py
```

Set CHROMIUM_PATH to use an existing Chromium binary. For Docker builds behind a TLS-inspecting proxy, the optional BuildKit secret npm_ca accepts a trusted PEM certificate for npm installation only.
