const percent = (value) => (value === null ? "—" : `${value}%`);

/** A student's attendance and marks for each school term. */
export default function TermHistory({ rows }) {
  if (!rows?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h3 className="mb-3 border-b border-border pb-3 text-sm font-bold text-foreground">Results by Term</h3>
      <table className="w-full text-left text-xs">
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-1.5 font-semibold">Term</th>
            <th className="py-1.5 font-semibold">Attendance</th>
            <th className="py-1.5 font-semibold">Days absent</th>
            <th className="py-1.5 font-semibold">Average marks</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-foreground">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="py-2">
                {r.label}
                {r.current && <span className="ml-1.5 font-semibold text-primary">(current)</span>}
                <div className="text-muted-foreground">{r.level}</div>
              </td>
              <td className="py-2">{percent(r.attendance)}</td>
              <td className="py-2">{r.missedDays ?? "—"}</td>
              <td className="py-2">{percent(r.avgGrade)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
