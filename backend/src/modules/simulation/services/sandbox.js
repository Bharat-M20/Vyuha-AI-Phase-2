// Pure, bounded operations on disposable lab resources only.
const policies = {
  bruteforce: [
    "Failed sign-ins",
    5,
    5,
    "attempts",
    "Practice account",
    "Locked",
    "Unlocked",
  ],
  ddos: [
    "Incoming rate",
    12450,
    1200,
    "req/s",
    "Service",
    "Filtered",
    "Available",
  ],
  "port-scan": [
    "Distinct destination ports",
    13,
    10,
    "connections",
    "Source",
    "Denied",
    "Normal",
  ],
  "suspicious-login": [
    "Unrecognized devices",
    1,
    1,
    "sessions",
    "Untrusted session",
    "Revoked",
    "Signed out",
  ],
  "sql-injection": [
    "Firewall matches",
    3,
    1,
    "writes",
    "Sample database",
    "Rejected",
    "Ready",
  ],
  "insider-threat": [
    "Out-of-scope requests",
    6,
    1,
    "reads",
    "Project",
    "Restricted",
    "Access restored",
  ],
  "abnormal-transfer": [
    "Outbound volume",
    800,
    500,
    "MB",
    "Transfer",
    "Paused",
    "Queue clear",
  ],
  phishing: [
    "Unverified messages",
    1,
    1,
    "messages",
    "Lab inbox",
    "Quarantined",
    "Clear",
  ],
  malware: [
    "Indicator matches",
    1,
    1,
    "files",
    "Endpoint",
    "Quarantined",
    "Clean",
  ],
};
export function policy(id) {
  const [signal, observed, threshold, unit, resource, restricted, normal] =
    policies[id];
  if (observed < threshold) throw new Error("Training threshold not reached");
  return { signal, observed, threshold, unit, resource, restricted, normal };
}

export function probe(x, now) {
  const id = x.plan.id,
    p = x.policy;
  const recovering = x.phase === "Recovering";
  const progress = recovering
    ? Math.min(
        1,
        Math.max(
          0,
          (now - x.recoverAt) / Math.max(1, x.deadline - x.recoverAt),
        ),
      )
    : 0;
  const alternative = x.control === x.plan.alternate;
  const enforced =
    !!x.control ||
    [
      "bruteforce",
      "suspicious-login",
      "sql-injection",
      "insider-threat",
      "abnormal-transfer",
    ].includes(id);
  const offered = x.active ? p.observed : 0;
  // Operations before containment are dry-run previews. No unsafe write is committed.
  const result = {
    at: now,
    phase: x.phase,
    control: x.control || null,
    offered,
    blocked: 0,
    state: !x.active ? p.normal : enforced ? p.restricted : "Pending",
  };
  if (id === "ddos") {
    const clean = 400;
    const demand = x.active
      ? Math.round((p.observed - clean) * (1 - progress))
      : 0;
    const cap = alternative ? 600 : 900;
    const passed = enforced ? Math.min(demand, cap - clean) : demand;
    result.offered = demand + clean;
    result.blocked = demand - passed;
    result.availability = Math.round(100 * Math.min(1, 800 / (passed + clean)));
    result.note =
      "400 legitimate req/s · capacity 800 req/s" +
      (x.active && enforced ? " · cap " + cap + " req/s" : "");
  } else if (enforced && x.active) {
    const resource = {
      accountLocked: false,
      session: true,
      rows: 24,
      sourceAllowed: true,
      canRead: true,
      transfer: offered,
      inbox: offered,
      files: offered,
    };
    switch (id) {
      case "bruteforce":
        resource.accountLocked = offered >= p.threshold;
        result.blocked = resource.accountLocked ? offered : 0;
        result.note =
          "Lab lock engaged after five failures · next sign-in denied";
        break;
      case "port-scan":
        resource.sourceAllowed = false;
        result.blocked = resource.sourceAllowed ? 0 : offered;
        result.note = alternative
          ? "Segment isolated"
          : "Source removed from allow list";
        break;
      case "suspicious-login":
        resource.session = false;
        result.blocked = Number(!resource.session);
        result.note =
          "Untrusted session cannot read data · trusted session retained";
        break;
      case "sql-injection":
        for (let i = 0; i < offered; i++) {
          const flagged = i < p.observed;
          if (flagged) result.blocked++;
          else resource.rows++;
        }
        result.note = "Sample rows · 24 before → " + resource.rows + " after";
        break;
      case "insider-threat":
        resource.canRead = false;
        result.blocked = resource.canRead ? 0 : offered;
        result.note = "Restricted project · 0 documents returned";
        break;
      case "abnormal-transfer":
        resource.transfer = 0;
        result.blocked = offered - resource.transfer;
        result.note = resource.transfer + " MB released to destination";
        break;
      case "phishing":
      case "malware": {
        const bucket = id === "phishing" ? "inbox" : "files";
        const quarantine = [];
        while (resource[bucket] > 0) {
          resource[bucket]--;
          quarantine.push("sample");
        }
        result.blocked = quarantine.length;
        result.note =
          p.resource +
          " · " +
          resource[bucket] +
          " remaining → " +
          quarantine.length +
          " in quarantine";
        break;
      }
    }
  } else
    result.note = x.active
      ? "Awaiting scheduled control"
      : "Exercise ended · lab state cleared";
  result.allowed = result.offered - result.blocked;
  return result;
}
export function capture(x, at) {
  if (x.policy) x.checks.push(probe(x, at));
}
