import { Link } from "react-router-dom";
import Badge from "../../common/Badge";
import Button from "../../common/Button";
import { MdSecurity, MdCheckCircle, MdVisibility } from "react-icons/md";

function AlertTable({ alerts, loading, onResolve, onInspect }) {
  if (loading) {
    return (
      <div className="bg-[#111625] border border-slate-800 rounded-xl p-12 text-center text-slate-400 text-xs">
        <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-600 border-t-blue-500 mb-3" />
        <p>Loading threat detections...</p>
      </div>
    );
  }

  if (!alerts.length) {
    return (
      <div className="bg-[#111625] border border-slate-800 rounded-xl p-12 text-center text-slate-400">
        <MdSecurity size={36} className="mx-auto text-slate-600 mb-2.5" />
        <h3 className="text-sm font-semibold text-slate-200">No matching alerts found</h3>
        <p className="text-xs text-slate-400 mt-1">
          Try adjusting your search query or filter options above.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-[#111625] rounded-xl overflow-hidden border border-slate-800">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900/60 text-xs font-medium text-slate-400">
              <th className="py-3.5 px-5">Alert Details</th>
              <th className="py-3.5 px-4 text-center">Severity</th>
              <th className="py-3.5 px-4 text-center">Status</th>
              <th className="py-3.5 px-4 text-center">Timestamp</th>
              <th className="py-3.5 px-5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-800/80 text-xs sm:text-sm">
            {alerts.map((alert) => {
              const isHigh = alert.severity === "HIGH";
              const isMed = alert.severity === "MEDIUM";
              const isOpen = alert.status === "OPEN";

              return (
                <tr
                  key={alert._id}
                  className="hover:bg-slate-850/50 transition-colors group"
                >
                  {/* Alert Name & Description */}
                  <td className="py-3.5 px-5 min-w-[240px]">
                    <div className="flex items-start gap-3">
                      <div
                        className={`
                          p-1.5 rounded-md mt-0.5 shrink-0 border
                          ${
                            isHigh
                              ? "bg-rose-500/10 border-rose-500/20 text-rose-400"
                              : isMed
                              ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                              : "bg-blue-500/10 border-blue-500/20 text-blue-400"
                          }
                        `}
                      >
                        <MdSecurity size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-100 truncate">
                          {alert.isSimulated && "Lab · "}{alert.alertType?.replaceAll("_", " ")}
                        </p>
                        {alert.exercise ? <div className="mt-1 space-y-1 text-xs">
                          <p className="break-all text-slate-300">{alert.exercise.target}</p>
                          <p className="text-violet-300">{alert.exercise.title} · {alert.exercise.phase}</p>
                          {alert.exercise.control && <p className="text-slate-400">{alert.exercise.control}</p>}
                          <Link className="inline-block text-sky-300 hover:underline" to={"/incidents?case="+alert.exercise.caseId}>Open exercise case →</Link>
                        </div> : <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                          {alert.description}
                        </p>}
                      </div>
                    </div>
                  </td>

                  {/* Severity */}
                  <td className="py-3.5 px-4 text-center">
                    <Badge
                      text={alert.severity}
                      color={isHigh ? "red" : isMed ? "yellow" : "green"}
                      size="xs"
                    />
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-4 text-center">
                    <Badge
                      text={alert.status}
                      color={isOpen ? "yellow" : "green"}
                      size="xs"
                    />
                  </td>

                  {/* Created At */}
                  <td className="py-3.5 px-4 text-center font-mono text-xs text-slate-400 whitespace-nowrap">
                    {alert.createdAt
                      ? new Date(alert.createdAt).toLocaleString([], {
                          dateStyle: "short",
                          timeStyle: "short",
                        })
                      : "—"}
                  </td>

                  {/* Action Buttons */}
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      {onInspect && (
                        <button
                          onClick={() => onInspect(alert)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
                          title="Inspect Details"
                        >
                          <MdVisibility size={16} />
                        </button>
                      )}

                      {isOpen && !onResolve ? null : isOpen ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => onResolve(alert._id)}
                        >
                          Resolve
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 px-2 py-1">
                          <MdCheckCircle size={14} />
                          Resolved
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AlertTable;