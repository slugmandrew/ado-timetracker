import { describe, expect, it } from "vitest";
import { buildServer } from "./server.js";
import type {
  AuthenticatedIdentity, Category, IdentityResolver, NewTimeEntry, OrganisationInstallation,
  TimeEntry, TimeStore, TokenVerifier
} from "./types.js";

const identities: Record<string, AuthenticatedIdentity> = {
  alice: { organisationId: "11111111-1111-4111-8111-111111111111", userId: "user-a", userDisplayName: "Alice" },
  bob: { organisationId: "22222222-2222-4222-8222-222222222222", userId: "user-b", userDisplayName: "Bob" }
};

class TestVerifier implements TokenVerifier {
  async verify(token: string): Promise<void> { if (token !== "valid-extension") throw new Error("bad token"); }
}

class TestIdentityResolver implements IdentityResolver {
  async resolve(organisationLocator: string, accessToken: string) {
    const identity = identities[accessToken];
    if (!identity || identity.organisationId !== organisationLocator) throw new Error("identity mismatch");
    return identity;
  }
}

class MemoryStore implements TimeStore {
  entries: Array<TimeEntry & { organisationId: string; userId: string }> = [];
  async findOrganisation(): Promise<OrganisationInstallation | null> { return null; }
  async upsertUser() {}
  async listCategories(identity: AuthenticatedIdentity): Promise<Category[]> {
    return [{ id: identity.organisationId, name: "Development", capitalisable: true }];
  }
  async createEntry(identity: AuthenticatedIdentity, entry: NewTimeEntry): Promise<TimeEntry> {
    const saved = {
      ...entry, id: `entry-${this.entries.length}`, categoryName: "Development",
      userDisplayName: identity.userDisplayName, createdAt: new Date().toISOString()
    };
    this.entries.push({ ...saved, organisationId: identity.organisationId, userId: identity.userId });
    return saved;
  }
  async listEntries(identity: AuthenticatedIdentity, month: string): Promise<TimeEntry[]> {
    return this.entries.filter((entry) =>
      entry.organisationId === identity.organisationId && entry.userId === identity.userId && entry.entryDate.startsWith(month)
    );
  }
  async close() {}
}

const body = {
  entryDate: "2026-08-10", minutes: 60,
  categoryId: "11111111-1111-4111-8111-111111111111",
  projectId: "33333333-3333-4333-8333-333333333333", projectName: "Product",
  workItemId: 42, workItemTitle: "Tenant boundary", note: null
};

function build(store = new MemoryStore()) {
  return buildServer({
    store, tokenVerifier: new TestVerifier(), identityResolver: new TestIdentityResolver(), corsOrigins: []
  });
}

function headers(user: "alice" | "bob", organisationId = identities[user]!.organisationId) {
  return {
    authorization: "Bearer valid-extension",
    "x-azure-devops-access-token": user,
    "x-azure-devops-organisation": organisationId
  };
}

describe("authenticated time-entry routes", () => {
  it("requires both a valid app token and independently corroborated Azure DevOps identity", async () => {
    const server = build();
    expect((await server.inject({ method: "GET", url: "/api/categories" })).statusCode).toBe(401);
    expect((await server.inject({
      method: "GET", url: "/api/categories", headers: { ...headers("alice"), authorization: "Bearer forged" }
    })).statusCode).toBe(401);
    expect((await server.inject({
      method: "GET", url: "/api/categories", headers: headers("alice", identities.bob!.organisationId)
    })).statusCode).toBe(401);
    await server.close();
  });

  it("ignores forged identity headers and scopes list results to corroborated tenant and user", async () => {
    const store = new MemoryStore();
    const server = build(store);
    const aliceHeaders = { ...headers("alice"), "x-user-id": identities.bob!.userId };
    expect((await server.inject({ method: "POST", url: "/api/time-entries", headers: aliceHeaders, payload: body })).statusCode).toBe(201);

    const alice = await server.inject({ method: "GET", url: "/api/time-entries?month=2026-08", headers: aliceHeaders });
    const bob = await server.inject({ method: "GET", url: "/api/time-entries?month=2026-08", headers: headers("bob") });
    expect(alice.json().entries).toHaveLength(1);
    expect(bob.json().entries).toHaveLength(0);
    expect(store.entries[0]).toMatchObject({
      organisationId: identities.alice!.organisationId, userId: identities.alice!.userId, userDisplayName: "Alice"
    });
    await server.close();
  });
});
