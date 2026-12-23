const percent = (value) => (100 * value).toFixed(1) + "%";

export function ModelDetails({ model }) {
  if (model === undefined) return null;
  if (!model)
    return (
      <p className="text-amber-300 text-sm my-4">
        Flow model unavailable. Sensor alerts remain active.
      </p>
    );
  const { metrics } = model;
  const { tp, fp, tn, fn } = metrics.review;
  return (
    <details className="bg-slate-900/60 border border-slate-800 rounded-xl px-4 py-3 text-sm">
      <summary className="cursor-pointer text-sky-300">
        Active model · {model.version} · {model.dataset} · Review at{" "}
        {percent(model.reviewThreshold)}
      </summary>
      <div className="mt-4 grid gap-5 lg:grid-cols-2 text-slate-300 text-xs leading-relaxed">
        <div className="space-y-3">
          <h3 className="font-semibold text-sm text-white">
            How to read the score
          </h3>
          <p>
            A decision tree scores TCP and UDP flows from duration, protocol,
            packets and bytes in each direction. A second tree suggests an
            attack family when the score reaches 50%. These are uncalibrated
            estimates. Check the source log before escalating.
          </p>
          <p>
            Risk uses the higher of the rounded model score and the sensor
            priority. High, medium and low alerts carry 90, 60 and 30 points. A
            behavioral anomaly or correlation raises the minimum to 80. Model
            flags alone never open incidents.
          </p>
          <p>
            On {metrics.testRows.toLocaleString()} held-out flows the review
            threshold caught {percent(tp / (tp + fn))} of attacks and flagged{" "}
            {percent(fp / (fp + tn))} of normal flows. Your traffic and sensor
            counters may differ.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-sm text-white">Recall by class</h3>
          <p className="my-2">
            The active family classifier gives rarer classes more weight. The
            baseline uses equal weight per training row. Class predictions use
            the 50% cutoff. Macro F1 is {percent(metrics.weighted.macroF1)} for
            the active model and {percent(metrics.baseline.macroF1)} for the
            baseline.
          </p>
          <table className="text-right w-full tabular-nums">
            <thead>
              <tr className="text-slate-400">
                <th className="text-left">Class</th>
                <th>Baseline</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(metrics.weighted.recall).map(
                ([label, recall]) => (
                  <tr key={label} className="border-t border-slate-800">
                    <th className="font-normal text-left py-1">{label}</th>
                    <td>{percent(metrics.baseline.recall[label])}</td>
                    <td className="text-sky-200">{percent(recall)}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

export default function FlowAssessment({ assessment }) {
  if (!assessment)
    return <p className="text-slate-400 text-xs">No stored assessment</p>;
  if (!assessment.version)
    return (
      <p className="text-slate-400 text-xs">Unscored · {assessment.reason}</p>
    );
  const [seconds, sent, received, outBytes, inBytes, udp] = assessment.values;
  return (
    <details className="text-xs leading-5">
      <summary className="cursor-pointer text-blue-300">
        {assessment.version} · Attack score {percent(assessment.score)} ·
        Suggested class {assessment.label}
      </summary>
      <p className="mt-1 text-slate-400">
        {udp ? "UDP" : "TCP"} · {seconds} s · {sent} packets / {outBytes} bytes
        sent · {received} packets / {inBytes} bytes returned
      </p>
    </details>
  );
}
