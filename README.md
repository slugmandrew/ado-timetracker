# Azure DevOps Time Tracker

A private Azure DevOps extension for fast, categorised time entry and monthly reporting. The current vertical slice saves authenticated entries from a work-item tab to a tenant-safe Fastify/PostgreSQL API and lists them in a minimal Timesheet hub.

## Prerequisites

- Node.js 22 or newer
- Corepack (included with Node.js)
- An Azure DevOps Marketplace publisher for packaging/install testing
- PostgreSQL 17, or Docker for the included local service

## Local checks

```bash
corepack pnpm install
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

Backend configuration, migrations, installation provisioning, and tenant-boundary details are in [docs/authenticated-persistence.md](docs/authenticated-persistence.md). The real private-install validation procedure is in [docs/app-token-auth-experiment.md](docs/app-token-auth-experiment.md).

The exploratory self-hosted deployment procedure is in [docs/hosting-on-exedev.md](docs/hosting-on-exedev.md). It runs the API and PostgreSQL with Docker Compose and exposes only the API through exe.dev's HTTPS proxy.

The extension uses Vite's local HTTPS server because Azure DevOps embeds contributions in a secure iframe:

```bash
corepack pnpm dev
```

Trust the generated local certificate, then use a development manifest that points its contribution URL at `https://localhost:5173`. The packaged manifest always points to the bundled `dist/index.html`.

## Package for private installation

1. Replace `replace-with-your-publisher-id` in `apps/extension/vss-extension.json` with the Marketplace publisher ID.
2. Increment the manifest version for every upload.
3. Set `VITE_API_URL` to the deployed public HTTPS API origin.
4. Run:

```bash
corepack pnpm package:extension
```

The VSIX is written to `apps/extension/`. Upload it privately, share it with the test organisation, and install it there. No Azure DevOps OAuth scopes are requested by this spike.

## Download a CI-built VSIX

The **Build VSIX** GitHub Actions workflow runs for pull requests, pushes to `master`, and manual dispatches. Configure these repository variables before its first run:

- `ADO_MARKETPLACE_PUBLISHER_ID`: the Marketplace publisher ID;
- `ADO_TIME_API_URL`: the deployed public HTTPS API origin.

Each run performs lint, type-check, and test checks before packaging. It retains the checked-in major/minor version, replaces the patch component with the unique GitHub run number, and applies that version in memory without editing the manifest. The workflow uploads `ado-time-tracker-vsix-<version>` to the run's **Artifacts** section for 30 days. Download and extract that artifact, then upload the contained `.vsix` through the Marketplace publisher portal.

## Integration shape

The `Time` work-item tab initializes the current Azure DevOps Extension SDK, then reads:

- organisation ID and name;
- project ID and name;
- current user ID and display name;
- saved work-item ID and title.

The implementation sequence is tracked in [docs/implementation-plan.md](docs/implementation-plan.md), and the Microsoft documentation decisions are recorded in [docs/azure-devops-extension-research.md](docs/azure-devops-extension-research.md).
