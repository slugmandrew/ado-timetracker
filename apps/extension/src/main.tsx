import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadWorkItemContext, notifyFailed, notifyLoaded } from "./context";
import "./styles.css";

async function start() {
  const root = createRoot(document.getElementById("root")!);
  try {
    const context = await loadWorkItemContext();
    root.render(<StrictMode><App context={context} /></StrictMode>);
    await notifyLoaded();
  } catch (error) {
    root.render(
      <main className="page error" role="alert">
        <h1>Time tracking could not load</h1>
        <p>{error instanceof Error ? error.message : "An unexpected error occurred."}</p>
      </main>
    );
    await notifyFailed(error);
  }
}

void start();
