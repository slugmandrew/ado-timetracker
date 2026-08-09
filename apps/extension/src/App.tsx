import { useState, type FormEvent } from "react";
import type { WorkItemContext } from "./context";
import { todayLocal } from "./date";

const categories = [
  "Capitalisable Development",
  "Non-capitalisable Development",
  "Support / Maintenance",
  "Meetings / Admin",
  "Other"
];

interface AppProps { context: WorkItemContext }

export function App({ context }: AppProps) {
  const [message, setMessage] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("Context and form integration verified. Persistence is the next slice.");
  }

  return (
    <main className="page">
      <header className="heading">
        <div>
          <h1>Log time</h1>
          <p className="work-item">#{context.workItemId} · {context.workItemTitle}</p>
        </div>
        <span className="identity">{context.userDisplayName}</span>
      </header>

      <form className="entry-form" onSubmit={submit}>
        <label>
          Date
          <input name="date" type="date" defaultValue={todayLocal()} required />
        </label>
        <label>
          Hours
          <input name="hours" type="number" min="0.25" max="24" step="0.25" defaultValue="1" required />
        </label>
        <label>
          Category
          <select name="category" defaultValue={categories[0]} required>
            {categories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label className="note">
          Note <span>(optional)</span>
          <input name="note" type="text" maxLength={1000} placeholder="What did you work on?" />
        </label>
        <div className="actions">
          <button type="submit">Verify entry</button>
          {message && <p role="status">{message}</p>}
        </div>
      </form>

      <details className="diagnostics">
        <summary>Integration context</summary>
        <dl>
          <dt>Organisation</dt><dd>{context.organisationName} ({context.organisationId})</dd>
          <dt>Project</dt><dd>{context.projectName} ({context.projectId})</dd>
          <dt>User ID</dt><dd>{context.userId}</dd>
          <dt>Work item</dt><dd>{context.workItemId}</dd>
        </dl>
      </details>
    </main>
  );
}
