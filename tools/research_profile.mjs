// Profile bundled, synthetic inference in a fresh local Node process.
import {
  graph,
  forecast,
  decide,
} from "../backend/src/modules/research/graph.js";
import { performance } from "node:perf_hooks";
import { cpus, platform } from "node:os";

function sample(fn) {
  for (let i = 0; i < 10; i++) fn();
  const times = Array.from({ length: 100 }, () => {
    const start = performance.now();
    fn();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  return { medianMs: times[49], p95Ms: times[94] };
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: platform(),
      cpu: cpus()[0]?.model,
      graph: sample(() => forecast(graph.example, true)),
      policy: sample(() =>
        decide({ context: 1, uncertainty: 0.4, load: 0.25 }),
      ),
      maxRssMiB: process.resourceUsage().maxRSS / 1024,
    },
    null,
    2,
  ),
);
