import { AppTokenVerifier, ConnectionDataIdentityResolver } from "./auth.js";
import { loadConfig } from "./config.js";
import { buildServer } from "./server.js";
import { PostgresTimeStore } from "./store.js";

const config = loadConfig();
const store = new PostgresTimeStore(config.databaseUrl);
const server = buildServer({
  store,
  tokenVerifier: new AppTokenVerifier(config.token),
  identityResolver: new ConnectionDataIdentityResolver(store),
  corsOrigins: config.corsOrigins
});

await server.listen({ port: config.port, host: config.host });
