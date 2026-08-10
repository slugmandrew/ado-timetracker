# MVP implementation plan

Keep each pull request independently testable and avoid adding features outside the stated MVP.

## PR 1 — Azure DevOps work-item integration spike

- pnpm workspace with current Vite, React, and TypeScript
- private-extension manifest with one work-item form page
- Azure DevOps SDK context discovery for organisation, project, user, and work item
- native-feeling time-entry form with seeded category choices
- VSIX packaging command and private-install instructions

Exit check: install the VSIX in the test organisation, open a saved work item, and confirm every value under **Integration context** is correct.

## PR 2 — Authenticated persistence vertical slice

- Fastify API and PostgreSQL service with migrations
- `time_categories` and `time_entries`, with `organisation_id` on every tenant-owned row and composite tenant-safe foreign keys
- seed the five MVP categories per organisation
- validate the Azure DevOps extension app token on the server using Marketplace-managed key material
- run a focused private-install experiment to establish a documented, server-verified mapping from the validated token to installation organisation and user; do not consume guessed JWT claims or trust identity headers from the iframe
- create/list endpoints scoped to the authenticated tenant and user
- save from the work-item form and show the saved entry in a minimal Timesheet hub

Exit check: one real user saves an entry in the work-item tab and sees it in Timesheet after reload; a forged organisation/user request cannot cross the tenant boundary.

## PR 3 — Entry management and monthly reconciliation

- work-item entry list plus owner-only edit/delete
- Timesheet month selector, day grouping, work-item metadata, inline edit/delete, daily totals, and monthly total
- keyboard and loading/error-state pass
- integration tests for ownership and month boundaries

Exit check: a developer can reconcile and correct a full month without leaving the Timesheet hub.

## PR 4 — Reporting and category administration

- manager allow-list or installation-level role mapping (not general RBAC)
- monthly report grouped by user, category, and work item
- total, capitalisable, non-capitalisable, and percentage calculations
- spreadsheet-safe CSV export
- minimal category create/edit/activate controls

Exit check: a configured manager exports a month whose totals reconcile exactly with the underlying entries; a normal user cannot access organisation-wide data.

## Deferred explicitly

Approvals, locking, timers, billing, payroll, planning, notifications, work-item field writes, and audit dashboards remain out of scope. The ledger schema should leave room for append-only audit history later, but no audit UI or workflow is part of these four pull requests.
