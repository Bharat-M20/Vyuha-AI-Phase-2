import json
import unittest

import numpy as np
import pandas as pd

from app.training.sensor import export_tree, prepare, train, train_tree


class SensorTrainingTests(unittest.TestCase):
    def setUp(self):
        self.flows = pd.DataFrame({
            "proto": ["tcp", "tcp", "udp"] * 100,
            "attack_cat": ["Normal", "A", "B"] * 100,
            "dur": np.arange(300), "spkts": [1, 2, 3] * 100,
            "dpkts": 0, "sbytes": 80, "dbytes": 0,
        })

    def test_holdout_and_labels(self):
        test = self.flows.assign(dur=self.flows.dur + 297)
        model = train(self.flows, test)
        self.assertEqual(model["metrics"]["excludedOverlap"], 3)
        self.assertEqual(sum(model["metrics"]["review"].values()), 297)
        self.assertEqual(model["metrics"]["weighted"]["recall"]["Normal"], 1)
        self.assertEqual(model["detector"]["labels"], [0, 1])
        self.assertEqual(model["families"]["labels"], ["A", "B"])
        json.dumps(model, allow_nan=False)
        with self.assertRaises(ValueError):
            train(self.flows, self.flows)

    def test_export_matches_sklearn(self):
        x, y = prepare(self.flows)
        model = train_tree(x, y, weighted=True)
        nodes = export_tree(model)["nodes"]
        for row, expected in zip(x, model.predict_proba(x)):
            node = nodes[0]
            while "scores" not in node:
                side = "left" if float(row[node["feature"]]) <= node["threshold"] else "right"
                node = nodes[node[side]]
            np.testing.assert_allclose(node["scores"], expected)

    def test_rejects_bad_measurements(self):
        for column, value in [("dur", -1), ("spkts", 0), ("dbytes", 1.5), ("sbytes", np.inf)]:
            with self.assertRaises(ValueError):
                prepare(self.flows.assign(**{column: value}))

    def test_feedback_only_augments_training(self):
        test = self.flows.assign(dur=self.flows.dur + 300)
        reviewed = self.flows.iloc[:3].assign(dur=[720, 721, 722])
        model = train(self.flows, test, reviewed)
        self.assertEqual(model["metrics"]["trainRows"], 303)
        self.assertEqual(model["metrics"]["testRows"], 300)
        with self.assertRaisesRegex(ValueError, "overlaps"):
            train(self.flows, test, test.iloc[:1])
        with self.assertRaisesRegex(ValueError, "unknown"):
            train(self.flows, test, reviewed.assign(attack_cat="Unknown"))
