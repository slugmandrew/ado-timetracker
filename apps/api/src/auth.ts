import { decodeProtectedHeader, jwtVerify, type JWTPayload } from "jose";
import type { AuthenticatedIdentity, IdentityResolver, TimeStore, TokenVerifier } from "./types.js";

export interface AppTokenConfig {
  algorithm: string;
  secrets: string[];
}

export class AppTokenVerifier implements TokenVerifier {
  readonly #keys: Uint8Array[];

  constructor(private readonly config: AppTokenConfig) {
    if (!/^HS(256|384|512)$/.test(config.algorithm)) {
      throw new Error("AZURE_APP_TOKEN_ALGORITHM must be an explicitly observed HMAC algorithm");
    }
    this.#keys = config.secrets.map((secret) => new TextEncoder().encode(secret));
  }

  async verify(token: string): Promise<void> {
    let lastError: unknown;
    for (const key of this.#keys) {
      try {
        await jwtVerify(token, key, {
          algorithms: [this.config.algorithm],
          requiredClaims: ["exp"],
          clockTolerance: 30
        });
        return;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Invalid app token");
  }
}

interface ConnectionData {
  instanceId?: string;
  authenticatedUser?: { id?: string; displayName?: string };
}

export class ConnectionDataIdentityResolver implements IdentityResolver {
  constructor(private readonly store: TimeStore) {}

  async resolve(organisationLocator: string, accessToken: string): Promise<AuthenticatedIdentity> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organisationLocator)) {
      throw new Error("Organisation locator is not a UUID");
    }
    const installation = await this.store.findOrganisation(organisationLocator);
    if (!installation) throw new Error("Organisation is not installed");
    const response = await fetch(`${installation.baseUrl}/_apis/connectionData?connectOptions=0&lastChangeId=-1&lastChangeId64=-1&api-version=7.2-preview.1`, {
      headers: { authorization: `Bearer ${accessToken}` }
    });
    if (!response.ok) throw new Error(`Azure DevOps identity check failed (${response.status})`);
    const data = await response.json() as ConnectionData;
    if (data.instanceId?.toLowerCase() !== installation.id.toLowerCase()) {
      throw new Error("Azure DevOps host does not match installed organisation");
    }
    if (!data.authenticatedUser?.id || !data.authenticatedUser.displayName) {
      throw new Error("Azure DevOps did not return an authenticated user");
    }
    const identity = {
      organisationId: installation.id,
      userId: data.authenticatedUser.id,
      userDisplayName: data.authenticatedUser.displayName
    };
    await this.store.upsertUser(identity);
    return identity;
  }
}

export function inspectHeader(token: string) {
  return decodeProtectedHeader(token);
}

export async function verifyForInspection(token: string, config: AppTokenConfig): Promise<JWTPayload> {
  const verifier = new AppTokenVerifier(config);
  await verifier.verify(token);
  for (const secret of config.secrets) {
    try {
      return (await jwtVerify(token, new TextEncoder().encode(secret), {
        algorithms: [config.algorithm], requiredClaims: ["exp"], clockTolerance: 30
      })).payload;
    } catch { /* Try the next rotation key. */ }
  }
  throw new Error("Invalid app token");
}
