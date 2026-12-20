import Badge from "../../common/Badge";

function ActivityTable({ activities = [] }) {
  return (
    <div className="bg-[#111625] p-5 rounded-xl border border-slate-800 shadow-sm">
      <h2 className="text-sm sm:text-base font-semibold text-slate-100 mb-3.5">
        Recent Activity Logs
      </h2>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-900/60 border-b border-slate-800 text-slate-400">
            <tr>
              <th className="py-2.5 px-3.5">Action</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3.5">Details</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-800/80 text-slate-300">
            {activities.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-6 text-center text-slate-500">
                  No activity logs recorded.
                </td>
              </tr>
            ) : (
              activities.map((activity) => (
                <tr key={activity._id} className="hover:bg-slate-850/50">
                  <td className="py-2.5 px-3.5 font-medium text-slate-100">
                    {activity.action?.replaceAll("_", " ")}
                  </td>
                  <td className="py-2.5 px-3">
                    <Badge
                      text={activity.status}
                      color={activity.status === "SUCCESS" ? "green" : "red"}
                      size="xs"
                    />
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-400">{activity.details}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ActivityTable;