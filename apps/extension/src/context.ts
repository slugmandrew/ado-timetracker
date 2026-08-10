import * as SDK from "azure-devops-extension-sdk";
import {
  WorkItemTrackingServiceIds,
  type IWorkItemFormService
} from "azure-devops-extension-api/WorkItemTracking";

export interface WorkItemContext {
  organisationId: string;
  organisationName: string;
  projectId: string;
  projectName: string;
  userId: string;
  userDisplayName: string;
  workItemId: number;
  workItemTitle: string;
}

export async function loadWorkItemContext(): Promise<WorkItemContext> {
  await SDK.init({ applyTheme: true, loaded: false });
  await SDK.ready();

  const host = SDK.getHost();
  const user = SDK.getUser();
  const project = SDK.getPageContext().webContext.project;
  if (!project) throw new Error("Open the extension from a project work item.");

  const service = await SDK.getService<IWorkItemFormService>(
    WorkItemTrackingServiceIds.WorkItemFormService
  );
  const workItemId = await service.getId();
  const title = await service.getFieldValue("System.Title");
  if (!workItemId) throw new Error("Save the work item before logging time.");

  return {
    organisationId: host.id,
    organisationName: host.name,
    projectId: project.id,
    projectName: project.name,
    userId: user.id,
    userDisplayName: user.displayName,
    workItemId,
    workItemTitle: typeof title === "string" ? title : ""
  };
}

export async function notifyLoaded(): Promise<void> {
  await SDK.notifyLoadSucceeded();
}

export async function notifyFailed(error: unknown): Promise<void> {
  await SDK.notifyLoadFailed(error instanceof Error ? error.message : "The extension failed to load");
}
