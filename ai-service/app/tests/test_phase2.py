import importlib.util
import json
import unittest
from unittest.mock import patch
from types import SimpleNamespace

import numpy as np
import pandas as pd
from sklearn.preprocessing import LabelEncoder

from app.training.benchmark import compare, prepare
from app.inference.risk_calculator import RiskCalculator
from app.inference.ai_engine import AIEngine


class DetectionTests(unittest.TestCase):
    def test_confident_normal_and_ensemble_alignment(self):
        rf = SimpleNamespace(classes_=[0, 1], predict_proba=lambda _: [[.99, .01]])
        xgb = SimpleNamespace(classes_=[1, 0], predict_proba=lambda _: [[.9, .1]])
        loader = SimpleNamespace(random_forest=rf, xgboost=xgb, feature_names=["duration"],
                                 label_encoder=LabelEncoder().fit(["BENIGN", "PortScan"]),
                                 isolation_forest=SimpleNamespace(contamination=.02, predict=lambda _: [1]),
                                 rf_metrics={}, xgb_metrics={})
        with patch("app.inference.ai_engine.ModelLoader", return_value=loader):
            engine = AIEngine()
        normal = engine.predict(None, "rf")
        self.assertLess(normal["riskScore"], 1)
        self.assertEqual(normal["riskLevel"], "INFORMATIONAL")
        self.assertEqual(engine.predict(None, "xgb")["riskLevel"], "HIGH")
        result = engine.predict(None)
        self.assertAlmostEqual(result["maliciousProbability"], .455)
        self.assertTrue(result["modelsDisagree"])
        self.assertFalse(normal["modelsDisagree"])
        self.assertEqual(engine.predict(None, "xgb", "critical")["riskLevel"], "CRITICAL")
        self.assertIsNone(engine.get_evaluation_metrics()["models"]["randomForest"]["accuracy"])

    def test_separate_captures(self):
        train = pd.DataFrame({"x": range(20), "Label": ["BENIGN"]*10 + ["PortScan"]*10})
        test = train.assign(x=np.arange(20)+.1)
        report = compare(train, test)
        self.assertEqual(len(report["models"]), 6)
        json.dumps(report, allow_nan=False)
        for model in report["models"]:
            self.assertEqual(np.sum(model["confusion"]), 20)
            points = model["operatingPoints"]
            self.assertEqual(len(points), 19)
            for point in points:
                self.assertEqual(point["truePositives"] + point["falseNegatives"], 10)
                self.assertEqual(point["trueNegatives"] + point["falsePositives"], 10)
            self.assertGreaterEqual(points[0]["truePositives"], points[-1]["truePositives"])
        with self.assertRaisesRegex(ValueError, "Overlapping"):
            compare(train, train)

    def test_risk_factors_and_bounds(self):
        risk = RiskCalculator()
        self.assertEqual(risk.calculate(.5, True), (57.5, "MEDIUM"))
        self.assertEqual(risk.assess(0, False, "critical")["riskScore"], 0)
        self.assertEqual(risk.assess(1, True, "critical")["riskScore"], 100)
        self.assertEqual(risk.assess(.5, True, "high")["riskFactors"]["impactPoints"], 5)
        with self.assertRaises(ValueError):
            risk.assess(float("nan"), False)
        with self.assertRaises(ValueError):
            risk.assess(.5, False, "unknown")

    def test_unsw_excludes_identifiers_targets_and_overlaps(self):
        train = pd.DataFrame({"id": range(50), "label": [0, 1]*25, "proto": "tcp",
                              "service": "-", "state": "INT", "dur": range(50),
                              "attack_cat": ["Normal", "Generic"]*25})
        features, labels = prepare(train, "unsw-nb15")
        self.assertEqual(list(features.columns), ["dur"])
        self.assertEqual(labels[0], "BENIGN")
        test = train.assign(dur=np.arange(50)+49)
        result = compare(train, test, "unsw-nb15")
        self.assertEqual(result["excludedOverlap"], 1)
        self.assertEqual(result["testRows"], 49)

    @unittest.skipUnless(importlib.util.find_spec("shap"), "optional SHAP")
    def test_tree_explanations(self):
        train = pd.DataFrame({"x": range(40), "Label": ["BENIGN"]*20 + ["Scan"]*20})
        report = compare(train, train.assign(x=np.arange(40)+.1), explain=True)
        explanations = [model["explanation"] for model in report["models"] if "explanation" in model]
        self.assertEqual(len(explanations), 3)
        for explanation in explanations:
            self.assertEqual(explanation["features"][0]["name"], "x")
            self.assertGreater(explanation["features"][0]["meanAbs"], 0)
