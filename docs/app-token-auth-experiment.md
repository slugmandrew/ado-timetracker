# Azure DevOps app-token authentication experiment

Research checked against current Microsoft Learn content and Microsoft-owned SDK source on 2026-08-11. This note is limited to Azure DevOps Services web extensions installed privately through the Visual Studio Marketplace.

## Decision for PR 2

`SDK.getAppToken()` is a supported way to prove that a request came from this published extension running in Azure DevOps. Microsoft documents signature and lifetime validation with the extension-specific secret obtained from the Marketplace publisher portal. Microsoft does **not** document a stable app-token claim name or schema that maps the validated JWT to an Azure DevOps organization or user.

Consequently, PR 2 must not ship assumptions such as `HS256`, base64-decoded key bytes, a required issuer/audience, or a configurable `sub`/`nameid`/`user_id` principal claim as though Microsoft guaranteed them. The private-install experiment must run before the production identity binding is finalized. Observed claims may guide the experiment, but they are not a supported long-term identity interface.

## What Microsoft documents

### Token purpose and key management

- `getAppToken()` returns a JWT signed with the extension's certificate. A backend validates it to authenticate that a request came from the extension running in Azure DevOps. The Microsoft-owned SDK describes the method more narrowly as fetching a token that can identify the current user, but neither source defines how that identity is represented. [Web-extension authentication](https://learn.microsoft.com/en-us/azure/devops/extend/develop/auth?view=azure-devops#authenticate-requests-to-your-service) and [SDK source, pinned](https://github.com/microsoft/azure-devops-extension-sdk/blob/2a80a5d05b383c484ebd1b61bd48f3f6ccf2e6ab/src/SDK.ts#L491-L495)
- The extension's unique key is generated when the extension is published. The publisher retrieves it from the Marketplace extension management portal by choosing **Certificate** on the published extension. A manifest scope change changes the certificate/key, so the new material must be retrieved and deployed after every scope change. It must be held in environment-backed secret configuration or a secret store, never source code or frontend assets. [Get the extension key](https://learn.microsoft.com/en-us/azure/devops/extend/develop/auth?view=azure-devops#get-your-extensions-key)
- Microsoft's terminology mixes “certificate,” “key,” and “secret.” The current validation example passes the retrieved text as UTF-8 bytes to `SymmetricSecurityKey`; it does not describe a PEM/X.509 certificate, public key, private key, or JWKS endpoint. Implement the documented secret form and record the real portal artifact's format in the experiment instead of inventing an asymmetric or base64-decoding step. [Validation example](https://learn.microsoft.com/en-us/azure/devops/extend/develop/auth?view=azure-devops#validate-the-token)

The documented key is extension-specific, not documented as installation- or organization-specific. Therefore successful signature validation proves the published extension, but by itself is not documented to prove which organization installed or invoked it.

### Stable validation behavior

Microsoft's current .NET examples configure:

- the Marketplace secret, encoded directly as UTF-8, as a symmetric signing key;
- signed tokens as required;
- an expiration time as required; and
- lifetime validation.

The same examples explicitly set issuer, audience, and actor validation to `false`. They do not document a required issuer value, audience value, actor value, JOSE `alg`, maximum lifetime, clock skew, key ID, or payload claim set. [Console and ASP.NET validation examples](https://learn.microsoft.com/en-us/azure/devops/extend/develop/auth?view=azure-devops#validate-the-token)

Application code should still use a mature JWT verifier and pin the algorithm observed with the documented Marketplace secret after the private experiment. The verifier must not trust an arbitrary algorithm selected only by the incoming header. That pin is an implementation hardening decision based on the observed real token, not a claim that Microsoft currently documents a particular algorithm.

### Organization and user context are not app-token claims

The SDK has documented host-frame context for both values:

- `getHost().id` is the unique GUID for the current organization host, and `getHost().name` is its organization name.
- `getUser()` returns a unique user `id`, an identity `descriptor`, login/name, and display name.

These values are useful correlation labels for the experiment. They remain client-side context if posted to the product API, so a forged request body cannot make them backend trust anchors. [Host and user types](https://github.com/microsoft/azure-devops-extension-sdk/blob/2a80a5d05b383c484ebd1b61bd48f3f6ccf2e6ab/src/SDK.ts#L34-L109) and [context getters](https://github.com/microsoft/azure-devops-extension-sdk/blob/2a80a5d05b383c484ebd1b61bd48f3f6ccf2e6ab/src/SDK.ts#L394-L412)

Microsoft's general Azure DevOps authentication guidance is explicit that authentication-token claims are not a public, stable data interface: claims can be changed, renamed, removed, or encrypted without notice, and callers should treat tokens as opaque rather than extracting application data from them. JWT parsing performed internally by the validation library is necessary for signature and lifetime enforcement; consuming undocumented payload claims as tenant or user keys is the unsupported step. [Why token claims must not be consumed](https://learn.microsoft.com/en-us/azure/devops/integrate/get-started/authentication/authentication-guidance?view=azure-devops#why-shouldnt-i-decode-or-read-claims-from-authentication-tokens)

No Microsoft source found in this investigation defines an app-token claim for:

- organization/host ID or name;
- installation ID;
- Azure DevOps user ID or descriptor;
- publisher or extension ID;
- issuer, audience, or subject semantics; or
- display name or email.

The SDK comment that the token can identify the current user is a purpose statement, not a claim-schema contract. It also makes no promise about installation organization.

## Supported corroboration points

These checks do not create an app-token claim contract, but they can establish the real installation and identity independently during the controlled experiment:

- Installation is explicitly organization-scoped: a private extension must be shared with an organization, and the install flow installs it into a selected organization. Record that organization out of band at onboarding. [Install an extension](https://learn.microsoft.com/en-us/azure/devops/marketplace/install-extension?view=azure-devops)
- An operator can verify that a publisher/extension pair is installed in a named organization with the Installed Extensions REST endpoint. The endpoint is preview and requires the high-privilege `vso.extension_manage` scope, so use it as an operator/experiment check, not ordinary per-request authentication. [Installed Extensions - Get](https://learn.microsoft.com/en-us/rest/api/azure/devops/extensionmanagement/installed-extensions/get?view=azure-devops-rest-7.1)
- `getAccessToken()` is the supported token for calling Azure DevOps REST APIs on behalf of the current user. It must be treated as opaque. [Call REST APIs from an extension](https://learn.microsoft.com/en-us/azure/devops/extend/develop/auth?view=azure-devops#call-rest-apis-from-your-extension)
- Microsoft's generated Node API exposes `getConnectionData()` (currently `7.2-preview.1`). Its response describes `authenticatedUser` as the identity that made the request and `instanceId` as the ID of the host. A candidate server-side corroboration is therefore to validate the app token, then call the target organization's connection-data API with the opaque access token and compare its `authenticatedUser.id` and `instanceId` with the allow-listed onboarding record. This is a candidate to prove in the private experiment, not a documented coupling between the two tokens. [Locations API, pinned](https://github.com/microsoft/azure-devops-node-api/blob/9e71fc88ab806095678470bff953f897f3f8b76e/api/LocationsApi.ts#L20-L74) and [ConnectionData contract, pinned](https://github.com/microsoft/azure-devops-node-api/blob/9e71fc88ab806095678470bff953f897f3f8b76e/api/interfaces/LocationsInterfaces.ts#L31-L66)
- As another supported identity check, the Profiles `me` endpoint returns the current authenticated user's unique profile ID, and Accounts List can return organizations containing that profile. Both require `vso.profile`; Microsoft says extensions without explicit manifest scopes still receive user-profile access. These APIs can corroborate a user and organization membership, but Accounts List does not prove which organization host the iframe is currently targeting. [Profiles - Get](https://learn.microsoft.com/en-us/rest/api/azure/devops/profile/profiles/get?view=azure-devops-rest-7.1), [Accounts - List](https://learn.microsoft.com/en-us/rest/api/azure/devops/account/accounts/list?view=azure-devops-rest-7.1), and [manifest scopes](https://learn.microsoft.com/en-us/azure/devops/extend/develop/manifest?view=azure-devops#scopes)

If the connection-data route is not viable with the extension's granted access token, PR 2 needs another explicit server-verified onboarding/corroboration mechanism. It must not fall back to trusting iframe identity headers or promoting an observed app-token claim to a guaranteed Microsoft contract.

## Private-install experiment

Run the diagnostic only against a private test extension and restricted backend. Do not enable it in the normal production API.

### Fixed setup to record

Record the following in the experiment report:

- UTC date/time, Azure DevOps Services organization name and `getHost().id`, project ID, and whether the contribution ran in the work-item page or Timesheet hub;
- Marketplace publisher ID, extension ID and version, exact manifest scopes, and the independently verified installation organization;
- an internal key revision label, how the portal artifact was delivered, and whether the documented UTF-8 secret treatment validates the token; never record the secret itself or a recoverable representation;
- SDK and extension package versions, backend JWT library and version, and backend deployment revision; and
- test-user `getUser().id` and descriptor in access-controlled experiment data, with display name/login redacted from general logs.

### Server-side evidence to record

Only after the server has successfully validated the signature and lifetime, record:

- a SHA-256 fingerprint of the token, never the raw bearer token;
- receipt time, validation time, validation result, and a bounded error classification for failures;
- JOSE header names and values (`alg`, `typ`, and `kid` if present);
- payload claim names, JSON types, and privacy-safe values or salted hashes for candidate identifiers;
- `iat`, `nbf`, and `exp` if present, plus calculated issued-to-expiry duration and observed clock skew;
- comparison results against the separately captured `getHost()` and `getUser()` labels; and
- if testing corroboration, the organization URL used only as a locator, the returned connection-data `instanceId`, `authenticatedUser.id`/descriptor, HTTP status, API version, and whether `instanceId` equals `getHost().id`.

Access to diagnostic data must be restricted. Delete raw claim values and correlation labels after the decision is documented; retain only the minimal contract decision and non-sensitive test results.

For the repository's diagnostic command, acquire the token without adding it to shell history and pipe it through standard input:

```bash
read -rs ADO_TIME_APP_TOKEN
printf '%s\n' "$ADO_TIME_APP_TOKEN" | corepack pnpm inspect:app-token
unset ADO_TIME_APP_TOKEN
```

The command refuses interactive echoed input. Its payload output is restricted experiment data and must not be retained in ordinary logs.

### Test matrix

1. Acquire multiple tokens for the same user in the same organization across reloads, a new browser session, the work-item contribution, and the Timesheet hub.
2. Repeat with a second user in the same organization.
3. Install the same private extension in a second test organization and repeat with the same Microsoft Entra user. Without this case, the experiment cannot distinguish user identity from organization/installation identity and cannot establish an organization mapping.
4. Repeat in another project and work item to identify context fields that vary but must not affect the tenant/user binding.
5. Send forged organization ID, user ID, descriptor, and display-name fields beside a valid token. Confirm the server ignores them and cannot cross the allow-listed tenant/user boundary.
6. Verify rejection of a one-byte token alteration, a truncated token, an expired token, and a token checked with the wrong Marketplace key.
7. Change manifest scopes in a test revision, obtain the new Marketplace key, and record old/new token behavior during a deliberate two-key rotation window. Confirm the old key can be removed after old-token expiry.
8. Uninstall or disable the extension and determine what actually happens to already issued tokens and new token acquisition. Treat this as observed behavior unless Microsoft documents it.
9. Independently verify each installation through the Marketplace portal or the Installed Extensions endpoint.

### Decision rule

The experiment may conclude that signature/expiration validation works and document the exact verifier/key handling used by this extension. It may also select a privacy-safe opaque fingerprint of an observed principal value for a short-lived experiment binding.

It must **not** conclude that an app-token claim is a stable Azure DevOps organization or user identifier merely because values match in the matrix. Production tenant and user storage keys require a Microsoft-documented identity API or an explicit server-verified onboarding/corroboration flow. Until that exists, the authenticated-persistence vertical slice is not complete.
