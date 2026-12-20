class RiskCalculator:
    def calculate(self, malicious_probability, anomaly):
        """Heuristic priority, not a calibrated probability of harm."""
        if not 0 <= malicious_probability <= 1:
            raise ValueError("Expected a probability in [0,1]")
        score = round(85 * malicious_probability + 15 * int(bool(anomaly)), 1)
        level = next(name for threshold, name in (
            (80, "CRITICAL"), (60, "HIGH"), (40, "MEDIUM"), (20, "LOW"), (0, "INFORMATIONAL")
        ) if score >= threshold)
        return score, level
