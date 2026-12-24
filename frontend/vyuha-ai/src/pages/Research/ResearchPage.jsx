import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { ReactFlow, Background, Controls, MarkerType } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { MdHub, MdQueryStats, MdShield, MdRadar } from "react-icons/md";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Button from "../../components/common/Button";
import api from "../../services/api";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import Experiments from "./Experiments";
import { download } from "../../services/download";
import "./research.css";

const pct = (x) => (100 * x).toFixed(1) + "%";
const pages = [
  ["Evidence graph", MdHub],
  ["Experiments", MdQueryStats],
  ["Decoy simulator", MdShield],
  ["Intelligence", MdRadar],
];
const colors = {
  ip: "#38bdf8",
  host: "#60a5fa",
  server: "#818cf8",
  asset: "#fbbf24",
  user: "#22d3ee",
  process: "#fb7185",
  service: "#2dd4bf",
};

function Upload({ intel = false, isolated = false, refresh }) {
  const [message, setMessage] = useState("");
  const [file, setFile] = useState(null);
  async function send() {
    try {
      if (file.size > 95000) throw Error();
      const text = (await file.text()).trim();
      const data =
        intel || text.startsWith("[")
          ? JSON.parse(text)
          : text
              .split(/\r?\n/)
              .filter(Boolean)
              .map((line) => JSON.parse(line));
      const result = intel
        ? await api.put("/research/intelligence", data)
        : await api.post(
            "/research/observations?source=" + (isolated ? "isolated" : "team"),
            data,
          );
      setMessage(
        result.data.count +
          " imported" +
          (intel ? " · " + result.data.skipped + " skipped" : ""),
      );
      refresh();
    } catch (e) {
      setMessage(
        e.response?.data?.message || "Check the file format and 95 KB limit.",
      );
    }
  }
  return (
    <details className="box mt-4">
      <summary className="text-sky-300 cursor-pointer">
        {intel
          ? "Update IP intelligence"
          : isolated
            ? "Import lab observations or sanitized Cowrie logs"
            : "Import team observations"}
      </summary>
      <p>
        {intel
          ? "Replace this organization’s feed with a STIX 2.1 bundle of up to 200 IP indicators labeled malicious or benign."
          : "Use up to 200 JSON records in an array or one per line. See the README for the event schema. Use only authorized evidence. Imports append to the selected graph."}
      </p>
      <div className="flex items-center gap-2 flex-wrap">
        <input
          aria-label={intel ? "STIX bundle" : "Observations"}
          className="max-w-full file:bg-slate-800 file:p-2 file:mr-2"
          type="file"
          onChange={(e) => setFile(e.target.files[0])}
        />
        <Button disabled={!file} onClick={send} size="sm">
          {intel ? "Replace feed" : "Import observations"}
        </Button>
      </div>
      {message && <p role="status">{message}</p>}
    </details>
  );
}

function MapView({ data, rank }) {
  const [edge, setEdge] = useState(null);
  const [node, setNode] = useState(null);
  const path = data.ranked[rank]?.path || [];
  const nodes = useMemo(() => {
    const count = data.nodes.length;
    const columns = Math.max(3, Math.ceil(Math.sqrt(count * 1.3)));
    return data.nodes.map((n, i) => {
      const selected = n.id === data.ranked[rank]?.id;
      const x = i % columns,
        y = Math.floor(i / columns);
      return {
        id: n.id,
        position: { x: x * 220 + (y % 2) * 50, y: y * 160 + (x % 2) * 45 },
        data: {
          label: (
            <div>
              <span
                className="block text-[10px] uppercase tracking-widest"
                style={{ color: colors[n.type] }}
              >
                {n.type}
              </span>
              <strong className="block truncate">{n.label || n.id}</strong>
            </div>
          ),
        },
        style: {
          background: selected ? "#153856" : "#101c30",
          color: "#edf6ff",
          border: "1px solid " + (selected ? "#7dd3fc" : colors[n.type] + "77"),
          borderRadius: 10,
          width: 148,
          padding: 10,
          boxShadow: selected ? "0 0 18px #0ea5e94a" : "none",
        },
      };
    });
  }, [data, rank]);
  const edges = data.edges.map((e, i) => {
    const highlighted = path.includes(i) || i === edge;
    const color = highlighted ? "#38bdf8" : "#455974";
    return {
      id: String(i),
      source: e.source,
      target: e.target,
      animated: highlighted,
      label: highlighted ? e.kind : undefined,
      labelStyle: { fill: "#e0f2fe", fontSize: 11 },
      labelBgStyle: { fill: "#142743" },
      style: { stroke: color, strokeWidth: highlighted ? 2.5 : 1.2 },
      markerEnd: { type: MarkerType.ArrowClosed, color },
    };
  });
  const origin = data.edges.at(-1)?.target;
  const candidate = data.ranked[rank]?.id;
  const hypothesis = data.lab && candidate && origin !== candidate;
  if (hypothesis)
    edges.push({
      id: "projection",
      source: origin,
      target: candidate,
      label: "Possible next event",
      selectable: false,
      focusable: false,
      labelStyle: { fill: "#fcd34d", fontSize: 11 },
      labelBgStyle: { fill: "#142743" },
      style: { stroke: "#fbbf24", strokeWidth: 2, strokeDasharray: "5 5" },
      markerEnd: { type: MarkerType.ArrowClosed, color: "#fbbf24" },
    });
  const picked = data.edges[edge];
  const selected = data.nodes.find((n) => n.id === node);
  if (!nodes.length)
    return (
      <div className="box">
        <h2>No observations yet</h2>
        <p>
          Import a sensor event or an authorized lab observation. Switch to
          Synthetic lab to replay a held-out example.
        </p>
      </div>
    );
  return (
    <div className="box !p-0 overflow-hidden">
      <div className="flex gap-3 p-4 justify-between">
        <h2>Observed relationships</h2>
        <span className="text-xs text-slate-400">
          {nodes.length} entities · {data.edges.length} events
        </span>
      </div>
      <div className="bg-[#0a1120] h-[410px]">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          minZoom={0.05}
          nodesConnectable={false}
          nodesDraggable={false}
          colorMode="dark"
          onNodeClick={(_, n) => {
            setNode(n.id);
            setEdge(null);
          }}
          onEdgeClick={(_, e) => {
            setEdge(Number(e.id));
            setNode(null);
          }}
        >
          <Background gap={20} color="#27344b" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <div className="p-4 text-xs text-slate-400 break-words">
        {picked
          ? picked.source +
            " → " +
            picked.target +
            " · " +
            picked.kind +
            " · " +
            new Date(picked.at * 1000).toLocaleString()
          : selected
            ? selected.id +
              " · " +
              data.edges.filter((e) => e.source === node || e.target === node)
                .length +
              " related events"
            : "Select an entity or edge. Blue links trace earlier observations for the selected candidate."}
      </div>
      {hypothesis && (
        <p className="px-4 pb-4 !text-amber-200">
          Dashed line · {origin} → {candidate}. The simulator assumes the latest
          destination continues the sequence. Only the next target is ranked.
          This link is hypothetical.
        </p>
      )}
      <details className="px-4 pb-4">
        <summary className="cursor-pointer text-sky-300">
          Event timeline
        </summary>
        <ol className="max-h-48 overflow-auto">
          {data.edges.map((e, i) => (
            <li key={i}>
              <button
                className="text-left text-xs p-2 hover:text-sky-300"
                onClick={() => setEdge(i)}
              >
                {new Date(e.at * 1000).toLocaleString()} · {e.source} →{" "}
                {e.target} · {e.kind}
              </button>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

function Evidence({ data, refresh }) {
  const [rank, setRank] = useState(0);
  const flow = data.focus?.flow;
  const explanation = data.explanation;
  const edgeName = (i) => data.edges[i].source + " → " + data.edges[i].target;
  return (
    <>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_325px]">
        <MapView data={data} rank={rank} />
        <section className="box">
          <h2>Next target ranking</h2>
          <p>
            {data.lab
              ? "Calibrated on simulated episodes."
              : "Experimental transfer from a synthetic model."}{" "}
            Scores compare candidates within this window.
          </p>
          {data.ranked.map((r, i) => (
            <button
              key={r.id}
              className={"candidate " + (rank === i ? "chosen" : "")}
              aria-pressed={rank === i}
              onClick={() => setRank(i)}
            >
              <span className="flex justify-between gap-2">
                <span className="truncate">
                  {i + 1}. {r.id}
                </span>
                <span className="text-sky-200 tabular-nums">
                  {pct(r.score)}
                </span>
              </span>
              <span className="block h-1 bg-slate-700 rounded mt-2">
                <span
                  className="block h-full bg-sky-400 rounded"
                  style={{ width: pct(r.score) }}
                />
              </span>
            </button>
          ))}
          <div className="mt-4 p-3 rounded-lg bg-slate-950/40">
            <strong
              className={data.abstain ? "text-amber-300" : "text-teal-300"}
            >
              {data.abstain ? "Prediction withheld" : "Review suggested"}
            </strong>
            {data.entropy != null && (
              <p>Normalized entropy · {pct(data.entropy)}</p>
            )}
            {data.reason && <p>{data.reason}</p>}
            {data.actual && (
              <p>
                Held-out next target ·{" "}
                <strong className="text-slate-200">{data.actual}</strong>
              </p>
            )}
          </div>
        </section>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 mt-4">
        <section className="box">
          <h2>Evidence for the top candidate</h2>
          {explanation ? (
            <>
              <p>GNNExplainer · Three influential graph links</p>
              {explanation.edges.map((i) => (
                <div className="row" key={i}>
                  {edgeName(i)}
                </div>
              ))}
              <p>Influential inputs · {explanation.features.join(", ")}</p>
              <p>
                Score drop {pct(explanation.fidelity)} · Edge stability{" "}
                {pct(explanation.stability)} · Sparsity{" "}
                {pct(explanation.sparsity)} · Feature consistency{" "}
                {pct(explanation.consistency)}
              </p>
            </>
          ) : (
            <p>
              {data.maskUnavailable
                ? "The local explanation service is unavailable or disagrees with this model. "
                : "GNNExplainer is available on the full synthetic example and through the optional local worker. "}
              The sensitivity test recomputes the ranking after omitting each
              interaction.
            </p>
          )}
          {data.focus && (
            <>
              <h3 className="mt-3">
                Traffic evidence · {data.focus.description}
              </h3>
              {flow ? (
                <>
                  <p>
                    Exact Shapley contributions from four synthetic reference
                    flows. Baseline {pct(flow.base)} → observed score{" "}
                    {pct(flow.score)}.
                  </p>
                  {flow.effects.map((e) => (
                    <div key={e.name} className="row">
                      <span>{e.name}</span>
                      <span
                        className={
                          e.delta > 0 ? "text-amber-300" : "text-teal-300"
                        }
                      >
                        {e.delta > 0 ? "+" : ""}
                        {(100 * e.delta).toFixed(2)} pp
                      </span>
                    </div>
                  ))}
                </>
              ) : (
                <p>No matching classifier or flow measurements.</p>
              )}
            </>
          )}
        </section>
        <section className="box">
          <h2>Counterfactual check</h2>
          <p>
            How would the top candidate’s score change if one observation were
            missing? This measures sensitivity and cannot establish causation or
            justify containment.
          </p>
          {data.effects.map((e) => (
            <div key={e.edge} className="row">
              <span>{edgeName(e.edge)}</span>
              <span className="shrink-0 text-sky-300">
                {pct(data.ranked[0].score)} → {pct(e.without)}
              </span>
            </div>
          ))}
          {!data.effects.length && <p>More observations are required.</p>}
          {data.focus?.findings.map((f, i) => (
            <p key={i}>
              {f.kind} · {f.detail} {f.technique}
            </p>
          ))}
        </section>
      </div>
      {!data.lab && <Upload isolated={data.isolated} refresh={refresh} />}
    </>
  );
}

function Decoys({ decoys }) {
  const [context, setContext] = useState(0);
  const [uncertainty, setUncertainty] = useState(0.25);
  const [load, setLoad] = useState(0.3);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let live = true;
    api
      .post("/research/decoy", { context, uncertainty, load })
      .then(({ data }) => {
        if (live) setResult(data);
      })
      .catch(() => {
        if (live) setResult({ choice: "Policy unavailable" });
      });
    return () => {
      live = false;
    };
  }, [context, uncertainty, load]);
  const fields = [
    "reward",
    "engagementSeconds",
    "uniqueInteractions",
    "intelligence",
    "cost",
    "risk",
    "violations",
  ];
  return (
    <div className="space-y-4">
      <section className="box">
        <h2>Isolated policy simulator</h2>
        <p>
          Explore a DQN trained on 10,000 simulated decisions. No action here
          starts containers, contacts hosts or changes network controls.
        </p>
        <div className="grid md:grid-cols-3 gap-6 my-5">
          <label>
            Session context
            <select
              className="block mt-2 w-full"
              value={context}
              onChange={(e) => setContext(Number(e.target.value))}
            >
              {["SSH", "Web", "Database"].map((c, i) => (
                <option key={c} value={i}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          {[
            [uncertainty, setUncertainty, "Uncertainty"],
            [load, setLoad, "Resource load"],
          ].map(([value, change, name]) => (
            <label key={name}>
              {name} · {pct(value)}
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                className="block mt-4"
                value={value}
                onChange={(e) => change(Number(e.target.value))}
              />
            </label>
          ))}
        </div>
        <div className="py-4 px-5 rounded-lg bg-teal-400/10 text-teal-200">
          Policy choice · <strong>{result?.choice || "Evaluating…"}</strong>
        </div>
      </section>
      <section className="box">
        <h2>Policy comparison</h2>
        <p>
          Mean totals per 12-step episode over {decoys.episodes} held-out seeds.
          Violations count simulated risk-limit breaches. The reward uses
          intelligence + 0.04 × engagement seconds − 0.6 × cost − 2 × risk.
        </p>
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {[
                  "Policy",
                  "Reward",
                  "Seconds",
                  "Unique pairs",
                  "Intelligence",
                  "Cost",
                  "Risk",
                  "Violations",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(decoys.metrics).map(([name, row]) => (
                <tr
                  key={name}
                  className={name === "DQN" ? "text-teal-200" : ""}
                >
                  <td>{name}</td>
                  {fields.map((k) => (
                    <td key={k}>{row[k].toFixed(2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          These are outcomes of the simulator’s assumptions. Live engagement has
          not been measured. Import sanitized Cowrie events under Isolated
          observations to review observed sessions.
        </p>
      </section>
    </div>
  );
}

function Intelligence({ data, refresh }) {
  const { role } = useAuth();
  const [error, setError] = useState("");
  return (
    <div className="space-y-4">
      <section className="box">
        <div className="flex flex-wrap justify-between gap-3">
          <h2>Indicator context · {data.items.length} entries</h2>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              download("/research/bundle", "indicators.json").catch(() =>
                setError("Export unavailable"),
              )
            }
          >
            Export STIX
          </Button>
        </div>
        <p>
          Only indicators valid by event time contribute. Reports fade over 14
          days and expire at 30 days or their earlier expiry. Conflicting
          verdicts cancel the signal. External lookups require the separate
          opt-in tool.
        </p>
        {error}
        <div className="overflow-auto max-h-64">
          {data.items.map((item, i) => (
            <div className="row" key={i}>
              <span>
                {item.address} · {item.source}
              </span>
              <span>
                {item.verdict} · {item.confidence}%
              </span>
            </div>
          ))}
        </div>
        {role === "admin" && <Upload intel refresh={refresh} />}
      </section>
      <section className="box">
        <h2>Review priority</h2>
        <p>
          {data.metrics
            ? "Temporal test · " +
              data.metrics.test +
              " labeled events · Brier " +
              data.metrics.brier.toFixed(3)
            : data.reviewed +
              " reviewed flows. Using sensor risk until 60 labels and both classes are available in each chronological split."}{" "}
          Uses the latest 500 records. Suggestions leave original incidents
          unchanged.
        </p>
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {["Flow", "Intelligence", "Risk", "Calibrated score"].map(
                  (h) => (
                    <th key={h}>{h}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {data.ranked.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.from} → {r.to}
                  </td>
                  <td>{r.intel.state}</td>
                  <td>{r.risk ?? "—"}</td>
                  <td>{r.priority == null ? "—" : pct(r.priority)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.ranked.length && <p>No unreviewed team observations.</p>}
      </section>
    </div>
  );
}

export default function ResearchPage() {
  const [params, setParams] = useSearchParams();
  const event = params.get("event");
  const [tab, setTab] = useState(0);
  const [source, setSource] = useState(event ? "team" : "lab");
  const lab = source === "lab";
  const [count, setCount] = useState(null);
  const [version, setVersion] = useState(0);
  const [response, setResponse] = useState({});
  const socket = useSocket();
  const endpoint =
    tab === 0
      ? "/research/graph?" +
        (lab
          ? "source=lab" + (count ? "&count=" + count : "")
          : event
            ? "event=" + encodeURIComponent(event)
            : "source=" + source)
      : tab === 3
        ? "/research/intelligence"
        : "/research/results";
  const refresh = () => setVersion((v) => v + 1);
  useEffect(() => {
    const controller = new AbortController();
    api
      .get(endpoint, { signal: controller.signal })
      .then(({ data }) => setResponse({ data, endpoint }))
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ error: true, endpoint });
      });
    return () => controller.abort();
  }, [endpoint, version]);
  useEffect(() => {
    if (!(tab === 3 || (tab === 0 && !lab && !event))) return;
    let timer;
    const update = () => {
      if (!timer)
        timer = setTimeout(() => {
          timer = null;
          setVersion((v) => v + 1);
        }, 900);
    };
    socket.on("activity:created", update);
    return () => {
      clearTimeout(timer);
      socket.off("activity:created", update);
    };
  }, [socket, tab, lab, event]);
  const data = response.endpoint === endpoint ? response.data : null;
  return (
    <CommandCenterLayout>
      <div className="research">
        <SectionHeader
          tag="Research lab"
          title="Threat progression"
          subtitle="Replay a simulated case or select team observations. Choose a ranked target to highlight its earlier connections."
        />
        <nav
          aria-label="Research views"
          className="flex gap-1 mb-5 border-b border-slate-800 overflow-x-auto"
        >
          {pages.map(([name, Icon], i) => (
            <button
              key={name}
              aria-pressed={tab === i}
              className={
                "py-3 px-3 inline-flex gap-2 items-center border-b-2 whitespace-nowrap " +
                (tab === i
                  ? "text-sky-300 border-sky-400"
                  : "text-slate-400 border-transparent hover:text-white")
              }
              onClick={() => setTab(i)}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        {tab === 0 && (
          <div className="flex flex-wrap gap-4 items-center mb-4">
            <select
              aria-label="Graph source"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setCount(null);
                setParams({});
              }}
            >
              <option value="lab">Synthetic lab</option>
              <option value="team">Team observations</option>
              <option value="isolated">Isolated observations</option>
            </select>
            {lab ? (
              <label className="flex items-center gap-3 text-xs text-amber-200 flex-1">
                Simulated · {count || data?.total || 20} events
                <input
                  type="range"
                  aria-label="Replay event count"
                  className="max-w-60"
                  min={1}
                  max={data?.total || 20}
                  value={count || data?.total || 20}
                  onChange={(e) => setCount(Number(e.target.value))}
                />
              </label>
            ) : event ? (
              <button onClick={() => setParams({})} className="text-sky-300">
                Event snapshot · Return to latest
              </button>
            ) : (
              <span className="text-teal-300 text-xs">
                {source === "isolated" ? "Isolated lab" : "Latest team window"}{" "}
                · Up to 60 interactions
              </span>
            )}
          </div>
        )}
        {data ? (
          tab === 0 ? (
            <Evidence key={endpoint} data={data} refresh={refresh} />
          ) : tab === 1 ? (
            <Experiments data={data} />
          ) : tab === 2 ? (
            <Decoys decoys={data.decoys} />
          ) : (
            <Intelligence data={data} refresh={refresh} />
          )
        ) : response.error ? (
          <button onClick={refresh}>Unable to load. Retry</button>
        ) : (
          <p>Loading research…</p>
        )}
      </div>
    </CommandCenterLayout>
  );
}
