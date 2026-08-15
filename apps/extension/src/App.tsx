import { useEffect, useState, type FormEvent } from "react";
import { createTimeEntry, listCategories, type Category } from "./api";
import type { WorkItemContext } from "./context";
import { todayLocal } from "./date";

interface AppProps { context: WorkItemContext }

export function App({ context }: AppProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void listCategories(context).then(setCategories).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Categories could not be loaded.");
    });
  }, [context.appToken]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const hours = Number(form.get("hours"));
      await createTimeEntry(context, {
        entryDate: String(form.get("date")),
        minutes: Math.round(hours * 60),
        categoryId: String(form.get("categoryId")),
        note: String(form.get("note") || "") || null,
        projectId: context.projectId,
        projectName: context.projectName,
        workItemId: context.workItemId,
        workItemTitle: context.workItemTitle
      });
      setMessage("Time entry saved. It is now visible in Timesheet.");
      formElement.reset();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Time entry could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page">
      <header className="heading">
        <div><h1>Log time</h1><p className="work-item">#{context.workItemId} · {context.workItemTitle}</p></div>
        <span className="identity">{context.userDisplayName}</span>
      </header>

      <form className="entry-form" onSubmit={(event) => void submit(event)}>
        <label>Date<input name="date" type="date" defaultValue={todayLocal()} required /></label>
        <label>Hours<input name="hours" type="number" min="0.25" max="24" step="0.25" defaultValue="1" required /></label>
        <label>Category
          <select name="categoryId" required disabled={categories.length === 0}>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="note">Note <span>(optional)</span>
          <input name="note" type="text" maxLength={1000} placeholder="What did you work on?" />
        </label>
        <div className="actions">
          <button type="submit" disabled={saving || categories.length === 0}>{saving ? "Saving…" : "Save entry"}</button>
          {message && <p className="success" role="status">{message}</p>}
          {error && <p className="error-text" role="alert">{error}</p>}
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
