import json
import unittest
from unittest.mock import patch
from types import SimpleNamespace

import numpy as np
import pandas as pd
from sklearn.preprocessing import LabelEncoder

from app.training.benchmark import compare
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
        self.assertAlmostEqual(engine.predict(None)["maliciousProbability"], .455)
        self.assertIsNone(engine.get_evaluation_metrics()["models"]["randomForest"]["accuracy"])

    def test_separate_captures(self):
        train = pd.DataFrame({"x": range(20), "Label": ["BENIGN"]*10 + ["PortScan"]*10})
        test = train.assign(x=np.arange(20)+.1)
        report = compare(train, test)
        self.assertEqual(len(report["models"]), 3)
        json.dumps(report, allow_nan=False)
        for model in report["models"]:
            self.assertEqual(np.sum(model["confusion"]), 20)
        with self.assertRaisesRegex(ValueError, "Overlapping"):
            compare(train, train)
