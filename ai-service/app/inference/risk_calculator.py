class RiskCalculator:
    """Triage policy. Impact adjustments scale with evidence of malicious traffic."""

    IMPACT = {"standard": 0, "high": 10, "critical": 20}
    LEVELS = ((80, "CRITICAL"), (60, "HIGH"), (40, "MEDIUM"), (20, "LOW"), (0, "INFORMATIONAL"))

    def assess(self, malicious_probability, anomaly, asset_criticality="standard"):
        if not 0 <= malicious_probability <= 1:
            raise ValueError("Expected a probability in [0,1]")
        if asset_criticality not in self.IMPACT:
            raise ValueError("Unknown asset criticality")
        evidence = 85 * malicious_probability
        unusual = 15 if anomaly else 0
        impact = self.IMPACT[asset_criticality] * malicious_probability
        score = min(100.0, round(evidence + unusual + impact, 1))
        return {
            "riskScore": score,
            "riskLevel": next(name for threshold, name in self.LEVELS if score >= threshold),
            "riskFactors": {
                "assetCriticality": asset_criticality,
                "classifierPoints": round(evidence, 3),
                "anomalyPoints": unusual,
                "impactPoints": round(impact, 3),
            },
        }

    def calculate(self, malicious_probability, anomaly):
        result = self.assess(malicious_probability, anomaly)
        return result["riskScore"], result["riskLevel"]
