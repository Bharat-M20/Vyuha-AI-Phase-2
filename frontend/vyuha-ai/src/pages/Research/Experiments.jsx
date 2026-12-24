import { useEffect, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
echarts.use([
  LineChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
]);
const num = (x) =>
  x == null
    ? "—"
    : x !== 0 && Math.abs(x) < 0.001
      ? x.toExponential(2)
      : x.toFixed(3);
function Coverage({ model }) {
  const el = useRef(null);
  useEffect(() => {
    const instance = echarts.init(el.current);
    instance.setOption({
      color: ["#38bdf8", "#fbbf24"],
      tooltip: { trigger: "axis" },
      legend: { textStyle: { color: "#b8cadc" } },
      grid: { left: 52, right: 28, bottom: 38, top: 40 },
      xAxis: {
        type: "category",
        data: model.raw.coverage.map((v) => v.share * 100 + "%"),
        axisLabel: { color: "#a3b7ca" },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 1,
        axisLabel: { color: "#a3b7ca" },
        splitLine: { lineStyle: { color: "#223247" } },
      },
      series: ["calibrated", "raw"].map((k) => ({
        type: "line",
        name: k,
        data: model[k].coverage.map((v) => +num(v.risk)),
      })),
    });
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(el.current);
    return () => {
      observer.disconnect();
      instance.dispose();
    };
  }, [model]);
  return (
    <div
      ref={el}
      className="h-60 w-full"
      role="img"
      aria-label="Top prediction error against retained case coverage"
    />
  );
}
function Table({ headers, rows }) {
  return (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, ...values]) => (
            <tr key={name}>
              <td>{name}</td>
              {values.map((v, i) => (
                <td key={i}>{num(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export default function Experiments({ data }) {
  const { detection, models } = data;
  const [index, setIndex] = useState(0);
  const [name, setName] = useState("Temporal GraphSAGE");
  const test = detection.tests[index],
    model = models[name];
  return (
    <div className="space-y-4">
      <details className="box">
        <summary className="cursor-pointer text-sky-300">
          How to read these results
        </summary>
        <p>
          <strong>Finding the next target.</strong> Top 1 counts how often the
          first choice was correct. Recall@3 counts how often the target
          appeared anywhere in the first three. A higher MRR means the correct
          target usually appeared nearer the top.
        </p>
        <p>
          <strong>Trusting a score.</strong> Lower Brier scores mean smaller
          probability errors. Lower ECE means confidence more closely matched
          actual accuracy across groups. Error AUC near 0.5 means confidence was
          little help in spotting mistakes.
        </p>
        <p>
          <strong>Detecting attacks.</strong> Precision asks how many flagged
          flows were attacks. Recall asks how many attacks were caught. Check
          both at the selected cutoff. A high PR AUC across cutoffs can still
          hide poor recall at the current one.
        </p>
      </details>
      <section className="box">
        <h2>Next-target comparison · Synthetic lab</h2>
        <p>
          {data.split.join(" / ")} episodes for training, calibration and
          testing. Each episode has one future target. MRR is mean reciprocal
          rank. Latency excludes feature extraction.
        </p>
        <Table
          headers={[
            "Model",
            "Top 1",
            "Precision@3",
            "Recall@3",
            "MRR",
            "Brier",
            "ECE",
            "Error AUC",
            "ms",
          ]}
          rows={Object.entries(models).map(([n, m]) => [
            n,
            m.top1,
            m.precision3,
            m.recall3,
            m.mrr,
            m.calibrated.brier,
            m.calibrated.ece,
            m.calibrated.errorAuc,
            m.ms,
          ])}
        />
      </section>
      <section className="box">
        <div className="flex flex-wrap justify-between gap-3">
          <h2>Risk and coverage</h2>
          <select
            aria-label="Graph experiment"
            value={name}
            onChange={(e) => setName(e.target.value)}
          >
            {Object.keys(models).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </div>
        <p>
          Top prediction error rate as more cases are retained, starting with
          the most confident. Expected calibration error · {num(model.raw.ece)}{" "}
          raw and {num(model.calibrated.ece)} after temperature scaling. A
          monotonic transformation can leave both curves overlapping.
        </p>
        <Coverage model={model} />
      </section>
      <section className="box">
        <h2>Flow transfer checks</h2>
        <p>
          Trained on CICIDS2017 Tuesday · {detection.trainRows.toLocaleString()}{" "}
          training and {detection.calibrationRows.toLocaleString()} validation
          rows. All models use the same five inputs. The fixed 0.5 cutoff misses
          nearly all attacks on these captures. These models are experimental.
        </p>
        <select
          aria-label="Test capture"
          value={index}
          onChange={(e) => setIndex(+e.target.value)}
        >
          {detection.tests.map((t, i) => (
            <option key={t.name} value={i}>
              {t.name}
            </option>
          ))}
        </select>
        <p>
          {test.audit.usable.toLocaleString()} retained · {test.audit.invalid}{" "}
          invalid · {test.audit.conflicts} conflicting · {test.audit.duplicates}{" "}
          repeated · {test.audit.overlap} matched training inputs
        </p>
        <Table
          headers={[
            "Detector",
            "Precision",
            "Recall",
            "Macro F1",
            "PR AUC",
            "False alarm rate",
            "Brier",
            "ms / row",
          ]}
          rows={Object.entries(test.models).map(([n, m]) => [
            n,
            m.precision,
            m.recall,
            m.macroF1,
            m.prAuc,
            m.falsePositiveRate,
            m.uncertainty.brier,
            m.ms,
          ])}
        />
        <p>
          Class counts ·{" "}
          {Object.entries(test.audit.classes)
            .map(([k, n]) => k + " " + n.toLocaleString())
            .join(" · ")}
        </p>
        <h3>XGBoost · Mean absolute Tree SHAP effects</h3>
        <p>{test.shapRows} sampled flows · log-odds before calibration</p>
        {detection.features.map((f, i) => (
          <div key={f} className="row">
            <code className="w-16">{f}</code>
            <div className="flex-1 bg-slate-800 h-2 rounded">
              <div
                className="h-full bg-teal-400 rounded"
                style={{
                  width:
                    (100 * test.xgbMeanAbsLogOdds[i]) /
                      (Math.max(...test.xgbMeanAbsLogOdds) || 1) +
                    "%",
                }}
              />
            </div>
            <span>{num(test.xgbMeanAbsLogOdds[i])}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
