# Hosting the exploratory backend on exe.dev

The exploratory deployment runs the Fastify API and PostgreSQL on the project VM. exe.dev terminates public HTTPS and proxies it to `127.0.0.1:8000`. PostgreSQL is reachable only on the private Compose network.

## Configure secrets

Keep deployment configuration outside the repository. Copy `.env.host.example` to a file readable only by the operator, replace every placeholder, and ensure the password in `DATABASE_URL` is URL-encoded.

The app-token algorithm and literal secret must come from the controlled private-install experiment and Marketplace extension management. Do not guess either value for a real deployment.

## Start or update

From the repository checkout, run:

```bash
docker compose --env-file /path/to/baby-slug-time-tracker.env -f compose.host.yaml up -d --build
docker compose --env-file /path/to/baby-slug-time-tracker.env -f compose.host.yaml ps
curl --fail --silent --show-error http://127.0.0.1:8000/health
```

The one-shot `migrate` service applies pending migrations before the API starts. Both long-running services restart after a daemon or VM restart. Container logs are size-bounded.

Inspect the deployment with:

```bash
docker compose --env-file /path/to/baby-slug-time-tracker.env -f compose.host.yaml logs --tail=100 api postgres migrate
```

## Publish HTTPS

Point the VM's exe.dev HTTPS proxy at port `8000`, then make that proxy public. The Azure DevOps iframe cannot use exe.dev's interactive login gate. Application requests remain protected by the extension app token and independently corroborated Azure DevOps access token.

The public API origin is:

```text
https://ado-timetracker-drew.exe.xyz
```

Set the repository variable `ADO_TIME_API_URL` to that origin before building the installable VSIX.

## Database access and backup

The database deliberately has no host port. Run operator SQL through the container:

```bash
docker compose --env-file /path/to/baby-slug-time-tracker.env -f compose.host.yaml exec postgres \
  psql -U ado_time -d ado_time
```

The named Docker volume survives container replacement and VM restart, but it is not a backup. Before relying on this deployment for non-disposable data, add an encrypted scheduled `pg_dump` copied off this VM and test a restore.

## Stop

```bash
docker compose --env-file /path/to/baby-slug-time-tracker.env -f compose.host.yaml down
```

Do not add `--volumes` unless the PostgreSQL data is intentionally being destroyed.
