import { Link } from "react-router-dom";
import { MdScience, MdArrowForward } from "react-icons/md";
import { useAuth } from "../../hooks/useAuth";
import { useExercises } from "../Simulation/useExercises";

export default function Training() {
  const operator = useAuth().role !== "viewer";
  const { runs, now, error, reload } = useExercises(!operator);
  const active = runs.filter((r) => r.exercise.active);
  const latest = active[0] ?? runs[0];
  const x = latest?.exercise;
  return (
    <section
      aria-label="Simulation center"
      className="rounded-2xl border border-violet-400/30 bg-gradient-to-r from-violet-500/15 to-slate-900 px-5 py-4"
    >
      <div className="flex flex-wrap gap-3 items-center">
        <MdScience className="text-violet-300" size={26} />
        <h2 className="font-semibold">Simulation center</h2>
        {now > 0 && (
          <span className="text-xs rounded-full px-3 py-1 bg-violet-400/15 text-violet-200">
            {active.length} active · {operator ? "Team" : "My exercises"}
          </span>
        )}
        <div className="flex flex-wrap gap-4 items-center sm:ml-auto text-sm">
          {operator && (
            <Link className="text-sky-300 hover:underline" to="/research">
              Research lab
            </Link>
          )}
          <Link
            className="inline-flex gap-2 items-center bg-violet-600 hover:bg-violet-500 rounded-lg px-3 py-2 font-medium"
            to={operator ? "/simulation" : "/incidents"}
          >
            {operator
              ? active.length
                ? "Monitor exercises"
                : "Start simulation"
              : "Browse incidents"}
            <MdArrowForward />
          </Link>
        </div>
      </div>
      {error ? (
        <button className="mt-3 text-amber-200" onClick={reload}>
          Unable to update exercises · Retry
        </button>
      ) : x ? (
        <div className="border-t border-violet-400/20 mt-3 pt-3 flex flex-wrap gap-2 items-center text-sm">
          <span className="text-slate-400">
            {x.active ? "In progress" : "Last exercise"}
          </span>
          <strong>{x.plan.title}</strong>
          <span className={x.active ? "text-amber-300" : "text-violet-200"}>
            {x.phase}
          </span>
          <span className="text-slate-300 break-all">
            {operator ? x.email : "Your lab account"} ·{" "}
            {x.active
              ? Math.max(0, Math.ceil((x.deadline - now) / 1000)) +
                "s remaining"
              : new Date(x.endedAt).toLocaleString()}
          </span>
          <Link
            className="sm:ml-auto text-sky-300 hover:underline"
            to={"/incidents?case=" + latest._id}
          >
            Open case →
          </Link>
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-300">
          {!now
            ? "Checking exercises…"
            : operator
              ? "Choose a teammate and one of seven scenarios. Track containment, recovery and reports here."
              : "When your team starts an exercise for you, you’ll see its progress here. Your real access stays unchanged."}
        </p>
      )}
    </section>
  );
}
