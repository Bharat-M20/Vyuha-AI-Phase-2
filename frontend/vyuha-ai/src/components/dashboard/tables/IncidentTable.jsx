import Badge from "../../common/Badge";
import Button from "../../common/Button";
import { MdShield, MdCheckCircle, MdVisibility, MdOutlinePlayArrow } from "react-icons/md";

function IncidentTable({ incidents, loading, onResolve, onInspect }) {
  if (loading) {
    return (
      <div className="bg-[#111625] border border-slate-800 rounded-xl p-12 text-center text-slate-400 text-xs">
        <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-slate-600 border-t-blue-500 mb-3" />
        <p>Loading response incidents...</p>
      </div>
    );
  }

  if (!incidents.length) {
    return (
      <div className="bg-[#111625] border border-slate-800 rounded-xl p-12 text-center text-slate-400">
        <MdShield size={36} className="mx-auto text-slate-600 mb-2.5" />
        <h3 className="text-sm font-semibold text-slate-200">No matching incidents found</h3>
        <p className="text-xs text-slate-400 mt-1">
          Adjust your filter options or search terms above.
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
              <th className="py-3.5 px-5">Incident Details</th>
              <th className="py-3.5 px-4 text-center">Severity</th>
              <th className="py-3.5 px-4 text-center">Status</th>
              <th className="py-3.5 px-5">Response</th>
              <th className="py-3.5 px-4 text-center">Timestamp</th>
              <th className="py-3.5 px-5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-800/80 text-xs sm:text-sm">
            {incidents.map((incident) => {
              const isHigh = incident.severity === "HIGH";
              const isMed = incident.severity === "MEDIUM";
              const isOpen = incident.status === "OPEN";

              return (
                <tr
                  key={incident._id}
                  className="hover:bg-slate-850/50 transition-colors group"
                >
                  {/* Incident Details */}
                  <td className="py-3.5 px-5 min-w-[220px]">
                    <div className="flex items-start gap-3">
                      <div className="p-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mt-0.5 shrink-0">
                        <MdShield size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-100 truncate">
                          {incident.isSimulated && "Lab · "}{incident.incidentType?.replaceAll("_", " ")}
                        </p>
                        <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                          {incident.description}
                        </p>
                        {incident.assessment && (
                          <p className="text-xs mt-1 text-sky-300">
                            Risk {incident.assessment.risk}/100
                            {incident.assessment.version && " · " + incident.assessment.version}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Severity */}
                  <td className="py-3.5 px-4 text-center">
                    <Badge
                      text={incident.severity}
                      color={isHigh ? "red" : isMed ? "yellow" : "green"}
                      size="xs"
                    />
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-4 text-center">
                    <Badge
                      text={incident.status}
                      color={isOpen ? "yellow" : "green"}
                      size="xs"
                    />
                  </td>

                  {/* Response Action */}
                  <td className="py-3.5 px-5 max-w-xs text-xs">
                    <div className="flex items-center gap-1.5 text-slate-300 bg-slate-900/80 px-2.5 py-1.5 rounded-md border border-slate-750">
                      <MdOutlinePlayArrow size={14} className="text-emerald-400 shrink-0" />
                      <span className="truncate">
                        {incident.responseAction || "Automated runbook executed"}
                      </span>
                    </div>
                  </td>

                  {/* Created At */}
                  <td className="py-3.5 px-4 text-center font-mono text-xs text-slate-400 whitespace-nowrap">
                    {incident.createdAt
                      ? new Date(incident.createdAt).toLocaleString([], {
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
                          onClick={() => onInspect(incident)}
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
                          onClick={() => onResolve(incident._id)}
                        >
                          Contain
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 px-2 py-1">
                          <MdCheckCircle size={14} />
                          Contained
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

export default IncidentTable;