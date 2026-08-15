import * as SDK from "azure-devops-extension-sdk";
import { WorkItemTrackingServiceIds, type IWorkItemFormService } from "azure-devops-extension-api/WorkItemTracking";

export interface HubContext {
  organisationId: string;
  organisationName: string;
  projectId: string;
  projectName: string;
  userId: string;
  userDisplayName: string;
  appToken: string;
  accessToken: string;
}

export interface WorkItemContext extends HubContext {
  workItemId: number;
  workItemTitle: string;
}

async function loadHubContextAfterReady(): Promise<HubContext> {
  const host = SDK.getHost();
  const user = SDK.getUser();
  const project = SDK.getPageContext().webContext.project;
  if (!project) throw new Error("Open the extension from a project.");
  return {
    organisationId: host.id,
    organisationName: host.name,
    projectId: project.id,
    projectName: project.name,
    userId: user.id,
    userDisplayName: user.displayName,
    appToken: await SDK.getAppToken(),
    accessToken: await SDK.getAccessToken()
  };
}

async function initialize(): Promise<void> {
  await SDK.init({ applyTheme: true, loaded: false });
  await SDK.ready();
}

export async function loadHubContext(): Promise<HubContext> {
  await initialize();
  return loadHubContextAfterReady();
}

export async function loadWorkItemContext(): Promise<WorkItemContext> {
  await initialize();
  const context = await loadHubContextAfterReady();
  const service = await SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService);
  const workItemId = await service.getId();
  const title = await service.getFieldValue("System.Title");
  if (!workItemId) throw new Error("Save the work item before logging time.");
  return { ...context, workItemId, workItemTitle: typeof title === "string" ? title : "" };
}

export async function notifyLoaded(): Promise<void> { await SDK.notifyLoadSucceeded(); }
export async function notifyFailed(error: unknown): Promise<void> {
  await SDK.notifyLoadFailed(error instanceof Error ? error.message : "The extension failed to load");
}
