import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadHubContext, loadWorkItemContext, notifyFailed, notifyLoaded } from "./context";
import { Timesheet } from "./Timesheet";
import "./styles.css";

async function start() {
  const root = createRoot(document.getElementById("root")!);
  try {
    const view = new URLSearchParams(window.location.search).get("view");
    let content: ReactNode;
    if (view === "timesheet") content = <Timesheet context={await loadHubContext()} />;
    else content = <App context={await loadWorkItemContext()} />;
    root.render(<StrictMode>{content}</StrictMode>);
    await notifyLoaded();
  } catch (error) {
    root.render(<main className="page error" role="alert"><h1>Time tracking could not load</h1>
      <p>{error instanceof Error ? error.message : "An unexpected error occurred."}</p></main>);
    await notifyFailed(error);
  }
}

void start();
