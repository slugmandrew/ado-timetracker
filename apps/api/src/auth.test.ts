import { SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTokenVerifier, ConnectionDataIdentityResolver } from "./auth.js";
import type { TimeStore } from "./types.js";

const secret = "a-literal-marketplace-secret-long-enough";
const key = new TextEncoder().encode(secret);

async function token(options: { expires?: string; algorithm?: "HS256" | "HS384" } = {}) {
  return new SignJWT({ undocumented_claim: "never-consumed" })
    .setProtectedHeader({ alg: options.algorithm ?? "HS256" })
    .setIssuedAt()
    .setExpirationTime(options.expires ?? "2m")
    .sign(key);
}

const verifier = new AppTokenVerifier({ algorithm: "HS256", secrets: [secret] });

describe("AppTokenVerifier", () => {
  it("validates a signed, unexpired token without consuming payload identity claims", async () => {
    await expect(verifier.verify(await token())).resolves.toBeUndefined();
  });

  it("rejects the wrong key, an expired token, and a different algorithm", async () => {
    await expect(new AppTokenVerifier({ algorithm: "HS256", secrets: ["another-marketplace-secret-long-enough"] })
      .verify(await token())).rejects.toThrow();
    await expect(verifier.verify(await token({ expires: "-1m" }))).rejects.toThrow();
    await expect(verifier.verify(await token({ algorithm: "HS384" }))).rejects.toThrow();
  });
});

describe("ConnectionDataIdentityResolver", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("accepts identity only when Azure DevOps returns the allow-listed host instance", async () => {
    const upsertUser = vi.fn();
    const store = {
      findOrganisation: vi.fn().mockResolvedValue({
        id: "11111111-1111-4111-8111-111111111111", baseUrl: "https://dev.azure.com/example"
      }),
      upsertUser
    } as unknown as TimeStore;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      instanceId: "11111111-1111-4111-8111-111111111111",
      authenticatedUser: { id: "user-a", displayName: "Alice" }
    }), { status: 200 })));
    const resolver = new ConnectionDataIdentityResolver(store);
    await expect(resolver.resolve("11111111-1111-4111-8111-111111111111", "opaque-access-token")).resolves.toEqual({
      organisationId: "11111111-1111-4111-8111-111111111111", userId: "user-a", userDisplayName: "Alice"
    });
    expect(upsertUser).toHaveBeenCalledOnce();
  });

  it("rejects a Connection Data response for a different host", async () => {
    const store = {
      findOrganisation: vi.fn().mockResolvedValue({
        id: "11111111-1111-4111-8111-111111111111", baseUrl: "https://dev.azure.com/example"
      })
    } as unknown as TimeStore;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      instanceId: "22222222-2222-4222-8222-222222222222",
      authenticatedUser: { id: "user-a", displayName: "Alice" }
    }), { status: 200 })));
    await expect(new ConnectionDataIdentityResolver(store)
      .resolve("11111111-1111-4111-8111-111111111111", "opaque-access-token"))
      .rejects.toThrow("host does not match");
  });
});
