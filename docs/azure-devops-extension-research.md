# Azure DevOps extension integration research

Checked against current Microsoft documentation and Microsoft-owned SDK source on 2026-08-09. This note covers Azure DevOps Services (the private Marketplace extension path), not on-premises form XML customization.

## Recommended MVP choices

- Implement the work-item UI as a full tab: contribution type `ms.vss-work-web.work-item-form-page`, target `ms.vss-work-web.work-item-form`, with `properties.name` and an iframe `properties.uri`. A `ms.vss-work-web.work-item-form-group` is the smaller alternative embedded on the Details page. Microsoft documents that page contributions appear as tabs next to Details and are appended as the last tab by default. [Extend the work item form](https://learn.microsoft.com/en-us/azure/devops/extend/develop/add-workitem-extension?view=azure-devops)
- Put Timesheet and Reports in a project-level custom hub group. Contribute `ms.vss-web.hub-group` targeting `ms.vss-web.project-hub-groups-collection`, then contribute two `ms.vss-web.hub` items targeting the relative group ID (for example `.time-tracking-hub-group`). If a separate group is undesirable, a hub can directly target the built-in Azure Boards group `ms.vss-work-web.work-hub-group`. [Add a hub](https://learn.microsoft.com/en-us/azure/devops/extend/develop/add-hub?view=azure-devops) and [Extensibility points](https://learn.microsoft.com/en-us/azure/devops/extend/reference/targets/overview?view=azure-devops)
- Use the npm packages `azure-devops-extension-sdk` and `azure-devops-extension-api`; initialize with `SDK.init()` and wait for `SDK.ready()` before reading context/services. The old `SDK.js`/`usePlatformScripts` pattern is no longer supported. [SDK API](https://learn.microsoft.com/en-us/javascript/api/azure-devops-extension-sdk/) and [work-item extension compatibility notes](https://learn.microsoft.com/en-us/azure/devops/extend/develop/add-workitem-extension?view=azure-devops#compatibility-notes)

## Reading the active context

After `await SDK.init(); await SDK.ready();`:

| Needed value | Current SDK/API call | Value to retain |
| --- | --- | --- |
| Organization | `SDK.getHost()` | `id` is the organization/host GUID and is the rename-safe tenant key; `name` is its display/URL name. |
| Project | `SDK.getPageContext().webContext.project` (equivalently `SDK.getWebContext().project`) | `id` and `name`; project can be absent outside project context. |
| User | `SDK.getUser()` | `id`, `descriptor`, `displayName`, and `name`; use the immutable identifier for storage and display name only as denormalized presentation data. |
| Active work item | `SDK.getService<IWorkItemFormService>(WorkItemTrackingServiceIds.WorkItemFormService)` | `await service.getId()` and, if needed, `await service.getFieldValue("System.Title")` or `getFieldValues(["System.Id", "System.Title"])`. The service throws if no work item is open. |

The SDK source defines `getHost()` as the current organization, `getUser()` as the current user, and page/web context as containing the current project. [Microsoft SDK source](https://github.com/microsoft/azure-devops-extension-sdk/blob/master/src/SDK.ts) Microsoft also documents the work-item form service and the `System.Id`/`System.Title` field read pattern. [IWorkItemFormService](https://learn.microsoft.com/en-us/javascript/api/azure-devops-extension-api/iworkitemformservice) and [form-service sample](https://learn.microsoft.com/en-us/azure/devops/extend/develop/add-workitem-extension?view=azure-devops#javascript-sample)

Do not depend on team context for this product. Microsoft explicitly discourages relying on `SDK.getWebContext().team` in vertical navigation. [Vertical navigation guidance](https://learn.microsoft.com/en-us/azure/devops/extend/develop/web-navigation?view=azure-devops)

## Scopes

- Start with no explicit manifest scopes if the vertical slice only reads organization/project/user context, reads the active form through `IWorkItemFormService`, and stores time data in the product API. Microsoft says an extension with no requested scopes still gets user-profile and extension-data access. [Manifest scopes](https://learn.microsoft.com/en-us/azure/devops/extend/develop/manifest?view=azure-devops#scopes)
- Add only `vso.work` if the extension must call Azure DevOps Work Item Tracking REST APIs (for example, to hydrate titles for arbitrary work-item IDs in a timesheet). Microsoft identifies it as work-item read access and uses it for `WorkItemTrackingRestClient`. [Call a REST API](https://learn.microsoft.com/en-us/azure/devops/extend/develop/call-rest-api?view=azure-devops) and [scope definitions](https://learn.microsoft.com/en-us/azure/devops/extend/develop/manifest?view=azure-devops#scopes)
- Do not request `vso.work_write`; this MVP does not update Azure DevOps work items. Do not request Graph, identity, project-management, or `user_impersonation` scopes unless a later, concrete API call proves they are necessary. `user_impersonation` is explicitly high privilege. [Scope definitions](https://learn.microsoft.com/en-us/azure/devops/extend/develop/manifest?view=azure-devops#scopes)

Practical implication: capture `System.Title` when an entry is created from the work-item form, so the initial end-to-end slice can avoid `vso.work`. If later title refresh in the hubs is required, add read-only `vso.work` and account for the extension certificate rotation described below.

## Authenticating the product API

Use the Azure DevOps extension app token, not client-submitted identity fields, as the trust root:

1. The iframe calls `await SDK.getAppToken()` and sends the result over HTTPS in `Authorization: Bearer <token>` to the product API.
2. The API validates the JWT signature with the extension's unique key/certificate obtained from the Marketplace extension management portal and enforces signature, expiration, and lifetime checks. Store that key in secret configuration, never frontend code or the repository.
3. Build the application principal/tenant mapping only after token validation. Treat `organisationId`, `userId`, and `userDisplayName` in request bodies as untrusted: ignore/overwrite them from the authenticated server-side mapping. Scope every database query and mutation by that resolved organization, and enforce entry ownership from the resolved user.
4. Maintain an installation/onboarding record that binds the validated extension principal to the allowed Azure DevOps organization GUID. Do not make an arbitrary organization name or GUID supplied by the iframe sufficient to select another tenant.

Microsoft specifically documents `getAppToken()` as a JWT signed with the extension certificate for authenticating requests to a service you control, and supplies server-side validation examples. It also warns that changing extension scopes changes the certificate, so fetch/deploy the new key as part of a scope change. [Authenticate and secure web extensions](https://learn.microsoft.com/en-us/azure/devops/extend/develop/auth?view=azure-devops)

`SDK.getAccessToken()` is different: it authorizes calls to Azure DevOps APIs on behalf of the user and its privileges come from manifest scopes. SDK REST clients handle that automatically. Do not use an Azure DevOps access token as an undocumented identity-claims schema; Microsoft says Azure DevOps tokens must be treated as opaque and identity/organization data should be obtained through supported APIs. [Web-extension authentication](https://learn.microsoft.com/en-us/azure/devops/extend/develop/auth?view=azure-devops) and [authentication guidance](https://learn.microsoft.com/en-us/azure/devops/integrate/get-started/authentication/authentication-guidance?view=azure-devops#why-shouldnt-i-decode-or-read-claims-from-authentication-tokens)

Open item to prove in the first installation experiment: record the actual validated app-token principal fields exposed by the server JWT library and confirm the organization-binding strategy in the test organization. Microsoft documents the validation mechanism but not a stable application-level claims contract; therefore the backend should not depend on guessed claim names.

## Packaging, private publishing, and installation

- Keep the extension manifest at `vss-extension.json`, set its `publisher` to the Visual Studio Marketplace publisher ID, and leave the extension private (private is the default; do not set `public: true`).
- Use Microsoft's current cross-platform TFX CLI (`tfx-cli`). Package a VSIX with `npx tfx-cli extension create` (or `tfx extension create --manifest-globs vss-extension.json` when installed globally). Increment the manifest version for every upload; `--rev-version` can increment the patch version.
- Publish through the Marketplace publisher account, then share the private extension with the test Azure DevOps organization before installing it. The CLI can publish/share in one operation with `tfx extension publish ... --share-with <organization>`. Microsoft currently recommends a Microsoft Entra token over a PAT for CLI publishing; a PAT, if used, needs only Marketplace (publish).
- Installation requires the private extension to be shared with the organization and an organization owner/Project Collection Administrator (or an approved extension request flow).

Sources: [Package and publish extensions](https://learn.microsoft.com/en-us/azure/devops/extend/publish/overview?view=azure-devops), [publish from the command line](https://learn.microsoft.com/en-us/azure/devops/extend/publish/command-line?view=azure-devops), [manifest reference](https://learn.microsoft.com/en-us/azure/devops/extend/develop/manifest?view=azure-devops), and [install extensions](https://learn.microsoft.com/en-us/azure/devops/marketplace/install-extension?view=azure-devops).
