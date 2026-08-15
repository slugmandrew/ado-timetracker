# Authenticated persistence operations

PR2 adds a Fastify API, PostgreSQL migrations, authenticated create/list routes, and a project-level Timesheet hub. The app token authenticates the extension request. Tenant and user identity are independently corroborated by calling Azure DevOps Connection Data with the opaque SDK access token against a server-allow-listed installation URL.

## Local services

Copy `.env.example` to `.env` and load it into the shell without committing it. Start PostgreSQL and apply migrations:

```bash
docker compose up -d postgres
set -a; source .env; set +a
corepack pnpm db:migrate
corepack pnpm dev
```

The API listens on port 3000 by default and the HTTPS Vite server on 5173. `VITE_API_URL` is compiled into the browser bundle; use the public HTTPS API URL when packaging for Azure DevOps.

## Token-validation configuration

- `AZURE_APP_TOKEN_SECRETS`: one or more comma-separated, literal Marketplace-managed secrets. Multiple values permit rotation without accepting another algorithm.
- `AZURE_APP_TOKEN_ALGORITHM`: exact HMAC JOSE algorithm observed and verified in the private-install experiment. The API does not accept an algorithm chosen only by the incoming token.
- `CORS_ORIGINS`: exact allowed iframe origins. Do not use `*` in deployment.

The validator verifies the signature with literal UTF-8 secret bytes, requires expiration, validates lifetime, and applies a small clock tolerance. In line with Microsoft's current sample, it does not invent issuer or audience requirements. It consumes no payload identity claim.

## Installation and user binding

After the [app-token experiment](app-token-auth-experiment.md) verifies app-token validation and the Connection Data corroboration path, provision the organisation through an operator-controlled database session. The organisation insert automatically seeds the five MVP categories.

```sql
BEGIN;
INSERT INTO organisations (id, name, base_url)
VALUES ('<verified-organisation-guid>', '<organisation-name>', 'https://dev.azure.com/<organisation>');
COMMIT;
```

This is deliberately not a public onboarding endpoint. For each request, the client organisation GUID is only a locator into this allow-list. The server calls that URL with the opaque access token and requires the returned `instanceId` to equal the stored GUID; `authenticatedUser` supplies the user ID and display name. Missing, forged, expired, or wrong-key app tokens and failed identity corroboration receive `401`.

## Tenant boundary

`time_categories`, `organisation_users`, and `time_entries` carry `organisation_id`. Category and user references are composite tenant-safe foreign keys. Entry queries always require both the corroborated organisation and user. The API request schemas do not accept organisation IDs or user IDs; an organisation header can select only a server-known candidate whose identity is re-verified with Azure DevOps.

Run the focused route checks with:

```bash
corepack pnpm --filter @ado-time/api test
```
