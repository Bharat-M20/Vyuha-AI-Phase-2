import { useEffect, useState } from "react";
import { MdFileDownload, MdInsights } from "react-icons/md";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import api from "../../services/api";

const panel = "glass-panel rounded-xl p-4 sm:p-5 min-w-0";
const hint = "text-xs leading-5 text-slate-400";
const number = (value) => value.toLocaleString("en-US");
const pct = (value) =>
  Number.isFinite(value) ? (100 * value).toFixed(2) + "%" : "—";

function saveReport(report, source) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
  );
  link.download = "vyuha-" + source + "-benchmark.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Comparison({ models, selected, onSelect }) {
  return (
    <section className={panel}>
      <h2 className="font-semibold">Classifier ranking</h2>
      <p className={hint}>
        Macro F1 weights every class equally. Select a model to inspect its
        results below.{" "}
        <span className="xl:hidden">Scroll sideways for more metrics.</span>
      </p>
      <div className="overflow-x-auto mt-4">
        <table className="w-full text-right text-sm whitespace-nowrap tabular-nums">
          <thead>
            <tr className="text-xs text-slate-400">
              {[
                "Model",
                "Macro F1",
                "Accuracy",
                "False alarm rate",
                "Miss rate",
                "ROC AUC",
                "Avg. precision",
                "Fit (s)",
                "ms / row",
              ].map((label, i) => (
                <th
                  key={label}
                  className={
                    "px-3 pb-3 font-medium " +
                    (i === 0 ? "text-left sticky left-0 bg-[#111726]" : "")
                  }
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {models.map((model) => {
              const active = selected === model;
              return (
                <tr
                  key={model.name}
                  className={
                    "border-t border-slate-800 " +
                    (active
                      ? "bg-blue-500/10 text-blue-200"
                      : "text-slate-300 hover:bg-slate-800/40")
                  }
                >
                  <th
                    scope="row"
                    className={
                      "text-left sticky left-0 " +
                      (active ? "bg-[#15233c]" : "bg-[#111726]")
                    }
                  >
                    <button
                      aria-pressed={active}
                      onClick={() => onSelect(model.name)}
                      className="flex items-center gap-2 w-full p-3 cursor-pointer font-medium hover:underline"
                    >
                      <span
                        aria-hidden
                        className={
                          "w-3 h-3 rounded-full border " +
                          (active
                            ? "border-4 border-blue-400"
                            : "border-slate-500")
                        }
                      />
                      {model.name}
                    </button>
                  </th>
                  <td className="px-3">
                    <div className="flex gap-3 items-center justify-end">
                      <div className="hidden sm:block w-16 h-1.5 bg-slate-800 rounded-full">
                        <div
                          className="h-full bg-blue-400 rounded-full"
                          style={{ width: pct(model.macroF1) }}
                        />
                      </div>
                      {pct(model.macroF1)}
                    </div>
                  </td>
                  {[
                    "accuracy",
                    "falsePositiveRate",
                    "falseNegativeRate",
                    "rocAuc",
                    "averagePrecision",
                  ].map((key) => (
                    <td className="px-3" key={key}>
                      {pct(model[key])}
                    </td>
                  ))}
                  <td className="px-3">{model.fitSeconds.toFixed(2)}</td>
                  <td className="px-3">{model.batchMsPerRow.toFixed(4)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={hint + " mt-3"}>
        False alarms and misses use the highest-scoring class. ROC AUC and
        average precision measure attack vs. benign ranking. Timings depend on
        hardware.
      </p>
    </section>
  );
}

function Threshold({ points }) {
  const [index, setIndex] = useState(9);
  const point = points[index];
  return (
    <section className={panel}>
      <div className="flex justify-between items-center">
        <label htmlFor="cutoff" className="font-semibold">
          Attack score threshold
        </label>
        <output htmlFor="cutoff" className="text-blue-300 font-mono">
          {Math.round(point.threshold * 100)}%
        </output>
      </div>
      <p className={hint + " mt-1"}>
        Flag a flow when the combined score across attack classes meets this
        threshold. This only changes the counts here.
      </p>
      <input
        id="cutoff"
        type="range"
        min="0"
        max={points.length - 1}
        value={index}
        aria-valuetext={pct(point.threshold)}
        onChange={(event) => setIndex(Number(event.target.value))}
        className="mt-5 w-full accent-blue-500 cursor-pointer"
      />
      <div className={"flex justify-between " + hint}>
        <span>More alerts</span>
        <span>Fewer alerts</span>
      </div>
      <dl aria-live="polite" className="grid grid-cols-2 gap-3 mt-4">
        {[
          ["Detected attacks", point.truePositives, "text-emerald-300"],
          ["Missed attacks", point.falseNegatives, "text-rose-300"],
          ["False alarms", point.falsePositives, "text-amber-300"],
          ["Benign flows cleared", point.trueNegatives, "text-sky-300"],
        ].map(([title, count, color]) => (
          <div key={title} className="rounded-lg bg-slate-950/40 p-3">
            <dt className={hint}>{title}</dt>
            <dd className={"font-semibold text-xl tabular-nums " + color}>
              {number(count)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const featureDescriptions = {
  sttl: "Time to live from source to destination",
  dttl: "Time to live from destination to source",
  sbytes: "Bytes sent by the source",
  dbytes: "Bytes sent by the destination",
  smean: "Mean packet size from the source",
  swin: "TCP window advertised by the source",
  dwin: "TCP window advertised by the destination",
  ct_state_ttl: "Connection state grouped by time-to-live ranges",
  ct_srv_dst: "Connections sharing a service and destination in the last 100",
  ct_dst_src_ltm: "Connections sharing both addresses in the last 100",
  ct_dst_sport_ltm:
    "Connections sharing a destination and source port in the last 100",
};

function Explanation({ explanation, reference }) {
  const features = explanation.features.slice(0, 6);
  return (
    <section className={panel}>
      <h3 className="font-semibold">What influenced the score?</h3>
      <p className={hint + " mt-1"}>
        Tree SHAP · Mean absolute effect on the attack score across{" "}
        {explanation.rows} sampled test flows, in percentage points.
      </p>
      <ul className="mt-4 space-y-3">
        {features.map(({ name, meanAbs }) => (
          <li key={name} className="flex items-center gap-3 text-xs">
            <span
              title={name}
              className="w-1/3 truncate font-mono text-slate-300"
            >
              {name}
            </span>
            <div className="flex-1 h-2 bg-slate-800 rounded">
              <div
                className="h-full bg-teal-400 rounded"
                style={{ width: pct(meanAbs / (features[0].meanAbs || 1)) }}
              />
            </div>
            <span className="font-mono text-teal-200 w-16 whitespace-nowrap text-right">
              {(100 * meanAbs).toFixed(2)} pp
            </span>
          </li>
        ))}
      </ul>
      {reference && (
        <details className="mt-4 text-xs text-slate-300">
          <summary className="cursor-pointer text-blue-300">
            Feature definitions
          </summary>
          {features.map(({ name }) => (
            <p key={name} className="mt-2">
              <code>{name}</code> · {featureDescriptions[name]}
            </p>
          ))}
        </details>
      )}
      <p className={hint + " mt-4"}>
        These values show magnitude. They do not indicate direction or
        causation.
      </p>
    </section>
  );
}

function ClassResults({ model, labels }) {
  const [matrix, setMatrix] = useState(false);
  return (
    <section className={panel}>
      <div className="flex items-center flex-wrap gap-2 justify-between mb-3">
        <h3 className="font-semibold">
          {matrix ? "Confusion matrix" : "Performance by class"}
        </h3>
        <button
          className="text-sm text-blue-300 cursor-pointer hover:underline"
          onClick={() => setMatrix(!matrix)}
        >
          {matrix ? "Show class metrics" : "Show confusion matrix"}
        </button>
      </div>
      {matrix && (
        <p className={hint}>
          Rows show actual classes and columns show predictions. Shading shows
          the share of each row.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="text-xs tabular-nums text-right w-full whitespace-nowrap">
          <thead className="text-slate-400">
            <tr>
              <th className="p-2 text-left">Actual class</th>
              {(matrix
                ? labels
                : ["Precision", "Recall", "F1", "Test flows"]
              ).map((label) => (
                <th className="p-2" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((label, i) => {
              const row = model.perClass[label];
              return (
                <tr className="border-t border-slate-800" key={label}>
                  <th
                    scope="row"
                    className="p-2 text-left font-medium sticky left-0 bg-[#111726]"
                  >
                    {label}
                  </th>
                  {matrix ? (
                    model.confusion[i].map((count, j) => (
                      <td
                        key={labels[j]}
                        className="p-2"
                        title={
                          label + " → " + labels[j] + " · " + number(count)
                        }
                        style={{
                          backgroundColor:
                            "rgba(" +
                            (i === j ? "13,148,136," : "225,69,86,") +
                            (0.75 * count) / (row.support || 1) +
                            ")",
                        }}
                      >
                        {number(count)}
                      </td>
                    ))
                  ) : (
                    <>
                      <td className="p-2">{pct(row.precision)}</td>
                      <td className="p-2">{pct(row.recall)}</td>
                      <td className="p-2">{pct(row["f1-score"])}</td>
                      <td className="p-2">{number(row.support)}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Results({ report, source }) {
  const [selection, setSelection] = useState("");
  const models = [...report.models].sort((a, b) => b.macroF1 - a.macroF1);
  const model = models.find((m) => m.name === selection) || models[0];
  const reference = source === "reference";
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
        <div className="flex justify-between items-center flex-wrap gap-3">
          <h2 className="flex items-center gap-2 font-semibold text-blue-200">
            <MdInsights size={20} />
            {reference
              ? "UNSW-NB15 · Public benchmark"
              : "Deployment-wide evaluation"}
          </h2>
          <button
            className="flex gap-1 items-center text-sm text-blue-300 cursor-pointer hover:underline"
            onClick={() => saveReport(report, source)}
          >
            <MdFileDownload size={18} />
            Download JSON
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-300">
          {number(report.trainRows)} training flows · {number(report.testRows)}{" "}
          test flows · {report.labels.length} classes{" "}
          {report.featureCount &&
            " · " + report.featureCount + " numeric features"}
        </p>
        <p className={hint + " mt-1"}>
          {reference && (
            <>
              Historical testbed traffic from{" "}
              <a
                className="text-sky-300 underline"
                href="https://research.unsw.edu.au/projects/unsw-nb15-dataset"
                target="_blank"
                rel="noreferrer"
              >
                UNSW Canberra
              </a>
              .{" "}
            </>
          )}
          {report.excludedOverlap > 0 &&
            number(report.excludedOverlap) + " matching test flows excluded. "}
          Evaluated {new Date(report.evaluatedAt).toLocaleDateString()}.
        </p>
      </section>
      <Comparison models={models} selected={model} onSelect={setSelection} />
      <h2 className="font-semibold text-lg flex items-center gap-3">
        {model.name}
        <span className="bg-slate-800 h-px flex-1" />
      </h2>
      {model.operatingPoints && (
        <div className="grid xl:grid-cols-2 gap-5">
          <Threshold points={model.operatingPoints} />
          {model.explanation ? (
            <Explanation
              explanation={model.explanation}
              reference={reference}
            />
          ) : (
            <section className={panel}>
              <h3 className="font-semibold">Feature effects unavailable</h3>
              <p className={hint + " mt-2"}>
                The benchmark can export Tree SHAP results for decision tree,
                random forest and extra trees with the --explain option.
              </p>
              {models
                .filter((m) => m.explanation)
                .map((m) => (
                  <button
                    key={m.name}
                    onClick={() => setSelection(m.name)}
                    className="block text-blue-300 text-sm mt-4 hover:underline cursor-pointer"
                  >
                    Inspect {m.name} →
                  </button>
                ))}
            </section>
          )}
        </div>
      )}
      <ClassResults model={model} labels={report.labels} />
    </div>
  );
}

function Benchmark({ source }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/dashboard/benchmark", {
        params: { source },
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!data)
          setResult({
            message:
              "No local evaluation yet. Run the offline benchmark described in the README to generate saved_models/benchmark.json.",
          });
        else if (!data.models?.length || !data.labels?.length)
          setResult({
            message: "The benchmark file is missing models or class labels.",
          });
        else setResult({ report: data });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult({
            message:
              "Could not load this benchmark. Check the server and report file.",
          });
      });
    return () => controller.abort();
  }, [source]);
  if (!result?.report)
    return (
      <p role="status" className={panel + " text-sm text-slate-300"}>
        {result?.message || "Loading benchmark…"}
      </p>
    );
  return <Results report={result.report} source={source} />;
}

export default function ModelsPage() {
  const [source, setSource] = useState("reference");
  return (
    <CommandCenterLayout>
      <SectionHeader
        tag="Offline evaluation"
        title="Model comparison"
        subtitle="Compare classifiers on labeled network flows. These results are separate from live alerts and simulations."
        actions={
          <div className="flex rounded-lg p-1 bg-slate-900 border border-slate-800">
            {[
              ["reference", "UNSW-NB15"],
              ["local", "Local report"],
            ].map(([value, label]) => (
              <button
                key={value}
                aria-pressed={source === value}
                onClick={() => setSource(value)}
                className={
                  "px-3 py-2 text-xs font-medium rounded-md cursor-pointer " +
                  (source === value
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:text-white")
                }
              >
                {label}
              </button>
            ))}
          </div>
        }
      />
      <Benchmark key={source} source={source} />
    </CommandCenterLayout>
  );
}
