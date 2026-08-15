export interface AuthenticatedIdentity {
  organisationId: string;
  userId: string;
  userDisplayName: string;
}

export interface OrganisationInstallation {
  id: string;
  baseUrl: string;
}

export interface Category {
  id: string;
  name: string;
  capitalisable: boolean;
}

export interface NewTimeEntry {
  entryDate: string;
  minutes: number;
  categoryId: string;
  projectId: string;
  projectName: string;
  workItemId: number;
  workItemTitle: string;
  note: string | null;
}

export interface TimeEntry extends NewTimeEntry {
  id: string;
  userDisplayName: string;
  categoryName: string;
  createdAt: string;
}

export interface TimeStore {
  findOrganisation(organisationId: string): Promise<OrganisationInstallation | null>;
  upsertUser(identity: AuthenticatedIdentity): Promise<void>;
  listCategories(identity: AuthenticatedIdentity): Promise<Category[]>;
  createEntry(identity: AuthenticatedIdentity, entry: NewTimeEntry): Promise<TimeEntry>;
  listEntries(identity: AuthenticatedIdentity, month: string): Promise<TimeEntry[]>;
  close(): Promise<void>;
}

export interface TokenVerifier {
  verify(token: string): Promise<void>;
}

export interface IdentityResolver {
  resolve(organisationLocator: string, accessToken: string): Promise<AuthenticatedIdentity>;
}
