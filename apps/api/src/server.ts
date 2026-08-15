import cors from "@fastify/cors";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { InvalidCategoryError } from "./store.js";
import type { AuthenticatedIdentity, IdentityResolver, TimeStore, TokenVerifier } from "./types.js";

interface ServerOptions {
  store: TimeStore;
  tokenVerifier: TokenVerifier;
  identityResolver: IdentityResolver;
  corsOrigins: string[];
}

const entryBodySchema = {
  type: "object",
  additionalProperties: false,
  required: ["entryDate", "minutes", "categoryId", "projectId", "projectName", "workItemId", "workItemTitle"],
  properties: {
    entryDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    minutes: { type: "integer", minimum: 1, maximum: 1440 },
    categoryId: { type: "string", format: "uuid" },
    projectId: { type: "string", format: "uuid" },
    projectName: { type: "string", minLength: 1, maxLength: 255 },
    workItemId: { type: "integer", minimum: 1 },
    workItemTitle: { type: "string", maxLength: 512 },
    note: { anyOf: [{ type: "string", maxLength: 1000 }, { type: "null" }] }
  }
} as const;

export function buildServer({ store, tokenVerifier, identityResolver, corsOrigins }: ServerOptions) {
  const server = Fastify({ logger: process.env.NODE_ENV !== "test" });

  void server.register(cors, {
    origin(origin, callback) {
      if (!origin || corsOrigins.includes(origin)) callback(null, true);
      else callback(new Error("Origin is not allowed"), false);
    }
  });

  async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<AuthenticatedIdentity | null> {
    const header = request.headers.authorization;
    const accessToken = request.headers["x-azure-devops-access-token"];
    const organisationLocator = request.headers["x-azure-devops-organisation"];
    if (!header?.startsWith("Bearer ") || typeof accessToken !== "string" || typeof organisationLocator !== "string") {
      await reply.code(401).send({ error: "Missing Azure DevOps authentication" });
      return null;
    }
    try {
      await tokenVerifier.verify(header.slice(7));
      return await identityResolver.resolve(organisationLocator, accessToken);
    } catch {
      await reply.code(401).send({ error: "Azure DevOps authentication failed" });
      return null;
    }
  }

  server.get("/health", async () => ({ ok: true }));

  server.get("/api/categories", async (request, reply) => {
    const identity = await authenticate(request, reply);
    if (!identity) return;
    return { categories: await store.listCategories(identity) };
  });

  server.post<{ Body: {
    entryDate: string; minutes: number; categoryId: string; projectId: string; projectName: string;
    workItemId: number; workItemTitle: string; note?: string | null
  } }>("/api/time-entries", { schema: { body: entryBodySchema } }, async (request, reply) => {
    const identity = await authenticate(request, reply);
    if (!identity) return;
    try {
      const entry = await store.createEntry(identity, { ...request.body, note: request.body.note || null });
      return await reply.code(201).send({ entry });
    } catch (error) {
      if (error instanceof InvalidCategoryError) {
        return await reply.code(400).send({ error: "Category is not active for this organisation" });
      }
      throw error;
    }
  });

  server.get<{ Querystring: { month?: string } }>("/api/time-entries", {
    schema: { querystring: {
      type: "object", additionalProperties: false, required: ["month"],
      properties: { month: { type: "string", pattern: "^\\d{4}-(0[1-9]|1[0-2])$" } }
    } }
  }, async (request, reply) => {
    const identity = await authenticate(request, reply);
    if (!identity) return;
    return { entries: await store.listEntries(identity, request.query.month!) };
  });

  server.addHook("onClose", async () => store.close());
  return server;
}
