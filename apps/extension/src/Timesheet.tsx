import { useEffect, useState } from "react";
import { listTimeEntries, type TimeEntry } from "./api";
import type { HubContext } from "./context";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatHours(minutes: number): string {
  return `${(minutes / 60).toFixed(2).replace(/\.00$/, "")}h`;
}

export function Timesheet({ context }: { context: HubContext }) {
  const [month, setMonth] = useState(currentMonth);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setError("");
    void listTimeEntries(context, month)
      .then(setEntries)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Timesheet could not be loaded."))
      .finally(() => setLoading(false));
  }, [context.appToken, month]);

  const total = entries.reduce((sum, entry) => sum + entry.minutes, 0);
  return (
    <main className="page">
      <header className="heading">
        <div><h1>Timesheet</h1><p className="work-item">{context.projectName}</p></div>
        <span className="identity">{context.userDisplayName}</span>
      </header>
      <div className="timesheet-toolbar">
        <label>Month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
        <strong>{formatHours(total)} total</strong>
      </div>
      {loading && <p role="status">Loading entries…</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
      {!loading && !error && entries.length === 0 && <p className="empty">No time entries for this month.</p>}
      {entries.length > 0 && <table>
        <thead><tr><th>Date</th><th>Work item</th><th>Category</th><th>Note</th><th>Hours</th></tr></thead>
        <tbody>{entries.map((entry) => <tr key={entry.id}>
          <td>{entry.entryDate}</td>
          <td>#{entry.workItemId} · {entry.workItemTitle}</td>
          <td>{entry.categoryName}</td>
          <td>{entry.note || "—"}</td>
          <td>{formatHours(entry.minutes)}</td>
        </tr>)}</tbody>
      </table>}
    </main>
  );
}
