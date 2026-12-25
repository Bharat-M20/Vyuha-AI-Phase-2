import { useState, useEffect } from "react";
import api from "../../services/api";
import "./analysis.css";

const pct = (v) => (100 * v).toFixed(1) + "%";
const number = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 3 });

function Meter({ name, value, max = 1, color = "#5eead4", text }) {
  return (
    <div className="meter">
      <span>{name}</span>
      <div>
        <i
          style={{
            width: Math.min(100, (100 * Math.abs(value)) / max) + "%",
            background: color,
          }}
        />
      </div>
      <b>{text ?? pct(value)}</b>
    </div>
  );
}

function save(data, name) {
  const href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = href;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function Analysis({ a }) {
  const [selected, select] = useState(0);
  const m = a.outputs[selected],
    k = a.winner,
    label = a.labels[k];
  const correct = a.expected === undefined || a.expected === k;
  const peak = Math.max(0.001, ...a.effects.map(Math.abs));
  return (
    <section className="proof space-y-3">
      <div className="flex gap-2 flex-wrap justify-between items-center">
        <h4 className="font-semibold text-sm">
          Flow prediction · {label} · {pct(a.scores[k])}
        </h4>
        <button onClick={() => save(a, "flow-prediction")}>
          Export scores ↓
        </button>
      </div>
      <p className={correct ? "text-teal-200" : "text-amber-200"}>
        {a.expected === undefined
          ? "User-supplied observation"
          : "Held-out " +
            a.labels[a.expected] +
            " sample " +
            (a.index + 1) +
            (correct ? " · Match" : " · Misclassified")}{" "}
        · CICIDS2017 · {a.version.slice(0, 10)}
      </p>
      <p>
        Mean class scores across six classifiers. These scores are uncalibrated.
        The isolation score is separate.
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="well">
          <b>Model support for {label}</b>
          {a.outputs.map((v) => (
            <Meter key={v.name} name={v.name} value={v.scores[k]} />
          ))}
          <p className="pt-2 text-sky-200">
            ({a.outputs.map((v) => (100 * v.scores[k]).toFixed(2)).join(" + ")})
            ÷ {a.outputs.length} ≈ {pct(a.scores[k])}
          </p>
        </div>
        <div className="well">
          <label>
            Inspect model{" "}
            <select value={selected} onChange={(e) => select(+e.target.value)}>
              {a.outputs.map((v, i) => (
                <option key={v.name} value={i}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          {a.labels.map((l, i) => (
            <Meter key={l} name={l} value={m.scores[i]} color="#a5b4fc" />
          ))}
          <p className="mt-2">{m.detail}</p>
        </div>
      </div>
      <div className="well">
        <Meter
          name="Isolation forest"
          value={a.anomaly.score}
          text={a.anomaly.score.toFixed(3)}
          color="#fbbf24"
        />
        <p>
          2 raised to (−{a.anomaly.length.toFixed(3)} ÷{" "}
          {a.anomaly.normalizer.toFixed(3)}) ·{" "}
          {a.anomaly.score > 0.5 ? "Unusual" : "Within baseline"} at threshold
          0.5 · trained on benign flows only
        </p>
      </div>
      <details>
        <summary>Feature calculations &amp; local explanations</summary>
        <p>
          Replace one input at a time with its benign training median. Bars show
          the change in support for {label} (original minus substituted score,
          percentage points). Effects need not add up.
        </p>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Input</th>
                <th>Observed</th>
                <th>Median</th>
                <th>z after log1p</th>
                <th>Effect · pp</th>
              </tr>
            </thead>
            <tbody>
              {a.features.map((f, i) => (
                <tr key={f}>
                  <td>{f}</td>
                  <td>{number(a.raw[i])}</td>
                  <td>{number(a.baseline[i])}</td>
                  <td>{a.z[i].toFixed(3)}</td>
                  <td
                    style={{
                      background:
                        "linear-gradient(to right," +
                        (a.effects[i] < 0 ? "#92400e" : "#115e59") +
                        " " +
                        (Math.abs(a.effects[i]) * 100) / peak +
                        "%,transparent 0)",
                    }}
                  >
                    {(100 * a.effects[i]).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Curve({ points, title }) {
  return (
    <figure className="well">
      <figcaption>{title}</figcaption>
      <svg
        role="img"
        aria-label={title}
        viewBox="-3 -4 208 110"
        className="w-full"
      >
        {[0, 25, 50, 75, 100].map((y) => (
          <path key={y} d={"M0 " + y + "h200"} stroke="#334155" />
        ))}
        <polyline
          points={points
            .map(([x, y]) => [x * 200, 100 - y * 100].join(","))
            .join(" ")}
          fill="none"
          stroke="#5eead4"
          strokeWidth="2"
        />
      </svg>
    </figure>
  );
}

function Dashboard({ data: d }) {
  const [model, setModel] = useState("Random forest");
  const [raw, setRaw] = useState(
    JSON.stringify(
      Object.fromEntries(d.features.map((f, i) => [f, d.example[i]])),
      null,
      2,
    ),
  );
  const [prediction, setPrediction] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const v = d.metrics[model],
    labels = model === "Isolation forest" ? ["Benign", "Anomaly"] : d.labels;
  const loss = v.loss;
  async function run() {
    setBusy(true);
    setPrediction(null);
    setError("");
    try {
      const body = JSON.parse(raw);
      if (!body || typeof body !== "object" || Array.isArray(body))
        throw Error();
      const { data } = await api.post("/simulation/classify", body);
      setPrediction(data);
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Could not score this sample. Check the JSON and connection.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <b>CICIDS2017 · {d.version.slice(0, 10)}</b>
        <span>
          {d.train.reduce((a, b) => a + b)} training /{" "}
          {d.test.reduce((a, b) => a + b)} test
        </span>
        <button onClick={() => save(d, "validation")}>
          Download validation JSON ↓
        </button>
      </div>
      <p className="text-amber-200">
        Sampled lab traffic · random split within captures. Only {d.test[4]} SQL
        injection flows in the test set. Check the matrix for missed attacks
        before interpreting overall accuracy.
      </p>
      <details>
        <summary>Dataset, preprocessing &amp; training record</summary>
        <p>
          Trained {new Date(d.trained).toLocaleString()} · scikit-learn{" "}
          {d.sklearn} · XGBoost {d.xgboost} · seed {d.seed}. Deduplicated
          numeric observations, up to 1,000 per class, stratified 75/25 split. z
          = (ln(1 + input) − training mean) / training standard deviation.
        </p>
        <p>
          {d.labels
            .map((l, i) => l + " " + d.train[i] + " / " + d.test[i])
            .join(" · ")}
        </p>
        <a
          href="https://www.unb.ca/cic/datasets/ids-2017.html"
          target="_blank"
          rel="noreferrer"
        >
          Canadian Institute for Cybersecurity · dataset source ↗
        </a>
        {d.files.map((f) => (
          <p key={f.name}>
            {f.name} · {number(f.rows)} flows · SHA-256 {f.sha256}
          </p>
        ))}
      </details>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              {[
                "Select model",
                "Accuracy",
                "Precision",
                "Recall",
                "F1",
                "3-fold F1",
                "Fit · s",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(d.metrics).map(([name, m]) => (
              <tr key={name} className={model === name ? "bg-teal-900/50" : ""}>
                <td>
                  <button onClick={() => setModel(name)}>{name}</button>
                </td>
                {[
                  m.accuracy,
                  m.precision,
                  m.recall,
                  m.f1,
                  m.cv.reduce((a, b) => a + b) / 3,
                ].map((val, i) => (
                  <td key={i}>{pct(val)}</td>
                ))}
                <td>{m.fitSeconds.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Macro precision, recall and F1. Cross-validation uses the training split
        only. Isolation forest evaluates binary anomaly detection.
      </p>
      <b>{model} · actual rows / predicted columns</b>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Actual</th>
              {labels.map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {v.matrix.map((row, i) => (
              <tr key={i}>
                <td>{labels[i]}</td>
                {row.map((n, j) => (
                  <td
                    key={j}
                    style={{
                      backgroundColor:
                        "rgba(" +
                        (i === j ? "20,184,166" : "244,63,94") +
                        "," +
                        (n
                          ? 0.2 + (0.5 * n) / row.reduce((a, b) => a + b)
                          : 0) +
                        ")",
                    }}
                  >
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Attack vs benign · axes from 0 to 1 · sampled curves</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <Curve
          title={"ROC · false positive rate → recall · AUC " + v.auc.toFixed(3)}
          points={v.roc}
        />
        <Curve
          title={"Recall → precision · AP " + v.ap.toFixed(3)}
          points={v.pr}
        />
        {loss && (
          <Curve
            title={
              "Training loss · " +
              loss.length +
              " epochs · " +
              loss[0].toFixed(3) +
              " → " +
              loss.at(-1).toFixed(3)
            }
            points={loss.map((y, i) => [
              i / (loss.length - 1),
              y / Math.max(...loss),
            ])}
          />
        )}
      </div>
      <div className="well space-y-3">
        <b>Blind prediction · one flow</b>
        <p>
          Replace the benign example or load a JSON object with the same 12
          feature names. Omit labels and identifiers. Only the numeric sample
          goes to your server.
        </p>
        <input
          disabled={busy}
          type="file"
          aria-label="Load flow JSON"
          accept=".json"
          className="max-w-full"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            setPrediction(null);
            if (f.size > 8192) {
              setError("Choose a JSON file under 8 KB.");
              return;
            }
            setError("");
            try {
              setRaw(await f.text());
            } catch {
              setError("Cannot read the selected file.");
            }
          }}
        />
        <textarea
          disabled={busy}
          maxLength={8192}
          value={raw}
          aria-label="Flow JSON"
          onChange={(e) => {
            setRaw(e.target.value);
            setPrediction(null);
          }}
          rows={6}
          className="block w-full bg-slate-950 p-3 font-mono"
        />
        <button disabled={busy} onClick={run}>
          {busy ? "Scoring…" : "Predict observation →"}
        </button>
        {error && <p role="alert">{error}</p>}
        {prediction && <Analysis a={prediction} />}
      </div>
    </div>
  );
}

export function Validation() {
  const [data, setData] = useState(null),
    [error, setError] = useState(false);
  async function load() {
    setError(false);
    try {
      setData((await api.get("/simulation/validation")).data);
    } catch {
      setError(true);
    }
  }
  return (
    <details
      className="proof mb-5"
      onToggle={(e) => {
        if (e.currentTarget.open && !data) load();
      }}
    >
      <summary>Model validation &amp; blind prediction · CICIDS2017</summary>
      {data ? (
        <Dashboard data={data} />
      ) : error ? (
        <button onClick={load}>Retry loading validation</button>
      ) : (
        <p>Loading measurements…</p>
      )}
    </details>
  );
}

export function ControlPanel({ item, operator, demo }) {
  const x = item.exercise,
    r = x.policy;
  const [sample, setSample] = useState(null);
  const [error, setError] = useState(false);
  const [expanded, toggle] = useState(null);
  const show = expanded ?? demo;
  const [busy, setBusy] = useState(false);
  const current = x.checks.at(-1);
  const c =
    sample?.phase === x.phase && sample.control === current.control
      ? sample
      : current;
  const traffic = x.plan.id === "ddos";
  const max = Math.max(r.observed, c.offered);
  useEffect(() => {
    if (!traffic || x.phase !== "Recovering") return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const { data } = await api.get(
          "/simulation/runs/" + item._id + "/check",
        );
        if (active)
          setSample((previous) => (previous?.at > data.at ? previous : data));
      } catch {
        if (active) setError(true);
      }
    }, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [traffic, x.phase, item._id]);
  async function check() {
    setError(false);
    setBusy(true);
    try {
      setSample(
        (await api.get("/simulation/runs/" + item._id + "/check")).data,
      );
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="proof space-y-3">
      <div className="flex justify-between items-center gap-2 flex-wrap">
        <b>
          {r.resource} · {c.state}
        </b>
        <span className="text-xs text-slate-400">Simulated · {r.unit}</span>
      </div>
      <p>
        {r.signal} · {number(r.observed)} ≥ {number(r.threshold)} · rule
        triggered
      </p>
      <div>
        <Meter
          name={traffic ? "Incoming" : "Offered"}
          value={c.offered}
          max={max}
          text={number(c.offered)}
          color="#93c5fd"
        />
        <Meter
          name="Blocked"
          value={c.blocked}
          max={max}
          text={number(c.blocked)}
          color="#fb7185"
        />
        <Meter
          name="Allowed"
          value={c.allowed}
          max={max}
          text={number(c.allowed)}
        />
        {traffic && (
          <Meter
            name="Availability"
            value={c.availability / 100}
            text={c.availability + "%"}
          />
        )}
      </div>
      <p>{c.note}</p>
      <div className="flex flex-wrap gap-3 items-center">
        <button disabled={busy} onClick={check}>
          {traffic ? "Test service" : "Test control"} ↻
        </button>
        <span role="status">
          {error
            ? "Check failed. Retry."
            : (c === sample ? "Server check" : "Stage snapshot") +
              " · " +
              new Date(c.at).toLocaleTimeString()}
        </span>
      </div>
      {operator && (
        <>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  {[
                    "Stage",
                    "Offered",
                    "Blocked",
                    "Allowed",
                    traffic ? "Availability" : "State",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {x.checks.map((v, i) => (
                  <tr key={i}>
                    <td>{v.phase}</td>
                    <td>{number(v.offered)}</td>
                    <td>{number(v.blocked)}</td>
                    <td>{number(v.allowed)}</td>
                    <td>{traffic ? v.availability + "%" : v.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {x.analysis ? (
            <>
              <div className="flex gap-3 flex-wrap justify-between">
                <b>
                  ML replay · {x.analysis.labels[x.analysis.winner]} ·{" "}
                  {pct(x.analysis.scores[x.analysis.winner])}
                </b>
                <button aria-expanded={!!show} onClick={() => toggle(!show)}>
                  {show ? "Hide AI analysis" : "View AI analysis"}
                </button>
              </div>
              <p>
                Playbook selected by lab rule. The models independently classify
                a held-out network flow.
              </p>
              {show && <Analysis a={x.analysis} />}
            </>
          ) : (
            <p>
              Rule only · this scenario has no compatible CICIDS2017 classifier.
            </p>
          )}
        </>
      )}
    </section>
  );
}
