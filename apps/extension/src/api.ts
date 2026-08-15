export interface Category {
  id: string;
  name: string;
  capitalisable: boolean;
}

export interface TimeEntry {
  id: string;
  entryDate: string;
  minutes: number;
  categoryName: string;
  projectName: string;
  workItemId: number;
  workItemTitle: string;
  note: string | null;
}

export interface CreateTimeEntry {
  entryDate: string;
  minutes: number;
  categoryId: string;
  projectId: string;
  projectName: string;
  workItemId: number;
  workItemTitle: string;
  note: string | null;
}

const configuredApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
const apiUrl = configuredApiUrl || (import.meta.env.DEV ? "http://localhost:3000" : "");

interface ApiAuthentication {
  appToken: string;
  accessToken: string;
  organisationId: string;
}

async function request<T>(path: string, authentication: ApiAuthentication, init?: RequestInit): Promise<T> {
  if (!apiUrl) throw new Error("The time-tracking API URL was not configured for this extension build.");
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${authentication.appToken}`,
      "x-azure-devops-access-token": authentication.accessToken,
      "x-azure-devops-organisation": authentication.organisationId,
      ...init?.headers
    }
  });
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body;
}

export async function listCategories(authentication: ApiAuthentication): Promise<Category[]> {
  return (await request<{ categories: Category[] }>("/api/categories", authentication)).categories;
}

export async function createTimeEntry(authentication: ApiAuthentication, entry: CreateTimeEntry): Promise<TimeEntry> {
  return (await request<{ entry: TimeEntry }>("/api/time-entries", authentication, {
    method: "POST", body: JSON.stringify(entry)
  })).entry;
}

export async function listTimeEntries(authentication: ApiAuthentication, month: string): Promise<TimeEntry[]> {
  return (await request<{ entries: TimeEntry[] }>(`/api/time-entries?month=${encodeURIComponent(month)}`, authentication)).entries;
}
