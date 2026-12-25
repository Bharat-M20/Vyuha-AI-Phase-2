# Demonstrating Vyuha AI

Start the normal Compose application. The portable models ship in the app. In **Threat Simulation**, enable **Evaluator mode** and use a second browser profile for the viewer. Launch a fresh exercise. Existing incidents retain the evidence that was recorded at the time.

1. Choose DDoS. The simulated rate exceeds the 1,200 req/s policy threshold. At 15 seconds the default cap admits 900 of 12,450 req/s. Select **Test service** to query the current control. The alternative scrubbing strategy admits 600. Availability is a capacity estimate of 800 divided by admitted load, capped at 100%. Legitimate demand stays at 400. Recovery reduces excess demand. The application never sends this traffic.
2. Look at the stored stage snapshots and the separate flow prediction. Change the model selection to inspect scores and calculations. Under feature calculations compare each input with its benign training median. Substitution differences measure local sensitivity. They are neither causal attribution nor additive SHAP values.
3. Repeat with phishing. Observe one sample move from the inbox to quarantine after containment. Check the viewer and history. The stage table records simulated operations evaluated against disposable resources. No OS, email, identity provider or network enforcement is performed.
4. Use **Model validation & blind prediction** to inspect the confusion matrix, training folds, ROC, precision-recall and model metadata. Select Neural network for training loss. Replace the example with a JSON object containing exactly the twelve numeric fields shown. Use CICFlowMeter-compatible units, including microseconds for durations. Do not include identifiers or labels. Download the prediction and validation JSON. Compare the model version with the investigation report in exercise history.

## Evidence boundaries

The exercise rule selects the playbook. A scenario selects a random example from up to eight held-out observations of the expected class. Selection does not depend on whether a prediction was correct. Only the numeric observation enters inference. No model sees the chosen scenario, viewer identity, preset risk or class label. A single network flow cannot establish distributed behavior. The separate synthetic counters drive the simulated response. The model comparison is an independent replay, not evidence of actual activity by the viewer.

The uncalibrated mean of six class score vectors gives the displayed prediction. An isolation forest trained only on benign training rows uses a separate threshold of 0.5. The five rules without replay cover suspicious login, insider indicators, abnormal transfer, malware and phishing. They require different labeled data and features.

## Reproduce the bundle

Source: [CICIDS2017](https://www.unb.ca/cic/datasets/ids-2017.html), I. Sharafaldin, A. H. Lashkari and A. A. Ghorbani, “Toward Generating a New Intrusion Detection Dataset and Intrusion Traffic Characterization”, ICISSP 2018. [CSV mirror and terms](https://huggingface.co/datasets/c01dsnap/CIC-IDS2017/tree/4e9edfa727f800b6f595bc2ee7420527156562b2). Download the four MachineLearningCSV files named in backend/src/modules/simulation/ml/validation.json. Verify each SHA-256 before training. Rename the suffix .pcap_ISCX.csv to .csv. Keep raw data outside Git.

In a Python 3.12 virtual environment from the repository root, run

```sh
python -m pip install numpy==2.3.5 scipy==1.17.0 pandas==2.2.3 scikit-learn==1.8.0 xgboost-cpu==3.1.2
python tools/train_console.py /path/to/csv-folder
cd backend
node --test src/tests/console.test.js
```

Training overwrites the portable bundle, validation report and parity fixtures. Rebuild the app to deploy the new version. The version is a hash of the serialized bundle. Training duration and timestamps vary.

The pipeline groups FTP and SSH Patator as brute force, excludes unrelated labels and invalid observations, removes duplicate and label-conflicting feature vectors, caps each class at 1,000 rows, then stratifies with seed 42. Log transformation and scaling are fitted within each training fold. The test split contains 250 each of benign, DDoS, brute force and port scan plus four SQL injection samples. The SQL result is unstable. Same-capture splits and near-duplicates can inflate scores. This benchmark does not estimate production performance. Evaluate on independent captures before considering deployment. Class scores are not calibrated incident probabilities.

## Blind demonstration answer key

Load one file at a time from examples/flow-1.json through examples/flow-4.json. The expected classes in file order are DDoS, benign, brute force and port scan. Each file is the ninth held-out row of that class in the seeded split, beyond the eight replay examples. These records are part of the test set. They do not establish performance on independent captures.
