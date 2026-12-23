// Findings are bounded, event-time evidence for a human reviewer.
const techniques = {
  T1046: "Network Service Discovery",
  T1110: "Brute Force",
  T1071: "Application Layer Protocol",
  T1041: "Exfiltration Over C2 Channel",
  T1190: "Exploit Public-Facing Application",
};
export function sensorContext(raw, source) {
  const port = source === "Zeek" ? raw["id.resp_p"] : raw.dest_port;
  const metadata =
    source === "Suricata" ? raw.alert.metadata?.mitre_technique_id : null;
  const ids = [
    ...new Set(
      [metadata]
        .flat()
        .filter(
          (id) => typeof id === "string" && Object.hasOwn(techniques, id),
        ),
    ),
  ];
  return {
    port:
      Number.isInteger(port) && port > 0 && port <= 65535 ? port : undefined,
    ids,
  };
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function analyze(record, previous) {
  const findings = [];
  const { assessment, observedAt, port, ids } = record;
  const recent = previous.filter(
    (row) =>
      observedAt - row.observedAt <= 300000 && row.observedAt <= observedAt,
  );
  const links = (rows) => rows.slice(0, 10).map((row) => row._id);
  if (port) {
    const matched = recent.filter((row) => row.to === record.to && row.port);
    const ports = new Map([[port, null]]);
    for (const row of matched)
      if (!ports.has(row.port)) ports.set(row.port, row);
    if (ports.size >= 5)
      findings.push({
        kind: "Correlation",
        detail:
          ports.size +
          " distinct destination ports on one host within 5 minutes",
        technique: "T1046",
        related: links([...ports.values()].slice(1)),
      });
  }
  if (record.severity) {
    const alerts = recent.filter((row) => row.severity && row.to === record.to);
    if (alerts.length >= 2)
      findings.push({
        kind: "Correlation",
        detail:
          alerts.length +
          1 +
          " Suricata alerts between this pair within 5 minutes",
        related: links(alerts),
      });
  }
  if (assessment.values) {
    const samples = previous
      .filter(
        (row) =>
          row.observedAt < observedAt &&
          row.source === record.source &&
          row.assessment?.values?.[5] === assessment.values[5],
      )
      .slice(0, 50);
    if (samples.length >= 10) {
      const counts = samples.map((row) => row.assessment.values[3]);
      const typical = median(counts);
      const mad = median(counts.map((n) => Math.abs(n - typical)));
      const current = assessment.values[3];
      if (current > Math.max(typical * 5, typical + 6 * 1.4826 * mad, 65536))
        findings.push({
          kind: "Behavior",
          detail:
            current +
            " outgoing bytes vs median " +
            typical +
            " over " +
            counts.length +
            " earlier flows",
          related: links(samples),
        });
    }
  }
  for (const technique of ids)
    if (!findings.some((item) => item.technique === technique))
      findings.push({
        kind: "Sensor metadata",
        detail: "Technique supplied by the Suricata rule",
        technique,
      });
  if (findings.some((item) => item.kind !== "Sensor metadata")) {
    assessment.review = true;
    assessment.risk = Math.max(assessment.risk ?? 0, 80);
  }
  assessment.findings = findings.map((item) => ({
    ...item,
    techniqueName: techniques[item.technique],
  }));
}
