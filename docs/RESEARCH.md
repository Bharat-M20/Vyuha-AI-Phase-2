# Explaining the next observation in a typed security graph

**Research prototype and preliminary paper draft.** [Reproduction and demo guide](REPRODUCE.md) · [Application](../README.md)

## Abstract

We investigated whether temporal graph features improve next-entity ranking and when such a model should withhold a prediction. On 100 held-out synthetic episodes, temporal GraphSAGE achieved mean reciprocal rank (MRR) 0.552 versus 0.467 for static GraphSAGE. It still missed the top choice in 65 cases. Temperature scaling reduced expected calibration error, while confidence separated correct and incorrect predictions only weakly. In a separate experiment, four flow detectors transferred poorly to different captures at a fixed decision threshold. Adaptive decoy selection improved a simulated reward under its specified assumptions. These results support further testing with independently labeled telemetry. They do not establish real attack forecasting, operational benefit or novelty.

## Questions and related work

1. **Does time improve next-target ranking?** [GraphSAGE](https://arxiv.org/abs/1706.02216) aggregates neighbors and [GAT](https://arxiv.org/abs/1710.10903) learns attention over them. Lo et al., *E-GraphSAGE* (NOMS 2022), studied network intrusion detection with edge information. Next-target prediction has a different outcome and requires evidence beyond a flow class. [Temporal Graph Networks](https://arxiv.org/abs/2006.10637) motivate a recurrent memory comparison. Classical attack graphs, such as Sheyner et al., *Automated Generation and Analysis of Attack Graphs* (IEEE S&P 2002), require system-state assumptions that our observations cannot verify.
2. **Can combined explanations help analysts?** [SHAP](https://arxiv.org/abs/1705.07874) attributes a score to features. [GNNExplainer](https://arxiv.org/abs/1903.03894) estimates influential features and graph structure. We test reconstruction and mask stability. Assessing analyst decisions requires a separate study.
3. **Does uncertainty help decide when to defer?** Following [Guo et al.](https://arxiv.org/abs/1706.04599), we fit a scalar temperature using held-out calibration episodes. We also measure how well low confidence identifies errors.
4. **Can adaptive decoys outperform fixed strategies?** [DQN](https://doi.org/10.1038/nature14236) learns action values from sequential rewards. Our simulator makes cost and risk explicit so that a policy can prefer observation over a decoy.

This is a targeted literature review. A systematic review with a recorded search, inclusion criteria, independent screening and an evidence table remains necessary before claiming novelty.

## Flow data audit and transfer

The deployed six-feature UNSW-NB15 classifier and the separate 39-feature comparison remain reproducible through the [baseline instructions](../README.md). The deployed baseline identified 8,300 of 16,328 attacks at its existing review cutoff on its own filtered split. Its feature schema, units, labels and thresholds differ from this experiment.

For the new comparison, we restricted inputs to duration in microseconds, forward and backward packet counts and directional byte totals. We excluded identifiers, ports, timestamps and attack names. We dropped invalid rows, all five-feature tuples with conflicting binary classes within each capture, repeated tuples and test inputs identical to retained Tuesday tuples. Hashes cover projected valid rows with labels. Two test captures may still share observations. Such filtering can change prevalence dramatically and does not guarantee that correlated sessions have been separated. Engelen, Rimmer and Joosen, *Troubleshooting an Intrusion Detection Dataset* (IEEE SPW 2021), document additional CICIDS2017 quality concerns.

| Capture prefix | Read | Invalid | Conflicting | Repeats | Training matches | Retained |
|---|---:|---:|---:|---:|---:|---:|
| Tuesday 2017 | 440,000 | 17 | 35,858 | 93,804 | 0 | 310,321 |
| Friday DDoS | 220,000 | 1 | 381 | 14,722 | 5,105 | 199,791 |
| Friday PortScan | 280,000 | 35 | 2,961 | 182,786 | 8,620 | 85,598 |
| February 14, 2018 | 900,000 | 5 | 244,920 | 198,649 | 3,729 | 452,697 |

Source downloads were incomplete. Fixed ranges of complete rows make this a prefix experiment with potential order bias. The 2018 test retained 90,675 SSH-Bruteforce examples and only one FTP-BruteForce example. No family-level inference is justified for that single example. The ToN-IoT converter supports a further network modality experiment. No ToN-IoT measurements are included.

We stratified Tuesday into 248,256 training and 62,065 calibration rows with seed 42. Malicious labels in that capture were FTP-Patator and SSH-Patator. Random Forest and XGBoost used all training classes. Isolation Forest and the log-scaled autoencoder learned from benign training records. Each method used a logistic mapping from its score to a binary probability on the calibration subset. Test days and attack families were excluded from fitting. The within-Tuesday split was random. A stricter replication should retain session groups and ordered times outside the inputs.

| XGBoost transfer | Precision | Recall | Macro F1 | PR AUC | False alarm rate |
|---|---:|---:|---:|---:|---:|
| DDoS | 0.63158 | 0.000283 | 0.26686 | 0.91908 | 0.000289 |
| PortScan | 0 | 0 | 0.49532 | 0.21226 | 0.000773 |
| 2018 | 0.00572 | 0.000088 | 0.44349 | 0.45156 | 0.003842 |

**At 0.5, all four missed every retained scan.** The other three models also had zero recall on both remaining captures. PR AUC integrates over thresholds and can remain high despite failure at one cutoff. The ranking and calibration changed with the population. Keep these models out of automatic decisions. Choose thresholds on independent representative calibration data subject to an explicit false alarm budget, then evaluate on fresh days. Tree SHAP reconstructed the uncalibrated XGBoost margin on 64 sampled rows per capture. The dashboard reports mean absolute contributions. [Full metrics and audits](../backend/src/modules/research/detection.json) include both trapezoidal PR AUC and average precision.

## Temporal modeling and uncertainty

Each of 500 generated episodes contains 12 typed entities and 20 ordered interactions. The generator samples a later target with weights favoring links from the most recent destination, asset type and preset context. Consequently this benchmark favors the very patterns being tested. An inventory is known at the start. Node inputs encode type, context, degree counts, peak risk, exponentially decayed risk (300 seconds), latest destination and observed incoming relation types. NetworkX preserves repeated edges. GraphSAGE and GAT use shared message layers with these typed features. The recurrent comparison uses type embeddings, elapsed time encoding and a destination GRU inspired by TGN.

Training, calibration and testing used 300, 100 and 100 episodes in order. All models rank one future label from the inventory. The no-message MLP retains node summaries, so the comparison isolates learned neighborhood aggregation. Static GraphSAGE removes recency and the latest-target feature. The intelligence ablation zeroes the context input.

| Model | Top 1 | Recall@3 | MRR | ECE after scaling | Forward ms |
|---|---:|---:|---:|---:|---:|
| No messages | 0.22 | 0.50 | 0.431 | 0.053 | 1.99 |
| Static GraphSAGE | 0.25 | 0.57 | 0.467 | 0.084 | 84.39 |
| GAT | 0.33 | 0.65 | 0.534 | 0.071 | 8.60 |
| Without intelligence | 0.35 | 0.65 | 0.544 | 0.112 | 9.90 |
| Temporal GraphSAGE | 0.35 | 0.64 | 0.552 | 0.078 | 1.74 |
| Recurrent memory | 0.19 | 0.45 | 0.397 | 0.032 | 8.15 |

Temporal GraphSAGE led on MRR, while GAT and the context ablation had slightly higher recall@3. Its precision@3 was 0.213. Temperature 2 reduced ten-bin ECE from 0.149 to 0.078. Brier score for top-label correctness was 0.225 and error-detection AUROC was only 0.542. Recurrent calibration slightly worsened ECE. Risk-coverage curves compare the top-choice error at 10% through 100% coverage before and after scaling. Results cover one training seed. Small differences require replication.

The UI withholds a recommendation below five interactions or three entities, for weak concentration (top score below 0.4 or normalized entropy above 0.8) and for **all imported windows**. These cutoffs are exploratory. Early replay prefixes also differ from training. Blue chains are observed history. A dashed continuation appears only in simulation and assumes the last destination continues the sequence. No reachability or compromise is inferred.

## Explanations, policy and prioritization

The first held-out case missed Workstation and was withheld. Removing the three strongest GNNExplainer message edges with node features fixed reduced the top score by 0.188. Mask sparsity was 0.85. Across seeds 17 and 19, edge Jaccard similarity was 0.50 and top-four feature Jaccard similarity was 0.60. These are single-example diagnostics. The separate leave-one-observation-out test recomputes features while holding the candidate inventory fixed. Neither test proves causation. A matching six-input deployed flow has exact Shapley contributions over all 64 coalitions averaged over four synthetic reference flows. Different references can change the explanation.

A Gymnasium DQN trained for 10,000 decisions and faced the same 100 held-out seeds as each fixed action. Episodes have 12 steps. Reward equals information plus 0.04 times engagement seconds minus 0.6 times cost and twice the risk. The DQN averaged 14.805 versus 9.907 for increased monitoring, 8.508 for session telemetry, 0.613 for SSH, −1.384 for web and −4.386 for database. It averaged 172.88 simulated seconds, 3.93 distinct context/action pairs, 11.78 information units, 3.34 cost units and 0.94 cumulative risk. No step exceeded the simulator's 0.42 risk limit. The reward embeds assumptions about which actions work. No live policy was deployed. The separate Cowrie check used loopback and observed only session connection and closure.

The priority model uses explicit analyst labels, source IP context, flow score and risk. Indicators decay with a 14-day time constant, expire within 30 days and contribute zero when missing, stale or contradictory. The latest 500 events need at least 60 reviewed flows with both classes in each time-ordered 60/20/20 split and distinct split boundaries. The first split fits logistic regression, the second fits a sigmoid calibration and the third estimates Brier score. Otherwise the queue uses existing risk. Context is reconstructed from the current feed and validity dates. Reporting delays, retrospective edits and review selection can bias evaluation. No external feed or real organization benchmark is claimed.

## Cost and scope

The four-detector fit including calibration took 11.84 seconds in one run. A separate CPU rerun of all five graph ablations with 32 Optuna calibration trials per model took 46.33 seconds with 403.54 MiB sampled peak RSS. It reproduced the MRR values and gave temporal GraphSAGE a temperature of 2.133 and ECE of 0.069. This reuses the same cases. The comparison table retains the original fixed grid. Python forward times exclude preprocessing and varied substantially under shared CPU load. The static-model timing is an outlier. A separate Linux Node 24.22.3 run on an AMD EPYC 7763 measured the 20-edge replay including counterfactuals at 1.78 ms median and 6.05 ms p95. Policy inference took 0.009 ms median. Peak process RSS was 40.8 MiB. These timings exclude MongoDB, network, optional masks and browser rendering.

Remaining validation requires independently labeled multi-host traces, repeat seeds with uncertainty intervals, prospective feed histories and a blinded analyst study measuring decision time and accuracy. No simulated result establishes protection in a production network.
